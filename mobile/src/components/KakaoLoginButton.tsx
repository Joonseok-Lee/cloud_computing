/**
 * 카카오 로그인 버튼 — 카카오 로그인 디자인 가이드(developers.kakao.com/docs/ko/kakaologin/design-guide)를 그대로 따른다.
 * 외부 서비스의 필수 규칙이라 이 버튼만은 우리 디자인 토큰·Pretendard 규칙보다 앞선다:
 *   컨테이너 #FEE500 · 심볼 #000000 · 레이블 #000000 85% · 모서리 12px · 말풍선 심볼 필수(모양·비율 그대로)
 *   · 문구는 허용 문구 '카카오 로그인' · 글꼴은 OS 기본 서체. 색은 눌림·비활성에서도 바꾸지 않는다.
 * 심볼 경로는 카카오 디벨로퍼스 공식 리소스(tool/resource/login 의 login-complete-ko.svg)에서 그대로 옮겼다.
 */
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { size, space } from '../theme';

const KAKAO = {
  container: '#FEE500',
  symbol: '#000000',
  label: 'rgba(0, 0, 0, 0.85)',
  radius: 12,
} as const;

const SYMBOL_PATH =
  'M68.001 16.5225C64.4222 16.5225 61.5225 19.0037 61.5225 22.0641C61.5225 24.0312 62.7219 25.7596 64.5292 26.7423L63.9181 29.2113C63.8954 29.285 63.9132 29.364 63.9619 29.4184C63.9975 29.457 64.0461 29.478 64.0931 29.478C64.1337 29.478 64.1742 29.464 64.2082 29.4341L66.834 27.5144C67.2117 27.5723 67.6007 27.6039 67.9994 27.6039C71.5767 27.6039 74.478 25.1226 74.478 22.0623C74.478 19.002 71.5783 16.5225 68.001 16.5225Z';

/** 공식 버튼(높이 46)에서 심볼은 약 13px — 같은 비율로 키운다 */
const HEIGHT = size.touchAndroid;
const SYMBOL = Math.round((13 / 46) * HEIGHT);

export const LABEL = '카카오 로그인';

export function KakaoLoginButton({ onPress, busy }: { onPress: () => void; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={LABEL}
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      disabled={busy}
      onPress={onPress}
      style={styles.container}
    >
      <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Svg testID="kakao-symbol" width={SYMBOL} height={SYMBOL} viewBox="61.5 16.5 13 13">
          <Path testID="kakao-symbol-path" d={SYMBOL_PATH} fill={KAKAO.symbol} />
        </Svg>
        <Text style={styles.label} allowFontScaling={false}>
          {LABEL}
        </Text>
      </View>
      {busy ? <ActivityIndicator style={styles.busy} color={KAKAO.symbol} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    height: HEIGHT,
    borderRadius: KAKAO.radius,
    backgroundColor: KAKAO.container,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  // 레이블 세로 길이는 컨테이너의 1/3 을 넘지 않게 (48 → 15)
  label: { color: KAKAO.label, fontSize: 15, fontWeight: '600' },
  busy: { position: 'absolute', right: space[4] },
});
