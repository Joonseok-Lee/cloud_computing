import { describe, expect, it } from 'vitest'
import { createHalClient, embedded, embeddedOne, HalError, hasLink, memoryTokenStore } from '../hal/client'
import type { Resource } from '../hal/client'
import { createMockTransport, MOCK_ADMIN, MOCK_USER } from './transport'

function client() {
  return createHalClient({ transport: createMockTransport(), tokens: memoryTokenStore() })
}

async function adminRoot() {
  const c = client()
  const root = await c.signIn(MOCK_ADMIN.email, 'password')
  const me = await c.follow(root, 'me')
  const admin = await c.follow(me, 'admin')
  return { c, me, admin }
}

describe('목 어댑터 (server/api-spec/examples)', () => {
  it('로그인 전 진입점에는 login 만, 로그인 후에는 me 가 있다', async () => {
    const c = client()
    const anonymous = await c.root()
    expect(hasLink(anonymous, 'login')).toBe(true)
    expect(hasLink(anonymous, 'me')).toBe(false)

    const root = await c.signIn(MOCK_ADMIN.email, 'password')
    expect(root.signedIn).toBe(true)
    expect(hasLink(root, 'me')).toBe(true)
  })

  it('모르는 이메일은 401', async () => {
    const err = await client()
      .signIn('nobody@diary.test', 'password')
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(HalError)
    expect((err as HalError).status).toBe(401)
  })

  it('관리자의 me 에만 admin 링크가 있다', async () => {
    const { me } = await adminRoot()
    expect(me.role).toBe('admin')

    const c = client()
    const root = await c.signIn(MOCK_USER.email, 'password')
    const userMe = await c.follow(root, 'me')
    expect(hasLink(userMe, 'admin')).toBe(false)
  })

  it('사용자 목록은 admin.users.json — 자기 자신에게는 send-diary 가 없다', async () => {
    const { c, admin } = await adminRoot()
    const users = await c.follow(admin, 'users')
    const list = embedded(users, 'users')
    expect(list.map((u) => u.name)).toEqual(['아리', '보미', '운영자'])
    expect(list.map((u) => hasLink(u, 'send-diary'))).toEqual([true, true, false])
  })

  it('send-diary 를 보내면 사용자에게 exchange 가 생기고 send-diary 는 사라진다, 두 번째는 409', async () => {
    const { c, admin } = await adminRoot()
    const users = await c.follow(admin, 'users')
    const bomi = embedded(users, 'users')[1]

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
    expect(embeddedOne(day, 'mine')?.body).toBe('안녕하세요')
  })

  it('17줄을 넘는 일기는 400 (error.400.json)', async () => {
    const { c, admin } = await adminRoot()
    const ari = embedded(await c.follow(admin, 'users'), 'users')[0]
    const err = await c
      .follow(ari, 'send-diary', { body: { body: Array(18).fill('줄').join('\n') } })
      .catch((e: unknown) => e)
    expect((err as HalError).status).toBe(400)
    expect((err as HalError).messages[0]).toContain('17줄')
  })

  it('알림 종류는 disable 하면 enable 링크로 바뀐다', async () => {
    const { c, admin } = await adminRoot()
    const list = await c.follow(admin, 'notifications')
    const first = embedded(list, 'notifications')[0]
    expect(first.enabled).toBe(true)

    const off: Resource = await c.follow(first, 'disable')
    expect(off.enabled).toBe(false)
    expect(hasLink(off, 'enable')).toBe(true)
    expect(hasLink(off, 'disable')).toBe(false)

    const again = embedded(await c.follow(admin, 'notifications'), 'notifications')[0]
    expect(again.enabled).toBe(false)
  })

  it('토큰 없이 관리자 자원을 부르면 401', async () => {
    const { admin } = await adminRoot()
    const anonymous = client()
    await expect(anonymous.follow(admin, 'users')).rejects.toMatchObject({ status: 401 })
  })
})
