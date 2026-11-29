import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { radius, size, space, type as t, useColors } from '../theme';

/** 한 줄 입력 (이메일, 닉네임 …). 일기 본문에는 쓰지 않는다 — DiaryPage editable. */
export function TextField({
  label,
  hint,
  error,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string }) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={[t.label, { color: c.ink }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.inkMuted}
        {...input}
        onFocus={e => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={e => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[
          t.body,
          styles.input,
          {
            color: c.ink,
            backgroundColor: c.surfaceRaised,
            borderColor: error ? c.clayStrong : focused ? c.leafStrong : c.lineStrong,
          },
        ]}
      />
      {error || hint ? (
        <Text style={[t.caption, { color: error ? c.clayStrong : c.inkMuted }]}>{error ?? hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  input: {
    minHeight: size.touchAndroid,
    paddingHorizontal: space[3],
    borderWidth: 1.5,
    borderRadius: radius.sm,
  },
});
