import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, space, type as t, useColors } from '../theme';
import { Icon } from './Icon';
import { Switch } from './Switch';

/** 설정 탭의 한 줄. chevron(다른 화면으로) 또는 switch(그 자리에서). 줄 앞 아이콘 없음. */
export function SettingsRow(
  p: {
    label: string;
    description?: string;
    disabled?: boolean;
  } & (
    | { control?: 'chevron'; value?: string; onPress?: () => void }
    | { control: 'switch'; checked: boolean; onChange?: (next: boolean) => void }
  ),
) {
  const c = useColors();
  const main = (
    <View style={styles.main}>
      <Text style={[t.body, { color: c.ink }]}>{p.label}</Text>
      {p.description ? <Text style={[t.caption, { color: c.inkMuted }]}>{p.description}</Text> : null}
    </View>
  );
  if (p.control === 'switch') {
    return (
      <View style={styles.row}>
        {main}
        <Switch label={p.label} checked={p.checked} onChange={p.onChange} disabled={p.disabled} />
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[p.label, p.value].filter(Boolean).join(', ')}
      disabled={p.disabled}
      onPress={p.onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.surface }]}
    >
      {main}
      {p.value ? <Text style={[t.body, { color: c.inkMuted }]}>{p.value}</Text> : null}
      <Icon name="chevron-right" size={20} color={c.inkMuted} />
    </Pressable>
  );
}

/** 줄 묶음 (surface-raised, radius-lg, 줄 사이 line). */
export function SettingsGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  const c = useColors();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View>
      {title ? <Text style={[t.caption, styles.groupTitle, { color: c.inkMuted }]}>{title}</Text> : null}
      <View style={[styles.group, { backgroundColor: c.surfaceRaised }]}>
        {items.map((child, i) => (
          <View key={i} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: c.line }}>
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 56,
    paddingVertical: space[2],
    paddingHorizontal: space[4],
  },
  main: { flex: 1, minWidth: 0, gap: 2 },
  group: { borderRadius: radius.lg, overflow: 'hidden' },
  groupTitle: { marginLeft: space[1], marginBottom: space[2] },
});
