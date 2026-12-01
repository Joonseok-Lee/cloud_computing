// 목 어댑터 — 서버 없이 개발·테스트할 때 쓴다 (npm run dev, npm test).
// 응답은 실제 서버를 링크로 따라가며 캡처한 예시 JSON 을 그대로 쓰고,
// 보내기·켜고 끄기처럼 상태가 바뀌는 곳만 그 예시를 바탕으로 고쳐서 돌려준다.
// 이 파일은 '서버 역할' 이라 주소를 안다. 화면 코드는 여전히 링크만 따라간다.
import type { HalRequest, HalResponse, Resource, Transport } from '../hal/client'

// 사용자 API 예시는 공개 명세(server/api-spec/examples), 관리자 API 예시는 공개 명세에 없어 여기(./examples) 둔다.
const files = {
  ...import.meta.glob<Resource>('../../../server/api-spec/examples/*.json', { eager: true, import: 'default' }),
  ...import.meta.glob<Resource>('./examples/*.json', { eager: true, import: 'default' }),
}

function example(name: string): Resource {
  const entry = Object.entries(files).find(([path]) => path.endsWith(`/${name}.json`))
  if (!entry) throw new Error(`예시 ${name}.json 이 없어요`)
  return structuredClone(entry[1])
}

interface UserSummary {
  id: string
  email: string | null
  name: string
  role: 'user' | 'admin'
}

const usersExample = example('admin.users')
const exampleUsers = (usersExample._embedded?.users ?? []) as Resource[]
const adminUser = exampleUsers.find((u) => u.role === 'admin') as unknown as UserSummary
const plainUser = exampleUsers.find((u) => u.role === 'user') as unknown as UserSummary

/** 목의 관리자 토큰 — 서버의 ADMIN_TOKEN 자리 (32자 이상, 만료 없음). */
export const MOCK_ADMIN_TOKEN = 'mock-admin-token-0123456789abcdef0123'
/** 카카오로 로그인한 일반 사용자의 JWT 자리. 관리자 웹에는 들어가지 못한다. */
export const MOCK_USER_TOKEN = 'mock-user-jwt'

const sentDiaryExample = example('admin.send-diary')
const videoTemplate = example('video.awaiting-upload')
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm']
const MAX_VIDEO_BYTES = 30 * 1024 * 1024
const sentTodayExample = example('admin.user.sent-today')
const exchangeTemplate = example('exchange.write-available')
const idOf = (href: string | undefined) => href?.split('/').pop() ?? ''

const TODAY = sentDiaryExample.date as string
const TEMPLATE_EXCHANGE_ID = exchangeTemplate.id as string
const TEMPLATE_DATE = (exchangeTemplate.today as { date: string }).date
// admin.user.sent-today.json · admin.send-diary.json 이 가리키는 교환 (운영자 ↔ 그 사용자)
const SENT_EXCHANGE_ID = idOf(sentTodayExample._links.exchange?.href)
const SENT_USER_ID = sentTodayExample.id as string

function rewrite<T>(value: T, pairs: [string, string][]): T {
  let text = JSON.stringify(value)
  for (const [from, to] of pairs) text = text.split(from).join(to)
  return JSON.parse(text) as T
}

function ok(body: unknown, status = 200): HalResponse {
  return { status, body }
}

function fail(status: number, message: string | string[], error: string): HalResponse {
  return { status, body: { statusCode: status, message, error } }
}

function notificationTemplates(): Resource[] {
  return (example('admin.notifications')._embedded?.notifications ?? []) as Resource[]
}

