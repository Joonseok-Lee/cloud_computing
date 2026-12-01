import { describe, expect, it } from 'vitest'
import { createHalClient, embedded, embeddedOne, HalError, hasLink, link, memoryTokenStore } from '../hal/client'
import type { Resource } from '../hal/client'
import { createMockTransport, MOCK_ADMIN_TOKEN, MOCK_USER_TOKEN } from './transport'

const clip = { durationMs: 4000, recordedAt: '2026-11-28T05:00:00Z', contentType: 'video/mp4' }

function client(token: string | null = null) {
  return createHalClient({ transport: createMockTransport(), tokens: memoryTokenStore(token) })
}

async function adminRoot() {
  const c = client(MOCK_ADMIN_TOKEN)
  const root = await c.root()
  const me = await c.follow(root, 'me')
  const admin = await c.follow(me, 'admin')
  return { c, me, admin }
}

describe('목 어댑터 (server/api-spec/examples)', () => {
  it('토큰이 없으면 진입점에 me 가 없고, 관리자 토큰이면 있다', async () => {
    const anonymous = await client().root()
    expect(anonymous.signedIn).toBe(false)
    expect(hasLink(anonymous, 'me')).toBe(false)

    const root = await client(MOCK_ADMIN_TOKEN).root()
    expect(root.signedIn).toBe(true)
    expect(hasLink(root, 'me')).toBe(true)
  })

  it('모르는 토큰은 401', async () => {
    const err = await client('wrong-token').root().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(HalError)
    expect((err as HalError).status).toBe(401)
  })

  it('관리자 토큰의 me 는 운영자(email null) 이고 admin 링크가 있다, 사용자 토큰에는 없다', async () => {
    const { me } = await adminRoot()
    expect(me.role).toBe('admin')
    expect(me.name).toBe('운영자')
    expect(me.email).toBeNull()

    const c = client(MOCK_USER_TOKEN)
    const userMe = await c.follow(await c.root(), 'me')
    expect(hasLink(userMe, 'admin')).toBe(false)
  })

  it('사용자 목록은 admin.users.json — 자기 자신에게는 send-diary 가 없다', async () => {
    const { c, admin } = await adminRoot()
    const list = embedded(await c.follow(admin, 'users'), 'users')
    expect(list.map((u) => u.name)).toEqual(['운영자', '보미'])
    expect(list.map((u) => hasLink(u, 'send-diary'))).toEqual([false, true])
  })

  it('send-diary 를 보내면 사용자에게 exchange 가 생기고 send-diary 는 사라진다, 두 번째는 409', async () => {
    const { c, admin } = await adminRoot()
    const bomi = embedded(await c.follow(admin, 'users'), 'users')[1]

    const diary = await c.follow(bomi, 'send-diary', { body: { body: '안녕하세요' } })
    expect(diary.body).toBe('안녕하세요')

    const after = await c.follow(bomi, 'self')
    expect(hasLink(after, 'send-diary')).toBe(false)
    expect(hasLink(after, 'exchange')).toBe(true)

    const again = await c.follow(bomi, 'send-diary', { body: { body: '또' } }).catch((e: unknown) => e)
    expect((again as HalError).status).toBe(409)

    const exchange = await c.follow(after, 'exchange')
    expect((exchange.partner as { name: string }).name).toBe('보미')
    const day = await c.follow(exchange, 'today')
    expect(embeddedOne(day, 'my-diary')?.body).toBe('안녕하세요')
    expect(hasLink(day, 'my-diary')).toBe(true)
  })

  it('자기 자신이 아니면 send-video 가 있다 (admin.users.json)', async () => {
    const { c, admin } = await adminRoot()
    const list = embedded(await c.follow(admin, 'users'), 'users')
    expect(list.map((u) => hasLink(u, 'send-video'))).toEqual([false, true])
  })

  it('send-video → upload 로 영상만 보내면 send-video 만 사라지고 그 날에 my-video 가 있다, 두 번째는 409', async () => {
    const { c, admin } = await adminRoot()
    const bomi = embedded(await c.follow(admin, 'users'), 'users')[1]

    const video = await c.follow(bomi, 'send-video', { body: clip })
    expect(video.status).toBe('awaiting_upload')
    expect(link(video, 'upload')).toMatchObject({ method: 'PUT', type: 'video/mp4' })

    const ready = await c.follow(video, 'upload', { file: new File(['clip'], 'clip.mp4', { type: 'video/mp4' }) })
    expect(ready.status).toBe('ready')
    expect(hasLink(ready, 'upload')).toBe(false)
    expect(hasLink(ready, 'content')).toBe(true)

    const after = await c.follow(bomi, 'self')
    expect(hasLink(after, 'send-video')).toBe(false)
    expect(hasLink(after, 'send-diary')).toBe(true)
    expect(hasLink(after, 'exchange')).toBe(true)

    const again = await c.follow(bomi, 'send-video', { body: clip }).catch((e: unknown) => e)
    expect((again as HalError).status).toBe(409)

    expect(hasLink(after, 'today-video')).toBe(false)
    expect(embeddedOne(after, 'today-video')).toBeUndefined()

    const day = await c.follow(await c.follow(after, 'exchange'), 'today')
    expect(embeddedOne(day, 'my-video')?.status).toBe('ready')
    expect(embeddedOne(day, 'my-diary')).toBeUndefined()
  })

  it('send-video 만 하고 못 올렸으면 today-video 로 그 자리가 남고, remove 하면 send-video 가 다시 생긴다', async () => {
    const { c, admin } = await adminRoot()
    const bomi = embedded(await c.follow(admin, 'users'), 'users')[1]
    const video = await c.follow(bomi, 'send-video', { body: clip })

    let after = await c.follow(bomi, 'self')
    expect(hasLink(after, 'send-video')).toBe(false)
    expect(link(after, 'today-video')?.href).toBe(video._links.self?.href)
    const slot = embeddedOne(after, 'today-video')!
    expect(slot).toMatchObject({ status: 'awaiting_upload', durationMs: 4000, contentType: 'video/mp4' })
    expect(hasLink(slot, 'upload')).toBe(true)
    expect((await c.follow(slot, 'self')).status).toBe('awaiting_upload')

    await c.follow(slot, 'remove')
    after = await c.follow(bomi, 'self')
    expect(embeddedOne(after, 'today-video')).toBeUndefined()
    expect(hasLink(after, 'send-video')).toBe(true)
    expect(hasLink(after, 'exchange')).toBe(true)
  })

  it('일기를 보내도 send-video 는 남는다 — 영상은 일기와 따로', async () => {
    const { c, admin } = await adminRoot()
    const bomi = embedded(await c.follow(admin, 'users'), 'users')[1]
    await c.follow(bomi, 'send-diary', { body: { body: '안녕하세요' } })
    const after = await c.follow(bomi, 'self')
    expect(hasLink(after, 'send-diary')).toBe(false)
    expect(hasLink(after, 'send-video')).toBe(true)
  })

  it('5초를 넘는 영상은 400', async () => {
    const { c, admin } = await adminRoot()
    const bomi = embedded(await c.follow(admin, 'users'), 'users')[1]
    const err = await c.follow(bomi, 'send-video', { body: { ...clip, durationMs: 5001 } }).catch((e: unknown) => e)
    expect((err as HalError).status).toBe(400)
    expect((err as HalError).messages[0]).toContain('5초')
  })

  it('17줄을 넘는 일기는 400 (error.400.json)', async () => {
    const { c, admin } = await adminRoot()
    const bomi = embedded(await c.follow(admin, 'users'), 'users')[1]
    const err = await c
      .follow(bomi, 'send-diary', { body: { body: Array(18).fill('줄').join('\n') } })
      .catch((e: unknown) => e)
    expect((err as HalError).status).toBe(400)
    expect((err as HalError).messages[0]).toContain('17줄')
  })

  it('알림 종류는 disable 하면 enable 링크로 바뀐다', async () => {
    const { c, admin } = await adminRoot()
    const list = await c.follow(admin, 'notifications')
    expect(list.total).toBe(3)
    const first = embedded(list, 'notifications')[0]
    expect(first.enabled).toBe(true)

    const off: Resource = await c.follow(first, 'disable')
    expect(off.enabled).toBe(false)
    expect(hasLink(off, 'enable')).toBe(true)
    expect(hasLink(off, 'disable')).toBe(false)

    const again = embedded(await c.follow(admin, 'notifications'), 'notifications')[0]
    expect(again.enabled).toBe(false)
  })

  it('사용자 토큰으로 관리자 자원을 부르면 403', async () => {
    const { admin } = await adminRoot()
    await expect(client(MOCK_USER_TOKEN).follow(admin, 'users')).rejects.toMatchObject({ status: 403 })
  })
})
