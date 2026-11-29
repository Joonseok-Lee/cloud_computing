/**
 * 영상 전체 화면. 위쪽 한 줄(재생 막대 · 프로필 38 · 이름 · n시간)만, 바탕 띠·닫기 버튼 없음.
 * 아래로 140px 넘게 끌면 닫힌다. 좌우는 순서대로 상대 → 나, 내 영상이 없으면 촬영으로.
 * 더 갈 곳이 없는 쪽으로 밀면 손가락을 15%만 따라오다 강한 탄성(500ms)으로 되돌아온다.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Video from 'react-native-video';
import { CLIP_SECONDS, motion, radius, space, type as t, useColors, useReducedMotion } from '../theme';
import { createSwipe, type Dir } from '../gestures/swipe';
import { pageHaptic } from '../native/haptics';
import { Avatar } from './Avatar';
import { ClipTime, RecordChip } from './ClipPair';
import { hasVideo, type Clip } from './Clip';

/** 시(時) 단위 차이: 15시에 올렸고 지금 20시면 "5시간", 같은 시간대면 "방금". */
export function agoLabel(postedAt?: string, now?: string): string {
  const a = /^(\d{1,2}):\d{2}/.exec(postedAt ?? '');
  const b = /^(\d{1,2}):\d{2}/.exec(now ?? '');
  if (!a || !b) {
    return '';
  }
  let n = Number(b[1]) - Number(a[1]);
  if (n < 0) {
    n += 24;
  }
  return n >= 1 ? `${n}시간` : '방금';
}

const BOUNCE = Easing.bezier(0.3, 1.8, 0.5, 1);
const SETTLE = Easing.bezier(0.2, 0.8, 0.2, 1);

