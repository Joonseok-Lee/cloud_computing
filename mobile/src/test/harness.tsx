/* 화면 테스트 도우미: 정해 둔 응답만 돌려주는 클라이언트 + 가짜 navigation. */
import React from 'react';
import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createClient, type Request, type Transport } from '../api/client';
import { SessionProvider } from '../api/session';
import { memoryTokenStore } from '../api/tokenStore';
import { ThemeProvider } from '../theme';
import rootSignedIn from '../../../server/api-spec/examples/root.signed-in.json';

export const ORIGIN = 'https://diary.example.com';

export type Routes = Record<string, unknown | ((req: Request) => { status: number; body?: unknown })>;

/** routes: { 'GET /api/exchanges': body, 'POST /api/x': req => ({status, body}) } */
export function routeTransport(routes: Routes) {
  const calls: Request[] = [];
  const transport: Transport = async req => {
    calls.push(req);
    const path = req.url.replace(ORIGIN, '');
    const key = `${req.method} ${path}`;
    const hit = routes[key];
    if (hit === undefined) {
      return { status: 404, body: { statusCode: 404, message: `없음: ${key}` } };
    }
    if (typeof hit === 'function') {
      const r = (hit as (q: Request) => { status: number; body?: unknown })(req);
      return { status: r.status, body: r.body ?? null };
    }
    return { status: 200, body: JSON.parse(JSON.stringify(hit)) };
  };
  return { calls, transport };
}

export function fakeNavigation() {
  return {
    navigate: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
    goBack: jest.fn(),
    popToTop: jest.fn(),
    reset: jest.fn(),
    setOptions: jest.fn(),
    addListener: jest.fn(() => () => {}),
  };
}

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

export async function renderScreen(
  ui: React.ReactElement,
  routes: Routes,
  opts: { root?: object; signedOut?: boolean } = {},
) {
  const { calls, transport } = routeTransport(routes);
  const client = createClient({
    origin: ORIGIN,
    transport,
    tokens: memoryTokenStore(opts.signedOut ? null : 'test-token'),
  });
  const root = (opts.root ?? rootSignedIn) as never;
  const utils = await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <SessionProvider client={client} initialRoot={root}>
          {ui}
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { ...utils, calls, client };
}

/** 객체에서 키를 뺀 복사본 (테스트 픽스처를 고칠 때) */
export function without<T extends object>(o: T, ...keys: string[]): T {
  const copy = { ...o } as Record<string, unknown>;
  for (const k of keys) {
    delete copy[k];
  }
  return copy as T;
}
