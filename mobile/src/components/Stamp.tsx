/**
 * 달력 하루 칸의 도장. both = 꽉 찬 초록 원, one = 금색 반쪽(보낸 사람 쪽 절반), none = 도장 없음.
 * 초록과 금색은 밝기 차이가 작아 색만으로 구분하지 않는다: 모양과 읽어 주는 라벨이 늘 같이 간다.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, size, type as t, useColors, useReducedMotion } from '../theme';

export type StampState = 'both' | 'one' | 'none';

export function Stamp({
  day,
  state = 'none',
  who = 'me',
  today,
  selected,
  disabled,
  onPress,
}: {
  day: number;
  state?: StampState;
  who?: 'me' | 'partner';
  today?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const said = state === 'both' ? '서로 교환' : state === 'one' ? (who === 'me' ? '나만 보냄' : '상대만 보냄') : '기록 없음';
  // 처음 찍히는 순간에만 한 번 (scale 1.15 → 1, 160ms)
  const pop = useRef(new Animated.Value(1)).current;
  const prev = useRef(state);
  useEffect(() => {
    if (prev.current === 'none' && state !== 'none' && !reduced) {
      pop.setValue(1.15);
      Animated.timing(pop, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    }
    prev.current = state;
  }, [state, reduced, pop]);

  const numColor = disabled ? c.inkMuted : state === 'both' ? c.onLeaf : state === 'one' ? c.onSun : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${day}일, ${said}${today ? ', 오늘' : ''}`}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      style={styles.hit}
    >
      <Animated.View
        style={[
          styles.disc,
          state === 'both' && [styles.ring, { backgroundColor: c.stampBoth, borderColor: c.stampBothRing }],
          state === 'one' && [styles.ring, { backgroundColor: c.stampOnePale, borderColor: c.stampOneRing }],
          selected && [styles.selected, { outlineColor: c.ink }],
          { transform: [{ scale: pop }] },
        ]}
      >
        {state === 'one' ? (
          <View
            style={[
              styles.half,
              who === 'me' ? styles.left : styles.right,
              { backgroundColor: c.stampOne },
            ]}
          />
        ) : null}
        <Text style={[t.label, { color: numColor }]}>{day}</Text>
      </Animated.View>
      {today ? <View style={[styles.today, { backgroundColor: c.ink }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { width: size.touchIos, height: size.touchIos, alignItems: 'center', justifyContent: 'center' },
  disc: {
    width: size.stamp,
    height: size.stamp,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  ring: { borderWidth: 1.5 },
  selected: { outlineWidth: 2, outlineOffset: 2, outlineStyle: 'solid' },
  half: { position: 'absolute', top: 0, bottom: 0, width: '50%' },
  left: { left: 0 },
  right: { right: 0 },
  today: { position: 'absolute', bottom: 0, width: 4, height: 4, borderRadius: radius.full },
});
