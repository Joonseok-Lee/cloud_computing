// 목 어댑터 — 서버 없이 개발·테스트할 때 쓴다 (npm run dev, npm test).
// 응답은 실제 서버를 링크로 따라가며 캡처한 예시 JSON 을 그대로 쓰고,
// 보내기·켜고 끄기처럼 상태가 바뀌는 곳만 그 예시를 바탕으로 고쳐서 돌려준다.
// 이 파일은 '서버 역할' 이라 주소를 안다. 화면 코드는 여전히 링크만 따라간다.
import type { HalRequest, HalResponse, Resource, Transport } from '../hal/client'
import { VIDEO_MAX_MS, VIDEO_TYPES } from '../video/duration'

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
const sentVideoExample = example('admin.send-video')
const sentTodayExample = example('admin.user.sent-today')
const exchangeTemplate = example('exchange.write-available')
const idOf = (href: string | undefined) => href?.split('/').pop() ?? ''

const TODAY = sentDiaryExample.date as string
const TEMPLATE_EXCHANGE_ID = exchangeTemplate.id as string
const TEMPLATE_DATE = (exchangeTemplate.today as { date: string }).date
// admin.user.sent-today.json · admin.send-diary.json · admin.send-video.json 이 가리키는 교환 (운영자 ↔ 그 사용자)
const SENT_EXCHANGE_ID = idOf(sentTodayExample._links.exchange?.href)
const SENT_USER_ID = sentTodayExample.id as string
const SENT_VIDEO_ID = sentVideoExample.id as string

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
  const videos = new Map<string, Resource>() // userId → 관리자가 오늘 보낸 영상 (일기와 따로)
  const enabled = new Map<string, boolean>()
  for (const n of notificationTemplates()) {
    enabled.set(n.type as string, n.enabled as boolean)
  }

  const exchangeIdOf = (userId: string) =>
    userId === SENT_USER_ID ? SENT_EXCHANGE_ID : `mock-exchange-${userId}`
  // 일기든 영상이든 보내면 교환이 생긴다 (영상을 지워도 교환은 남는다)
  const exchanged = new Set<string>()
  const hasExchange = (userId: string) => exchanged.has(userId)

  /**
   * 서버처럼: 오늘 일기를 안 보냈으면 send-diary, 오늘 영상을 안 보냈으면 send-video,
   * 영상 자리만 만들고 못 올렸으면 today-video 로 그 자리를 준다.
   */
  function userResource(base: Resource): Resource {
    const user = structuredClone(base)
    const id = user.id as string
    if (hasExchange(id)) {
      const { self, 'send-diary': sendDiary, 'send-video': sendVideo } = user._links
      const video = videos.get(id)
      const unfinished = video?.status === 'awaiting_upload' ? video : undefined
      user._links = {
        self,
        exchange: {
          title: sentTodayExample._links.exchange?.title,
          href: `/api/exchanges/${exchangeIdOf(id)}`,
        },
        ...(sent.has(id) ? {} : { 'send-diary': sendDiary }),
        ...(video ? {} : { 'send-video': sendVideo }),
        ...(unfinished
          ? { 'today-video': { href: unfinished._links.self!.href, title: '오늘 보내다 만 영상 (upload 로 이어 올리기)' } }
          : {}),
      }
      if (unfinished) user._embedded = { 'today-video': unfinished }
    }
    return user
  }

  function findUser(id: string) {
    return exampleUsers.find((u) => u.id === id)
  }

  function exchangeFor(userId: string): Resource {
    const user = findUser(userId)!
    const diary = sent.get(userId)
    const exchange = rewrite(example('exchange.write-available'), [
      [TEMPLATE_EXCHANGE_ID, exchangeIdOf(userId)],
      [TEMPLATE_DATE, TODAY],
    ])
    return {
      ...exchange,
      partner: { id: user.id, name: user.name },
      lastDiaryAt: diary?.createdAt ?? null,
      today: { date: TODAY, mineSent: !!diary, partnerSent: false },
      _links: { ...exchange._links, self: { ...exchange._links.self!, title: `${user.name}님과의 일기 교환` } },
    }
  }

  /** 그 날: 보낸 일기는 my-diary, 보낸 영상은 my-video (서로 따로) */
  function dayFor(userId: string): Resource {
    const user = findUser(userId)!
    const diary = sent.get(userId)
    const video = videos.get(userId)
    const day = rewrite(example('day.partner-not-sent'), [
      [TEMPLATE_EXCHANGE_ID, exchangeIdOf(userId)],
      [TEMPLATE_DATE, TODAY],
    ])
    const links = Object.fromEntries(
      Object.entries(day._links).filter(([rel]) => rel !== 'my-diary' && rel !== 'my-video'),
    )
    return {
      ...day,
      partner: { id: user.id, name: user.name },
      mineSent: !!diary,
      _links: {
        ...links,
        ...(diary ? { 'my-diary': { href: diary._links.self!.href, title: '내 일기' } } : {}),
        ...(video ? { 'my-video': { href: video._links.self!.href, title: '내 영상' } } : {}),
      },
      _embedded: {
        ...(diary ? { 'my-diary': diary } : {}),
        ...(video ? { 'my-video': video } : {}),
      },
    }
  }

  /** 오늘 영상 자리 (send-video). 바이트는 upload 링크로 따로 받는다 */
  function recordVideo(userId: string, body: Record<string, unknown>): HalResponse {
    if (videos.has(userId)) return fail(409, '그 날 내 영상은 이미 있어요', 'Conflict')
    const { durationMs, recordedAt, contentType } = body
    if (typeof durationMs !== 'number' || !Number.isInteger(durationMs) || durationMs <= 0 || durationMs > VIDEO_MAX_MS) {
      return fail(400, ['durationMs: 영상은 5초까지예요'], 'Bad Request')
    }
    if (typeof contentType !== 'string' || !VIDEO_TYPES.includes(contentType)) {
      return fail(400, ['contentType: mp4 · mov · webm 영상만 받아요'], 'Bad Request')
    }
    const video = rewrite(sentVideoExample, [
      [SENT_EXCHANGE_ID, exchangeIdOf(userId)],
      [SENT_VIDEO_ID, `mock-video-${userId}`],
    ])
    video.durationMs = durationMs
    video.recordedAt = typeof recordedAt === 'string' ? recordedAt : video.recordedAt
    video.contentType = contentType
    video._links.upload = { ...video._links.upload!, type: contentType }
    videos.set(userId, video)
    exchanged.add(userId)
    return ok(video, 201)
  }

  function videoEntry(videoId: string) {
    return [...videos.entries()].find(([, v]) => v.id === videoId)
  }

  /** 영상 바이트 (upload). Content-Type 은 send-video 때 밝힌 형식과 같아야 한다 */
  function uploadVideo(videoId: string, req: HalRequest): HalResponse {
    const entry = videoEntry(videoId)
    if (!entry) return fail(404, '영상을 찾을 수 없어요', 'Not Found')
    const [userId, video] = entry
    if (video.status !== 'awaiting_upload') return fail(409, '이미 올렸거나 올리는 중인 영상이에요', 'Conflict')
    const type = String(video.contentType)
    if (req.headers['Content-Type'] !== type) {
      return fail(415, `Content-Type 은 ${type} 이어야 해요`, 'Unsupported Media Type')
    }
    const self = video._links.self!
    const ready: Resource = {
      ...video,
      status: 'ready',
      size: req.file?.size ?? 0,
      _links: {
        self,
        day: video._links.day,
        content: { href: `${self.href}/content`, title: '영상 재생', type },
        remove: video._links.remove,
      },
    }
    videos.set(userId, ready)
    return ok(ready)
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
    const body = req.body ? (JSON.parse(req.body) as Record<string, unknown>) : {}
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

    const userMatch = path.match(/^\/api\/admin\/users\/([^/]+)(\/diaries|\/videos)?$/)
    if (userMatch) {
      const base = findUser(userMatch[1])
      if (!base) return fail(404, '없는 사용자예요', 'Not Found')
      if (req.method === 'GET' && !userMatch[2]) return ok(userResource(base))
      if (req.method === 'POST' && userMatch[2] === '/videos') {
        if (base.id === who.id) return fail(400, '자기 자신에게는 보낼 수 없어요', 'Bad Request')
        return recordVideo(base.id as string, body)
      }
      if (req.method === 'POST' && userMatch[2] === '/diaries') {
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
        exchanged.add(base.id as string)
        return ok(diary, 201)
      }
    }

    const contentMatch = path.match(/^\/api\/videos\/([^/]+)\/content$/)
    if (req.method === 'PUT' && contentMatch) return uploadVideo(contentMatch[1], req)

    const videoMatch = path.match(/^\/api\/videos\/([^/]+)$/)
    if (videoMatch) {
      const entry = videoEntry(videoMatch[1])
      if (!entry) return fail(404, '영상을 찾을 수 없어요', 'Not Found')
      if (req.method === 'GET') return ok(entry[1])
      if (req.method === 'DELETE') {
        videos.delete(entry[0])
        return ok(null, 204)
      }
    }

    const exchangeMatch = path.match(/^\/api\/exchanges\/([^/]+)(\/days\/([^/]+))?$/)
    if (req.method === 'GET' && exchangeMatch) {
      const userId = exampleUsers
        .map((u) => u.id as string)
        .find((id) => hasExchange(id) && exchangeIdOf(id) === exchangeMatch[1])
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
