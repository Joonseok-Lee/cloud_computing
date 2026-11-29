/** 영상 전체 화면. 아래로 끌어 닫기, 좌우로 상대 ↔ 나, 내 영상이 없으면 촬영으로. */
import React, { useEffect, useState } from 'react';
import { StatusBar } from 'react-native';
import { useSession } from '../api/session';
import type { Resource } from '../api/hal';
import type { Clip } from '../components/Clip';
import { ClipViewer } from '../components/ClipViewer';
import { hhmm } from '../format';
import type { ScreenProps } from '../navigation/types';
import { clipsOf, recordable, type Day } from './clips';

export function ClipScreen({ navigation, route }: ScreenProps<{ day: Resource; index: number }>) {
  const day = route.params.day as Day;
  const { client } = useSession();
  const [clips, setClips] = useState<Clip[] | null>(null);
  useEffect(() => {
    let alive = true;
    clipsOf(client, day).then(c => alive && setClips(c));
    return () => {
      alive = false;
    };
  }, [client, day]);
  const mine = recordable(day);
  if (!clips) {
    return null;
  }
  return (
    <>
      <StatusBar barStyle="light-content" />
      <ClipViewer
        clips={clips}
        index={route.params.index}
        now={hhmm()}
        onClose={navigation.goBack}
        onRecord={mine ? () => navigation.replace?.('Record', { diary: mine }) : undefined}
      />
    </>
  );
}
