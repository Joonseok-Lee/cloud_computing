import React from 'react';
import { Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { font, radius, size as sz, useColors } from '../theme';

type Tone = 'leaf' | 'sun' | 'clay';

const SIZES = {
  sm: { box: sz.avatarSm, text: 14 },
  md: { box: sz.avatarMd, text: 20 },
  lg: { box: sz.avatarLg, text: 30 },
  viewer: { box: sz.avatarViewer, text: 16 },
};

/** 같은 사람은 늘 같은 색 — 닉네임에서 정한다. */
export function toneFor(name: string): Tone {
  const c = name.charCodeAt(0) % 3;
  return c === 0 ? 'sun' : c === 1 ? 'leaf' : 'clay';
}

export function Avatar({
  name,
  src,
  size = 'md',
  tone,
  ring,
  decorative,
  label,
  style,
  testID,
}: {
  name: string;
  src?: string;
  size?: keyof typeof SIZES;
  tone?: Tone;
  ring?: boolean;
  decorative?: boolean;
  label?: string;
  style?: ViewStyle;
  testID?: string;
}) {
  const c = useColors();
  const t = tone ?? toneFor(name || ' ');
  const bg = t === 'leaf' ? c.leafSoft : t === 'sun' ? c.sunSoft : c.claySoft;
  const fg = t === 'leaf' ? c.leafStrong : t === 'sun' ? c.sunStrong : c.clayStrong;
  const s = SIZES[size];
  const a11y = decorative
    ? { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const }
    : { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: label ?? name };
  const circle = (
    <View
      testID={testID}
      {...a11y}
      style={[
        styles.circle,
        { width: s.box, height: s.box, backgroundColor: bg },
        !ring && style,
      ]}
    >
      {src ? (
        <Image source={{ uri: src }} style={StyleSheet.absoluteFill} />
      ) : (
        <Text style={{ fontFamily: font.semibold, fontSize: s.text, color: fg }}>{name.slice(0, 1)}</Text>
      )}
    </View>
  );
  if (!ring) {
    return circle;
  }
  // leaf-strong 2px 링 + 바탕색 2px 틈
  return (
    <View
      style={[
        styles.ring,
        styles.ringOffset,
        { borderColor: c.leafStrong, width: s.box + 8, height: s.box + 8 },
        style,
      ]}
    >
      <View style={[styles.gap, { borderColor: c.surface }]}>{circle}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    borderRadius: radius.full,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { borderWidth: 2, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  ringOffset: { margin: -4 },
  gap: { borderWidth: 2, borderRadius: radius.full },
});
