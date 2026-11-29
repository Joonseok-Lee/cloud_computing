import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radius, space, type as t, useColors } from '../theme';

/** 고정 문구 하나: 교환 완료(leaf). 진행 상태는 배지로 붙이지 않는다. */
export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'leaf' | 'sun' | 'clay'; children: string }) {
  const c = useColors();
  const map = {
    neutral: [c.line, c.ink],
    leaf: [c.leafSoft, c.leafStrong],
    sun: [c.sunSoft, c.sunStrong],
    clay: [c.claySoft, c.clayStrong],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[t.caption, { color: fg }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    height: 22,
    paddingHorizontal: space[2],
    borderRadius: radius.full,
    justifyContent: 'center',
    flexShrink: 0,
  },
});
