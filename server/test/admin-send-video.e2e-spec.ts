import { Client, VIDEO_LIMIT, createTestApp, type Resource, type TestApp } from './support/app.js';
import { specErrors } from './support/spec.js';

/**
 * 관리자가 사용자에게 오늘 5초 영상을 바로 보낸다 (rel send-video).
 * send-diary 처럼 교환이 없으면 만들고, 응답은 앱의 record 와 같은 영상 자원이라 upload 링크로 바이트를 올린다.
 * 영상은 일기와 따로다: 일기를 보냈는지와 상관없이, 오늘 그 사람에게 영상을 아직 안 보냈을 때만 send-video.
 */
describe('관리자가 바로 보내는 5초 영상 (e2e)', () => {
  let t: TestApp;
  let admin: Client;
  let bomi: Client;
  let cora: Client;
  let video: Resource;
  let staleBomi: Resource;

  const meta = { durationMs: 4000, recordedAt: '2026-11-28T04:30:00Z', contentType: 'video/mp4' };

  /** 관리자 웹처럼 진입점 → me → admin → users 로 그 사용자를 찾는다 */
  async function userAs(client: Client, name: string): Promise<Resource> {
    const me = await client.follow(await client.root(), 'me');
    const users = await client.follow(await client.follow(me, 'admin'), 'users');
    const user = (users._embedded.users as Resource[]).find((u) => u.name === name);
    expect(user, `사용자 ${name}`).toBeDefined();
    return user!;
  }

  beforeAll(async () => {
    t = await createTestApp();
    admin = new Client(t.app).asAdmin();
    bomi = new Client(t.app);
    cora = new Client(t.app);
    await bomi.kakaoLogin('av-bomi', '보미');
    await cora.kakaoLogin('av-cora', '코라');
  });

  afterAll(async () => {
    await t.close();
  });

  it('교환이 없어도 send-video 가 있고, 따라가면 오늘 영상 자리와 upload 링크가 온다 (교환을 만든다)', async () => {
    staleBomi = await userAs(admin, '보미');
    expect(staleBomi._links.exchange).toBeUndefined();
    expect(staleBomi._links['send-video']).toMatchObject({ method: 'POST' });

    video = await admin.follow(staleBomi, 'send-video', { body: meta });
    expect(video).toMatchObject({ status: 'awaiting_upload', date: '2026-11-28', isMine: true, durationMs: 4000 });
    expect(video._links.upload).toMatchObject({ method: 'PUT', type: 'video/mp4' });
    // 앱의 record 와 같은 영상 자원
    expect(specErrors('get', video._links.self.href, 200, video)).toEqual([]);

    const after = await admin.follow(staleBomi, 'self');
    expect(after._links.exchange).toBeDefined();
  });

  it('upload 로 바이트를 올리면 받는 사람은 일기 없이 그 영상을 partner-video 로 받는다', async () => {
    const ready = await admin.follow(video, 'upload', { raw: Buffer.from('admin-clip'), contentType: 'video/mp4' });
    expect(ready.status).toBe('ready');

    const exchange = (await bomi.follow(await bomi.root(), 'exchanges'))._embedded.exchanges[0];
    expect(exchange.partner.name).toBe('운영자');
    const today = await bomi.follow(await bomi.follow(exchange, 'self'), 'today');
    expect(today._embedded['partner-diary']).toBeUndefined();
    expect(today._embedded['partner-video'].id).toBe(video.id);
    const res = await bomi.download(today._embedded['partner-video']._links.content.href);
    expect((res.body as Buffer).toString()).toBe('admin-clip');
  });

  it('오늘 이미 그 사람에게 영상을 보냈으면 send-video 가 없다 (send-diary 는 남는다)', async () => {
    const user = await userAs(admin, '보미');
    expect(user._links['send-video']).toBeUndefined();
    expect(user._links['send-diary']).toBeDefined();
  });

  it('받아 둔 낡은 send-video 로 또 보내면 409', async () => {
    await admin.follow(staleBomi, 'send-video', { body: meta, status: 409 });
  });

  it('일기를 보내도 send-video 는 남는다 — 영상은 일기와 따로', async () => {
    const user = await userAs(admin, '코라');
    await admin.follow(user, 'send-diary', { body: { body: '운영자가 보내는 일기' } });
    const after = await userAs(admin, '코라');
    expect(after._links['send-diary']).toBeUndefined();
    expect(after._links['send-video']).toMatchObject({ method: 'POST' });
  });

  it('5초를 넘는 영상은 400', async () => {
    const user = await userAs(admin, '코라');
    await admin.follow(user, 'send-video', { body: { ...meta, durationMs: 5001 }, status: 400 });
  });

  it('자기 자신에게는 send-video 가 없다', async () => {
    const self = await userAs(admin, '운영자');
    expect(self._links['send-video']).toBeUndefined();
  });

  it('관리자가 아니면 403', async () => {
    const user = await userAs(admin, '코라');
    await bomi.follow(user, 'send-video', { body: meta, status: 403 });
  });

  it('없는 사용자면 404 (그사이 탈퇴)', async () => {
    const dana = new Client(t.app);
    await dana.kakaoLogin('av-dana', '다나');
    const user = await userAs(admin, '다나');
    await dana.follow(await dana.follow(await dana.follow(await dana.root(), 'me'), 'settings'), 'delete-account', {
      status: 204,
    });
    await admin.follow(user, 'send-video', { body: meta, status: 404 });
  });

  it('올리다 만 영상 자리는 today-video 로 남고(send-video 는 없다), 올리기가 실패해도 그 upload 로 이어 올린다', async () => {
    await new Client(t.app).kakaoLogin('av-ena', '에나');
    await admin.follow(await userAs(admin, '에나'), 'send-video', { body: meta });

    let user = await userAs(admin, '에나');
    expect(user._links['send-video']).toBeUndefined();
    const slot = user._embedded['today-video'];
    expect(slot).toMatchObject({ status: 'awaiting_upload', durationMs: 4000, contentType: 'video/mp4' });
    expect(user._links['today-video'].href).toBe(slot._links.self.href);
    expect(slot._links.upload).toMatchObject({ method: 'PUT', type: 'video/mp4' });
    expect(slot._links.remove).toMatchObject({ method: 'DELETE' });

    await admin.follow(slot, 'upload', { raw: Buffer.alloc(VIDEO_LIMIT + 1), contentType: 'video/mp4', status: 413 });
    user = await userAs(admin, '에나');
    expect(user._embedded['today-video']._links.upload).toBeDefined();

    await admin.follow(user._embedded['today-video'], 'upload', { raw: Buffer.from('clip'), contentType: 'video/mp4' });
    user = await userAs(admin, '에나');
    expect(user._links['today-video']).toBeUndefined();
    expect(user._embedded?.['today-video']).toBeUndefined();
    expect(user._links['send-video']).toBeUndefined();
  });

  it('today-video 를 remove 로 지우면 send-video 가 다시 생긴다 (다른 파일로 다시 보내기)', async () => {
    await new Client(t.app).kakaoLogin('av-fia', '피아');
    await admin.follow(await userAs(admin, '피아'), 'send-video', { body: meta });
    await admin.follow((await userAs(admin, '피아'))._embedded['today-video'], 'remove');

    const user = await userAs(admin, '피아');
    expect(user._links['today-video']).toBeUndefined();
    expect(user._links['send-video']).toMatchObject({ method: 'POST' });
  });

  it('자기 자신에게는 id 를 대문자로 적어도 400 (send-video · send-diary)', async () => {
    const self = await userAs(admin, '운영자');
    const href = self._links.self.href.replace(self.id, String(self.id).toUpperCase());
    const shouted = {
      _links: { video: { href: `${href}/videos`, method: 'POST' }, diary: { href: `${href}/diaries`, method: 'POST' } },
    } as unknown as Resource;
    await admin.follow(shouted, 'video', { body: meta, status: 400 });
    await admin.follow(shouted, 'diary', { body: { body: '나에게' }, status: 400 });
  });

  it('다음 날에는 다시 send-video 가 생긴다', async () => {
    t.clock.set('2026-11-29T03:00:00Z');
    const user = await userAs(admin, '보미');
    expect(user._links['send-video']).toMatchObject({ method: 'POST' });
    t.clock.set('2026-11-28T03:00:00Z');
  });
});
