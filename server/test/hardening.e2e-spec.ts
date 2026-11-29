import { rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import request from 'supertest';
import { vi } from 'vitest';
import { VideoStorage } from '../src/videos/video-storage.js';
import { AUTH_IP_LIMIT, Client, VIDEO_LIMIT, createTestApp, type Resource, type TestApp } from './support/app.js';

/** 독립 리뷰가 찾은 문제들을 고정하는 테스트 */
describe('하드닝 (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  /** 아리·보미가 교환을 시작하고 아리가 오늘 일기를 쓴 상태 */
  async function exchangeWithDiary(tag: string) {
    const ari = new Client(t.app);
    const bomi = new Client(t.app);
    await ari.kakaoLogin(`ari-${tag}@diary.test`, '아리');
    await bomi.kakaoLogin(`bomi-${tag}@diary.test`, '보미');
    const inv = await ari.follow(await ari.follow(await ari.root(), 'invitations'), 'create');
    await bomi.follow(await bomi.get(new URL(inv._links.share.href).pathname), 'accept', { status: 200 });
    const list = await ari.follow(await ari.root(), 'exchanges');
    const exchange = await ari.follow(list._embedded.exchanges[0], 'self');
    const diary = await ari.follow(exchange, 'write', { body: { body: `${tag} 일기` } });
    return { ari, bomi, diary };
  }

  async function recorded(tag: string) {
    const ctx = await exchangeWithDiary(tag);
    const video = await ctx.ari.follow(ctx.diary, 'record', {
      body: { durationMs: 3000, recordedAt: '2026-11-28T03:00:00Z', contentType: 'video/mp4' },
    });
    return { ...ctx, video };
  }

  describe('2. 영상이 크면 연결을 끊지 않고 413 으로 답한다', () => {
    it('Content-Length 가 한도를 넘으면 읽기 전에 413, 다시 올릴 수 있다', async () => {
      const { ari, video } = await recorded('big');
      const res = await ari.followRaw(video, 'upload', {
        raw: Buffer.alloc(VIDEO_LIMIT + 1),
        contentType: 'video/mp4',
        status: 413,
      });
      expect(res.body.statusCode).toBe(413);
      const again = await ari.follow(video, 'self');
      expect(again.status).toBe('awaiting_upload');
      expect(again._links.upload).toBeDefined();
    });

    it('길이를 밝히지 않은(chunked) 업로드도 한도를 넘으면 413 응답을 받는다', async () => {
      const { ari, video } = await recorded('chunked');
      const server = t.app.getHttpServer();
      await new Promise<void>((resolve) => server.listen(0, resolve));
      const { port } = server.address() as AddressInfo;
      const status = await new Promise<number>((resolve, reject) => {
        const req = httpRequest(
          {
            port,
            method: 'PUT',
            path: video._links.upload.href,
            headers: {
              authorization: `Bearer ${ari.token}`,
              'content-type': 'video/mp4',
              'transfer-encoding': 'chunked',
            },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        for (let i = 0; i < 4; i++) req.write(Buffer.alloc(VIDEO_LIMIT / 2));
        req.end();
      });
      await new Promise<void>((resolve) => server.close(() => resolve()));
      expect(status).toBe(413);
    });
  });

  describe('3. 같은 영상을 동시에 올려도 파일이 섞이지 않는다', () => {
    it('하나는 200, 하나는 409 이고, 받은 영상은 이긴 쪽 바이트 그대로다', async () => {
      const { ari, bomi, video } = await recorded('race');
      const a = Buffer.alloc(600, 'a');
      const b = Buffer.alloc(600, 'b');
      const results = await Promise.all(
        [a, b].map((bytes) =>
          request(t.app.getHttpServer())
            .put(video._links.upload.href)
            .set('authorization', `Bearer ${ari.token}`)
            .set('content-type', 'video/mp4')
            .send(bytes),
        ),
      );
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 409]);
      const winner = results[0].status === 200 ? a : b;
      const ready = (results.find((r) => r.status === 200)!.body as Resource)._links.content.href;
      const content = await bomi.download(ready);
      expect(content.status).toBe(200);
      expect(Buffer.compare(content.body as Buffer, winner)).toBe(0);
    });
  });

  describe('3b. 파일 옮기기(commit)가 실패하면', () => {
    it('영상은 다시 awaiting_upload 로 돌아가 upload 링크가 남는다', async () => {
      const { ari, video } = await recorded('commitfail');
      const storage = t.app.get(VideoStorage);
      const original = storage.save.bind(storage);
      const spy = vi.spyOn(storage, 'save').mockImplementation(async (...args) => {
        const staged = await original(...args);
        return { ...staged, commit: () => Promise.reject(new Error('디스크가 꽉 찼다')) };
      });
      // 서버 내부 오류(500)는 명세의 응답이 아니라 클라이언트를 거치지 않고 부른다
      await request(t.app.getHttpServer())
        .put(video._links.upload.href)
        .set('authorization', `Bearer ${ari.token}`)
        .set('content-type', 'video/mp4')
        .send(Buffer.from('abc'))
        .expect(500);
      spy.mockRestore();
      const after = await ari.follow(video, 'self');
      expect(after.status).toBe('awaiting_upload');
      expect(after._links.upload).toBeDefined();
    });
  });

  describe('5. 영상은 Range 로 받을 수 있다 (iOS 재생)', () => {
    let bomi: Client;
    let content: string;
    const bytes = Buffer.from('0123456789');

    beforeAll(async () => {
      const ctx = await recorded('range');
      bomi = ctx.bomi;
      const ready = await ctx.ari.follow(ctx.video, 'upload', { raw: bytes, contentType: 'video/mp4' });
      content = ready._links.content.href;
    });

    it('Range 없이: 200 과 Accept-Ranges: bytes', async () => {
      const res = await bomi.download(content);
      expect(res.status).toBe(200);
      expect(res.headers['accept-ranges']).toBe('bytes');
      expect((res.body as Buffer).toString()).toBe('0123456789');
    });

    it('bytes=2-5: 206 과 Content-Range', async () => {
      const res = await bomi.download(content, 'bytes=2-5');
      expect(res.status).toBe(206);
      expect(res.headers['content-range']).toBe('bytes 2-5/10');
      expect(res.headers['content-length']).toBe('4');
      expect((res.body as Buffer).toString()).toBe('2345');
    });

    it('bytes=7-: 끝까지', async () => {
      const res = await bomi.download(content, 'bytes=7-');
      expect(res.status).toBe(206);
      expect((res.body as Buffer).toString()).toBe('789');
    });

    it('범위 밖이면 416', async () => {
      const res = await bomi.download(content, 'bytes=50-');
      expect(res.status).toBe(416);
      expect(res.headers['content-range']).toBe('bytes */10');
    });
  });

  describe('6. 사라진 영상 파일', () => {
    it('디스크에 파일이 없으면 500 이 아니라 404', async () => {
      const { ari, bomi, video } = await recorded('gone');
      const ready = await ari.follow(video, 'upload', { raw: Buffer.from('x'), contentType: 'video/mp4' });
      const { readdirSync } = await import('node:fs');
      for (const f of readdirSync(t.uploads)) rmSync(join(t.uploads, f));
      const res = await bomi.download(ready._links.content.href);
      expect(res.status).toBe(404);
    });
  });

  describe('8. 로그인 속도 제한', () => {
    it('한 IP 에서 너무 자주 kakao-login 하면 429 와 Retry-After, 다른 IP 는 괜찮다', async () => {
      const client = new Client(t.app);
      const root = await client.root();
      const attempt = (ip: string, status: number) =>
        client.followRaw(root, 'kakao-login', {
          body: { accessToken: 'other-app:x:y' },
          headers: { 'x-forwarded-for': ip },
          status,
        });
      for (let i = 0; i < AUTH_IP_LIMIT; i++) await attempt('203.0.113.7', 401);
      const res = await attempt('203.0.113.7', 429);
      expect(res.headers['retry-after']).toBeDefined();
      await attempt('198.51.100.20', 401);
    });
  });
});
