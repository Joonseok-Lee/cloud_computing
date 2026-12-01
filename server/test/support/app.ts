import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { KakaoClient, type KakaoProfile } from '../../src/auth/kakao.client.js';
import { Clock } from '../../src/common/clock.js';
import { configureApp } from '../../src/app.setup.js';
import { specErrors } from './spec.js';

/** 테스트가 시간을 움직일 수 있는 시계 */
export class FakeClock extends Clock {
  constructor(private current: Date) {
    super();
  }
  now(): Date {
    return new Date(this.current);
  }
  set(iso: string): void {
    this.current = new Date(iso);
  }
}

/**
 * 카카오 대신: 액세스 토큰 'kakao:<아이디>:<닉네임>' 을 그 사용자로 본다.
 * 아이디가 이메일 모양이면 카카오가 이메일 동의를 받은 것으로 친다. 'other-app:…' 은 다른 앱의 토큰.
 */
export class FakeKakao extends KakaoClient {
  async verify(accessToken: string): Promise<KakaoProfile> {
    const [kind, id, nickname] = accessToken.split(':');
    if (kind !== 'kakao' || !id) this.reject();
    return { id, nickname: nickname || null, email: id.includes('@') ? id : null };
  }
}
/** 테스트에서는 로그인 IP 제한을 작게 */
export const AUTH_IP_LIMIT = 30;
/** 테스트에서는 영상 한도를 작게: 413 을 쉽게 본다 */
export const VIDEO_LIMIT = 1024;
/** 관리자 웹이 붙이는 고정 토큰 (ADMIN_TOKEN, 32자 이상) */
export const ADMIN_TOKEN = 'test-admin-token-that-is-at-least-32-bytes!';

export interface TestApp {
  app: INestApplication;
  clock: FakeClock;
  uploads: string;
  close(): Promise<void>;
}

/** 로컬 Docker 없이: Postgres 대신 메모리 PGlite, 영상은 임시 폴더 */
export async function createTestApp(): Promise<TestApp> {
  const uploads = mkdtempSync(join(tmpdir(), 'diary-uploads-'));
  process.env.DATABASE_URL = 'memory:';
  process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-bytes-long!';
  process.env.UPLOAD_DIR = uploads;
  process.env.KAKAO_APP_ID = '123456';
  process.env.KAKAO_ADMIN_KEY = 'test-kakao-admin-key';
  process.env.AUTH_IP_LIMIT = String(AUTH_IP_LIMIT);
  process.env.VIDEO_MAX_BYTES = String(VIDEO_LIMIT);
  process.env.APP_TIMEZONE = 'Asia/Seoul';
  process.env.ADMIN_TOKEN = ADMIN_TOKEN;

  // 서울 2026-11-28 12:00
  const clock = new FakeClock(new Date('2026-11-28T03:00:00Z'));
  const { AppModule } = await import('../../src/app.module.js');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(KakaoClient)
    .useValue(new FakeKakao())
    .overrideProvider(Clock)
    .useValue(clock)
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  return {
    app,
    clock,
    uploads,
    async close() {
      await app.close();
      rmSync(uploads, { recursive: true, force: true });
    },
  };
}

export interface HalLink {
  href: string;
  method?: string;
  templated?: boolean;
  title?: string;
}
export type Resource = Record<string, any> & {
  _links: Record<string, HalLink>;
  _embedded: Record<string, any>;
};

/** RFC 6570 중 이 API 가 쓰는 두 모양만: {var} 와 {?a,b} */
export function expand(href: string, params: Record<string, string> = {}): string {
  return href
    .replace(/\{\?([^}]+)\}/g, (_, names: string) => {
      const pairs = names
        .split(',')
        .filter((n) => params[n] !== undefined)
        .map((n) => `${n}=${encodeURIComponent(params[n])}`);
      return pairs.length ? `?${pairs.join('&')}` : '';
    })
    .replace(/\{([^}]+)\}/g, (_, name: string) => encodeURIComponent(params[name] ?? ''));
}

interface FollowOptions {
  body?: unknown;
  params?: Record<string, string>;
  status?: number;
  contentType?: string;
  raw?: Buffer;
  headers?: Record<string, string>;
}

/**
 * 진입점에서 시작해 링크만 따라가는 작은 클라이언트.
 * 테스트가 URL 을 직접 만들지 않는다는 걸 이걸로 지킨다.
 */
