import { API_ORIGIN, MOCK_DELAY_MS, USE_MOCK } from '../config';
import { createClient, fetchTransport, type Transport } from './client';
import { keychainTokenStore } from './tokenStore';

function transport(): Transport {
  if (__DEV__ && USE_MOCK) {
    // 개발 빌드에서만 examples/*.json 목 어댑터를 싣는다 (릴리스 번들에서는 이 갈래가 빠진다)
    const { createMockTransport } = require('./mockTransport') as typeof import('./mockTransport');
    return createMockTransport({ delayMs: MOCK_DELAY_MS });
  }
  return fetchTransport;
}

/** 앱이 쓰는 클라이언트 하나. 서버 주소는 src/config.ts. */
export function createAppClient(onUnauthorized?: () => void) {
  return createClient({
    origin: API_ORIGIN,
    transport: transport(),
    tokens: keychainTokenStore,
    onUnauthorized,
  });
}
