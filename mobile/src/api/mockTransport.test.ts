import { createClient } from './client';
import { embedded, hasLink } from './hal';
import { createMockTransport } from './mockTransport';
import { memoryTokenStore } from './tokenStore';

const ORIGIN = 'https://diary.example.com';

function setup() {
  return createClient({
    origin: ORIGIN,
    transport: createMockTransport(),
    tokens: memoryTokenStore(),
  });
}

describe('목 어댑터 (server/api-spec/examples)', () => {
  it('진입점부터 링크만 따라 가입 → 교환 목록 → 오늘', async () => {
    const client = setup();
    const anon = await client.root();
    expect(anon.signedIn).toBe(false);
    const root = await client.signIn(anon, 'signup', {
      email: 'a@b.c',
      password: '12345678',
      name: '아리',
    });
    expect(root.signedIn).toBe(true);
    const list = await client.follow(root, 'exchanges');
    const [first] = embedded(list, 'exchanges');
    expect(first).toMatchObject({ statusLabel: '교환 완료' });
    const day = await client.follow(first, 'today');
    expect(hasLink(day, 'partner')).toBe(true);
  });

  it('오늘 일기를 쓰면 교환에서 write 가 사라진다', async () => {
    const client = setup();
    const root = await client.signIn(await client.root(), 'login', {
      email: 'a@b.c',
      password: 'x',
    });
    const list = await client.follow(root, 'exchanges');
    const ex = await client.follow(embedded(list, 'exchanges')[0], 'self');
    expect(hasLink(ex, 'write')).toBe(true);
    const diary = await client.follow(ex, 'write', { body: { body: '오늘' } });
    expect(diary.body).toBe('오늘');
    const again = await client.follow(ex, 'self');
    expect(hasLink(again, 'write')).toBe(false);
  });

  it('영상: record → upload → ready', async () => {
    const client = setup();
    await client.signIn(await client.root(), 'login', { email: 'a', password: 'b' });
    const diary = {
      _links: { record: { href: '/api/diaries/d1/video', method: 'POST' } },
    };
    const video = await client.follow(diary, 'record', {
      body: { durationMs: 4800, recordedAt: '2026-11-28T05:07:00.000Z', contentType: 'video/mp4' },
    });
    expect(video.status).toBe('awaiting_upload');
    const ready = await client.upload(video, 'upload', 'bytes');
    expect(ready.status).toBe('ready');
    expect(hasLink(ready, 'content')).toBe(true);
  });

  it('초대장 share 링크(절대 주소)는 로그인 여부에 따라 다른 행동을 준다', async () => {
    const client = setup();
    const share = `${ORIGIN}/api/invitations/x3X575enVqKvdupi-5DPsDPn`;
    const guest = await client.get(share);
    expect(hasLink(guest, 'signup')).toBe(true);
    expect(hasLink(guest, 'accept')).toBe(false);
    await client.signIn(guest, 'login', { email: 'a', password: 'b' });
    const invitee = await client.get(share);
    expect(hasLink(invitee, 'accept')).toBe(true);
    const accepted = await client.follow(invitee, 'accept');
    expect(accepted.status).toBe('accepted');
    expect(hasLink(accepted, 'exchange')).toBe(true);
  });

  it('달력 템플릿 링크를 따라간다', async () => {
    const client = setup();
    const root = await client.signIn(await client.root(), 'login', { email: 'a', password: 'b' });
    const cal = await client.follow(root, 'calendar', { params: { month: '2026-11' } });
    expect(cal.month).toBe('2026-11');
    expect(embedded(cal, 'days')).toHaveLength(2);
  });

  it('없는 주소는 404', async () => {
    const client = setup();
    await expect(client.get('/api/nope')).rejects.toMatchObject({ status: 404 });
  });
});
