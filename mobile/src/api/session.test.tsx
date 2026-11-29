import React, { useRef } from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { createClient } from './client';
import { SessionProvider, useSession } from './session';
import { memoryTokenStore } from './tokenStore';
import rootSignedIn from '../../../server/api-spec/examples/root.signed-in.json';
import rootAnonymous from '../../../server/api-spec/examples/root.anonymous.json';

function Status() {
  const { status, client, root } = useSession();
  return (
    <Text
      onPress={() => {
        client.follow(root!, 'exchanges').catch(() => {});
      }}
    >
      {status}
    </Text>
  );
}

it('401 을 받으면 토큰을 지우고 진입점부터 다시 (로그인 전으로)', async () => {
  const tokens = memoryTokenStore('t');
  let holder: React.MutableRefObject<() => void> | null = null;
  const transport = jest.fn(async (req: { url: string; headers: Record<string, string> }) => {
    if (req.url.endsWith('/api')) {
      return { status: 200, body: req.headers.Authorization ? rootSignedIn : rootAnonymous };
    }
    return { status: 401, body: { statusCode: 401, message: 'Unauthorized' } };
  });
  function Harness() {
    const ref = useRef<() => void>(() => {});
    holder = ref;
    const client = React.useMemo(
      () => createClient({ origin: 'https://x', transport, tokens, onUnauthorized: () => ref.current() }),
      [],
    );
    return (
      <SessionProvider client={client} unauthorizedRef={ref}>
        <Status />
      </SessionProvider>
    );
  }
  await render(<Harness />);
  expect(await screen.findByText('signedIn')).toBeOnTheScreen();
  expect(holder).not.toBeNull();
  await act(async () => {
    screen.getByText('signedIn').props.onPress();
  });
  expect(await screen.findByText('signedOut')).toBeOnTheScreen();
  expect(await tokens.get()).toBeNull();
});
