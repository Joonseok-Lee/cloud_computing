/**
 * 서버 주소는 mobile/app.json 의 apiOrigin 한 곳에 둔다 (Android 빌드도 같은 파일을 읽고, iOS 빌드 설정 API_HOST 는
 * src/config.test.ts 가 같은 호스트인지 확인한다). 배포한 서버의 https://<DOMAIN> 으로 바꾼다.
 * 앱은 `${API_ORIGIN}/api` 진입점만 알고, 나머지 주소는 응답 링크에서 받는다.
 *
 * useMock 을 true 로 하면 개발 빌드에서만 server/api-spec/examples/*.json 목 어댑터를 쓴다 (서버 없이 화면 확인).
 */
import appJson from '../app.json';

export const API_ORIGIN: string = appJson.apiOrigin;

export const USE_MOCK: boolean = __DEV__ && appJson.useMock === true;

/** 목 어댑터 응답 지연 (실제 네트워크처럼 보이게). */
export const MOCK_DELAY_MS = 150;