let clientCount = 0;

/** 관리자 API 는 내부 채널 전용이라 공개 명세(api-spec)에 없다 */
const INTERNAL_ONLY = /^\/api\/admin(\/|$)/;

export class Client {
  token: string | null = null;
  /** 모든 요청에 붙는 헤더 (내부 채널 등). 클라이언트마다 다른 IP 로 보인다 (로그인 IP 제한을 서로 나누지 않게) */
  headers: Record<string, string> = { 'x-forwarded-for': `10.0.${Math.floor(++clientCount / 250)}.${clientCount % 250}` };
  /** 관리자 토큰으로 부른다. 관리자가 받는 응답(role admin 인 me 등)은 공개 명세 밖이라 명세로 검사하지 않는다 */
  private admin = false;

  constructor(private readonly app: INestApplication) {}

  private server() {
    return this.app.getHttpServer();
  }

  private checkSpec(method: string, href: string, status: number, body: unknown): string[] {
    if (this.admin || INTERNAL_ONLY.test(new URL(href, 'http://x').pathname)) return [];
    return specErrors(method, href, status, body);
  }

  /** 관리자는 카카오로 로그인하지 않는다: 관리자 웹처럼 ADMIN_TOKEN 을 들고 있는다 */
  asAdmin(): this {
    this.token = ADMIN_TOKEN;
    this.admin = true;
    return this;
  }

  async root(): Promise<Resource> {
    return this.get('/api');
  }

  async get(href: string, status = 200): Promise<Resource> {
    const req = request(this.server()).get(href);
    if (this.token) req.set('authorization', `Bearer ${this.token}`);
    for (const [k, v] of Object.entries(this.headers)) req.set(k, v);
    const res = await req;
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    expect(this.checkSpec('get', href, res.status, res.body), '명세와 다른 응답').toEqual([]);
    return res.body as Resource;
  }

  async follow(resource: Resource, rel: string, options: FollowOptions = {}): Promise<Resource> {
    const res = await this.followRaw(resource, rel, options);
    return res.body as Resource;
  }

  async followRaw(resource: Resource, rel: string, options: FollowOptions = {}) {
    const link = resource._links[rel];
    expect(link, `링크 '${rel}' 가 없다. 있는 것: ${Object.keys(resource._links).join(', ')}`).toBeDefined();
    const href = link.templated ? expand(link.href, options.params) : link.href;
    const method = (link.method ?? 'GET').toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
    const req = request(this.server())[method](href);
    if (this.token) req.set('authorization', `Bearer ${this.token}`);
    for (const [k, v] of Object.entries({ ...this.headers, ...options.headers })) req.set(k, v);
    if (options.raw) {
      req.set('content-type', options.contentType ?? 'application/octet-stream').send(options.raw);
    } else if (options.body !== undefined) {
      req.send(options.body as object);
    }
    const res = await req;
    const expected = options.status ?? (method === 'post' ? 201 : method === 'delete' ? 204 : 200);
    expect(res.status, `${method.toUpperCase()} ${href} → ${JSON.stringify(res.body)}`).toBe(expected);
    expect(this.checkSpec(method, href, res.status, res.body), '명세와 다른 응답').toEqual([]);
    return res;
  }

  /** 영상처럼 HAL 이 아닌 응답을 바이트로 받는다 */
  async download(href: string, range?: string) {
    const req = request(this.server())
      .get(href)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    if (this.token) req.set('authorization', `Bearer ${this.token}`);
    for (const [k, v] of Object.entries(this.headers)) req.set(k, v);
    if (range) req.set('range', range);
    const res = await req;
    expect(this.checkSpec('get', href, res.status, null).filter((e) => e.startsWith('명세에 없는')), '명세에 없는 응답').toEqual([]);
    return res;
  }

  /** 진입점 → kakao-login 링크로 로그인(처음이면 가입)하고 토큰을 들고 있는다 */
  async kakaoLogin(kakaoId: string, nickname: string): Promise<Resource> {
    this.token = null;
    const body = await this.follow(await this.root(), 'kakao-login', {
      body: { accessToken: `kakao:${kakaoId}:${nickname}` },
      status: 200,
    });
    this.token = body.accessToken as string;
    return body;
  }
}

export function rels(resource: Resource): string[] {
  return Object.keys(resource._links).sort();
}
