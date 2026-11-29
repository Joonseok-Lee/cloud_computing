import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { space, type as t, useColors } from '../theme';
import { Button } from './Button';

/** 무엇이 생길지 한 줄, 가치 한 줄(선택), 행동 하나. 아이콘·일러스트 없음. */
export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  compact,
}: {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  const c = useColors();
  return (
    <View style={[styles.wrap, compact && styles.compact]}>
      <Text style={[t.title, styles.center, { color: c.ink }]}>{title}</Text>
      {description ? (
        <Text style={[t.body, styles.center, styles.desc, { color: c.inkMuted }]}>{description}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <View style={styles.action}>
          <Button onPress={onAction}>{actionLabel}</Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space[2], paddingVertical: space[12], paddingHorizontal: space[6] },
  compact: { paddingVertical: space[6], paddingHorizontal: space[4] },
  center: { textAlign: 'center' },
  desc: { maxWidth: 280 },
  action: { marginTop: space[4] },
});
