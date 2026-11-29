/**
 * 일기 상세 둘째 페이지: 위 상대, 아래 나. 칸 정가운데에 시각 하나만 (HH:mm 활성 / 00:00 비활성).
 * 내 칸이 비면 그 아래 '눌러서 촬영' 캡슐 칩. 영상은 소리 없이 반복 자동 재생, 재생 버튼·아래 띠 없음.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Video from 'react-native-video';
import { radius, space, type as t, useColors } from '../theme';
import { hasVideo, type Clip } from './Clip';

/** visible: 이 장이 보일 때만 재생한다 (일기 첫 장을 보는 동안 영상을 받지 않게). 기본 true. */
export function ClipPair({ clips, visible = true }: { clips: Clip[]; visible?: boolean }) {
  return (
    <View style={styles.pair}>
      {clips.map(c => (
        <ClipFrame key={c.who} clip={c} visible={visible} />
      ))}
    </View>
  );
}

export function ClipTime({ time }: { time?: string }) {
  const c = useColors();
  return time ? (
    <Text style={[t.clipTime, styles.on, { color: c.onScrim, textShadowColor: c.scrim }]}>{time}</Text>
  ) : (
    <Text style={[t.clipTime, { color: c.clipOff }]}>00:00</Text>
  );
}

export function RecordChip() {
  const c = useColors();
  return (
    <View style={[styles.chip, { backgroundColor: c.onScrim }]}>
      <Text style={[t.label, { color: c.clipEmpty }]}>눌러서 촬영</Text>
    </View>
  );
}

function ClipFrame({ clip, visible }: { clip: Clip; visible: boolean }) {
  const c = useColors();
  const name = clip.name;
  if (!hasVideo(clip)) {
    const center = (
      <View style={styles.center} pointerEvents="none">
        <ClipTime />
        {clip.who === 'me' && clip.onRecord ? <RecordChip /> : null}
      </View>
    );
    if (clip.who === 'me' && clip.onRecord) {
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}, 아직 영상 없음, 눌러서 촬영`}
          onPress={clip.onRecord}
          style={({ pressed }) => [
            styles.cell,
            styles.record,
            { backgroundColor: pressed ? c.clipEmptyHover : c.clipEmpty, borderColor: c.clipOff },
          ]}
        >
          {center}
        </Pressable>
      );
    }
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${name}, 아직 영상 없음`}
        style={[styles.cell, { backgroundColor: c.clipEmpty }]}
      >
        {center}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name} ${clip.postedAt} 영상, 눌러서 전체 화면으로 보기`}
      onPress={clip.onOpen}
      style={[styles.cell, { backgroundColor: clip.who === 'me' ? c.clipMine : c.clipPartner }]}
    >
      {clip.source ? (
        <Video
          testID={`clip-video-${clip.who}`}
          source={clip.source}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          muted
          repeat
          paused={!visible}
          playInBackground={false}
          disableFocus
        />
      ) : null}
      <View style={styles.center} pointerEvents="none">
        <ClipTime time={clip.postedAt} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pair: { flex: 1, gap: space[2], minHeight: 320 },
  cell: { flex: 1, borderRadius: radius.lg, overflow: 'hidden' },
  record: { borderWidth: 1.5, borderStyle: 'dashed' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: space[3] },
  on: { textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 12 },
  chip: {
    minHeight: 40,
    paddingHorizontal: space[4],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
