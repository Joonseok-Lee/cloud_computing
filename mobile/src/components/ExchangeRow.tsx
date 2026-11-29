import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, space, type as t, useColors } from '../theme';
import { Avatar } from './Avatar';
import { Badge } from './Badge';

/** 교환 탭 목록의 한 줄. 배지는 오늘 둘 다 보냈을 때의 '교환 완료' 하나뿐. 행 사이 구분선 없음. */
export function ExchangeRow({
  name,
  preview,
  time,
  status,
  statusLabel = '교환 완료',
  unread,
  avatar,
  onPress,
}: {
  name: string;
  preview: string;
  time: string;
  status?: 'done';
  statusLabel?: string;
  unread?: boolean;
  avatar?: string;
  onPress?: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.surfaceRaised }]}
    >
      <Avatar name={name} src={avatar} ring={unread} decorative />
      <View style={styles.main}>
        <View style={styles.line}>
          <Text numberOfLines={1} style={[t.label, styles.grow, { color: c.ink }]}>
            {name}
          </Text>
          <Text style={[t.caption, { color: c.inkMuted }]}>{time}</Text>
        </View>
        <View style={styles.line}>
          <Text
            numberOfLines={1}
            style={[
              t.body,
              styles.grow,
              unread ? { color: c.ink, fontFamily: t.label.fontFamily } : { color: c.inkMuted },
            ]}
          >
            {preview}
          </Text>
          {status === 'done' ? <Badge tone="leaf">{statusLabel}</Badge> : null}
        </View>
      </View>
      {unread ? (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel="읽지 않은 일기"
          style={[styles.dot, { backgroundColor: c.leafStrong }]}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 76,
    paddingVertical: space[3],
    paddingHorizontal: space[5],
  },
  main: { flex: 1, minWidth: 0, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  grow: { flex: 1, minWidth: 0 },
  dot: { width: 10, height: 10, borderRadius: radius.full },
});
