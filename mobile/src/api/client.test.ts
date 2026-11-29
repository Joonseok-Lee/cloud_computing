import { ApiError, createClient, type Transport } from './client';
import { memoryTokenStore } from './tokenStore';
import rootAnonymous from '../../../server/api-spec/examples/root.anonymous.json';
import rootSignedIn from '../../../server/api-spec/examples/root.signed-in.json';
import token from '../../../server/api-spec/examples/token.json';
import exchange from '../../../server/api-spec/examples/exchange.write-available.json';
import error400 from '../../../server/api-spec/examples/error.400.json';

const ORIGIN = 'https://diary.example.com';

function recorder(responses: Array<{ status: number; body?: unknown }>) {
  const calls: Parameters<Transport>[0][] = [];
  const transport: Transport = async req => {
    calls.push(req);
    const r = responses.shift();
    if (!r) {
      throw new Error('응답이 더 없음');
    }
    return { status: r.status, body: r.body ?? null };
  };
  return { calls, transport };
}

describe('HAL 클라이언트', () => {
  it('진입점은 설정한 주소 하나에서 GET 한다', async () => {
    const { calls, transport } = recorder([{ status: 200, body: rootAnonymous }]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore() });
    const root = await client.root();
    expect(root.signedIn).toBe(false);
    expect(calls[0]).toMatchObject({ method: 'GET', url: `${ORIGIN}/api` });
  });

  it('링크의 method 와 본문으로 따라가고, 상대 주소는 origin 에 붙인다', async () => {
    const { calls, transport } = recorder([{ status: 200, body: token }]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore() });
    await client.follow(rootAnonymous, 'kakao-login', { body: { accessToken: 'kakao' } });
    expect(calls[0]).toMatchObject({
      method: 'POST',
      url: `${ORIGIN}${rootAnonymous._links['kakao-login'].href}`,
      body: JSON.stringify({ accessToken: 'kakao' }),
    });
    expect(calls[0].headers['Content-Type']).toBe('application/json');
  });

  it('없는 rel 을 따라가려 하면 바로 실패한다 (주소를 지어내지 않는다)', async () => {
    const { calls, transport } = recorder([]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore() });
    await expect(client.follow(rootAnonymous, 'exchanges')).rejects.toThrow(
      /exchanges/,
    );
    expect(calls).toHaveLength(0);
  });

  it('로그인하면 토큰을 저장하고 이후 요청에 Bearer 로 붙인다', async () => {
    const { calls, transport } = recorder([
      { status: 200, body: token },
      { status: 200, body: rootSignedIn },
    ]);
    const tokens = memoryTokenStore();
    const client = createClient({ origin: ORIGIN, transport, tokens });
    const root = await client.signIn(rootAnonymous, 'kakao-login', { accessToken: 'kakao' });
    expect(await tokens.get()).toBe(token.accessToken);
    expect(root.signedIn).toBe(true);
    expect(calls[1].headers.Authorization).toBe(`Bearer ${token.accessToken}`);
    expect(calls[1].url).toBe(`${ORIGIN}/api`);
  });

  it('templated 링크는 params 로 채운다', async () => {
    const { calls, transport } = recorder([{ status: 200, body: {} }]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore() });
    await client.follow(exchange, 'calendar', { params: { month: '2026-10' } });
    expect(calls[0].url).toBe(`${ORIGIN}${exchange._links.calendar.href.replace('{?month}', '?month=2026-10')}`);
  });

  it('절대 주소(share)는 그대로 쓴다', async () => {
    const { calls, transport } = recorder([{ status: 200, body: {} }]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore() });
    await client.get('https://other.example.com/api/invitations/x');
    expect(calls[0].url).toBe('https://other.example.com/api/invitations/x');
  });

  it('오류는 ApiError 로, message 는 늘 배열로 바꾼다', async () => {
    const { transport } = recorder([
      { status: 400, body: error400 },
      { status: 409, body: { statusCode: 409, message: '이미 했어요', error: 'Conflict' } },
    ]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore() });
    const e1 = await client.follow(exchange, 'write', { body: { body: 'x' } }).catch(e => e);
    expect(e1).toBeInstanceOf(ApiError);
    expect(e1.status).toBe(400);
    expect(e1.messages).toEqual(['body: 일기는 한 장에 17줄까지예요']);
    const e2 = await client.follow(exchange, 'write', { body: { body: 'x' } }).catch(e => e);
    expect(e2.messages).toEqual(['이미 했어요']);
  });

  it('401 이면 토큰을 지우고 알린다', async () => {
    const { transport } = recorder([
      { status: 401, body: { statusCode: 401, message: 'Unauthorized' } },
    ]);
    const tokens = memoryTokenStore('old');
    const onUnauthorized = jest.fn();
    const client = createClient({ origin: ORIGIN, transport, tokens, onUnauthorized });
    await expect(client.root()).rejects.toBeInstanceOf(ApiError);
    expect(await tokens.get()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalled();
  });

  it('204 는 null 을 돌려준다', async () => {
    const { transport } = recorder([{ status: 204 }]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore() });
    const video = { _links: { remove: { href: '/api/videos/1', method: 'DELETE' } } };
    await expect(client.follow(video, 'remove')).resolves.toBeNull();
  });

  it('영상 바이트는 upload.type 을 Content-Type 으로 PUT 한다', async () => {
    const { calls, transport } = recorder([{ status: 200, body: {} }]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore('t') });
    const video = {
      _links: {
        upload: { href: '/api/videos/1/content', method: 'PUT', type: 'video/mp4' },
      },
    };
    const bytes = { fake: 'blob' };
    await client.upload(video, 'upload', bytes);
    expect(calls[0]).toMatchObject({
      method: 'PUT',
      url: `${ORIGIN}/api/videos/1/content`,
      body: bytes,
    });
    expect(calls[0].headers['Content-Type']).toBe('video/mp4');
    expect(calls[0].headers.Authorization).toBe('Bearer t');
  });

  it('영상 재생용 주소와 헤더를 만든다', async () => {
    const { transport } = recorder([]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore('t') });
    const src = await client.media({
      _links: { content: { href: '/api/videos/1/content', type: 'video/mp4' } },
    }, 'content');
    expect(src).toEqual({
      uri: `${ORIGIN}/api/videos/1/content`,
      headers: { Authorization: 'Bearer t' },
    });
  });

  it('다른 호스트의 절대 주소에는 Bearer 토큰을 붙이지 않는다', async () => {
    const { calls, transport } = recorder([{ status: 200, body: {} }, { status: 200, body: {} }]);
    const client = createClient({ origin: ORIGIN, transport, tokens: memoryTokenStore('secret') });
    await client.get('https://evil.example/api/invitations/x');
    expect(calls[0].headers.Authorization).toBeUndefined();
    await client.get(`${ORIGIN}/api/invitations/x`);
    expect(calls[1].headers.Authorization).toBe('Bearer secret');
  });
});
