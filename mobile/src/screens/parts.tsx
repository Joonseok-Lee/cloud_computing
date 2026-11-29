/** 화면 뼈대: 바탕, 뒤로 머리, 아래 고정 버튼, 불러오는 중·오류. */
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../api/client';
import { Icon } from '../components/Icon';
import { Button } from '../components/Button';
import { size, space, type as t, useColors } from '../theme';

export function Screen({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const c = useColors();
  return <View style={[styles.screen, { backgroundColor: c.surface }, style]}>{children}</View>;
}

/** 화면 왼쪽 위 '뒤로'(chevron-left) + 제목 한 줄. */
export function BackHeader({
  title,
  onBack,
  backLabel = '뒤로',
}: {
  title?: string;
  onBack: () => void;
  backLabel?: string;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: Math.max(insets.top, space[4]) + space[1] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        onPress={onBack}
        hitSlop={4}
        style={styles.back}
      >
        <Icon name="chevron-left" color={c.ink} />
      </Pressable>
      {title ? (
        <Text accessibilityRole="header" numberOfLines={1} style={[t.label, styles.grow, { color: c.ink }]}>
          {title}
        </Text>
      ) : null}
    </View>
  );
}

/** 화면 아래 폭을 꽉 채우는 주 버튼 자리. */
export function BottomAction({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>{children}</View>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View style={styles.fill}>
      <ActivityIndicator color={c.leafStrong} accessibilityLabel="불러오는 중" />
    </View>
  );
}

export function errorText(e: unknown): string {
  if (e instanceof ApiError && e.status === 429) {
    return '잠시 뒤에 다시 해 주세요';
  }
  if (e instanceof ApiError) {
    return e.messages.map(m => m.replace(/^\w+: /, '')).join('\n');
  }
  return '연결이 잠깐 끊겼어요. 다시 해 볼게요.';
}

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.fill, styles.pad]}>
      <Text style={[t.body, styles.center, { color: c.clayStrong }]}>{errorText(error)}</Text>
      {onRetry ? (
        <Button variant="secondary" onPress={onRetry}>
          다시 불러오기
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    paddingLeft: space[2],
    paddingRight: space[4],
  },
  back: { width: size.touchIos, height: size.touchIos, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  bottom: { paddingHorizontal: space[5], paddingTop: space[3] },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4] },
  pad: { paddingHorizontal: space[6] },
  center: { textAlign: 'center' },
});
