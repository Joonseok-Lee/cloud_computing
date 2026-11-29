/**
 * 새 교환: 내 '일기 교환 초대장' 카드를 가운데, '복사'는 링크 바로 옆, 아래 '링크 공유하기'(기기 공유 시트).
 * 열 때마다 create 링크로 새 초대장을 만든다 (1:1 이라 한 사람에 한 장). 설명 문단 없음.
 */
import React from 'react';
import { AccessibilityInfo, Share, StyleSheet, Text, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { embedded, hasLink, link, type Resource } from '../api/hal';
import { useResource, useSession } from '../api/session';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import type { ScreenProps } from '../navigation/types';
import { radius, space, type as t, useColors } from '../theme';
import { BackHeader, BottomAction, ErrorView, Loading, Screen } from './parts';

type Invitation = Resource<{ code: string; title: string; status: string; inviter: { name: string } }>;

export function InviteScreen({ navigation }: ScreenProps) {
  const { client, root } = useSession();
  const c = useColors();
  const me = useResource(() => client.follow<{ name: string }>(root!, 'me'), [client, root]);
  // 교환은 1:1 이라 초대장 한 장은 한 사람 몫이다 — 열 때마다 create 로 새로 만든다.
  // (create 링크가 없을 때만 보낸 초대장 중 아직 기다리는 것을 보여 준다)
  const inv = useResource(async () => {
    const list = await client.follow(root!, 'invitations');
    if (hasLink(list, 'create')) {
      return client.follow<Invitation>(list, 'create');
    }
    const sent = embedded<Invitation>(list, 'invitations').find(i => i.status === 'pending' && hasLink(i, 'share'));
    if (!sent) {
      throw new Error('초대장을 만들 수 없어요');
    }
    return sent;
  }, [client, root]);

  const invitation = inv.data as Invitation | null;
  const share = link(invitation, 'share')?.href;
  const name = me.data?.name ?? invitation?.inviter.name ?? '';
  const preview = `${name} 님의 일기 교환 초대`;

  function copy() {
    if (share) {
      Clipboard.setString(share);
      AccessibilityInfo.announceForAccessibility('링크를 복사했어요');
    }
  }

  function openShareSheet() {
    if (share) {
      Share.share({ title: preview, message: `${preview}\n${share}`, url: share }, { dialogTitle: preview });
    }
  }

  return (
    <Screen>
      <BackHeader onBack={navigation.goBack} backLabel="교환 목록으로" />
      {inv.loading && !invitation ? (
        <Loading />
      ) : inv.error ? (
        <ErrorView error={inv.error} onRetry={inv.reload} />
      ) : invitation ? (
        <>
          <View style={styles.main}>
            <View
              accessibilityLabel="내 일기 교환 초대장"
              style={[styles.card, { backgroundColor: c.surfaceRaised, shadowColor: c.shadow }]}
            >
              <Avatar name={name} size="lg" />
              <Text style={[t.title, { color: c.ink }]}>{invitation.title}</Text>
              {share ? (
                <View style={[styles.linkRow, { backgroundColor: c.surface }]}>
                  <Text numberOfLines={1} ellipsizeMode="middle" style={[t.mono, styles.grow, { color: c.inkMuted }]}>
                    {share.replace(/^https?:\/\//, '')}
                  </Text>
                  <Button variant="quiet" onPress={copy}>
                    복사
                  </Button>
                </View>
              ) : null}
            </View>
          </View>
          {share ? (
            <BottomAction>
              <Button block onPress={openShareSheet}>
                링크 공유하기
              </Button>
            </BottomAction>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  main: { flex: 1, justifyContent: 'center', paddingHorizontal: space[5], paddingBottom: 72 },
  card: {
    alignItems: 'center',
    gap: space[3],
    paddingTop: space[8],
    paddingHorizontal: space[5],
    paddingBottom: space[4],
    borderRadius: radius.lg,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 3,
  },
  linkRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    marginTop: space[3],
    paddingVertical: space[1],
    paddingRight: space[1],
    paddingLeft: space[4],
    borderRadius: radius.md,
  },
  grow: { flex: 1, minWidth: 0 },
});
