import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AuthScreen } from './AuthScreen';
import { ProfileScreen } from './ProfileScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import rootAnonymous from '../../../server/api-spec/examples/root.anonymous.json';
import rootSignedIn from '../../../server/api-spec/examples/root.signed-in.json';
import token from '../../../server/api-spec/examples/token.json';
import settings from '../../../server/api-spec/examples/settings.json';

const kakao = require('../native/kakao');
const KAKAO = rootAnonymous._links['kakao-login'].href;

describe('온보딩 (카카오로 시작하기)', () => {
  beforeEach(() => kakao.kakaoAccessToken.mockReset().mockResolvedValue('kakao-sdk-token'));

  it('이메일·비밀번호 없이 카카오 버튼 하나, 카카오 SDK 토큰을 kakao-login 으로 보낸다', async () => {
    const { calls } = await renderScreen(<AuthScreen />, {
      [`POST ${KAKAO}`]: () => ({ status: 200, body: token }),
      'GET /api': rootSignedIn,
    }, { signedOut: true, root: rootAnonymous });
    expect(screen.getByText('일기 교환')).toBeOnTheScreen();
    expect(screen.queryByLabelText('이메일')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '카카오로 시작하기' }));
    await waitFor(() => expect(calls.at(-1)?.url).toBe('https://diary.example.com/api'));
    expect(calls[0]).toMatchObject({ method: 'POST', body: JSON.stringify({ accessToken: 'kakao-sdk-token' }) });
    expect(calls.at(-1)?.headers.Authorization).toBe(`Bearer ${token.accessToken}`);
  });

  it('카카오 창을 닫으면(취소) 아무것도 보내지 않고 문구도 없다', async () => {
    kakao.kakaoAccessToken.mockRejectedValue(new kakao.KakaoCancelled());
    const { calls } = await renderScreen(<AuthScreen />, {}, { signedOut: true, root: rootAnonymous });
    await fireEvent.press(screen.getByRole('button', { name: '카카오로 시작하기' }));
    expect(calls).toHaveLength(0);
    expect(screen.queryByText(/다시/)).not.toBeOnTheScreen();
  });

  it.each([
    [429, '잠시 뒤에 다시 해 주세요'],
    [502, '카카오에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요'],
    [503, '지금은 카카오로 시작할 수 없어요'],
    [401, '카카오 로그인이 끝나지 않았어요. 다시 해 주세요'],
  ])('%i 이면 "%s"', async (status, text) => {
    await renderScreen(<AuthScreen />, {
      [`POST ${KAKAO}`]: () => ({ status, body: { statusCode: status, message: 'x' } }),
    }, { signedOut: true, root: rootAnonymous });
    await fireEvent.press(screen.getByRole('button', { name: '카카오로 시작하기' }));
    expect(await screen.findByText(text)).toBeOnTheScreen();
  });

  it('진입점에 kakao-login 링크가 없으면 버튼이 없다', async () => {
    const noLogin = { ...rootAnonymous, _links: { self: rootAnonymous._links.self } };
    await renderScreen(<AuthScreen />, {}, { signedOut: true, root: noLogin });
    expect(screen.queryByRole('button', { name: '카카오로 시작하기' })).not.toBeOnTheScreen();
  });
});

describe('닉네임 바꾸기', () => {
  it('update 링크로 PATCH {name}', async () => {
    const navigation = fakeNavigation();
    const { calls } = await renderScreen(
      <ProfileScreen navigation={navigation} route={{ params: { settings: settings as never } }} />,
      { 'PATCH /api/settings': () => ({ status: 200, body: { ...settings, name: '봄' } }) },
    );
    await fireEvent.changeText(screen.getByLabelText('닉네임'), '봄');
    await fireEvent.press(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(JSON.parse(String(calls[0].body))).toEqual({ name: '봄' });
  });
});
