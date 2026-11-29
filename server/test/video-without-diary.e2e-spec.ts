import { Client, createTestApp, rels, type Resource, type TestApp } from './support/app.js';

/**
 * 일기를 쓰지 않아도 그날 내 5초 영상을 붙일 수 있다.
 * 영상은 (교환, 작성자, 날짜)에 붙고, 내 일기가 나중에 생기면 그 일기의 영상으로 보인다.
 * 달력 도장 · mineSent · 교환 완료는 지금처럼 일기 기준이다.
 */
describe('일기 없이 영상만 (e2e)', () => {
  let t: TestApp;
  let ari: Client;
  let bomi: Client;
  let ariExchange: Resource;
  let bomiExchange: Resource;
  let video: Resource;
  let staleRecord: Resource;

  const meta = { durationMs: 4000, recordedAt: '2026-11-28T04:30:00Z', contentType: 'video/mp4' };

  beforeAll(async () => {
    t = await createTestApp();
    ari = new Client(t.app);
    bomi = new Client(t.app);
    await ari.kakaoLogin('v-ari', '아리');
    await bomi.kakaoLogin('v-bomi', '보미');
    const inv = await ari.follow(await ari.follow(await ari.root(), 'invitations'), 'create');
    await bomi.follow(await bomi.get(new URL(inv._links.share.href).pathname), 'accept', { status: 200 });
    ariExchange = (await ari.follow(await ari.root(), 'exchanges'))._embedded.exchanges[0];
    bomiExchange = (await bomi.follow(await bomi.root(), 'exchanges'))._embedded.exchanges[0];
    // 아리는 오늘 일기를 쓴다 (보미는 쓰지 않는다)
    await ari.follow(await ari.follow(ariExchange, 'self'), 'write', { body: { body: '아리의 일기' } });
  });

  afterAll(async () => {
    await t.close();
  });

  it('일기를 쓰지 않아도 오늘 칸에 record 가 있다', async () => {
    const today = await bomi.follow(await bomi.follow(bomiExchange, 'self'), 'today');
    expect(today.mineSent).toBe(false);
    expect(today._links.record).toMatchObject({ method: 'POST' });
    expect(today._links.write).toBeDefined();
    staleRecord = today;
  });

  it('record 로 영상만 만든다 — day 링크는 있고 diary 링크는 없다', async () => {
    const today = await bomi.follow(await bomi.follow(bomiExchange, 'self'), 'today');
    video = await bomi.follow(today, 'record', { body: meta });
    expect(video).toMatchObject({ status: 'awaiting_upload', date: '2026-11-28', isMine: true, time: '13:30' });
    expect(video._links.day).toBeDefined();
    expect(video._links.diary).toBeUndefined();
    video = await bomi.follow(video, 'upload', { raw: Buffer.from('bomi-clip'), contentType: 'video/mp4' });
    expect(video.status).toBe('ready');
  });

  it('영상이 생기면 그 날 칸에 my-video 가 있고 record 는 사라진다. 일기는 여전히 없다', async () => {
    const today = await bomi.follow(await bomi.follow(bomiExchange, 'self'), 'today');
    expect(today._embedded['my-video'].id).toBe(video.id);
    expect(today._links['my-video'].href).toBe(video._links.self.href);
    expect(today._links.record).toBeUndefined();
    expect(today._embedded['my-diary']).toBeUndefined();
    expect(today.mineSent).toBe(false);
  });

  it('상대는 일기가 없어도 그 영상을 partner-video 로 보고 받는다', async () => {
    const today = await ari.follow(await ari.follow(ariExchange, 'self'), 'today');
    expect(today._embedded['partner-diary']).toBeUndefined();
    expect(today._embedded['partner-video'].id).toBe(video.id);
    expect(today._embedded['partner-video'].isMine).toBe(false);
    expect(rels(today._embedded['partner-video'])).toEqual(['content', 'day', 'self']);
    const res = await ari.download(today._embedded['partner-video']._links.content.href);
    expect((res.body as Buffer).toString()).toBe('bomi-clip');
  });

  it('영상만 있는 날은 도장·완료 판단에 들어가지 않는다 (일기 기준)', async () => {
    const exchange = await ari.follow(ariExchange, 'self');
    expect(exchange.today).toEqual({ date: '2026-11-28', mineSent: true, partnerSent: false });
    expect(exchange.status).toBeNull();
    const calendar = await ari.follow(await ari.root(), 'calendar', { params: { month: '2026-11' } });
    expect(calendar._embedded.days.map((d: Resource) => [d.date, d.state])).toEqual([['2026-11-28', 'one']]);
  });

  it('같은 날 또 record 하면 409 (받아 둔 낡은 링크로)', async () => {
    await bomi.follow(staleRecord, 'record', { body: meta, status: 409 });
  });

  it('나중에 일기를 쓰면 그 영상이 그대로 내 일기의 영상이다', async () => {
    const diary = await bomi.follow(await bomi.follow(bomiExchange, 'self'), 'write', { body: { body: '보미의 일기' } });
    expect(diary._embedded.video.id).toBe(video.id);
    expect(diary._links.video.href).toBe(video._links.self.href);
    expect(diary._links.record).toBeUndefined();
    const again = await bomi.follow(video, 'self');
    expect(again._links.diary.href).toBe(diary._links.self.href);
  });

  it('일기의 record 도 그 날의 영상 자리를 가리킨다', async () => {
    const today = await ari.follow(await ari.follow(ariExchange, 'self'), 'today');
    const mine = today._embedded['my-diary'];
    expect(mine._links.record.href).toBe(today._links.record.href);
  });

  it('오늘이 아닌 날에는 record 가 없고, 낡은 링크로 보내면 403', async () => {
    const today = await ari.follow(await ari.follow(ariExchange, 'self'), 'today');
    t.clock.set('2026-11-29T03:00:00Z');
    const yesterday = await ari.follow(await ari.follow(ariExchange, 'self'), 'day', { params: { date: '2026-11-28' } });
    expect(yesterday._links.record).toBeUndefined();
    await ari.follow(today, 'record', { body: meta, status: 403 });
    t.clock.set('2026-11-28T03:00:00Z');
  });
});
