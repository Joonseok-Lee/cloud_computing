import { Client, createTestApp, rels, type Resource, type TestApp } from './support/app.js';

/**
 * 가입 → 초대 → 수락 → 일기 쓰기 → 영상 → 달력.
 * 모든 요청은 진입점에서 받은 링크로만 한다.
 */
describe('일기 교환 흐름 (e2e)', () => {
  let t: TestApp;
  let ari: Client;
  let bomi: Client;
  let exchangeForAri: Resource;
  let staleExchange: Resource;

  const lines = (n: number) => Array.from({ length: n }, (_, i) => `${i + 1}번째 줄`).join('\n');

  beforeAll(async () => {
    t = await createTestApp();
    ari = new Client(t.app);
    bomi = new Client(t.app);
    await ari.kakaoLogin('ari@diary.test', '아리');
    await bomi.kakaoLogin('bomi@diary.test', '보미');
  });

  afterAll(async () => {
    await t.close();
  });

  describe('초대', () => {
    let invitation: Resource;

    it('처음엔 교환이 없다', async () => {
      const list = await ari.follow(await ari.root(), 'exchanges');
      expect(list._embedded?.exchanges ?? []).toEqual([]);
      expect(list.total).toBe(0);
    });

    it('invitations 에서 create 로 초대장을 만든다', async () => {
      const invitations = await ari.follow(await ari.root(), 'invitations');
      expect(invitations._links.create.method).toBe('POST');
      invitation = await ari.follow(invitations, 'create');
      expect(invitation.status).toBe('pending');
      expect(invitation.title).toBe('일기 교환 초대장');
      expect(invitation.inviter).toMatchObject({ name: '아리' });
    });

    it('보낸 사람에게는 share · cancel 이 있고 accept · decline 은 없다', () => {
      expect(rels(invitation)).toEqual(['cancel', 'self', 'share']);
      expect(invitation._links.share.href).toMatch(/^https?:\/\/.+\/api\/invitations\//);
    });

    it('보낸 초대는 내 초대 목록에 보인다', async () => {
      const invitations = await ari.follow(await ari.root(), 'invitations');
      expect(invitations._embedded.invitations).toHaveLength(1);
    });

    it('로그인 안 한 사람이 공유 링크를 열면 초대 내용과 kakao-login 을 본다', async () => {
      const guest = new Client(t.app);
      const shared = await guest.get(new URL(invitation._links.share.href).pathname);
      expect(shared.inviter.name).toBe('아리');
      expect(rels(shared)).toEqual(['kakao-login', 'self']);
    });

    it('받은 사람이 로그인해서 열면 accept · decline 을 본다', async () => {
      const shared = await bomi.get(new URL(invitation._links.share.href).pathname);
      expect(rels(shared)).toEqual(['accept', 'decline', 'self']);
    });

    it('수락하면 교환이 생기고, 초대장에는 더 할 행동이 없다', async () => {
      const shared = await bomi.get(new URL(invitation._links.share.href).pathname);
      const accepted = await bomi.follow(shared, 'accept', { status: 200 });
      expect(accepted.status).toBe('accepted');
      expect(rels(accepted)).toEqual(['exchange', 'self']);

      // 두 번 수락은 안 된다
      await bomi.follow(shared, 'accept', { status: 409 });
    });

    it('수락한 뒤 보낸 사람에게도 cancel 이 사라진다', async () => {
      const again = await ari.get(invitation._links.self.href);
      expect(again.status).toBe('accepted');
      expect(again._links.cancel).toBeUndefined();
    });

    it('거절하면 교환은 생기지 않는다', async () => {
      const cora = new Client(t.app);
      await cora.kakaoLogin('cora@diary.test', '코라');
      const mine = await cora.follow(await cora.follow(await cora.root(), 'invitations'), 'create');
      const shared = await ari.get(new URL(mine._links.share.href).pathname);
      const declined = await ari.follow(shared, 'decline', { status: 200 });
      expect(declined.status).toBe('declined');
      expect(rels(declined)).toEqual(['self']);
      const list = await cora.follow(await cora.root(), 'exchanges');
      expect(list.total).toBe(0);
    });

    it('보낸 사람이 cancel 로 거둬들이면 상대가 더 수락할 수 없다', async () => {
      const draft = await ari.follow(await ari.follow(await ari.root(), 'invitations'), 'create');
      const cancelled = await ari.follow(draft, 'cancel', { status: 200 });
      expect(cancelled.status).toBe('cancelled');
      const seen = await bomi.get(new URL(draft._links.share.href).pathname);
      expect(rels(seen)).toEqual(['self']);
    });

    it('자기 초대장을 스스로 수락할 수 없다', async () => {
      const own = await ari.follow(await ari.follow(await ari.root(), 'invitations'), 'create');
      expect(own._links.accept).toBeUndefined();
    });
  });

  describe('교환과 일기', () => {
    it('교환 목록은 상대 이름과 교환 링크를 준다', async () => {
      const list = await ari.follow(await ari.root(), 'exchanges');
      expect(list.total).toBe(1);
      exchangeForAri = list._embedded.exchanges[0];
      expect(exchangeForAri.partner).toMatchObject({ name: '보미' });
      expect(exchangeForAri.status).toBeNull();
    });

    it('오늘 내 일기가 없으면 write 가 있다', async () => {
      const exchange = await ari.follow(exchangeForAri, 'self');
      expect(exchange.today).toEqual({ date: '2026-11-28', mineSent: false, partnerSent: false });
      expect(exchange._links.write).toMatchObject({ method: 'POST' });
      expect(exchange._links.day.templated).toBe(true);
    });

    it('18줄은 400, 17줄은 쓴다', async () => {
      const exchange = await ari.follow(exchangeForAri, 'self');
      staleExchange = exchange;
      await ari.follow(exchange, 'write', { body: { body: lines(18) }, status: 400 });
      const diary = await ari.follow(exchange, 'write', { body: { body: lines(17) } });
      expect(diary).toMatchObject({ date: '2026-11-28', lines: 17, isMine: true });
      expect(diary.author).toMatchObject({ name: '아리' });
    });

    it('쓴 뒤에는 write 가 사라지고, 같은 날 또 쓰면 409', async () => {
      const exchange = await ari.follow(exchangeForAri, 'self');
      expect(exchange._links.write).toBeUndefined();
      expect(exchange.today.mineSent).toBe(true);
      // 쓰기 전에 받아 둔 (이제는 낡은) 링크로 또 쓰면
      await ari.follow(staleExchange, 'write', { body: { body: '또' }, status: 409 });
    });

    it('내 일기에는 edit · record 가 있고 video 는 없다', async () => {
      const today = await ari.follow(await ari.follow(exchangeForAri, 'self'), 'today');
      const mine = today._embedded['my-diary'];
      expect(rels(mine)).toEqual(['day', 'edit', 'exchange', 'record', 'self']);
    });

    it('edit 으로 오늘 일기를 고친다', async () => {
      const today = await ari.follow(await ari.follow(exchangeForAri, 'self'), 'today');
      const edited = await ari.follow(today._embedded['my-diary'], 'edit', { body: { body: '고친 일기' } });
      expect(edited.body).toBe('고친 일기');
      expect(edited.lines).toBe(1);
    });

    it('상대가 아직 안 보냈으면 오늘 칸에 상대 일기가 없다', async () => {
      const today = await ari.follow(await ari.follow(exchangeForAri, 'self'), 'today');
      expect(today._embedded['partner-diary']).toBeUndefined();
      expect(today._links['partner-diary']).toBeUndefined();
      expect(today.partnerSent).toBe(false);
    });

    it('상대 쪽에서는 내가 보낸 일기가 보이고, 고칠 수는 없다', async () => {
      const list = await bomi.follow(await bomi.root(), 'exchanges');
      const today = await bomi.follow(await bomi.follow(list._embedded.exchanges[0], 'self'), 'today');
      const partner = today._embedded['partner-diary'];
      expect(partner.body).toBe('고친 일기');
      expect(partner.isMine).toBe(false);
      expect(rels(partner)).toEqual(['day', 'exchange', 'self']);
      expect(today._links['partner-diary'].href).toBe(partner._links.self.href);
      expect(today._links.write).toBeDefined();
    });

    it('둘 다 보내면 교환 상태가 교환 완료가 된다', async () => {
      const list = await bomi.follow(await bomi.root(), 'exchanges');
      const exchange = await bomi.follow(list._embedded.exchanges[0], 'self');
      await bomi.follow(exchange, 'write', { body: { body: '보미의 일기' } });

      const after = await ari.follow(exchangeForAri, 'self');
      expect(after.status).toBe('completed');
      expect(after.statusLabel).toBe('교환 완료');
      expect(after.today).toEqual({ date: '2026-11-28', mineSent: true, partnerSent: true });
    });

    it('다른 사람의 교환은 404', async () => {
      const stranger = new Client(t.app);
      await stranger.kakaoLogin('stranger@diary.test', '남');
      await stranger.get(exchangeForAri._links.self.href, 404);
    });

    it('날이 바뀌면 지난 일기는 고칠 수 없고 새 write 가 생긴다', async () => {
      t.clock.set('2026-11-29T00:30:00Z'); // 서울 11-29 09:30
      const exchange = await ari.follow(exchangeForAri, 'self');
      expect(exchange.today).toEqual({ date: '2026-11-29', mineSent: false, partnerSent: false });
      expect(exchange._links.write).toBeDefined();
      const yesterday = await ari.follow(exchange, 'day', { params: { date: '2026-11-28' } });
      expect(yesterday._embedded['my-diary']._links.edit).toBeUndefined();
      expect(yesterday._links.write).toBeUndefined();
    });
  });

  describe('영상', () => {
    let diary: Resource;
    let video: Resource;

    it('record 로 메타데이터를 보내면 upload 링크를 받는다', async () => {
      const exchange = await ari.follow(exchangeForAri, 'self');
      diary = await ari.follow(exchange, 'write', { body: { body: '영상 있는 날' } });
      expect(diary._links.record.method).toBe('POST');

      await ari.follow(diary, 'record', {
        body: { durationMs: 5001, recordedAt: '2026-11-29T00:20:00Z', contentType: 'video/mp4' },
        status: 400,
      });
      video = await ari.follow(diary, 'record', {
        body: { durationMs: 4800, recordedAt: '2026-11-29T00:20:00Z', contentType: 'video/mp4' },
      });
      expect(video).toMatchObject({ status: 'awaiting_upload', durationMs: 4800, time: '09:20' });
      expect(video._links.upload).toMatchObject({ method: 'PUT', type: 'video/mp4' });
      expect(video._links.content).toBeUndefined();
    });

    it('영상 칸이 차면 record 가 사라진다', async () => {
      const again = await ari.follow(diary, 'self');
      expect(again._links.record).toBeUndefined();
      expect(again._links.video).toBeDefined();
      expect(again._embedded.video.status).toBe('awaiting_upload');
    });

    it('upload 로 바이트를 올리면 content 가 생기고 upload 는 사라진다', async () => {
      const bytes = Buffer.from('fake-mp4-bytes');
      const uploaded = await ari.follow(video, 'upload', { raw: bytes, contentType: 'video/mp4' });
      expect(uploaded.status).toBe('ready');
      expect(uploaded.size).toBe(bytes.length);
      expect(uploaded._links.upload).toBeUndefined();
      expect(uploaded._links.content).toMatchObject({ type: 'video/mp4' });
      video = uploaded;
    });

    it('상대도 content 로 영상을 받는다', async () => {
      const res = await bomi.download(video._links.content.href);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe('video/mp4');
      expect((res.body as Buffer).toString()).toBe('fake-mp4-bytes');
    });

    it('상대에게는 remove 가 없고, 나는 remove 로 지우면 다시 record 가 생긴다', async () => {
      const seenByBomi = await bomi.get(video._links.self.href);
      expect(seenByBomi._links.remove).toBeUndefined();

      await ari.follow(video, 'remove');
      const after = await ari.follow(diary, 'self');
      expect(after._links.record).toBeDefined();
      expect(after._embedded?.video).toBeUndefined();
    });
  });

  describe('달력', () => {
    it('둘 다 보낸 날은 both, 한쪽만 보낸 날은 one, 아무도 안 보낸 날은 없다', async () => {
      const calendar = await bomi.follow(await bomi.root(), 'calendar', { params: { month: '2026-11' } });
      expect(calendar.month).toBe('2026-11');
      const days = calendar._embedded.days as Resource[];
      expect(days.map((d) => [d.date, d.state])).toEqual([
        ['2026-11-28', 'both'],
        ['2026-11-29', 'one'],
      ]);
      expect(rels(calendar)).toEqual(['next', 'prev', 'self']);
    });

    it('month 없이 부르면 이번 달', async () => {
      const calendar = await bomi.follow(await bomi.root(), 'calendar');
      expect(calendar.month).toBe('2026-11');
    });

    it('날짜를 누르면 상대가 보낸 것을 본다', async () => {
      const calendar = await bomi.follow(await bomi.root(), 'calendar', { params: { month: '2026-11' } });
      const day = calendar._embedded.days[1] as Resource;
      const entry = day._embedded.exchanges[0];
      expect(entry).toMatchObject({ partner: { name: '아리' }, mineSent: false, partnerSent: true });
      const detail = await bomi.get(entry._links.day.href);
      expect(detail._embedded['partner-diary'].body).toBe('영상 있는 날');
    });

    it('다음 달은 비어 있다', async () => {
      const calendar = await bomi.follow(await bomi.root(), 'calendar', { params: { month: '2026-11' } });
      const next = await bomi.follow(calendar, 'next');
      expect(next.month).toBe('2026-12');
      expect(next._embedded?.days ?? []).toEqual([]);
    });

    it('교환마다 달력도 있다', async () => {
      const exchange = await ari.follow(exchangeForAri, 'self');
      const calendar = await ari.follow(exchange, 'calendar', { params: { month: '2026-11' } });
      expect(calendar._embedded.days.map((d: Resource) => d.state)).toEqual(['both', 'one']);
    });

    it('잘못된 달은 400', async () => {
      await bomi.follow(await bomi.root(), 'calendar', { params: { month: '2026-13' }, status: 400 });
    });
  });

  describe('설정과 알림', () => {
    it('settings 에서 update 로 이름과 알림을 바꾼다', async () => {
      const settings = await bomi.follow(await bomi.root(), 'settings');
      expect(settings.name).toBe('보미');
      expect(settings.notifications['partner-diary']).toBe(true);
      const updated = await bomi.follow(settings, 'update', {
        body: { name: '보미짱', notifications: { 'partner-diary': false } },
      });
      expect(updated.name).toBe('보미짱');
      expect(updated.notifications['partner-diary']).toBe(false);
    });

    it('상대가 일기를 보내면 알림이 쌓인다 (끈 사람에게는 안 쌓인다)', async () => {
      const ariNotes = await ari.follow(await ari.root(), 'notifications');
      const kinds = (ariNotes._embedded?.notifications ?? []).map((n: Resource) => n.type);
      expect(kinds).toContain('partner-diary');
      expect(kinds).toContain('invitation-accepted');

      const before = await bomi.follow(await bomi.root(), 'notifications');
      const total = before.total as number;
      const exchange = await ari.follow(exchangeForAri, 'self');
      t.clock.set('2026-11-30T00:30:00Z');
      await ari.follow(await ari.follow(exchange, 'self'), 'write', { body: { body: '11월 30일' } });
      const after = await bomi.follow(await bomi.root(), 'notifications');
      expect(after.total).toBe(total);
    });
  });
});
