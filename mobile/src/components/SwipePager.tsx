/**
 * 옆으로 넘기는 몇 장 (일기 상세: 일기 → 영상). 넘김 표시(페이지 점)는 두지 않는다.
 * 넘김 판정은 gestures/swipe: 망설이지 않으면 짧게 밀어도 바로(햅틱 바로), 멈칫한 뒤에는 50% 를 넘겨 떼야(햅틱은 뗄 때).
 */
import React, { useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { createSwipe, type Dir } from '../gestures/swipe';
import { pageHaptic } from '../native/haptics';
import { motion, useReducedMotion } from '../theme';

type Page = React.ReactNode | ((visible: boolean) => React.ReactNode);

const SETTLE = Easing.bezier(0.2, 0.8, 0.2, 1);
const BOUNCE = Easing.bezier(0.3, 1.8, 0.5, 1);
/** 이만큼 가로로 움직이면 안쪽 버튼에서 손짓을 가져온다 */
const CAPTURE_PX = 6;

export function SwipePager({
  children,
  onChange,
  testID,
}: {
  /** 장마다 노드, 또는 (보이는지) => 노드 */
  children: Page | Page[];
  onChange?: (index: number) => void;
  testID?: string;
}) {
  const pages = (Array.isArray(children) ? children : [children]).filter(p => p != null && p !== false);
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(Dimensions.get('window').width);
  const [index, setIndex] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const swipe = useRef<ReturnType<typeof createSwipe> | null>(null);

  function animate(to: number, duration: number, easing = SETTLE) {
    Animated.timing(x, { toValue: to, duration: reduced ? 0 : duration, easing, useNativeDriver: true }).start();
  }

  function go(dir: Dir) {
    pageHaptic();
    const next = index + dir;
    setIndex(next);
    onChange?.(next);
    animate(-next * width, motion.page);
  }

  const canGo = (dir: Dir) => index + dir >= 0 && index + dir < pages.length;
  const at = (e: GestureResponderEvent) => ({
    x: e.nativeEvent.pageX,
    y: e.nativeEvent.pageY,
    t: e.nativeEvent.timestamp,
  });

  function end(e: GestureResponderEvent) {
    const s = swipe.current;
    swipe.current = null;
    if (!s) {
      return;
    }
    const p = at(e);
    const r = s.release(p.x, p.t);
    if (r.type === 'commit') {
      go(r.dir);
    } else if (r.type === 'bounce') {
      animate(-index * width, motion.bounce, BOUNCE);
    } else if (r.type === 'settle') {
      animate(-index * width, motion.page);
    }
  }

  return (
    <View
      testID={testID}
      style={styles.root}
      onLayout={e => {
        const w = e.nativeEvent.layout.width;
        setWidth(w);
        x.setValue(-index * w);
      }}
      onTouchStart={e => {
        touch.current = at(e);
      }}
      onMoveShouldSetResponderCapture={e => {
        const t0 = touch.current;
        if (!t0) {
          return false;
        }
        const dx = e.nativeEvent.pageX - t0.x;
        const dy = e.nativeEvent.pageY - t0.y;
        return Math.abs(dx) >= CAPTURE_PX && Math.abs(dx) > Math.abs(dy);
      }}
      onResponderTerminationRequest={() => false}
      onResponderGrant={e => {
        const t0 = touch.current ?? at(e);
        const s = createSwipe({ width, canGo });
        s.start(t0.x, t0.t, t0.y);
        swipe.current = s;
        const p = at(e);
        if (p.t !== t0.t) {
          s.move(p.x, p.t, p.y);
        }
      }}
      onResponderMove={e => {
        const s = swipe.current;
        if (!s) {
          return;
        }
        const p = at(e);
        const r = s.move(p.x, p.t, p.y);
        if (r.type === 'drag') {
          x.setValue(-index * width + r.dx);
        } else if (r.type === 'commit') {
          go(r.dir);
        }
      }}
      onResponderRelease={end}
      onResponderTerminate={end}
    >
      <Animated.View style={[styles.track, { width: width * pages.length, transform: [{ translateX: x }] }]}>
        {pages.map((page, i) => (
          // 두 장 모두 스크린 리더로 닿게 둔다 (손짓 말고는 넘길 길이 없으니까)
          <View key={i} style={{ width }}>
            {typeof page === 'function' ? page(i === index) : page}
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  track: { flex: 1, flexDirection: 'row' },
});
