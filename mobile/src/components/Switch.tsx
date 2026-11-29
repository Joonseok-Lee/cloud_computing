import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, size, useColors } from '../theme';

/** 켜짐은 leaf-strong 트랙 + 큰 손잡이(오른쪽), 꺼짐은 테두리 + 작은 손잡이(왼쪽). 색과 모양 둘 다로 보인다. */
export function Switch({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange?.(!checked)}
      hitSlop={{ top: (size.touchAndroid - 32) / 2, bottom: (size.touchAndroid - 32) / 2, left: 4, right: 4 }}
      style={styles.hit}
    >
      <View
        style={[
          styles.track,
          checked
            ? { backgroundColor: c.leafStrong, borderColor: c.leafStrong }
            : { backgroundColor: c.surfaceRaised, borderColor: c.lineStrong },
          disabled && styles.disabled,
        ]}
      >
        <View
          style={[
            styles.knob,
            checked
              ? [styles.knobOn, { backgroundColor: c.onLeafStrong }]
              : [styles.knobOff, { backgroundColor: c.lineStrong }],
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { width: 52, minHeight: size.touchIos, alignItems: 'center', justifyContent: 'center' },
  track: { width: 52, height: 32, borderWidth: 1.5, borderRadius: radius.full, justifyContent: 'center' },
  knob: { position: 'absolute', borderRadius: radius.full },
  knobOn: { left: 22, width: 24, height: 24 },
  knobOff: { left: 4, width: 20, height: 20 },
  disabled: { opacity: 0.4 },
});
