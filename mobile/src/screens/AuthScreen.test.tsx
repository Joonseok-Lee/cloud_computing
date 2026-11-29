import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AuthScreen } from './AuthScreen';
import { ProfileScreen } from './ProfileScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import rootAnonymous from '../../../server/api-spec/examples/root.anonymous.json';
import rootSignedIn from '../../../server/api-spec/examples/root.signed-in.json';
import token from '../../../server/api-spec/examples/token.json';
import settings from '../../../server/api-spec/examples/settings.json';

describe('로그인 · 가입', () => {
  it('진입점의 login 링크로 로그인한다', async () => {
    const { calls } = await renderScreen(<AuthScreen />, {
      'POST /api/auth/token': () => ({ status: 200, body: token }),
      'GET /api': rootSignedIn,
    }, { signedOut: true, root: rootAnonymous });
    expect(screen.getByText('일기 교환')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('이메일'), 'a@b.c');
    await fireEvent.changeText(screen.getByLabelText('비밀번호'), '12345678');
    await fireEvent.press(screen.getByRole('button', { name: '로그인' }));
    await waitFor(() => expect(calls.at(-1)?.url).toBe('https://diary.example.com/api'));
    expect(calls[0]).toMatchObject({ method: 'POST', url: 'https://diary.example.com/api/auth/token' });
  });

  it('가입은 닉네임까지, 오류는 서버 문구', async () => {
    await renderScreen(<AuthScreen />, {
      'POST /api/auth/signup': () => ({ status: 409, body: { statusCode: 409, message: '이미 가입한 이메일이에요', error: 'Conflict' } }),
    }, { signedOut: true, root: rootAnonymous });
    await fireEvent.press(screen.getByRole('button', { name: '처음이에요 · 가입하기' }));
    await fireEvent.changeText(screen.getByLabelText('이메일'), 'a@b.c');
    await fireEvent.changeText(screen.getByLabelText('비밀번호'), '12345678');
    await fireEvent.changeText(screen.getByLabelText('닉네임'), '아리');
    await fireEvent.press(screen.getByRole('button', { name: '가입하기' }));
    expect(await screen.findByText('이미 가입한 이메일이에요')).toBeOnTheScreen();
  });

  it('진입점에 signup 링크가 없으면 가입으로 바꾸는 버튼이 없다', async () => {
    const onlyLogin = { ...rootAnonymous, _links: { self: rootAnonymous._links.self, login: rootAnonymous._links.login } };
    await renderScreen(<AuthScreen />, {}, { signedOut: true, root: onlyLogin });
    expect(screen.queryByRole('button', { name: /가입하기/ })).not.toBeOnTheScreen();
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