export function ClipViewer({
  clips,
  index = 0,
  now,
  onClose,
  onRecord,
}: {
  clips: Clip[];
  index?: number;
  /** 지난 시간 계산용 현재 시각 "HH:mm" */
  now?: string;
  onClose?: () => void;
  onRecord?: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [idx, setIdx] = useState(index);
  const [width, setWidth] = useState(Dimensions.get('window').width);
  const [height, setHeight] = useState(Dimensions.get('window').height);
  const dx = useRef(new Animated.Value(0)).current;
  const dy = useRef(new Animated.Value(0)).current;
  const pos = useRef(new Animated.Value(-index * width)).current;
  const swipe = useRef<ReturnType<typeof createSwipe> | null>(null);
  const vertical = useRef<{ y: number; dy: number } | null>(null);
  /** 지금 손가락이 끌어 둔 가로 거리 (화면에 보이는 값) */
  const offset = useRef(0);
  const closing = useRef(false);

  const isReachable = (i: number) => {
    const clip = clips[i];
    return !!clip && (hasVideo(clip) || (clip.who === 'me' && !!onRecord));
  };

  const ms = (d: number) => (reduced ? 0 : d);

  function animate(v: Animated.Value, to: number, duration: number, easing = SETTLE) {
    Animated.timing(v, { toValue: to, duration: ms(duration), easing, useNativeDriver: true }).start();
  }

  /** dir 쪽으로 넘어간다 (지금 손가락이 dx 만큼 끌어 둔 자리에서). 내 영상이 없으면 촬영으로. */
  function commit(dir: Dir, from: number) {
    pageHaptic();
    const target = idx + dir;
    if (!hasVideo(clips[target])) {
      animate(dx, 0, motion.page);
      onRecord?.();
      return;
    }
    setIdx(target);
    dx.setValue(0);
    pos.setValue(-idx * width + from);
    animate(pos, -target * width, motion.page);
  }

  function step(dir: Dir) {
    const target = idx + dir;
    if (!isReachable(target)) {
      dx.setValue(-dir * 36);
      animate(dx, 0, motion.bounce, BOUNCE);
      return;
    }
    commit(dir, 0);
  }

  function close() {
    if (closing.current) {
      return;
    }
    closing.current = true;
    animate(dy, height, motion.close);
    setTimeout(() => {
      closing.current = false;
      onClose?.();
    }, ms(motion.close));
  }

  const at = (e: GestureResponderEvent) => ({
    x: e.nativeEvent.pageX,
    y: e.nativeEvent.pageY,
    t: e.nativeEvent.timestamp,
  });

  function release(e: GestureResponderEvent) {
    const p = at(e);
    const s = swipe.current;
    swipe.current = null;
    if (!s) {
      return;
    }
    if (s.axis() === 'y') {
      const v = vertical.current;
      vertical.current = null;
      if (v && v.dy > motion.dragCloseThreshold) {
        close();
      } else {
        animate(dy, 0, motion.page);
      }
      return;
    }
    const r = s.release(p.x, p.t);
    if (r.type === 'commit') {
      commit(r.dir, offset.current);
    } else if (r.type === 'bounce') {
      animate(dx, 0, motion.bounce, BOUNCE);
    } else if (r.type === 'settle') {
      animate(dx, 0, motion.page);
    }
  }

  const responder = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const p = at(e);
      const s = createSwipe({ width, canGo: dir => isReachable(idx + dir) });
      s.start(p.x, p.t, p.y);
      swipe.current = s;
      vertical.current = { y: p.y, dy: 0 };
      offset.current = 0;
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const s = swipe.current;
      if (!s || closing.current) {
        return;
      }
      const p = at(e);
      const r = s.move(p.x, p.t, p.y);
      if (s.axis() === 'y') {
        const v = vertical.current!;
        v.dy = Math.max(0, p.y - v.y);
        dy.setValue(v.dy);
        return;
      }
      if (r.type === 'drag') {
        offset.current = r.dx;
        dx.setValue(r.dx);
      } else if (r.type === 'commit') {
        commit(r.dir, offset.current);
      }
    },
    onResponderRelease: release,
    onResponderTerminate: release,
  };

  const cur = clips[idx] ?? clips[0];
  const scale = dy.interpolate({ inputRange: [0, 500], outputRange: [1, 0.8], extrapolate: 'clamp' });
  const corner = dy.interpolate({ inputRange: [0, 1], outputRange: [0, radius.lg], extrapolate: 'clamp' });

  return (
    <View
      style={[styles.root, { backgroundColor: c.viewer }]}
      onLayout={e => {
        const w = e.nativeEvent.layout.width;
        setWidth(w);
        setHeight(e.nativeEvent.layout.height);
        pos.setValue(-idx * w);
      }}
    >
      <Animated.View
        testID="viewer-stage"
        accessible
        accessibilityLabel={`${cur?.name ?? ''} 영상. 아래로 끌면 닫기, 옆으로 밀면 다음 영상`}
        accessibilityActions={[
          { name: 'escape', label: '닫기' },
          { name: 'increment', label: '다음 영상' },
          { name: 'decrement', label: '이전 영상' },
        ]}
        onAccessibilityAction={e => {
          const n = e.nativeEvent.actionName;
          if (n === 'escape') {
            close();
          } else if (n === 'increment') {
            step(1);
          } else if (n === 'decrement') {
            step(-1);
          }
        }}
        style={[
          styles.stage,
          { borderRadius: corner, transform: [{ translateY: dy }, { scale }] },
        ]}
        {...responder}
      >
        <Animated.View
          style={[
            styles.track,
            { width: width * clips.length, transform: [{ translateX: Animated.add(pos, dx) }] },
          ]}
        >
          {clips.map((clip, i) => (
            <Page key={clip.who} clip={clip} width={width} active={i === idx} index={i} recordable={!!onRecord} />
          ))}
        </Animated.View>
        <View pointerEvents="none" style={styles.head}>
          <Progress key={idx} reduced={reduced} />
          <View style={styles.who}>
            <Avatar testID="viewer-avatar" name={cur?.name ?? ''} src={cur?.avatar} size="viewer" decorative />
            <Text style={[t.label, styles.shadow, { color: c.onScrim, textShadowColor: c.scrim }]}>
              {cur?.name}
            </Text>
            <Text style={[t.caption, styles.shadow, styles.ago, { color: c.onScrim, textShadowColor: c.scrim }]}>
              {agoLabel(cur?.postedAt, now)}
            </Text>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

function Page({
  clip,
  width,
  active,
  index,
  recordable,
}: {
  clip: Clip;
  width: number;
  active: boolean;
  index: number;
  recordable: boolean;
}) {
  const c = useColors();
  const has = hasVideo(clip);
  const bg = !has ? c.clipEmpty : clip.who === 'me' ? c.clipMine : c.clipPartner;
  return (
    <View
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[styles.page, { width, backgroundColor: bg }]}
    >
      {has && clip.source ? (
        <Video
          testID={`viewer-video-${index}`}
          source={clip.source}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          repeat
          muted={false}
          paused={!active}
        />
      ) : null}
      {!has ? (
        <View style={styles.center}>
          <ClipTime />
          {clip.who === 'me' && recordable ? <RecordChip /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** clip-seconds 마다 한 바퀴 도는 재생 막대. */
function Progress({ reduced }: { reduced: boolean }) {
  const c = useColors();
  const v = useMemo(() => new Animated.Value(reduced ? 1 : 0), [reduced]);
  useEffect(() => {
    if (reduced) {
      return;
    }
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: CLIP_SECONDS * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [v, reduced]);
  return (
    <View style={[styles.bar, { backgroundColor: c.onScrimTrack }]}>
      <Animated.View style={[styles.fill, { transform: [{ scaleX: v }], backgroundColor: c.onScrim }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  stage: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  track: { flexDirection: 'row', height: '100%' },
  page: { height: '100%', alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center', gap: space[3] },
  head: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 52,
    paddingHorizontal: space[4],
    gap: space[1],
  },
  bar: { height: 3, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: 3, width: '100%', transformOrigin: 'left' },
  who: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 38 },
  shadow: { textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 },
  ago: { opacity: 0.85 },
});
