/** 로그인 전 진입점: 이름 "일기 교환"(Pretendard 700) + 폼. 링크는 진입점의 login · signup. */
import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../api/session';
import { space, type as t, useColors } from '../theme';
import { AuthForm } from './AuthForm';
import { Screen } from './parts';

export function AuthScreen() {
  const { root } = useSession();
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 96, paddingBottom: insets.bottom + space[6] }]}
        >
          <Text accessibilityRole="header" style={[t.display, { color: c.ink }]}>
            일기 교환
          </Text>
          {root ? <AuthForm from={root} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, gap: space[8], paddingHorizontal: space[5] },
});
