/**
 * 앱 전체가 함께 쓰는 HAL 클라이언트와 진입점. 로그인 전/후 진입점이 다르고, 화면은 그 링크에서 출발한다.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Client } from './client';
import type { Linked, Resource } from './hal';

type Root = Resource<{ signedIn?: boolean; name?: string }>;

type Session = {
  client: Client;
  /** 지금 진입점 (로그인 전이면 login · signup 링크만) */
  root: Root | null;
  status: 'loading' | 'signedOut' | 'signedIn' | 'error';
  reload: () => Promise<void>;
  signIn: (from: Linked, rel: 'login' | 'signup', body: Record<string, string>) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({
  client,
  initialRoot,
  unauthorizedRef,
  children,
}: {
  client: Client;
  /** 클라이언트가 401 을 받으면 부를 함수를 여기에 걸어 둔다 → 진입점부터 다시 */
  unauthorizedRef?: React.MutableRefObject<() => void>;
  /** 테스트·미리보기용: 진입점을 이미 알고 있을 때 */
  initialRoot?: Root;
  children: React.ReactNode;
}) {
  const [root, setRoot] = useState<Root | null>(initialRoot ?? null);
  const [status, setStatus] = useState<Session['status']>(
    initialRoot ? (initialRoot.signedIn ? 'signedIn' : 'signedOut') : 'loading',
  );
  const alive = useRef(true);

  const apply = useCallback((r: Root) => {
    if (!alive.current) {
      return;
    }
    setRoot(r);
    setStatus(r.signedIn ? 'signedIn' : 'signedOut');
  }, []);

  const reload = useCallback(async () => {
    try {
      apply(await client.root());
    } catch {
      if (alive.current) {
        setStatus('error');
      }
    }
  }, [client, apply]);

  useEffect(() => {
    if (unauthorizedRef) {
      unauthorizedRef.current = () => {
        reload();
      };
    }
  }, [unauthorizedRef, reload]);

  useEffect(() => {
    alive.current = true;
    if (!initialRoot) {
      reload();
    }
    return () => {
      alive.current = false;
    };
  }, [initialRoot, reload]);

  const value = useMemo<Session>(
    () => ({
      client,
      root,
      status,
      reload,
      signIn: async (from, rel, body) => apply(await client.signIn(from, rel, body)),
      signOut: async () => {
        await client.signOut();
        await reload();
      },
    }),
    [client, root, status, reload, apply],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) {
    throw new Error('SessionProvider 가 없어요');
  }
  return s;
}

/** 링크를 따라 자원 하나를 읽는다. load 가 바뀌면 다시 읽는다. */
export function useResource<T>(load: (() => Promise<T>) | null, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>({
    data: null,
    error: null,
    loading: !!load,
  });
  const run = useRef({ n: 0 });
  const reload = useCallback(async () => {
    if (!load) {
      setState({ data: null, error: null, loading: false });
      return;
    }
    const n = ++run.current.n;
    setState(s => ({ ...s, loading: true, error: null }));
    try {
      const data = await load();
      if (n === run.current.n) {
        setState({ data, error: null, loading: false });
      }
    } catch (error) {
      if (n === run.current.n) {
        setState(s => ({ ...s, error, loading: false }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    const r = run.current;
    reload();
    return () => {
      r.n++;
    };
  }, [reload]);
  return { ...state, reload, setData: (data: T) => setState({ data, error: null, loading: false }) };
}
