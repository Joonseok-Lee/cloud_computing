import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client, createTestApp, type TestApp } from './support/app.js';
import { SPEC_DIR } from './support/spec.js';

/**
 * api-spec/examples/*.json 을 실제 응답으로 다시 만든다. 평소에는 건너뛴다.
 *   CAPTURE_EXAMPLES=1 npx vitest run --config ./vitest.config.e2e.ts test/capture-examples.e2e-spec.ts
 * 모든 응답은 Client 가 명세로 검사하므로, 여기서 만든 예시는 명세에 맞는다.
 */
const OUT = join(SPEC_DIR, 'examples');
const save = (name: string, body: unknown) => {
  const text = JSON.stringify(body, null, 2).replace(
    /"accessToken": "[^"]+"/g,
    '"accessToken": "eyJhbGciOiJIUzI1NiJ9.example.signature"',
  );
  writeFileSync(join(OUT, `${name}.json`), `${text}\n`);
};

describe.skipIf(!process.env.CAPTURE_EXAMPLES)('예시 캡처', () => {
  let t: TestApp;
  beforeAll(async () => {
    process.env.PUBLIC_URL = 'https://diary.example.com';
    t = await createTestApp();
    for (const f of readdirSync(OUT)) rmSync(join(OUT, f));
  });
  afterAll(async () => t.close());

  it('진입점부터 링크로 따라가며 저장한다', async () => {
    const guest = new Client(t.app);
    save('root.anonymous', await guest.root());
    const ari = new Client(t.app);
    const bomi = new Client(t.app);
    save('token', await ari.kakaoLogin('3000000001', '아리'));
    await bomi.kakaoLogin('bomi@kakao.example', '보미');
    const root = await ari.root();
    save('root.signed-in', root);
    save('me', await ari.follow(root, 'me'));

    const inv = await ari.follow(await ari.follow(root, 'invitations'), 'create');
    save('invitation.inviter-pending', inv);
    save('invitations', await ari.follow(await ari.root(), 'invitations'));
    const path = new URL(inv._links.share.href).pathname;
    save('invitation.guest-pending', await guest.get(path));
    const seen = await bomi.get(path);
    save('invitation.invitee-pending', seen);
    save('invitation.accepted', await bomi.follow(seen, 'accept', { status: 200 }));

    let list = await ari.follow(await ari.root(), 'exchanges');
    const ex = await ari.follow(list._embedded.exchanges[0], 'self');
    save('exchange.write-available', ex);
    const diary = await ari.follow(ex, 'write', {
      body: { body: '오늘은 비가 왔다.\n우산을 두고 나왔다.\n그래도 좋았다.' },
    });
    save('diary.mine-today', diary);
    const video = await ari.follow(diary, 'record', {
      body: { durationMs: 4800, recordedAt: '2026-11-28T05:07:00Z', contentType: 'video/mp4' },
    });
    save('video.awaiting-upload', video);
    save('video.ready', await ari.follow(video, 'upload', { raw: Buffer.from('fake'), contentType: 'video/mp4' }));
    save('day.partner-not-sent', await ari.follow(await ari.follow(ex, 'self'), 'today'));

    const bl = await bomi.follow(await bomi.root(), 'exchanges');
    const bex = await bomi.follow(bl._embedded.exchanges[0], 'self');
    // 보미는 일기 없이 영상만 먼저 붙인다
    const bomiToday = await bomi.follow(bex, 'today');
    const clip = await bomi.follow(bomiToday, 'record', {
      body: { durationMs: 3200, recordedAt: '2026-11-28T06:10:00Z', contentType: 'video/mp4' },
    });
    await bomi.follow(clip, 'upload', { raw: Buffer.from('fake'), contentType: 'video/mp4' });
    save('day.video-only', await bomi.follow(await bomi.follow(bex, 'self'), 'today'));
    await bomi.follow(bex, 'write', { body: { body: '보미의 하루.' } });
    const day = await bomi.follow(await bomi.follow(bex, 'self'), 'today');
    save('day.both-sent', day);
    save('diary.partner', await bomi.follow(day, 'partner-diary'));
    list = await ari.follow(await ari.root(), 'exchanges');
    save('exchanges', list);
    save('exchange.completed', await ari.follow(list._embedded.exchanges[0], 'self'));

    t.clock.set('2026-11-29T01:00:00Z');
    await ari.follow(await ari.follow(list._embedded.exchanges[0], 'self'), 'write', { body: { body: '둘째 날' } });
    save('calendar', await bomi.follow(await bomi.root(), 'calendar', { params: { month: '2026-11' } }));
    save('settings', await bomi.follow(await bomi.root(), 'settings'));
    save('notifications', await ari.follow(await ari.root(), 'notifications'));

    const res = await bomi.followRaw(bex, 'write', { body: { body: Array(18).fill('줄').join('\n') }, status: 400 });
    save('error.400', res.body);
  });
});
