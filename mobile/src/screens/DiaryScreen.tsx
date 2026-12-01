/**
 * 일기 상세. 두 장: 첫 장은 상대 일기 한 장(17줄, 스크롤 없음), 옆으로 밀면 둘째 장 영상(위 상대 · 아래 나).
 * 넘김은 네이티브 페이저(SwipePager). 넘김 표시(페이지 점)는 두지 않는다.
 * 머리(뒤로 버튼·이름)만 고정이고, 그 아래 전부(종이·'내 일기 쓰기')가 첫 장이라 어디서 밀어도 넘어간다.
 * 상대가 아직 안 보낸 날에도 둘째 장은 늘 있고, 영상 칸은 영상을 받기 전부터 빈 칸으로 그린다.
 * 탭 바는 숨긴다. '내 일기 쓰기'는 write 링크가 있을 때만.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { embeddedOne, hasLink } from '../api/hal';
import { useResource, useSession } from '../api/session';
import { Button } from '../components/Button';
import { ClipPair } from '../components/ClipPair';
import type { Clip } from '../components/Clip';
import { DiaryPage } from '../components/DiaryPage';
import { SwipePager } from '../components/SwipePager';
import { formatDay, formatTime } from '../format';
import type { ScreenProps } from '../navigation/types';
import { space } from '../theme';
import {
  PARTNER_DIARY,
  clipsOf,
  emptyClips,
  recordable,
  type Day,
  type Diary,
} from './clips';
import { BackHeader, BottomAction, ErrorView, Loading, Screen } from './parts';

export function DiaryScreen({
  navigation,
  route,
}: ScreenProps<{ href: string; partnerName: string }>) {
  const { href, partnerName } = route.params;
  const { client } = useSession();
  const insets = useSafeAreaInsets();
  const day = useResource(() => client.get<Day>(href), [client, href]);
  const [clips, setClips] = useState<Clip[] | null>(null);

  // 쓰기·촬영에서 돌아오면 다시 읽는다
  const reloadDay = day.reload;
  useEffect(
    () => navigation.addListener?.('focus', () => reloadDay()),
    [navigation, reloadDay],
  );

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
  const partner = embeddedOne<Diary>(d, PARTNER_DIARY);
  const mine = d ? recordable(d) : undefined;

  const shownClips: Clip[] | null = d
    ? (clips ?? emptyClips(d)).map((c, i) => ({
        ...c,
        onOpen: () => navigation.navigate('Clip', { day: d, index: i }),
        onRecord:
          c.who === 'me' && mine
            ? () => navigation.navigate('Record', mine)
            : undefined,
      }))
    : null;

  const header = (
    <BackHeader
      title={`${name} 님과의 일기`}
      onBack={navigation.goBack}
      backLabel="교환 목록으로"
    />
  );

  return (
    <Screen>
      {day.loading && !d ? (
        <>
          {header}
          <Loading />
        </>
      ) : day.error ? (
        <>
          {header}
          <ErrorView error={day.error} onRetry={day.reload} />
        </>
      ) : d ? (
        // 한 번 밀면 한 번만: 영상 장에 있는 동안은 화면 뒤로가기 제스처를 꺼 두어,
        // 오른쪽으로 밀면 일기 장으로만 돌아온다. 교환 목록으로는 첫 장에서 OS 뒤로가기로.
        <SwipePager
          testID="diary-pager"
          onBackGestureChange={enabled =>
            navigation.setOptions?.({ gestureEnabled: enabled })
          }
          header={header}
        >
          <View style={styles.first}>
            <View style={styles.page}>
              <DiaryPage
                date={formatDay(d.date)}
                author={name}
                body={partner?.body}
                footer={
                  partner
                    ? `${formatTime(new Date(partner.createdAt))}에 보냄`
                    : undefined
                }
                emptyText={
                  d.isToday
                    ? `${name} 님의 오늘 일기를 기다리고 있어요`
                    : '이날은 일기가 없어요'
                }
              />
            </View>
            <BottomAction>
              {hasLink(d, 'write') ? (
                <Button
                  block
                  onPress={() =>
                    navigation.navigate('Write', {
                      from: d,
                      partnerName: name,
                      date: d.date,
                    })
                  }
                >
                  내 일기 쓰기
                </Button>
              ) : (
                <View />
              )}
            </BottomAction>
          </View>
          {(visible: boolean) => (
            // 아래 칸이 홈 인디케이터·화면 모서리 곡률에 잘리지 않게 아래 안전 영역 위에서 끝낸다 (첫 장의 아래 버튼 줄과 같은 여백)
            <View
              testID="clip-page"
              style={[
                styles.page,
                { paddingBottom: Math.max(insets.bottom, space[4]) },
              ]}
            >
              {shownClips ? (
                <ClipPair clips={shownClips} visible={visible} />
              ) : null}
            </View>
          )}
        </SwipePager>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  first: { flex: 1 },
  page: { flex: 1, paddingTop: space[3], paddingHorizontal: space[5] },
});
