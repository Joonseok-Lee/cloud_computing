import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, size, space, type as t, useColors } from '../theme';
import { Icon, type IconName } from './Icon';

export type TabKey = 'exchange' | 'calendar' | 'settings';

const TABS: Array<{ key: TabKey; label: string; icon: IconName }> = [
  { key: 'exchange', label: '교환', icon: 'diary' },
  { key: 'calendar', label: '달력', icon: 'calendar' },
  { key: 'settings', label: '설정', icon: 'settings' },
];

/**
 * 화면 아래에 떠 있는 유리 캡슐: 교환 · 달력 · 설정. 순서와 이름을 바꾸지 않는다.
 * 면은 glass(70%) + 가장자리 빛 + 그림자. (뒤 흐림은 RN 0.88 에서 쓸 만한 blur 라이브러리가 없어 넣지 않았다.)
 */
export function TabBar({
  active,
  onChange,
  badges = {},
}: {
  active: TabKey;
  onChange?: (key: TabKey) => void;
  badges?: Partial<Record<TabKey, boolean>>;
}) {
  const c = useColors();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="주요 탭"
      style={[
        styles.bar,
        { backgroundColor: c.glass, borderColor: c.glassEdge, shadowColor: c.shadow },
      ]}
    >
      <View pointerEvents="none" style={[styles.highlight, { backgroundColor: c.glassHighlight }]} />
      {TABS.map(tab => {
        const on = tab.key === active;
        const color = on ? c.leafStrong : c.inkMuted;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange?.(tab.key)}
            style={[styles.tab, on && { backgroundColor: c.leafSoft }]}
          >
            <View style={styles.icon}>
              <Icon name={tab.icon} size={24} color={color} />
              {badges[tab.key] ? (
                <View
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel="새 일기"
                  style={[
                    styles.dot,
                    { backgroundColor: c.leafStrong, borderColor: on ? c.leafSoft : c.surfaceRaised },
                  ]}
                />
              ) : null}
            </View>
            <Text style={[t.tab, { color }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 탭 바를 화면 좌우·아래에서 space-6 띄워 고정한다. 내용 아래 여백은 TAB_BAR_CLEARANCE. */
export function TabBarDock({ children, bottomInset = 0 }: { children: React.ReactNode; bottomInset?: number }) {
  return <View style={[styles.dock, { bottom: Math.max(space[6], bottomInset) }]}>{children}</View>;
}

export const TAB_BAR_CLEARANCE = size.tabBar + space[6] * 2;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: space[1],
    minHeight: size.tabBar,
    padding: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    overflow: 'visible',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  highlight: {
    position: 'absolute',
    top: 0,
    left: space[6],
    right: space[6],
    height: 1,
  },
  tab: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.full,
  },
  icon: { width: 28, height: 26, alignItems: 'center', justifyContent: 'center' },
  dot: {
    position: 'absolute',
    top: 0,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: radius.full,
    borderWidth: 2,
  },
  dock: { position: 'absolute', left: space[6], right: space[6], zIndex: 10 },
});