export function createMockTransport(): Transport {
  const tokens = new Map<string, UserSummary>([
    [MOCK_ADMIN_TOKEN, adminUser],
    [MOCK_USER_TOKEN, plainUser],
  ])
  const sent = new Map<string, Resource>() // userId → 관리자가 오늘 보낸 일기
  const videos = new Map<string, Resource>() // userId → 관리자가 그 날 붙인 영상
  const enabled = new Map<string, boolean>()
  for (const n of notificationTemplates()) {
    enabled.set(n.type as string, n.enabled as boolean)
  }

  const exchangeIdOf = (userId: string) =>
    userId === SENT_USER_ID ? SENT_EXCHANGE_ID : `mock-exchange-${userId}`

  function userResource(base: Resource): Resource {
    const user = structuredClone(base)
    if (sent.has(user.id as string)) {
            user._links = {
        self: user._links.self,
        exchange: {
          title: sentTodayExample._links.exchange?.title,
          href: `/api/exchanges/${exchangeIdOf(user.id as string)}`,
        },
      }
    }
    return user
  }

  function findUser(id: string) {
    return exampleUsers.find((u) => u.id === id)
  }

  function exchangeFor(userId: string): Resource {
    const user = findUser(userId)!
    const diary = sent.get(userId)!
    const exchange = rewrite(example('exchange.write-available'), [
      [TEMPLATE_EXCHANGE_ID, exchangeIdOf(userId)],
      [TEMPLATE_DATE, TODAY],
    ])
    return {
      ...exchange,
      partner: { id: user.id, name: user.name },
      lastDiaryAt: diary.createdAt,
      today: { date: TODAY, mineSent: true, partnerSent: false },
      _links: { ...exchange._links, self: { ...exchange._links.self!, title: `${user.name}님과의 일기 교환` } },
    }
  }

  function dayFor(userId: string): Resource {
    const user = findUser(userId)!
    const diary = sent.get(userId)!
    const day = rewrite(example('day.partner-not-sent'), [
      [TEMPLATE_EXCHANGE_ID, exchangeIdOf(userId)],
      [TEMPLATE_DATE, TODAY],
    ])
    // 예시의 my-video 는 버리고, 이 목에서 붙인 영상만 넣는다
    const links = { ...day._links }
    delete links['my-video']
    const video = videos.get(userId)
    const dayHref = links.self!.href
    return {
      ...day,
      partner: { id: user.id, name: user.name },
      _links: {
        ...links,
        'my-diary': { href: diary._links.self!.href, title: '내 일기' },
        ...(video
          ? { 'my-video': { href: video._links.self!.href, title: '내 영상' } }
          : { record: { href: `${dayHref}/video`, method: 'POST', title: '5초 영상 붙이기' } }),
      },
      _embedded: video ? { 'my-diary': diary, 'my-video': video } : { 'my-diary': diary },
    }
  }

  function videoFor(userId: string, meta: { durationMs: number; recordedAt: string; contentType: string }): Resource {
    const id = `mock-video-${userId}`
    const day = dayFor(userId)
    const video = structuredClone(videoTemplate)
    const self = { ...video._links.self!, href: `/api/videos/${id}` }
    return {
      ...video,
      id,
      date: TODAY,
      status: 'awaiting_upload',
      size: null,
      ...meta,
      _links: {
        self,
        day: { ...video._links.day!, href: day._links.self!.href },
        diary: { ...video._links.diary!, href: sent.get(userId)!._links.self!.href },
        upload: { ...video._links.upload!, href: `${self.href}/content`, type: meta.contentType },
        remove: { ...video._links.remove!, href: self.href },
      },
    }
  }

  function notificationResource(base: Resource): Resource {
    const type = base.type as string
    const on = enabled.get(type) ?? true
    const self = base._links.self!
    return {
      ...base,
      enabled: on,
      _links: on
        ? { self, disable: { href: `${self.href}/disable`, method: 'POST', title: '이 알림 보내지 않기' } }
        : { self, enable: { href: `${self.href}/enable`, method: 'POST', title: '이 알림 보내기' } },
    }
  }

  function notificationList(): Resource {
    const list = example('admin.notifications')
    const items = notificationTemplates().map(notificationResource)
    return { ...list, _embedded: { notifications: items } }
  }

  function me(user: UserSummary): Resource {
    const base = example('me')
    const self = { ...base, id: user.id, email: user.email, name: user.name, role: user.role }
    if (user.role === 'admin') {
      self._links = { ...base._links, admin: { href: '/api/admin', title: '관리자' } }
    }
    return self
  }

  return async function mockTransport(req: HalRequest): Promise<HalResponse> {
    const url = new URL(req.href, 'http://mock.local')
    const path = url.pathname
    const body = typeof req.body === 'string' ? (JSON.parse(req.body) as Record<string, unknown>) : {}
    const token = req.headers.Authorization?.replace(/^Bearer /, '')
    const who = token ? tokens.get(token) : undefined

    // 모르는 토큰은 어디서든 401 (서버의 Bearer 가드와 같다)
    if (token && !who) return fail(401, 'Unauthorized', 'Unauthorized')
    if (req.method === 'GET' && path === '/api') {
      return ok(example(who ? 'root.signed-in' : 'root.anonymous'))
    }
    if (!who) return fail(401, 'Unauthorized', 'Unauthorized')
    if (req.method === 'GET' && path === '/api/me') return ok(me(who))

    if (path.startsWith('/api/admin') && who.role !== 'admin') {
      return fail(403, '관리자만 볼 수 있어요', 'Forbidden')
    }
    if (req.method === 'GET' && path === '/api/admin') return ok(example('admin'))
    if (req.method === 'GET' && path === '/api/admin/users') {
      return ok({ ...usersExample, _embedded: { users: exampleUsers.map(userResource) } })
    }

    const userMatch = path.match(/^\/api\/admin\/users\/([^/]+)(\/diaries)?$/)
    if (userMatch) {
      const base = findUser(userMatch[1])
      if (!base) return fail(404, '없는 사용자예요', 'Not Found')
      if (req.method === 'GET' && !userMatch[2]) return ok(userResource(base))
      if (req.method === 'POST' && userMatch[2]) {
        if (base.id === who.id) return fail(404, '없는 사용자예요', 'Not Found')
        if (sent.has(base.id as string)) return fail(409, '오늘은 이미 보냈어요', 'Conflict')
        const text = typeof body.body === 'string' ? body.body : ''
        const lines = text.split('\n').length
        if (!text.trim()) return fail(400, ['body: 일기를 적어 주세요'], 'Bad Request')
        if (lines > 17) return ok(example('error.400'), 400)
        const diary = rewrite(example('admin.send-diary'), [
          [SENT_EXCHANGE_ID, exchangeIdOf(base.id as string)],
        ])
        diary.body = text
        diary.lines = lines
        sent.set(base.id as string, diary)
        return ok(diary, 201)
      }
    }

    // 그 날 내 영상 자리 만들기 (day 의 record)
    const recordMatch = path.match(/^\/api\/exchanges\/([^/]+)\/days\/([^/]+)\/video$/)
    if (req.method === 'POST' && recordMatch) {
      const userId = [...sent.keys()].find((id) => exchangeIdOf(id) === recordMatch[1])
      if (!userId) return fail(404, '없는 교환이에요', 'Not Found')
      if (recordMatch[2] !== TODAY) return fail(403, '오늘만 영상을 붙일 수 있어요', 'Forbidden')
      if (videos.has(userId)) return fail(409, '오늘 영상은 이미 있어요', 'Conflict')
      const durationMs = Number(body.durationMs)
      const contentType = String(body.contentType ?? '')
      const errors: string[] = []
      if (!(durationMs > 0 && durationMs <= 5000)) errors.push('durationMs: 영상은 5초(5000ms)까지예요')
      if (!VIDEO_TYPES.includes(contentType)) errors.push('contentType: mp4 · mov · webm 만 올릴 수 있어요')
      if (typeof body.recordedAt !== 'string') errors.push('recordedAt: 찍은 시각이 필요해요')
      if (errors.length) return fail(400, errors, 'Bad Request')
      const video = videoFor(userId, { durationMs, recordedAt: body.recordedAt as string, contentType })
      videos.set(userId, video)
      return ok(video, 201)
    }

    const videoMatch = path.match(/^\/api\/videos\/([^/]+)(\/content)?$/)
    if (videoMatch) {
      const userId = [...videos.keys()].find((id) => videos.get(id)!.id === videoMatch[1])
      if (!userId) return fail(404, '없는 영상이에요', 'Not Found')
      const video = videos.get(userId)!
      if (req.method === 'GET' && !videoMatch[2]) return ok(video)
      if (req.method === 'PUT' && videoMatch[2]) {
        const upload = video._links.upload
        if (!upload) return fail(409, '이미 올린 영상이에요', 'Conflict')
        if (req.headers['Content-Type'] !== upload.type) {
          return fail(415, `Content-Type 은 ${upload.type} 이어야 해요`, 'Unsupported Media Type')
        }
        const bytes = req.body instanceof Blob ? req.body.size : 0
        if (bytes > MAX_VIDEO_BYTES) return fail(413, '영상은 30MB 까지예요', 'Payload Too Large')
        const links = { ...video._links }
        delete links.upload
        const ready: Resource = {
          ...video,
          status: 'ready',
          size: bytes,
          _links: { ...links, content: { href: upload.href, title: '영상 재생', type: upload.type } },
        }
        videos.set(userId, ready)
        return ok(ready)
      }
    }

    const exchangeMatch = path.match(/^\/api\/exchanges\/([^/]+)(\/days\/([^/]+))?$/)
    if (req.method === 'GET' && exchangeMatch) {
      const userId = [...sent.keys()].find((id) => exchangeIdOf(id) === exchangeMatch[1])
      if (!userId) return fail(404, '없는 교환이에요', 'Not Found')
      if (!exchangeMatch[2]) return ok(exchangeFor(userId))
      if (exchangeMatch[3] === TODAY) return ok(dayFor(userId))
      return fail(404, '이날은 일기가 없어요', 'Not Found')
    }

    if (req.method === 'GET' && path === '/api/admin/notifications') return ok(notificationList())
    const notiMatch = path.match(/^\/api\/admin\/notifications\/([^/]+)(\/(enable|disable))?$/)
    if (notiMatch) {
      const base = notificationTemplates().find(
        (n) => n.type === notiMatch[1],
      )
      if (!base) return fail(400, ['type: 없는 알림 종류예요'], 'Bad Request')
      if (req.method === 'POST' && notiMatch[3]) enabled.set(notiMatch[1], notiMatch[3] === 'enable')
      return ok(notificationResource(base))
    }

    return fail(404, `목에 없는 자원: ${req.method} ${req.href}`, 'Not Found')
  }
}
