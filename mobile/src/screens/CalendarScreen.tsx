/**
 * 달력 탭. 제목 없이 (상대가 여럿이면) 상대 고르기 → 한 달 도장 → 날짜를 누르면 그날 상대가 보낸 일기.
 * 둘 다 보낸 날 초록(both), 한쪽만 노랑(one), 없는 날 표시 없음. 달 넘김은 prev · next 링크로만.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { embedded, embeddedOne, hasLink, type Resource } from '../api/hal';
import { useResource, useSession } from '../api/session';
import { Avatar } from '../components/Avatar';
import { Badge } from '../components/Badge';
import { EmptyState } from '../components/EmptyState';
import { StampCalendar, type DayMark } from '../components/StampCalendar';
import { TAB_BAR_CLEARANCE } from '../components/TabBar';
import { clock } from '../clock';
import { formatDay, monthKey, monthOf } from '../format';
import type { ScreenProps } from '../navigation/types';
import { radius, size, space, type as t, useColors } from '../theme';
import { PARTNER_DIARY, type Diary } from './clips';
import type { Exchange } from './ExchangesScreen';
import { ErrorView, Loading, Screen } from './parts';

type Entry = Resource<{
  exchangeId: string;
  partner: { name: string };
  mineSent: boolean;
  partnerSent: boolean;
  state: 'both' | 'one';
}>;
type CalDay = Resource<{ date: string; state: 'both' | 'one' }>;
type Calendar = Resource<{ month: string }>;

export function CalendarScreen({ navigation }: ScreenProps) {
  const { client, root } = useSession();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const list = useResource(() => client.follow(root!, 'exchanges'), [client, root]);
  const exchanges = embedded<Exchange>(list.data, 'exchanges');
  const [picked, setPicked] = useState(0);
  const exchange = exchanges[picked];

  const [cal, setCal] = useState<Calendar | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [selected, setSelected] = useState<number | undefined>();
  const [busy, setBusy] = useState(false);
  /** 마지막 요청의 응답만 쓴다 (상대를 바꾸거나 빠르게 넘길 때 늦게 온 응답이 덮지 않게) */
  const seq = useRef(0);
  /** 오류에서 '다시 불러오기' 했을 때 다시 읽을 곳: 마지막으로 시도한 달 (없으면 이번 달) */
  const retry = useRef<(() => Promise<Calendar>) | null>(null);

  function cancelLoads() {
    seq.current++;
  }

  async function load(fetch: () => Promise<Calendar>) {
    const n = ++seq.current;
    retry.current = fetch;
    setError(null);
    setBusy(true);
    try {
      const r = await fetch();
      if (n === seq.current) {
        setCal(r);
      }
    } catch (e) {
      if (n === seq.current) {
        setError(e);
      }
    } finally {
      if (n === seq.current) {
        setBusy(false);
      }
    }
  }

  // 이 교환(또는 전체)의 이번 달
  useEffect(() => {
    if (!list.data) {
      return;
    }
    setSelected(undefined);
    const from = exchange ?? root!;
    load(() => client.follow<{ month: string }>(from, 'calendar') as Promise<Calendar>);
    return cancelLoads;
  }, [client, root, list.data, exchange]);

  function move(rel: 'prev' | 'next') {
    if (busy || !cal) {
      return;
    }
    setSelected(undefined);
    const from = cal;
    load(() => client.follow<{ month: string }>(from, rel) as Promise<Calendar>);
  }

  const days = embedded<CalDay>(cal, 'days');
  const entryOf = (d: CalDay | undefined) => {
    const all = embedded<Entry>(d, 'exchanges');
    // 상대를 골랐으면 그 교환의 항목만 — 없으면 그날은 그 상대와 오간 일기가 없다
    return exchange ? all.find(e => e.exchangeId === exchange.id) : all[0];
  };
  const marks = useMemo(() => {
    const m: Record<number, DayMark> = {};
    for (const d of days) {
      const n = Number(d.date.slice(8, 10));
      const e = entryOf(d);
      m[n] = d.state === 'both' ? 'both' : e?.mineSent ? 'one-me' : 'one-partner';
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cal, exchange]);

  const now = clock.now();
  const ym = cal ? monthOf(cal.month) : null;
  const today = ym && monthKey(ym.year, ym.month) === monthKey(now.getFullYear(), now.getMonth() + 1) ? now.getDate() : undefined;
  const selectedDay = ym && selected ? days.find(d => d.date === `${cal!.month}-${String(selected).padStart(2, '0')}`) : undefined;

  if (list.error || error) {
    return (
      <Screen>
        <ErrorView
          error={list.error ?? error}
          onRetry={() => {
            if (list.error) {
              list.reload();
            } else if (retry.current) {
              load(retry.current);
            }
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={[
          styles.main,
          { paddingTop: Math.max(insets.top, space[4]) + space[3], paddingBottom: TAB_BAR_CLEARANCE + insets.bottom },
        ]}
      >
        {exchanges.length > 1 ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="교환 상대" style={styles.partners}>
            {exchanges.map((e, i) => {
              const on = i === picked;
              return (
                <Pressable
                  key={e.id}
                  accessibilityRole="button"
                  accessibilityLabel={e.partner.name}
                  accessibilityState={{ selected: on }}
                  onPress={() => setPicked(i)}
                  style={[
                    styles.partner,
                    on
                      ? { borderColor: c.leafStrong, backgroundColor: c.leafSoft }
                      : { borderColor: c.line, backgroundColor: c.surfaceRaised },
                  ]}
                >
                  <Avatar name={e.partner.name} size="sm" decorative />
                  <Text style={[t.label, { color: c.ink }]}>{e.partner.name}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {!cal || !ym ? (
          <Loading />
        ) : (
          <StampCalendar
            year={ym.year}
            month={ym.month}
            days={marks}
            today={today}
            selected={selected}
            onSelect={setSelected}
            onPrev={hasLink(cal, 'prev') ? () => move('prev') : undefined}
            onNext={hasLink(cal, 'next') ? () => move('next') : undefined}
          />
        )}
        {list.data && exchanges.length === 0 ? (
          <EmptyState
            compact
            title="교환을 시작하면 여기에 도장이 찍혀요"
            actionLabel={hasLink(root, 'invitations') ? '초대하기' : undefined}
            onAction={() => navigation.navigate('Invite')}
          />
        ) : null}
        {cal && selected ? (
          <DayCard
            key={`${cal.month}-${selected}`}
            date={`${cal.month}-${String(selected).padStart(2, '0')}`}
            entry={entryOf(selectedDay)}
            onRead={(href, partnerName) => navigation.navigate('Diary', { href, partnerName })}
          />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/** 고른 날: 그 날 링크(day)를 따라 상대가 보낸 일기(_embedded.partner) 두 줄 + 읽기. */
function DayCard({
  date,
  entry,
  onRead,
}: {
  date: string;
  entry?: Entry;
  onRead: (href: string, partnerName: string) => void;
}) {
  const { client } = useSession();
  const c = useColors();
  const day = useResource(
    entry && entry.partnerSent && hasLink(entry, 'day') ? () => client.follow(entry, 'day') : null,
    [client, entry],
  );
  const partner = embeddedOne<Diary>(day.data, PARTNER_DIARY);
  return (
    <View
      accessibilityLabel={`${formatDay(date)} 일기`}
      style={[styles.card, { backgroundColor: c.surfaceRaised }]}
    >
      <View style={styles.cardHead}>
        <Text style={[t.label, styles.grow, { color: c.ink }]}>{formatDay(date)}</Text>
        {entry?.state === 'both' ? <Badge tone="leaf">교환 완료</Badge> : null}
      </View>
      {day.loading ? null : partner && entry ? (
        <>
          <Text numberOfLines={2} style={[t.diaryBody, { color: c.inkMuted }]}>
            {partner.body}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${entry.partner.name} 님의 일기 읽기`}
            onPress={() => onRead(entry._links.day!.href, entry.partner.name)}
            style={styles.read}
          >
            <Text style={[t.label, { color: c.leafStrong }]}>{entry.partner.name} 님의 일기 읽기</Text>
          </Pressable>
        </>
      ) : (
        <Text style={[t.body, { color: c.inkMuted }]}>이날은 일기가 없어요</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  main: { gap: space[3], paddingHorizontal: space[5] },
  partners: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  partner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: size.touchIos,
    paddingLeft: 6,
    paddingRight: space[3],
    borderWidth: 1.5,
    borderRadius: radius.full,
  },
  card: { gap: space[2], padding: space[4], borderRadius: radius.lg },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  grow: { flex: 1 },
  read: { alignSelf: 'flex-start', minHeight: size.touchIos, justifyContent: 'center' },
});
