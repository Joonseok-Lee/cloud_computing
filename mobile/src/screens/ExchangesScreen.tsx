/**
 * 교환 탭. 제목·날짜·개수 없이 상대 줄만. 오른쪽 위 글자 버튼 '새 교환' 하나 (invitations 링크가 있을 때).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { embedded, embeddedOne, hasLink, type Resource } from '../api/hal';
import { useResource, useSession } from '../api/session';
import { EmptyState } from '../components/EmptyState';
import { ExchangeRow } from '../components/ExchangeRow';
import { TAB_BAR_CLEARANCE } from '../components/TabBar';
import { firstLine, formatListTime } from '../format';
import type { ScreenProps } from '../navigation/types';
import { radius, size, space, type as t, useColors } from '../theme';
import { MY_DIARY, PARTNER_DIARY } from './clips';
import { ErrorView, Loading, Screen } from './parts';

export type Exchange = Resource<{
  id: string;
  partner: { id: string; name: string };
  lastDiaryAt: string | null;
  today: { date: string; mineSent: boolean; partnerSent: boolean };
  status: 'completed' | null;
  statusLabel: string | null;
}>;

type Diary = Resource<{ body: string }>;

export function ExchangesScreen({ navigation }: ScreenProps) {
  const { client, root } = useSession();
  const insets = useSafeAreaInsets();
  const list = useResource(() => client.follow(root!, 'exchanges'), [client, root]);

  useEffect(() => navigation.addListener?.('focus', () => list.reload()), [navigation, list.reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = embedded<Exchange>(list.data, 'exchanges');
  const canInvite = hasLink(list.data, 'invitations');
  const invite = () => navigation.navigate('Invite');

  return (
    <Screen>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, space[4]) + space[1] }]}>
        {canInvite ? <TextAction label="새 교환" onPress={invite} /> : <View style={styles.headerSpace} />}
      </View>
      {list.loading && !list.data ? (
        <Loading />
      ) : list.error ? (
        <ErrorView error={list.error} onRetry={list.reload} />
      ) : rows.length === 0 ? (
        <View style={[styles.empty, { paddingBottom: TAB_BAR_CLEARANCE }]}>
          <EmptyState
            title="아직 일기를 주고받는 사람이 없어요"
            description="한 사람을 초대하면 오늘부터 하루 한 장씩 주고받아요."
            actionLabel={canInvite ? '초대하기' : undefined}
            onAction={invite}
          />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={r => r.id}
          contentContainerStyle={{ paddingBottom: TAB_BAR_CLEARANCE + insets.bottom }}
          renderItem={({ item }) => (
            <Row
              exchange={item}
              onPress={
                hasLink(item, 'today')
                  ? () =>
                      navigation.navigate('Diary', {
                        href: item._links.today!.href,
                        partnerName: item.partner.name,
                      })
                  : undefined
              }
            />
          )}
        />
      )}
    </Screen>
  );
}

/** 한 줄. 미리보기는 그 교환의 오늘(today)을 따라가 상대 일기 첫 줄, 없으면 "나: " + 내 일기 첫 줄. */
function Row({ exchange, onPress }: { exchange: Exchange; onPress?: () => void }) {
  const { client } = useSession();
  const someone = exchange.today.mineSent || exchange.today.partnerSent;
  const [preview, setPreview] = useState<string>(someone ? '' : '아직 오늘의 일기가 없어요');

  const load = useCallback(async () => {
    if (!someone || !hasLink(exchange, 'today')) {
      return;
    }
    try {
      const day = await client.follow(exchange, 'today');
      const partner = embeddedOne<Diary>(day, PARTNER_DIARY);
      const mine = embeddedOne<Diary>(day, MY_DIARY);
      setPreview(partner ? firstLine(partner.body) : mine ? `나: ${firstLine(mine.body)}` : '아직 오늘의 일기가 없어요');
    } catch {
      setPreview('');
    }
  }, [client, exchange, someone]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ExchangeRow
      name={exchange.partner.name}
      preview={preview}
      time={formatListTime(exchange.lastDiaryAt)}
      status={exchange.status === 'completed' ? 'done' : undefined}
      statusLabel={exchange.statusLabel ?? undefined}
      onPress={onPress}
    />
  );
}

export function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.textAction, pressed && { backgroundColor: c.leafSoft }]}
    >
      <Text style={[t.label, { color: c.leafStrong }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: space[3],
    paddingBottom: space[1],
  },
  headerSpace: { height: size.touchIos },
  textAction: {
    minHeight: size.touchIos,
    paddingHorizontal: space[3],
    borderRadius: radius.md,
    justifyContent: 'center',
  },
  empty: { flex: 1, justifyContent: 'center' },
});
