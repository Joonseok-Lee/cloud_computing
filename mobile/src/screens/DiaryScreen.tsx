/**
 * 일기 상세. 두 장: 첫 장은 상대 일기 한 장(17줄, 스크롤 없음), 옆으로 밀면 둘째 장 영상(위 상대 · 아래 나).
 * 넘김 표시(페이지 점)는 두지 않는다. 머리·아래 버튼까지 화면 전체에서 옆으로 밀 수 있다.
 * 탭 바는 숨긴다. '내 일기 쓰기'는 write 링크가 있을 때만.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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

  const shownClips: Clip[] | null = clips
    ? clips.map((c, i) => ({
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
        // 머리·종이·아래 버튼까지 화면 전체가 넘김 영역
        // 한 번 밀면 한 번만: 첫 장에서 오른쪽 = 교환 목록, 영상 장에서 오른쪽 = 일기 장 (화면 뒤로가기는 꺼 둠)
        <SwipePager
          testID="diary-pager"
          onBack={navigation.goBack}
          onBackGestureChange={enabled =>
            navigation.setOptions?.({ gestureEnabled: enabled })
          }
          header={header}
          footer={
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
          }
        >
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
          {(visible: boolean) => (
            <View style={styles.page}>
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
  page: { flex: 1, paddingTop: space[3], paddingHorizontal: space[5] },
});
