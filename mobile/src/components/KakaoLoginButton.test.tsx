import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { KakaoLoginButton } from './KakaoLoginButton';

/** 카카오 로그인 디자인 가이드 (developers.kakao.com/docs/ko/kakaologin/design-guide) 의 필수 규칙 */
describe('카카오 로그인 버튼', () => {
  it('문구는 허용 문구 "카카오 로그인", 누르면 onPress', async () => {
    const onPress = jest.fn();
    await render(<KakaoLoginButton onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: '카카오 로그인' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('컨테이너 #FEE500, 모서리 12px', async () => {
    await render(<KakaoLoginButton onPress={() => {}} />);
    expect(screen.getByRole('button', { name: '카카오 로그인' })).toHaveStyle({
      backgroundColor: '#FEE500',
      borderRadius: 12,
    });
  });

  it('말풍선 심볼을 반드시 넣고 색은 #000000', async () => {
    await render(<KakaoLoginButton onPress={() => {}} />);
    const symbol = screen.getByTestId('kakao-symbol-path', { includeHiddenElements: true });
    // react-native-svg 는 색을 ARGB 정수로 바꿔 넘긴다: 0xFF000000 = 불투명 #000000
    expect(symbol.props.fill).toEqual({ type: 0, payload: 0xff000000 });
  });

  it('레이블은 #000000 85%, OS 기본 서체(글꼴 지정 없음)', async () => {
    await render(<KakaoLoginButton onPress={() => {}} />);
    const label = StyleSheet.flatten(screen.getByText('카카오 로그인', { includeHiddenElements: true }).props.style);
    expect(label.color).toBe('rgba(0, 0, 0, 0.85)');
    expect(label.fontFamily).toBeUndefined();
  });

  it('바쁜 동안에도 색은 바꾸지 않고 누를 수만 없게 한다', async () => {
    const onPress = jest.fn();
    await render(<KakaoLoginButton onPress={onPress} busy />);
    const btn = screen.getByRole('button', { name: '카카오 로그인' });
    expect(btn).toHaveStyle({ backgroundColor: '#FEE500' });
    expect(btn).toBeBusy();
    await fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();
  });
});
