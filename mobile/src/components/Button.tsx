import React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { radius, size, space, type as t, useColors } from '../theme';

/** primary 는 화면당 하나. clay 는 관리자 웹 전용이라 앱에는 없다. 아이콘은 넣지 않는다. */
export function Button({
  variant = 'primary',
  block,
  disabled,
  onPress,
  children,
  accessibilityLabel,
  style,
}: {
  variant?: 'primary' | 'secondary' | 'quiet';
  block?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  children: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const look = {
    primary: { bg: c.leaf, fg: c.onLeaf, border: 'transparent', pressed: c.leafStrong, pressedFg: c.onLeafStrong },
    secondary: { bg: c.surfaceRaised, fg: c.ink, border: c.lineStrong, pressed: c.leafSoft, pressedFg: c.ink },
    quiet: { bg: 'transparent', fg: c.leafStrong, border: 'transparent', pressed: c.leafSoft, pressedFg: c.leafStrong },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? children}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        block && styles.block,
        {
          backgroundColor: disabled ? 'transparent' : pressed ? look.pressed : look.bg,
          borderColor: disabled ? c.line : look.border,
        },
        style,
      ]}
    >
      {({ pressed }) => (
        <Text style={[t.label, { color: disabled ? c.inkMuted : pressed ? look.pressedFg : look.fg }]}>
          {children}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: size.touchAndroid,
    paddingHorizontal: space[5],
    borderWidth: 1.5,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  block: { alignSelf: 'stretch' },
});
