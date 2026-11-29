/**
 * HAL 클라이언트 — 링크 따라가기, 인증 토큰, 오류를 이 한 곳에서 다룬다.
 * 앱이 아는 주소는 origin 하나다 (src/config.ts). 나머지는 모두 응답의 _links 에서 온다.
 */
import { expand, link, type Linked, type Resource } from './hal';
import type { TokenStore } from './tokenStore';

export type Request = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
};

export type Response = { status: number; body: unknown };

/** 실제 fetch 또는 examples/*.json 목 어댑터. */
export type Transport = (req: Request) => Promise<Response>;

export class ApiError extends Error {
  status: number;
  messages: string[];
  constructor(status: number, messages: string[]) {
    super(messages.join('\n') || `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.messages = messages;
  }
}

export class MissingLinkError extends Error {
  constructor(rel: string) {
    super(`링크 '${rel}' 가 없어요`);
    this.name = 'MissingLinkError';
  }
}

type FollowOptions = {
  params?: Record<string, string | undefined>;
  body?: unknown;
};

export type Client = ReturnType<typeof createClient>;

export const ENTRY_PATH = '/api';

export function createClient(opts: {
  origin: string;
  transport: Transport;
  tokens: TokenStore;
  onUnauthorized?: () => void;
}) {
  const { origin, transport, tokens, onUnauthorized } = opts;

  const resolve = (href: string) =>
    /^https?:\/\//i.test(href) ? href : `${origin.replace(/\/$/, '')}${href}`;

  const base = origin.replace(/\/$/, '').toLowerCase();
  /** 토큰은 우리 서버(origin)로 가는 요청에만 붙인다 — 남의 주소로 열린 링크에 새지 않게 */
  const ours = (url: string) => {
    const u = url.toLowerCase();
    return u === base || u.startsWith(`${base}/`) || u.startsWith(`${base}?`);
  };

  async function authHeaders(url?: string): Promise<Record<string, string>> {
    if (url !== undefined && !ours(url)) {
      return {};
    }
    const t = await tokens.get();
    return t ? { Authorization: `Bearer ${t}` } : {};
  }

  async function send<T>(
    method: string,
    href: string,
    body?: unknown,
    contentType?: string,
  ): Promise<T> {
    const url = resolve(href);
    const headers: Record<string, string> = {
      Accept: 'application/hal+json, application/json',
      ...(await authHeaders(url)),
    };
    let payload: unknown;
    if (body !== undefined) {
      if (contentType) {
        headers['Content-Type'] = contentType;
        payload = body;
      } else {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
      }
    }
    const res = await transport({ method, url, headers, body: payload });
    if (res.status === 401) {
      await tokens.clear();
      onUnauthorized?.();
    }
    if (res.status >= 400) {
      throw new ApiError(res.status, toMessages(res.body, res.status));
    }
    return (res.status === 204 ? null : res.body) as T;
  }

  function linkOrThrow(r: Linked, rel: string) {
    const l = link(r, rel);
    if (!l) {
      throw new MissingLinkError(rel);
    }
    return l;
  }

  return {
    resolve,
    authHeaders,

    root: <T extends object = Record<string, unknown>>() => send<Resource<T>>('GET', ENTRY_PATH),

    get: <T extends object = Record<string, unknown>>(href: string) =>
      send<Resource<T>>('GET', href),

    /** rel 을 따라간다. 링크에 method 가 있으면 그 메서드로, 없으면 GET. */
    follow<T extends object = Record<string, unknown>>(
      r: Linked,
      rel: string,
      o: FollowOptions = {},
    ): Promise<Resource<T>> {
      try {
        const l = linkOrThrow(r, rel);
        const href = l.templated ? expand(l.href, o.params) : l.href;
        return send<Resource<T>>((l.method ?? 'GET').toUpperCase(), href, o.body);
      } catch (e) {
        return Promise.reject(e);
      }
    },

    /** 로그인 링크(kakao-login)를 따라가 토큰을 저장하고, 로그인한 진입점을 돌려준다. */
    async signIn(r: Linked, rel: string, body: Record<string, string>) {
      const l = linkOrThrow(r, rel);
      const t = await send<Resource<{ accessToken: string }>>(l.method ?? 'POST', l.href, body);
      await tokens.set(t.accessToken);
      const rootLink = link(t, 'root');
      return send<Resource<{ signedIn: boolean }>>('GET', rootLink?.href ?? ENTRY_PATH);
    },

    signOut: () => tokens.clear(),

    /** 영상 바이트를 링크의 type 으로 그대로 올린다 (multipart 아님). */
    upload(r: Linked, rel: string, bytes: unknown) {
      try {
        const l = linkOrThrow(r, rel);
        return send<Resource>(l.method ?? 'PUT', l.href, bytes, l.type ?? 'application/octet-stream');
      } catch (e) {
        return Promise.reject(e);
      }
    },

    /** <Video source> 에 넘길 주소와 Bearer 헤더. */
    async media(r: Linked, rel = 'content') {
      const l = linkOrThrow(r, rel);
      const uri = resolve(l.href);
      return { uri, headers: await authHeaders(uri) };
    },
  };
}

function toMessages(body: unknown, status: number): string[] {
  const m = (body as { message?: unknown } | null)?.message;
  if (Array.isArray(m)) {
    return m.map(String);
  }
  if (typeof m === 'string') {
    return [m];
  }
  return [`HTTP ${status}`];
}

/** 실제 서버로 보내는 Transport. */
export const fetchTransport: Transport = async req => {
  const res = await fetch(req.url, {
    method: req.method,
    headers: req.headers,
    body: req.body as never,
  });
  const text = res.status === 204 ? '' : await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { message: text };
    }
  }
  return { status: res.status, body };
};
