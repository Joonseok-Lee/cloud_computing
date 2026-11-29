import { BadGatewayException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { vi } from 'vitest';
import { KakaoClient } from './kakao.client.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('KakaoClient', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    process.env.KAKAO_APP_ID = '777';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('토큰 정보의 app_id 가 우리 앱이면 사용자 정보를 돌려준다', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { id: 42, app_id: 777, expires_in: 100 }))
      .mockResolvedValueOnce(
        json(200, { id: 42, kakao_account: { profile: { nickname: '아리' }, email: 'a@k.com', is_email_verified: true } }),
      );
    await expect(new KakaoClient().verify('tok')).resolves.toEqual({ id: '42', nickname: '아리', email: 'a@k.com' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://kapi.kakao.com/v1/user/access_token_info');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok');
  });

  it('검증되지 않은 이메일은 쓰지 않는다', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { id: 42, app_id: 777 }))
      .mockResolvedValueOnce(json(200, { id: 42, kakao_account: { email: 'a@k.com', is_email_verified: false } }));
    await expect(new KakaoClient().verify('tok')).resolves.toEqual({ id: '42', nickname: null, email: null });
  });

  it('다른 앱에서 받은 토큰은 401', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { id: 42, app_id: 999 }));
    await expect(new KakaoClient().verify('tok')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('카카오가 401 이면 401', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { code: -401 }));
    await expect(new KakaoClient().verify('tok')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('카카오가 죽었으면 502', async () => {
    fetchMock.mockRejectedValueOnce(new Error('ECONNRESET'));
    await expect(new KakaoClient().verify('tok')).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('KAKAO_APP_ID 가 없으면 503', async () => {
    delete process.env.KAKAO_APP_ID;
    await expect(new KakaoClient().verify('tok')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
