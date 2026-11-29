/**
 * 영상 촬영. 카메라가 화면 전체(full frame). 위에 녹화 진행 막대와 '뒤로', 아래에 '다시 찍기' · 녹화 버튼 · '완료'를
 * 바탕 띠 없이 얹는다(글자 그림자만). 안내 문구 없음. 5초가 되면 저절로 멈춘다.
 * 완료 = 그 날의 record 링크로 메타데이터 → 받은 영상의 upload 링크로 파일 바이트. 내 일기를 안 써도 된다.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasLink, type Resource } from '../api/hal';
import { useSession } from '../api/session';
import { Icon } from '../components/Icon';
import {
  CameraPreview,
  VIDEO_CONTENT_TYPE,
  useCameraReady,
  type CameraPreviewHandle,
  type Recording,
} from '../native/camera';
import { readFile } from '../native/files';
import type { ScreenProps } from '../navigation/types';
import { CLIP_SECONDS, radius, size, space, type as t, useColors, useReducedMotion } from '../theme';
import { errorText } from './parts';

export function RecordScreen({ navigation, route }: ScreenProps<{ from: Resource; video?: Resource }>) {
  /** record 링크가 있는 그 날 자원 (내 일기가 없어도 된다) */
  const { from: day } = route.params;
  const { client } = useSession();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const camera = useRef<CameraPreviewHandle>(null);
  const { ready, request } = useCameraReady();
  const [phase, setPhase] = useState<'idle' | 'recording' | 'done' | 'sending'>('idle');
  const [take, setTake] = useState<(Recording & { recordedAt: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  /**
   * record 로 받은(또는 넘겨받은) 올리기 전 영상과, 그 메타데이터가 어느 촬영본 것인지.
   * 같은 촬영본을 다시 올릴 때만 upload 를 다시 따라가고, 새로 찍었으면 remove 로 지우고 새로 record 한다.
   */
  const pending = useRef<{ video: Resource; take: string | null } | null>(
    route.params.video ? { video: route.params.video, take: null } : null,
  );
  const canRecord = hasLink(day, 'record') || hasLink(route.params.video, 'upload');

  // 권한은 화면을 열 때 한 번만 묻는다
  useEffect(() => {
    if (!ready) {
      request();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function start() {
    setError(null);
    setTake(null);
    progress.setValue(0);
    const recordedAt = new Date().toISOString();
    setPhase('recording');
    Animated.timing(progress, {
      toValue: 1,
      duration: reduced ? 0 : CLIP_SECONDS * 1000,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
    const failed = (message: string) => {
      progress.stopAnimation();
      progress.setValue(0);
      setPhase('idle');
      setError(message);
    };
    try {
      await camera.current?.startRecording(
        r => {
          progress.stopAnimation();
          progress.setValue(Math.min(1, r.durationMs / (CLIP_SECONDS * 1000)));
          setTake({ ...r, recordedAt });
          setPhase('done');
        },
        () => failed('녹화가 끊겼어요. 다시 찍어 주세요'),
      );
    } catch {
      progress.stopAnimation();
      progress.setValue(0);
      setPhase('idle');
      setError('카메라를 쓸 수 없어요');
    }
  }

  async function stop() {
    await camera.current?.stopRecording();
  }

  async function finish() {
    if (!take) {
      return;
    }
    setPhase('sending');
    try {
      let from: Resource = day;
      if (pending.current && pending.current.take !== take.path) {
        // 다른 촬영본의 메타데이터 — 지우고 그 날을 다시 읽어 record 링크를 받는다
        if (hasLink(pending.current.video, 'remove')) {
          await client.follow(pending.current.video, 'remove');
        }
        pending.current = null;
        from = await client.follow(day, 'self');
      }
      if (!pending.current) {
        const video = await client.follow(from, 'record', {
          body: { durationMs: take.durationMs, recordedAt: take.recordedAt, contentType: VIDEO_CONTENT_TYPE },
        });
        pending.current = { video, take: take.path };
      }
      await client.upload(pending.current.video, 'upload', await readFile(take.path));
      pending.current = null;
      navigation.goBack();
    } catch (e) {
      setError(errorText(e));
      setPhase('done');
    }
  }

  const shadow = { textShadowColor: c.scrim, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 };

  return (
    <View style={[styles.root, { backgroundColor: c.camera }]}>
      <StatusBar barStyle="light-content" />
      <CameraPreview ref={camera} style={StyleSheet.absoluteFill} active={ready} />
      <View style={[styles.top, { paddingTop: Math.max(insets.top, space[4]) + space[2] }]}>
        <View style={[styles.track, { backgroundColor: c.onScrimTrack }]}>
          <Animated.View style={[styles.fill, { backgroundColor: c.onScrim, transform: [{ scaleX: progress }] }]} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="촬영 그만두기"
          disabled={phase === 'sending'}
          onPress={navigation.goBack}
          style={styles.back}
        >
          <Icon name="chevron-left" color={c.onScrim} />
        </Pressable>
      </View>
      {error ? (
        <Text style={[t.label, styles.error, shadow, { color: c.onScrim }]}>{error}</Text>
      ) : null}
      <View style={[styles.bottom, { bottom: Math.max(insets.bottom, space[4]) }]}>
        <View style={styles.side}>
          {take && phase !== 'sending' ? (
            <Pressable accessibilityRole="button" accessibilityLabel="다시 찍기" onPress={start} style={styles.textBtn}>
              <Text style={[t.label, shadow, { color: c.onScrim }]}>다시 찍기</Text>
            </Pressable>
          ) : null}
        </View>
        {canRecord ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={phase === 'recording' ? '녹화 멈추기' : '녹화 시작'}
            accessibilityState={{ disabled: phase === 'sending' || !ready }}
            disabled={phase === 'sending' || !ready}
            onPress={phase === 'recording' ? stop : start}
            style={[styles.shutter, { borderColor: c.onScrim }]}
          >
            <View
              style={[
                phase === 'recording' ? styles.stopMark : styles.recMark,
                { backgroundColor: c.clay },
              ]}
            />
          </Pressable>
        ) : (
          <View style={styles.shutterSpace} />
        )}
        <View style={[styles.side, styles.end]}>
          {take ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="완료"
              accessibilityState={{ busy: phase === 'sending' }}
              disabled={phase === 'sending'}
              onPress={finish}
              style={[styles.done, { backgroundColor: c.leaf }]}
            >
              <Text style={[t.label, { color: c.onLeaf }]}>완료</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space[4], gap: space[1] },
  track: { height: 3, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: 3, width: '100%', transformOrigin: 'left' },
  back: {
    width: size.touchIos,
    height: size.touchIos,
    marginLeft: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { position: 'absolute', top: '50%', left: space[5], right: space[5], textAlign: 'center' },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[5],
  },
  side: { flex: 1, alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  textBtn: { minHeight: size.touchIos, paddingHorizontal: space[2], justifyContent: 'center' },
  shutter: {
    width: 76,
    height: 76,
    borderWidth: 4,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterSpace: { width: 76, height: 76 },
  recMark: { width: 56, height: 56, borderRadius: radius.full },
  stopMark: { width: 28, height: 28, borderRadius: radius.sm },
  done: {
    minHeight: size.touchIos,
    paddingHorizontal: space[4],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
