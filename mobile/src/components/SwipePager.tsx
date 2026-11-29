/**
 * 옆으로 넘기는 몇 장 (일기 상세: 일기 → 영상). 넘김 표시(페이지 점)는 두지 않는다.
 * 넘김 판정은 gestures/swipe: 망설이지 않으면 짧게 밀어도 바로(햅틱 바로), 멈칫한 뒤에는 50% 를 넘겨 떼야(햅틱은 뗄 때).
 * 넘김 영역은 화면 전체다: header · footer 도 같은 영역 안에 두어 어디서 밀어도 잡힌다.
 * 세로가 더 큰 움직임은 가져오지 않는다.
 *
 * 한 번 밀면 한 번만 넘어간다:
 *  - 첫 장에서 오른쪽으로 밀면 그때만 onBack (화면 뒤로가기). 왼쪽 가장자리(EDGE_PX) 손짓은 OS 뒤로가기에 양보한다.
 *  - 둘째 장부터는 오른쪽으로 밀면 앞 장으로만. 가장자리 손짓도 넘김이 가져오고, 화면 뒤로가기 제스처는
 *    onBackGestureChange(false) 로 꺼 둔다. 첫 장으로 돌아와도 손을 뗀 뒤에야 다시 켠다.
 *  - Android 뒤로(버튼·제스처)도 둘째 장부터는 앞 장으로만.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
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
/** 이만큼 가로로 움직이면 안쪽(종이·버튼)에서 손짓을 가져온다 */
const CAPTURE_PX = 6;
/** 왼쪽 가장자리 이 폭 안에서 시작하면 뒤로가기 몫 */
export const EDGE_PX = 24;

export function SwipePager({
  children,
  header,
  footer,
  onChange,
  onBack,
  onBackGestureChange,
  testID,
}: {
  /** 첫 장에서 오른쪽으로 밀었을 때 — 화면 뒤로가기 */
  onBack?: () => void;
  /** 화면 뒤로가기 제스처를 켜 둘지 (첫 장에 손을 뗀 채 있을 때만 true) */
  onBackGestureChange?: (enabled: boolean) => void;
  /** 넘어가지 않고 위·아래에 고정되는 부분 (그 위에서 밀어도 넘어간다) */
  header?: React.ReactNode;
  footer?: React.ReactNode;
  /** 장마다 노드, 또는 (보이는지) => 노드 */
  children: Page | Page[];
  onChange?: (index: number) => void;
  testID?: string;
}) {
  const pages = (Array.isArray(children) ? children : [children]).filter(
    p => p != null && p !== false,
  );
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(Dimensions.get('window').width);
  const [index, setIndex] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const swipe = useRef<ReturnType<typeof createSwipe> | null>(null);
  /** 손을 뗀 뒤 머문 장 — 화면 뒤로가기 제스처는 이것이 첫 장일 때만 */
  const [settled, setSettled] = useState(0);

  const backGesture = useRef(onBackGestureChange);
  backGesture.current = onBackGestureChange;
  useEffect(() => {
    backGesture.current?.(settled === 0);
  }, [settled]);

  function animate(to: number, duration: number, easing = SETTLE) {
    Animated.timing(x, {
      toValue: to,
      duration: reduced ? 0 : duration,
      easing,
      useNativeDriver: true,
    }).start();
  }

  function go(dir: Dir) {
    pageHaptic();
    const next = index + dir;
    if (next < 0) {
      animate(-index * width, motion.page);
      onBack?.();
      return;
    }
    setIndex(next);
    onChange?.(next);
    animate(-next * width, motion.page);
    if (!swipe.current) {
      setSettled(next);
    }
  }

  const canGo = (dir: Dir) =>
    (index + dir >= 0 && index + dir < pages.length) ||
    (dir === -1 && index === 0 && !!onBack);

  // Android 뒤로: 둘째 장부터는 앞 장으로만
  useEffect(() => {
    if (index === 0) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      go(-1);
      return true;
    });
    return () => sub.remove();
  });
  const at = (e: GestureResponderEvent) => ({
    x: e.nativeEvent.pageX,
    y: e.nativeEvent.pageY,
    t: e.nativeEvent.timestamp,
  });

  function end(e: GestureResponderEvent) {
    const s = swipe.current;
    if (!s) {
      return;
    }
    const p = at(e);
    const r = s.release(p.x, p.t);
    let landed = index;
    if (r.type === 'commit') {
      landed = index + r.dir < 0 ? index : index + r.dir;
      go(r.dir);
    } else if (r.type === 'bounce') {
      animate(-index * width, motion.bounce, BOUNCE);
    } else if (r.type === 'settle') {
      animate(-index * width, motion.page);
    }
    swipe.current = null;
    setSettled(Math.max(0, landed));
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
        // 첫 장에서만 왼쪽 가장자리를 OS 뒤로가기에 양보한다
        if (index === 0 && t0.x < EDGE_PX) {
          return false;
        }
        const dx = e.nativeEvent.pageX - t0.x;
        const dy = e.nativeEvent.pageY - t0.y;
        return Math.abs(dx) >= CAPTURE_PX && Math.abs(dx) >= Math.abs(dy);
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
      {header}
      <View style={styles.viewport}>
        <Animated.View
          style={[
            styles.track,
            { width: width * pages.length, transform: [{ translateX: x }] },
          ]}
        >
          {pages.map((page, i) => (
            // 두 장 모두 스크린 리더로 닿게 둔다 (손짓 말고는 넘길 길이 없으니까)
            <View key={i} style={{ width }}>
              {typeof page === 'function' ? page(i === index) : page}
            </View>
          ))}
        </Animated.View>
      </View>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  viewport: { flex: 1, overflow: 'hidden' },
  track: { flex: 1, flexDirection: 'row' },
});
