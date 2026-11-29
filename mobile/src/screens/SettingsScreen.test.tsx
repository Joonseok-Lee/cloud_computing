import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { SettingsScreen } from './SettingsScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import settings from '../../../server/api-spec/examples/settings.json';
import exchanges from '../../../server/api-spec/examples/exchanges.json';
import me from '../../../server/api-spec/examples/me.json';

const routes = {
  'GET /api/settings': settings,
  'GET /api/exchanges': exchanges,
  'PATCH /api/settings': (req: { body?: unknown }) => ({
    status: 200,
    body: { ...settings, notifications: { ...settings.notifications, ...JSON.parse(String(req.body)).notifications } },
  }),
};

describe('설정', () => {
  it('제목 없이 프로필 → 교환 → 알림 → 계정', async () => {
    await renderScreen(<SettingsScreen navigation={fakeNavigation()} route={{ params: undefined }} />, routes);
    expect(await screen.findByText(settings.name)).toBeOnTheScreen();
    expect(screen.getByText('교환')).toBeOnTheScreen();
    expect(screen.getByText('알림')).toBeOnTheScreen();
    expect(screen.getByText('계정')).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: `교환 상대, ${exchanges.total}명` })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '로그아웃' })).toBeOnTheScreen();
  });

  it('알림은 관리자가 켜 둔 종류만, 이름은 notificationTitles, 바꾸면 update(PATCH)', async () => {
    const { calls } = await renderScreen(<SettingsScreen navigation={fakeNavigation()} route={{ params: undefined }} />, routes);
    const sw = await screen.findByRole('switch', { name: '상대가 일기를 보냈을 때' });
    expect(sw).toBeChecked();
    expect(screen.getAllByRole('switch')).toHaveLength(3);
    await fireEvent.press(sw);
    await waitFor(() => expect(calls.some(c => c.method === 'PATCH')).toBe(true));
    const patch = calls.find(c => c.method === 'PATCH')!;
    expect(JSON.parse(String(patch.body))).toEqual({ notifications: { 'partner-diary': false } });
    await waitFor(() => expect(screen.getByRole('switch', { name: '상대가 일기를 보냈을 때' })).not.toBeChecked());
  });

  it('update 링크가 없으면 스위치를 바꿀 수 없다', async () => {
    const readOnly = { ...settings, _links: { self: settings._links.self, me: settings._links.me } };
    await renderScreen(<SettingsScreen navigation={fakeNavigation()} route={{ params: undefined }} />, {
      ...routes,
      'GET /api/settings': readOnly,
    });
    expect(await screen.findByRole('switch', { name: '상대가 일기를 보냈을 때' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /닉네임 바꾸기/ })).not.toBeOnTheScreen();
  });

  it('새 교환 초대 → 초대 화면, 프로필 → 닉네임 바꾸기', async () => {
    const navigation = fakeNavigation();
    await renderScreen(<SettingsScreen navigation={navigation} route={{ params: undefined }} />, routes);
    await fireEvent.press(await screen.findByRole('button', { name: '새 교환 초대' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Invite');
    await fireEvent.press(screen.getByRole('button', { name: /닉네임 바꾸기/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('Profile', { settings: expect.objectContaining({ name: settings.name }) });
  });

  it('delete-account 링크가 있으면 계정 삭제 줄 → 확인 화면으로 (바로 지우지 않는다)', async () => {
    const navigation = fakeNavigation();
    const { calls } = await renderScreen(<SettingsScreen navigation={navigation} route={{ params: undefined }} />, routes);
    await fireEvent.press(await screen.findByRole('button', { name: /계정 삭제/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('DeleteAccount', { settings: expect.objectContaining({ name: settings.name }) });
    expect(calls.some(c => c.method === 'DELETE')).toBe(false);
  });

  it('delete-account 링크가 없으면 계정 삭제 줄도 없다', async () => {
    const noDelete = { ...settings, _links: { self: settings._links.self, me: settings._links.me, update: settings._links.update } };
    await renderScreen(<SettingsScreen navigation={fakeNavigation()} route={{ params: undefined }} />, { ...routes, 'GET /api/settings': noDelete });
    await screen.findByText(settings.name);
    expect(screen.queryByText('계정 삭제')).not.toBeOnTheScreen();
  });

  it('로그아웃은 me 의 logout 링크(POST)를 부르고 토큰을 지운다', async () => {
    const { calls, client } = await renderScreen(<SettingsScreen navigation={fakeNavigation()} route={{ params: undefined }} />, {
      ...routes,
      'GET /api/me': me,
      [`POST ${me._links.logout.href}`]: () => ({ status: 204 }),
      'GET /api': { name: 'x', signedIn: false, _links: { self: { href: '/api' } } },
    });
    await fireEvent.press(await screen.findByRole('button', { name: '로그아웃' }));
    await waitFor(() => expect(calls.some(c => c.method === 'POST' && c.url.endsWith(me._links.logout.href))).toBe(true));
    expect((await client.authHeaders()).Authorization).toBeUndefined();
  });

  it('로그아웃 요청이 실패해도 이 기기에서는 로그아웃된다', async () => {
    const { client } = await renderScreen(<SettingsScreen navigation={fakeNavigation()} route={{ params: undefined }} />, {
      ...routes,
      'GET /api/me': me,
      [`POST ${me._links.logout.href}`]: () => ({ status: 500, body: { statusCode: 500, message: 'x' } }),
      'GET /api': { name: 'x', signedIn: false, _links: { self: { href: '/api' } } },
    });
    await fireEvent.press(await screen.findByRole('button', { name: '로그아웃' }));
    await waitFor(async () => expect((await client.authHeaders()).Authorization).toBeUndefined());
  });

  it('알림을 바꾸지 못하면 문구로 알리고 스위치는 그대로', async () => {
    await renderScreen(<SettingsScreen navigation={fakeNavigation()} route={{ params: undefined }} />, {
      ...routes,
      'PATCH /api/settings': () => ({ status: 500, body: { statusCode: 500, message: 'x' } }),
    });
    const sw = await screen.findByRole('switch', { name: '상대가 일기를 보냈을 때' });
    await fireEvent.press(sw);
    expect(await screen.findByText('알림을 바꾸지 못했어요. 다시 해 주세요')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: '상대가 일기를 보냈을 때' })).toBeChecked();
  });
});
