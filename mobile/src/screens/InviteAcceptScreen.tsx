/**
 * 받은 초대. 공유 링크(절대 주소)를 그대로 GET 한다. 링크에 따라:
 *  accept · decline → 수락하기 / 거절하기, login · signup → 가입·로그인 후 같은 링크를 다시,
 *  exchange → 교환 보기, share · cancel → 내가 보낸 초대장.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { hasLink, type Resource } from '../api/hal';
import { useResource, useSession } from '../api/session';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { SettingsGroup } from '../components/SettingsRow';
import type { ScreenProps } from '../navigation/types';
import { space, type as t, useColors } from '../theme';
import { AuthForm, type AuthMode } from './AuthForm';
import { BottomAction, ErrorView, Loading, Screen, errorText } from './parts';

type Invitation = Resource<{ status: string; inviter: { name: string } }>;

const toExchanges = { index: 0, routes: [{ name: 'Tabs' }] };

export function InviteAcceptScreen({ navigation, route }: ScreenProps<{ href: string }>) {
  const { href } = route.params;
  const { client } = useSession();
  const c = useColors();
  const inv = useResource(() => client.get<Invitation>(href), [client, href]);
  const [auth, setAuth] = useState<AuthMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const i = inv.data as Invitation | null;

  async function act(rel: 'accept' | 'decline') {
    setBusy(true);
    setError(null);
    try {
      await client.follow(i!, rel);
      navigation.reset?.(toExchanges);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  if (inv.loading && !i) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }
  if (inv.error || !i) {
    return (
      <Screen>
        <ErrorView error={inv.error} onRetry={inv.reload} />
      </Screen>
    );
  }

  const name = i.inviter.name;
  const pendingForMe = hasLink(i, 'accept') || hasLink(i, 'login') || hasLink(i, 'signup');

  if (!pendingForMe) {
    const title = hasLink(i, 'share')
      ? '내가 보낸 초대장이에요'
      : i.status === 'accepted'
        ? '이미 시작된 일기 교환이에요'
        : '끝난 초대장이에요';
    return (
      <Screen style={styles.center}>
        <EmptyState
          title={title}
          actionLabel={hasLink(i, 'exchange') ? '교환 보기' : '교환 목록으로'}
          onAction={() => navigation.reset?.(toExchanges)}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled">
        <Avatar name={name} size="lg" decorative />
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={[t.display, styles.text, { color: c.ink }]}>
            {`${name} 님이\n일기 교환을 청했어요`}
          </Text>
          <Text style={[t.body, styles.text, { color: c.inkMuted }]}>
            {'수락하면 오늘부터 하루 한 장씩\n둘이서만 주고받아요.'}
          </Text>
        </View>
        {auth ? (
          <AuthForm from={i} initialMode={auth} onDone={() => {
              setAuth(null);
              inv.reload();
            }} />
        ) : (
          <View style={styles.stretch}>
            <SettingsGroup>
              <Feature label="줄글 일기 한 장" />
              <Feature label="5초 영상 하나" />
              <Feature label="둘만 보는 교환 달력" />
            </SettingsGroup>
          </View>
        )}
        {error ? <Text style={[t.caption, { color: c.clayStrong }]}>{error}</Text> : null}
      </ScrollView>
      {auth ? null : (
        <BottomAction>
          <View style={styles.actions}>
            {hasLink(i, 'accept') ? (
              <Button block disabled={busy} onPress={() => act('accept')}>
                수락하기
              </Button>
            ) : null}
            {hasLink(i, 'decline') ? (
              <Button block variant="secondary" disabled={busy} onPress={() => act('decline')}>
                거절하기
              </Button>
            ) : null}
            {hasLink(i, 'signup') ? (
              <Button block onPress={() => setAuth('signup')}>
                가입하고 시작하기
              </Button>
            ) : null}
            {hasLink(i, 'login') ? (
              <Button block variant="secondary" onPress={() => setAuth('login')}>
                로그인하고 시작하기
              </Button>
            ) : null}
          </View>
        </BottomAction>
      )}
    </Screen>
  );
}

function Feature({ label }: { label: string }) {
  const c = useColors();
  return (
    <View style={styles.feature}>
      <Text style={[t.body, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { justifyContent: 'center' },
  main: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[6],
    paddingTop: 96,
    paddingHorizontal: space[5],
  },
  copy: { alignItems: 'center', gap: space[2] },
  text: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
  feature: { minHeight: 56, justifyContent: 'center', paddingHorizontal: space[4] },
  actions: { gap: space[3], paddingTop: space[3] },
});
