/** 온보딩 (로그인 전 진입점): 이름 "일기 교환"(Pretendard 700) 과 카카오 로그인 버튼 하나 (카카오 디자인 가이드). */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSession } from '../api/session';
import { space, type as t, useColors } from '../theme';
import { KakaoStart } from './KakaoStart';
import { BottomAction, Screen } from './parts';

export function AuthScreen() {
  const { root } = useSession();
  const c = useColors();
  return (
    <Screen>
      <View style={styles.main}>
        <Text accessibilityRole="header" style={[t.display, { color: c.ink }]}>
          일기 교환
        </Text>
      </View>
      {root ? (
        <BottomAction>
          <KakaoStart from={root} />
        </BottomAction>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  main: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] },
});
