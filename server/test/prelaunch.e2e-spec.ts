import request from 'supertest';
import { vi } from 'vitest';
import { InvitationsService } from '../src/invitations/invitations.service.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { VideoStorage } from '../src/videos/video-storage.js';
import { Client, createTestApp, rels, type Resource, type TestApp } from './support/app.js';

/** 출시 전 리뷰에서 나온 것들을 고정한다 */
describe('출시 전 (e2e)', () => {
  let t: TestApp;
  let n = 0;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  /** 두 사람이 교환을 시작하고, 아리가 오늘 일기를 쓴 상태 */
  async function pair() {
    const tag = `p${++n}`;
    const ari = new Client(t.app);
    const bomi = new Client(t.app);
    await ari.kakaoLogin(`${tag}-ari`, '아리');
    await bomi.kakaoLogin(`${tag}-bomi`, '보미');
    const inv = await ari.follow(await ari.follow(await ari.root(), 'invitations'), 'create');
    await bomi.follow(await bomi.get(new URL(inv._links.share.href).pathname), 'accept', { status: 200 });
    const exchange = await ari.follow((await ari.follow(await ari.root(), 'exchanges'))._embedded.exchanges[0], 'self');
    const diary = await ari.follow(exchange, 'write', { body: { body: `${tag} 일기` } });
    return { ari, bomi, exchange, diary };
  }

  describe('업로드는 바이트를 받기 전에 자리를 잡는다', () => {
    it('같은 영상에 동시에 올려도 디스크에 쓰는 것은 하나뿐이고, 나머지는 바로 409', async () => {
      const { ari, diary } = await pair();
      const video = await ari.follow(diary, 'record', {
        body: { durationMs: 3000, recordedAt: '2026-11-28T03:00:00Z', contentType: 'video/mp4' },
      });
      const storage = t.app.get(VideoStorage);
      const original = storage.save.bind(storage);
      let open!: () => void;
      const gate = new Promise<void>((r) => (open = r));
      const save = vi.spyOn(storage, 'save').mockImplementation(async (...args) => {
        await Promise.race([gate, new Promise((r) => setTimeout(r, 300))]);
        return original(...args);
      });
      const put = () =>
        request(t.app.getHttpServer())
          .put(video._links.upload.href)
          .set('authorization', `Bearer ${ari.token}`)
          .set('content-type', 'video/mp4')
          .send(Buffer.alloc(100, 'a'));
      const first = put();
      const firstDone = first.then((r) => r);
      await new Promise((r) => setTimeout(r, 50));
      const second = await put();
      open();
      const done = await firstDone;
      const calls = save.mock.calls.length;
      save.mockRestore();
      expect([done.status, second.status].sort((a, b) => a - b)).toEqual([200, 409]);
      expect(calls).toBe(1);
    });

    it('올리는 중인 영상에는 upload 링크가 없다 (status uploading)', async () => {
      const { ari, diary } = await pair();
      const video = await ari.follow(diary, 'record', {
        body: { durationMs: 3000, recordedAt: '2026-11-28T03:00:00Z', contentType: 'video/mp4' },
      });
      const storage = t.app.get(VideoStorage);
      let release!: () => void;
      const hold = new Promise<void>((r) => (release = r));
      const original = storage.save.bind(storage);
      const save = vi.spyOn(storage, 'save').mockImplementation(async (...args) => {
        await hold;
        return original(...args);
      });
      const uploading = request(t.app.getHttpServer())
        .put(video._links.upload.href)
        .set('authorization', `Bearer ${ari.token}`)
        .set('content-type', 'video/mp4')
        .send(Buffer.from('abc'));
      const pending = uploading.then((r) => r);
      await new Promise((r) => setTimeout(r, 50));
      const during = await ari.follow(video, 'self');
      expect(during.status).toBe('uploading');
      expect(during._links.upload).toBeUndefined();
      release();
      expect((await pending).status).toBe(200);
      save.mockRestore();
    });

    it('업로드가 실패하면 다시 올릴 수 있다 (awaiting_upload 로 돌아간다)', async () => {
      const { ari, diary } = await pair();
      const video = await ari.follow(diary, 'record', {
        body: { durationMs: 3000, recordedAt: '2026-11-28T03:00:00Z', contentType: 'video/mp4' },
      });
      await ari.followRaw(video, 'upload', { raw: Buffer.alloc(5000), contentType: 'video/mp4', status: 413 });
      const after = await ari.follow(video, 'self');
      expect(after.status).toBe('awaiting_upload');
      expect(after._links.upload).toBeDefined();
    });
  });

  describe('토큰을 끊는다: 로그아웃 · 탈퇴 · 카카오 연결 끊기', () => {
    it('me 의 logout 을 부르면 그 전에 받은 토큰은 401', async () => {
      const client = new Client(t.app);
      await client.kakaoLogin('logout-1', '나감');
      const old = client.token;
      const me = await client.follow(await client.root(), 'me');
      expect(me._links.logout).toMatchObject({ method: 'POST' });
      await client.follow(me, 'logout', { status: 204 });
      client.token = old;
      await client.get('/api/me', 401);
      // 다시 로그인하면 된다
      await client.kakaoLogin('logout-1', '나감');
      await client.get('/api/me', 200);
    });

    it('settings 의 delete-account 로 탈퇴하면 토큰은 401, 교환과 일기도 사라진다', async () => {
      const { ari, bomi } = await pair();
      const settings = await ari.follow(await ari.root(), 'settings');
      expect(settings._links['delete-account']).toMatchObject({ method: 'DELETE' });
      await ari.follow(settings, 'delete-account', { status: 204 });
      await ari.get('/api/me', 401);
      expect((await bomi.follow(await bomi.root(), 'exchanges')).total).toBe(0);
    });

    it('카카오 연결 끊기 콜백: 카카오 Admin 키가 맞으면 그 사용자를 지운다', async () => {
      const client = new Client(t.app);
      await client.kakaoLogin('unlink-1', '끊음');
      await request(t.app.getHttpServer())
        .post('/api/auth/kakao/unlink')
        .set('authorization', 'KakaoAK wrong')
        .type('form')
        .send({ app_id: '123456', user_id: 'unlink-1', referrer_type: 'UNLINK_FROM_APPS' })
        .expect(401);
      await request(t.app.getHttpServer())
        .post('/api/auth/kakao/unlink')
        .set('authorization', `KakaoAK ${process.env.KAKAO_ADMIN_KEY}`)
        .type('form')
        .send({ app_id: '123456', user_id: 'unlink-1', referrer_type: 'UNLINK_FROM_APPS' })
        .expect(200);
      await client.get('/api/me', 401);
    });
  });

  describe('응답 이름은 한 가지 뜻만', () => {
    it('교환의 today 는 mineSent · partnerSent', async () => {
      const { ari, exchange } = await pair();
      expect((await ari.follow(exchange, 'self')).today).toEqual({ date: '2026-11-28', mineSent: true, partnerSent: false });
    });

    it('그 날의 링크와 embed 는 my-diary · partner-diary, 일기의 boolean 은 isMine', async () => {
      const { ari, bomi } = await pair();
      const list = await bomi.follow(await bomi.root(), 'exchanges');
      const today = await bomi.follow(await bomi.follow(list._embedded.exchanges[0], 'self'), 'today');
      expect(today._links['partner-diary']).toBeDefined();
      expect(today._embedded['partner-diary'].isMine).toBe(false);
      expect(today._links.partner).toBeUndefined();
      expect(today._links.mine).toBeUndefined();
      expect(ari.token).toBeTruthy();
    });

    it('목록의 개수는 모두 total (전체 개수)', async () => {
      const client = new Client(t.app);
      await client.kakaoLogin('total-1', '개수');
      const root = await client.root();
      for (const rel of ['exchanges', 'invitations', 'notifications']) {
        const list = await client.follow(root, rel);
        expect(list.total, rel).toBe(0);
        expect(list.count, rel).toBeUndefined();
      }
    });
  });

  describe('알림은 실패해도 본 작업을 막지 않는다', () => {
    it('알림 저장이 터져도 일기는 201', async () => {
      const { bomi } = await pair();
      const notifications = t.app.get(NotificationsService);
      const spy = vi
        .spyOn(notifications as unknown as { insert: () => Promise<void> }, 'insert')
        .mockRejectedValue(new Error('db down'));
      const list = await bomi.follow(await bomi.root(), 'exchanges');
      const exchange = await bomi.follow(list._embedded.exchanges[0], 'self');
      await bomi.follow(exchange, 'write', { body: { body: '알림이 죽어도' } });
      spy.mockRestore();
    });
  });

  describe('날짜 범위', () => {
    it('달은 1900~2999 년만, 범위 밖은 400 (500 이 아니라)', async () => {
      const client = new Client(t.app);
      await client.kakaoLogin('range-1', '범위');
      const root = await client.root();
      await client.follow(root, 'calendar', { params: { month: '9999-12' }, status: 400 });
      await client.follow(root, 'calendar', { params: { month: '0000-01' }, status: 400 });
    });

    it('범위 끝 달에는 그 너머로 가는 링크가 없다', async () => {
      const client = new Client(t.app);
      await client.kakaoLogin('range-2', '끝');
      const root = await client.root();
      const first = await client.follow(root, 'calendar', { params: { month: '1900-01' } });
      expect(first._links.prev).toBeUndefined();
      const last = await client.follow(root, 'calendar', { params: { month: '2999-12' } });
      expect(last._links.next).toBeUndefined();
    });
  });

  describe('보안 헤더', () => {
    it('nosniff 를 달고 X-Powered-By 는 없다', async () => {
      const res = await request(t.app.getHttpServer()).get('/api');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });
  });

  describe('링크가 없으면 서버도 거부한다', () => {
    it('어제 일기를 (받아 둔 edit 링크로) 고치면 403', async () => {
      const { ari, diary } = await pair();
      t.clock.set('2026-11-29T03:00:00Z');
      await ari.follow(diary, 'edit', { body: { body: '어제 것을 고침' }, status: 403 });
      t.clock.set('2026-11-28T03:00:00Z');
    });

    it('상대 일기는 고치기 · 상대 영상은 올리기 · 지우기 모두 403', async () => {
      const { ari, bomi, diary } = await pair();
      const video = await ari.follow(diary, 'record', {
        body: { durationMs: 3000, recordedAt: '2026-11-28T03:00:00Z', contentType: 'video/mp4' },
      });
      await bomi.follow(diary, 'edit', { body: { body: '남의 것' }, status: 403 });
      await bomi.follow(video, 'upload', { raw: Buffer.from('x'), contentType: 'video/mp4', status: 403 });
      await bomi.follow(video, 'remove', { status: 403 });
      await ari.follow(video, 'remove');
    });

    it('상대 일기의 record 주소로 보내도 상대 칸에는 붙지 않는다 — 그 날 내 칸에 내 영상이 생긴다', async () => {
      const { ari, bomi, diary } = await pair();
      const mine = await bomi.follow(diary, 'record', {
        body: { durationMs: 3000, recordedAt: '2026-11-28T03:00:00Z', contentType: 'video/mp4' },
      });
      expect(mine.isMine).toBe(true);
      const ariDiary = await ari.follow(diary, 'self');
      expect(ariDiary._embedded?.video).toBeUndefined();
      expect(ariDiary._links.record).toBeDefined();
    });
  });

  describe('서울 자정 경계', () => {
    it('UTC 로는 같은 날이어도 서울로 날이 바뀌면 오늘이 바뀐다', async () => {
      const { ari, exchange } = await pair();
      t.clock.set('2026-11-28T14:59:00Z'); // 서울 23:59
      expect((await ari.follow(exchange, 'self')).today.date).toBe('2026-11-28');
      t.clock.set('2026-11-28T15:00:00Z'); // 서울 다음 날 00:00
      const next = await ari.follow(exchange, 'self');
      expect(next.today).toEqual({ date: '2026-11-29', mineSent: false, partnerSent: false });
      expect(next._links.write).toBeDefined();
      t.clock.set('2026-11-28T03:00:00Z');
    });
  });

  describe('초대 동시 수락 — 둘 다 대기 중으로 본 뒤 겹쳐도', () => {
    it('한 사람만 이기고, 진 쪽은 409 이며 교환이 없다', async () => {
      const host = new Client(t.app);
      const x = new Client(t.app);
      const y = new Client(t.app);
      await host.kakaoLogin('race-host', '호스트');
      await x.kakaoLogin('race-x', '엑스');
      await y.kakaoLogin('race-y', '와이');
      const inv = await host.follow(await host.follow(await host.root(), 'invitations'), 'create');
      const path = new URL(inv._links.share.href).pathname;
      const [sx, sy] = await Promise.all([x.get(path), y.get(path)]);

      // 두 요청 모두 '대기 중' 확인을 통과한 뒤에야 다음으로 가게: 진 쪽은 조건부 갱신에서만 진다
      const service = t.app.get(InvitationsService);
      const target = service as unknown as { respondable: (...a: unknown[]) => Promise<unknown> };
      const original = target.respondable.bind(service);
      let arrived = 0;
      let open!: () => void;
      const gate = new Promise<void>((r) => (open = r));
      const spy = vi.spyOn(target, 'respondable').mockImplementation(async (...args: unknown[]) => {
        const result = await original(...args);
        if (++arrived >= 2) open();
        await Promise.race([gate, new Promise((r) => setTimeout(r, 500))]);
        return result;
      });
      const results = await Promise.all(
        ([
          [x, sx],
          [y, sy],
        ] as [Client, Resource][]).map(([c, seen]) =>
          request(t.app.getHttpServer()).post(seen._links.accept.href).set('authorization', `Bearer ${c.token}`),
        ),
      );
      spy.mockRestore();
      expect(arrived).toBe(2);
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 409]);
      const totals = await Promise.all([x, y].map(async (c) => (await c.follow(await c.root(), 'exchanges')).total));
      expect(totals.sort((a, b) => a - b)).toEqual([0, 1]);
      expect(rels(inv)).toContain('share');
    });
  });
});
