// HAL 클라이언트 — 관리자 웹이 API 를 부르는 유일한 곳.
// 규칙(server/api-spec/README.md): 진입점 GET /api 에서 시작해 받은 _links 만 따라간다. 주소는 만들지 않는다.

export interface Link {
  href: string
  method?: string
  title?: string
  templated?: boolean
  type?: string
}

export interface Resource {
  _links: Record<string, Link | undefined>
  _embedded?: Record<string, Resource | Resource[] | undefined>
  [key: string]: unknown
}

export interface HalRequest {
  method: string
  href: string
  headers: Record<string, string>
  body?: string
}

export interface HalResponse {
  status: number
  body: unknown
}

/** 요청 하나를 보내고 상태와 JSON 본문을 돌려준다. 실제 서버(fetch)와 목(examples/*.json)이 같은 모양이다. */
export type Transport = (req: HalRequest) => Promise<HalResponse>

export interface TokenStore {
  get(): string | null
  set(token: string | null): void
}

export class HalError extends Error {
  readonly status: number
  readonly messages: string[]

  constructor(status: number, messages: string[]) {
    super(messages.join('\n') || `HTTP ${status}`)
    this.name = 'HalError'
    this.status = status
    this.messages = messages
  }
}

export const ENTRY = '/api'

export function link(resource: Resource, rel: string): Link | undefined {
  return resource._links[rel]
}

export function hasLink(resource: Resource, rel: string): boolean {
  return link(resource, rel) !== undefined
}

/** `_embedded.<name>` 배열. 비었거나 `_embedded` 가 없으면 빈 배열. */
export function embedded<T extends Resource = Resource>(resource: Resource, name: string): T[] {
  const value = resource._embedded?.[name]
  if (!value) return []
  return (Array.isArray(value) ? value : [value]) as T[]
}

/** `_embedded.<name>` 하나 (일기의 mine·partner 처럼). */
export function embeddedOne<T extends Resource = Resource>(resource: Resource, name: string): T | undefined {
  return embedded<T>(resource, name)[0]
}

/** RFC 6570 중 이 API 가 쓰는 두 모양: `{name}` (경로), `{?name}` (쿼리, 비우면 빠짐). */
export function expand(href: string, params: Record<string, string | number | undefined> = {}): string {
  return href.replace(/\{(\?)?([^}]+)\}/g, (_, query: string | undefined, names: string) => {
    const present = names
      .split(',')
      .filter((name) => params[name] !== undefined && params[name] !== '')
    if (query) {
      return present.length
        ? '?' + present.map((n) => `${n}=${encodeURIComponent(String(params[n]))}`).join('&')
        : ''
    }
    return present.map((n) => encodeURIComponent(String(params[n]))).join(',')
  })
}

function messagesOf(body: unknown, status: number): string[] {
  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message: unknown }).message
    if (Array.isArray(message)) return message.map(String)
    if (typeof message === 'string') return [message]
  }
  return [`HTTP ${status}`]
}

export interface FollowOptions {
  body?: unknown
  params?: Record<string, string | number | undefined>
}

export interface HalClientOptions {
  transport: Transport
  tokens: TokenStore
  onUnauthorized?: () => void
}

export function createHalClient({ transport, tokens, onUnauthorized }: HalClientOptions) {
  async function request<T extends Resource>(target: Link, options: FollowOptions = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/hal+json' }
    const token = tokens.get()
    if (token) headers.Authorization = `Bearer ${token}`
    let body: string | undefined
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(options.body)
    }
    const href = target.templated ? expand(target.href, options.params) : target.href
    const res = await transport({ method: target.method ?? 'GET', href, headers, body })

    if (res.status === 401) {
      tokens.set(null)
      onUnauthorized?.()
    }
    if (res.status >= 400) throw new HalError(res.status, messagesOf(res.body, res.status))
    return res.body as T
  }

  function follow<T extends Resource = Resource>(
    resource: Resource,
    rel: string,
    options?: FollowOptions,
  ): Promise<T> {
    const target = link(resource, rel)
    if (!target) return Promise.reject(new HalError(0, [`링크 '${rel}' 가 없어요`]))
    return request<T>(target, options)
  }

  function root<T extends Resource = Resource>(): Promise<T> {
    return request<T>({ href: ENTRY })
  }

  /** 진입점의 login 링크로 로그인하고 토큰을 저장한다. 돌려주는 것은 로그인 후 진입점. */
  async function signIn(email: string, password: string): Promise<Resource> {
    const anonymous = await root()
    const token = await follow<Resource & { accessToken: string }>(anonymous, 'login', {
      body: { email, password },
    })
    tokens.set(token.accessToken)
    return root()
  }

  function signOut() {
    tokens.set(null)
  }

  return { root, follow, request, signIn, signOut, isSignedIn: () => tokens.get() !== null }
}

export type HalClient = ReturnType<typeof createHalClient>

export function memoryTokenStore(initial: string | null = null): TokenStore {
  let token = initial
  return {
    get: () => token,
    set: (next) => {
      token = next
    },
  }
}

/** 브라우저 저장소. 막혀 있으면(사파리 개인 창 등) 메모리로만 둔다. */
export function localTokenStore(key = 'diary.admin.token'): TokenStore {
  const fallback = memoryTokenStore()
  return {
    get() {
      try {
        return localStorage.getItem(key)
      } catch {
        return fallback.get()
      }
    },
    set(token) {
      try {
        if (token === null) localStorage.removeItem(key)
        else localStorage.setItem(key, token)
      } catch {
        fallback.set(token)
      }
    },
  }
}

/** 실제 서버. 개발 중에는 vite 가 /api 를 localhost:3000 으로 넘기고, 배포에서는 Caddy 가 넘긴다. */
export const fetchTransport: Transport = async ({ method, href, headers, body }) => {
  const res = await fetch(href, { method, headers, body })
  const text = await res.text()
  let parsed: unknown = null
  if (text) {
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = { message: text }
    }
  }
  return { status: res.status, body: parsed }
}
