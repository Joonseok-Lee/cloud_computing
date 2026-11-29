/**
 * 카카오 SDK 어댑터. @react-native-seoul/kakao-login 을 이 파일 한 곳에서만 쓴다 — 테스트는 jest/setup.js 에서 바꿔 끼운다.
 * 네이티브 앱 키는 JS 가 아니라 빌드 설정 KAKAO_APP_KEY 하나로 넣는다 (README 참고).
 */
import { login } from '@react-native-seoul/kakao-login';

/** 사용자가 카카오 창을 닫음 — 오류 문구 없이 그대로 둔다. */
export class KakaoCancelled extends Error {}

/** 카카오톡(없으면 카카오계정)으로 로그인해 카카오 액세스 토큰을 받는다. */
export async function kakaoAccessToken(): Promise<string> {
  try {
    const token = await login();
    return token.accessToken;
  } catch (e) {
    const msg = String((e as { code?: string; message?: string })?.code ?? (e as Error)?.message ?? '');
    if (/cancel/i.test(msg)) {
      throw new KakaoCancelled(msg);
    }
    throw e;
  }
}
