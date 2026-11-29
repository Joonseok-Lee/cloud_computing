/**
 * 서버 주소는 여기 한 곳. 앱은 `${API_ORIGIN}/api` 진입점만 알고, 나머지 주소는 응답 링크에서 받는다.
 * USE_MOCK 이 true 면 server/api-spec/examples/*.json 으로 응답하는 목 어댑터를 쓴다 (서버 없이 개발).
 */
export const API_ORIGIN = 'https://diary.example.com';

export const USE_MOCK = __DEV__;

/** 목 어댑터 응답 지연 (실제 네트워크처럼 보이게). */
export const MOCK_DELAY_MS = 150;
