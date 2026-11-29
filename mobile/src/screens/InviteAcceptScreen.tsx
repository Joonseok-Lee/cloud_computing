/**
 * 받은 초대. 공유 링크(절대 주소)를 그대로 GET 한다. 링크에 따라:
 *  accept · decline → 수락하기 / 거절하기, kakao-login → 카카오로 시작한 뒤 같은 링크를 다시,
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
import { KakaoStart } from './KakaoStart';
import {
  BackHeader,
  BottomAction,
  ErrorView,
  Loading,
  Screen,
  errorText,
} from './parts';

type Invitation = Resource<{ status: string; inviter: { name: string } }>;

export function InviteAcceptScreen({
  navigation,
  route,
}: ScreenProps<{ href: string }>) {
  const { href } = route.params;
  const { client, status } = useSession();
  const c = useColors();
  /** 나가기: 로그인했으면 교환 탭, 아니면 처음 화면 (이 화면이 첫 화면일 수 있어 뒤로가 아니라 바꿔 놓는다) */
  const signedIn = status === 'signedIn';
  const home = { index: 0, routes: [{ name: signedIn ? 'Tabs' : 'Auth' }] };
  const exit = () => navigation.reset?.(home);
  const header = (
    <BackHeader
      onBack={exit}
      backLabel={signedIn ? '교환 목록으로' : '처음으로'}
    />
  );
  const inv = useResource(() => client.get<Invitation>(href), [client, href]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const i = inv.data as Invitation | null;

  async function act(rel: 'accept' | 'decline') {
    setBusy(true);
    setError(null);
    try {
      await client.follow(i!, rel);
      navigation.reset?.({ index: 0, routes: [{ name: 'Tabs' }] });
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  if (inv.loading && !i) {
    return (
      <Screen>
        {header}
        <Loading />
      </Screen>
    );
  }
  if (inv.error || !i) {
    return (
      <Screen>
        {header}
        <ErrorView error={inv.error} onRetry={inv.reload} />
      </Screen>
    );
  }

  const name = i.inviter.name;
  const pendingForMe = hasLink(i, 'accept') || hasLink(i, 'kakao-login');

  if (!pendingForMe) {
    const title = hasLink(i, 'share')
      ? '내가 보낸 초대장이에요'
      : i.status === 'accepted'
      ? '이미 시작된 일기 교환이에요'
      : '끝난 초대장이에요';
    return (
      <Screen>
        {header}
        <View style={styles.center}>
          <EmptyState
            title={title}
            actionLabel={
              hasLink(i, 'exchange')
                ? '교환 보기'
                : signedIn
                ? '교환 목록으로'
                : '처음으로'
            }
            onAction={exit}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <ScrollView
        contentContainerStyle={styles.main}
        keyboardShouldPersistTaps="handled"
      >
        <Avatar name={name} size="lg" decorative />
        <View style={styles.copy}>
          <Text
            accessibilityRole="header"
            style={[t.display, styles.text, { color: c.ink }]}
          >
            {`${name} 님이\n일기 교환을 청했어요`}
          </Text>
          <Text style={[t.body, styles.text, { color: c.inkMuted }]}>
            {'수락하면 오늘부터 하루 한 장씩\n둘이서만 주고받아요.'}
          </Text>
        </View>
        {
          <View style={styles.stretch}>
            <SettingsGroup>
              <Feature label="줄글 일기 한 장" />
              <Feature label="5초 영상 하나" />
              <Feature label="둘만 보는 교환 달력" />
            </SettingsGroup>
          </View>
        }
        {error ? (
          <Text style={[t.caption, { color: c.clayStrong }]}>{error}</Text>
        ) : null}
      </ScrollView>
      {
        <BottomAction>
          <View style={styles.actions}>
            {hasLink(i, 'accept') ? (
              <Button block disabled={busy} onPress={() => act('accept')}>
                수락하기
              </Button>
            ) : null}
            {hasLink(i, 'decline') ? (
              <Button
                block
                variant="secondary"
                disabled={busy}
                onPress={() => act('decline')}
              >
                거절하기
              </Button>
            ) : null}
            <KakaoStart from={i} onDone={inv.reload} />
          </View>
        </BottomAction>
      }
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
  center: { flex: 1, justifyContent: 'center' },
  main: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[6],
    paddingTop: space[12],
    paddingHorizontal: space[5],
  },
  copy: { alignItems: 'center', gap: space[2] },
  text: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
  feature: {
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: space[4],
  },
  actions: { gap: space[3], paddingTop: space[3] },
});
