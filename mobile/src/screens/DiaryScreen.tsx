/**
 * 일기 상세. 두 장: 첫 장은 상대 일기 한 장(17줄, 스크롤 없음), 옆으로 밀면 둘째 장 영상(위 상대 · 아래 나).
 * 넘김 표시(페이지 점)는 두지 않는다. 탭 바는 숨긴다. '내 일기 쓰기'는 write 링크가 있을 때만.
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { embeddedOne, hasLink } from '../api/hal';
import { useResource, useSession } from '../api/session';
import { Button } from '../components/Button';
import { ClipPair } from '../components/ClipPair';
import type { Clip } from '../components/Clip';
import { DiaryPage } from '../components/DiaryPage';
import { formatDay, formatTime } from '../format';
import type { ScreenProps } from '../navigation/types';
import { space } from '../theme';
import { clipsOf, recordable, type Day, type Diary } from './clips';
import { BackHeader, BottomAction, ErrorView, Loading, Screen } from './parts';

export function DiaryScreen({
  navigation,
  route,
}: ScreenProps<{ href: string; partnerName: string }>) {
  const { href, partnerName } = route.params;
  const { client } = useSession();
  const { width } = useWindowDimensions();
  const day = useResource(() => client.get<Day>(href), [client, href]);
  const [clips, setClips] = useState<Clip[] | null>(null);

  useEffect(() => navigation.addListener?.('focus', () => day.reload()), [navigation, day.reload]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    if (day.data) {
      clipsOf(client, day.data as Day).then(c => alive && setClips(c));
    }
    return () => {
      alive = false;
    };
  }, [client, day.data]);

  const d = day.data as Day | null;
  const name = d?.partner.name ?? partnerName;
  const partner = embeddedOne<Diary>(d, 'partner');
  const mine = d ? recordable(d) : undefined;

  const shownClips: Clip[] | null = clips
    ? clips.map((c, i) => ({
        ...c,
        onOpen: () => navigation.navigate('Clip', { day: d, index: i }),
        onRecord: c.who === 'me' && mine ? () => navigation.navigate('Record', { diary: mine }) : undefined,
      }))
    : null;

  return (
    <Screen>
      <BackHeader title={`${name} 님과의 일기`} onBack={navigation.goBack} backLabel="교환 목록으로" />
      {day.loading && !d ? (
        <Loading />
      ) : day.error ? (
        <ErrorView error={day.error} onRetry={day.reload} />
      ) : d ? (
        <>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            style={styles.pager}
            accessibilityHint="옆으로 밀면 영상"
          >
            <View style={[styles.page, { width }]}>
              <DiaryPage
                date={formatDay(d.date)}
                author={name}
                body={partner?.body}
                footer={partner ? `${formatTime(new Date(partner.createdAt))}에 보냄` : undefined}
                emptyText={d.isToday ? `${name} 님의 오늘 일기를 기다리고 있어요` : '이날은 일기가 없어요'}
              />
            </View>
            <View style={[styles.page, { width }]}>
              {shownClips ? <ClipPair clips={shownClips} /> : null}
            </View>
          </ScrollView>
          {hasLink(d, 'write') ? (
            <BottomAction>
              <Button
                block
                onPress={() => navigation.navigate('Write', { from: d, partnerName: name, date: d.date })}
              >
                내 일기 쓰기
              </Button>
            </BottomAction>
          ) : (
            <BottomAction>
              <View />
            </BottomAction>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pager: { flex: 1 },
  page: { paddingTop: space[3], paddingHorizontal: space[5] },
});
