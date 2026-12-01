import { describe, expect, it } from 'vitest'
import { createHalClient, embedded, embeddedOne, HalError, hasLink, memoryTokenStore } from '../hal/client'
import type { Resource } from '../hal/client'
import { createMockTransport, MOCK_ADMIN_TOKEN, MOCK_USER_TOKEN } from './transport'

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

  it('보낸 날에는 record 가 있고, record → upload 로 영상을 붙이면 my-video 가 생기고 record 는 사라진다', async () => {
    const { c, admin } = await adminRoot()
    const bomi = embedded(await c.follow(admin, 'users'), 'users')[1]
    const diary = await c.follow(bomi, 'send-diary', { body: { body: '영상과 함께' } })

    const day = await c.follow(diary, 'day')
    expect(hasLink(day, 'record')).toBe(true)
    expect(hasLink(day, 'my-video')).toBe(false)

    const tooLong = await c
      .follow(day, 'record', { body: { durationMs: 5001, recordedAt: '2026-11-28T05:07:00.000Z', contentType: 'video/mp4' } })
      .catch((e: unknown) => e)
    expect((tooLong as HalError).status).toBe(400)

    const video = await c.follow(day, 'record', {
      body: { durationMs: 4800, recordedAt: '2026-11-28T05:07:00.000Z', contentType: 'video/mp4' },
    })
    expect(video.status).toBe('awaiting_upload')
    expect(video._links.upload?.type).toBe('video/mp4')

    const wrongType = await c
      .request(video._links.upload!, { raw: new Blob(['x'], { type: 'video/webm' }), contentType: 'video/webm' })
      .catch((e: unknown) => e)
    expect((wrongType as HalError).status).toBe(415)

    const ready = await c.follow(video, 'upload', { raw: new Blob(['abcd'], { type: 'video/mp4' }) })
    expect(ready.status).toBe('ready')
    expect(hasLink(ready, 'content')).toBe(true)

    const after = await c.follow(diary, 'day')
    expect(hasLink(after, 'record')).toBe(false)
    expect(embeddedOne(after, 'my-video')?.status).toBe('ready')
    const again = await c
      .follow(day, 'record', { body: { durationMs: 4000, recordedAt: '2026-11-28T05:07:00.000Z', contentType: 'video/mp4' } })
      .catch((e: unknown) => e)
    expect((again as HalError).status).toBe(409)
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
