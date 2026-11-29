import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

export interface KakaoProfile {
  /** 카카오 회원번호 */
  id: string;
  nickname: string | null;
  /** 카카오가 검증했다고 할 때만 */
  email: string | null;
}

/**
 * 모바일 앱이 카카오 SDK 로 받은 카카오 액세스 토큰을 확인한다.
 * 1) 토큰 정보의 app_id 가 우리 앱(KAKAO_APP_ID)인지 — 다른 앱에서 받은 토큰으로 들어오지 못하게
 * 2) 그 토큰으로 사용자 정보(회원번호, 닉네임, 이메일)
 * KAKAO_API_BASE 로 주소를 바꿀 수 있다 (기본 https://kapi.kakao.com).
 */
@Injectable()
export class KakaoClient {
  protected reject(): never {
    throw new UnauthorizedException('카카오 로그인을 확인하지 못했어요');
  }

  async verify(accessToken: string): Promise<KakaoProfile> {
    const appId = process.env.KAKAO_APP_ID;
    if (!appId) throw new ServiceUnavailableException('카카오 로그인이 아직 설정되지 않았어요 (KAKAO_APP_ID)');

    const info = await this.call<{ id: number; app_id: number }>('/v1/user/access_token_info', accessToken);
    if (String(info.app_id) !== appId) this.reject();

    const me = await this.call<{
      id: number;
      properties?: { nickname?: string };
      kakao_account?: { profile?: { nickname?: string }; email?: string; is_email_verified?: boolean };
    }>('/v2/user/me', accessToken);
    if (me.id !== info.id) this.reject();

    const account = me.kakao_account ?? {};
    return {
      id: String(me.id),
      nickname: account.profile?.nickname ?? me.properties?.nickname ?? null,
      email: account.email && account.is_email_verified ? account.email : null,
    };
  }

  private async call<T>(path: string, accessToken: string): Promise<T> {
    const base = (process.env.KAKAO_API_BASE ?? 'https://kapi.kakao.com').replace(/\/+$/, '');
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, {
        headers: { authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new BadGatewayException('카카오에 연결하지 못했어요');
    }
    if (res.status === 401 || res.status === 400) this.reject();
    if (!res.ok) throw new BadGatewayException('카카오가 응답하지 않아요');
    return (await res.json()) as T;
  }
}
