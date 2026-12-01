import { describe, expect, it, vi } from 'vitest'
import { createHalClient, embedded, expand, HalError, hasLink, memoryTokenStore } from './client'
import type { HalRequest, HalResponse, Resource } from './client'

function fakeTransport(responses: Record<string, HalResponse>) {
  const calls: HalRequest[] = []
  const transport = vi.fn(async (req: HalRequest) => {
    calls.push(req)
    const res = responses[`${req.method} ${req.href}`]
    if (!res) throw new Error(`no fake for ${req.method} ${req.href}`)
    return res
  })
  return { transport, calls }
}

const root: Resource = {
  _links: {
    self: { href: '/api' },
    login: { href: '/api/auth/token', method: 'POST' },
  },
}

describe('expand', () => {
  it('경로 템플릿 {date} 를 채운다', () => {
    expect(expand('/api/exchanges/1/days/{date}', { date: '2026-11-29' })).toBe(
      '/api/exchanges/1/days/2026-11-29',
    )
  })

  it('쿼리 템플릿 {?month} 는 값이 있으면 붙이고 없으면 뺀다', () => {
    expect(expand('/api/calendar{?month}', { month: '2026-11' })).toBe('/api/calendar?month=2026-11')
    expect(expand('/api/calendar{?month}', {})).toBe('/api/calendar')
  })
})

describe('embedded', () => {
  it('배열을 돌려주고, 없으면 빈 배열', () => {
    const list: Resource = { _links: { self: { href: '/x' } }, _embedded: { users: [root] } }
    expect(embedded(list, 'users')).toEqual([root])
    expect(embedded({ _links: {} }, 'users')).toEqual([])
  })
})

describe('createHalClient', () => {
  it('진입점은 GET /api 이고 hal+json 을 받는다', async () => {
    const { transport, calls } = fakeTransport({ 'GET /api': { status: 200, body: root } })
    const client = createHalClient({ transport, tokens: memoryTokenStore() })

    expect(await client.root()).toEqual(root)
    expect(calls[0].headers.Accept).toBe('application/hal+json')
    expect(calls[0].headers.Authorization).toBeUndefined()
  })

  it('링크의 href 와 method 를 그대로 쓰고, 본문은 JSON 으로 보낸다', async () => {
    const { transport, calls } = fakeTransport({
      'POST /api/auth/token': { status: 200, body: { accessToken: 't', _links: {} } },
    })
    const client = createHalClient({ transport, tokens: memoryTokenStore() })

    await client.follow(root, 'login', { body: { email: 'a@b.c', password: 'pw' } })

    expect(calls[0].method).toBe('POST')
    expect(calls[0].headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(calls[0].body ?? '')).toEqual({ email: 'a@b.c', password: 'pw' })
  })

  it('file 은 바이트 그대로 보내고, Content-Type 은 링크의 type 이다 (영상 upload)', async () => {
    const video: Resource = {
      _links: { upload: { href: '/api/videos/v1/content', method: 'PUT', type: 'video/mp4' } },
    }
    const { transport, calls } = fakeTransport({
      'PUT /api/videos/v1/content': { status: 200, body: { status: 'ready', _links: {} } },
    })
    const client = createHalClient({ transport, tokens: memoryTokenStore('abc') })
    const file = new File(['clip'], 'clip.mp4', { type: 'video/mp4' })

    await client.follow(video, 'upload', { file })

    expect(calls[0].method).toBe('PUT')
    expect(calls[0].file).toBe(file)
    expect(calls[0].body).toBeUndefined()
    expect(calls[0].headers['Content-Type']).toBe('video/mp4')
    expect(calls[0].headers.Authorization).toBe('Bearer abc')
  })

  it('토큰이 있으면 Bearer 로 붙인다', async () => {
    const { transport, calls } = fakeTransport({ 'GET /api': { status: 200, body: root } })
    const tokens = memoryTokenStore('abc')
    await createHalClient({ transport, tokens }).root()
    expect(calls[0].headers.Authorization).toBe('Bearer abc')
  })

  it('enterWithToken 은 토큰을 저장하고 그 토큰으로 진입점을 다시 부른다', async () => {
    const { transport, calls } = fakeTransport({ 'GET /api': { status: 200, body: root } })
    const tokens = memoryTokenStore()
    await createHalClient({ transport, tokens }).enterWithToken('  admin-token  ')
    expect(tokens.get()).toBe('admin-token')
    expect(calls[0].headers.Authorization).toBe('Bearer admin-token')
  })

  it('다른 출처를 가리키는 링크에는 토큰을 붙이지 않는다', async () => {
    const away = 'https://elsewhere.example/api/x'
    const { transport, calls } = fakeTransport({ [`GET ${away}`]: { status: 200, body: root } })
    const client = createHalClient({ transport, tokens: memoryTokenStore('secret') })
    await client.request({ href: away })
    expect(calls[0].headers.Authorization).toBeUndefined()
  })

  it('JSON 이 아닌 오류 본문은 그대로 보여 주지 않는다', async () => {
    const { transport } = fakeTransport({ 'GET /api': { status: 502, body: null } })
    const err = await createHalClient({ transport, tokens: memoryTokenStore() }).root().catch((e: unknown) => e)
    expect((err as HalError).messages).toEqual(['서버가 잠시 답하지 않아요 (502)'])
  })

  it('없는 rel 을 따라가면 HalError(0) — 주소를 만들어 내지 않는다', async () => {
    const { transport } = fakeTransport({})
    const client = createHalClient({ transport, tokens: memoryTokenStore() })
    await expect(client.follow(root, 'admin')).rejects.toMatchObject({ status: 0 })
    expect(transport).not.toHaveBeenCalled()
  })

  it('4xx 는 Nest 오류 message 를 배열로 담은 HalError', async () => {
    const { transport } = fakeTransport({
      'POST /api/auth/token': {
        status: 400,
        body: { statusCode: 400, message: ['body: 일기는 한 장에 17줄까지예요'], error: 'Bad Request' },
      },
    })
    const client = createHalClient({ transport, tokens: memoryTokenStore() })
    const err = await client.follow(root, 'login', { body: {} }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(HalError)
    expect((err as HalError).status).toBe(400)
    expect((err as HalError).messages).toEqual(['body: 일기는 한 장에 17줄까지예요'])
  })

  it('401 이면 토큰을 지우고 onUnauthorized 를 부른다', async () => {
    const { transport } = fakeTransport({
      'GET /api': { status: 401, body: { statusCode: 401, message: 'Unauthorized' } },
    })
    const tokens = memoryTokenStore('old')
    const onUnauthorized = vi.fn()
    const client = createHalClient({ transport, tokens, onUnauthorized })

    await expect(client.root()).rejects.toMatchObject({ status: 401, messages: ['Unauthorized'] })
    expect(tokens.get()).toBeNull()
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })
})

describe('hasLink', () => {
  it('링크가 있을 때만 true', () => {
    expect(hasLink(root, 'login')).toBe(true)
    expect(hasLink(root, 'signup')).toBe(false)
  })
})
