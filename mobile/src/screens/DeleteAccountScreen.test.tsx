import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { DeleteAccountScreen } from './DeleteAccountScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import settings from '../../../server/api-spec/examples/settings.json';

const DEL = settings._links['delete-account'];

describe('계정 삭제 확인', () => {
  it('무엇이 사라지는지 말하고, 누르면 delete-account(DELETE) 후 로그아웃', async () => {
    const { calls, client } = await renderScreen(
      <DeleteAccountScreen navigation={fakeNavigation()} route={{ params: { settings: settings as never } }} />,
      {
        [`${DEL.method} ${DEL.href}`]: () => ({ status: 204 }),
        'GET /api': { name: 'x', signedIn: false, _links: { self: { href: '/api' } } },
      },
    );
    expect(screen.getByText('교환한 일기와 영상이 모두 지워져요. 되돌릴 수 없어요.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '계정 지우기' }));
    await waitFor(() => expect(calls.some(c => c.method === 'DELETE')).toBe(true));
    await waitFor(async () => expect((await client.authHeaders()).Authorization).toBeUndefined());
  });

  it('실패하면 문구로 알리고 그대로 둔다', async () => {
    const { client } = await renderScreen(
      <DeleteAccountScreen navigation={fakeNavigation()} route={{ params: { settings: settings as never } }} />,
      { [`${DEL.method} ${DEL.href}`]: () => ({ status: 500, body: { statusCode: 500, message: '잠깐 문제가 있어요' } }) },
    );
    await fireEvent.press(screen.getByRole('button', { name: '계정 지우기' }));
    expect(await screen.findByText('잠깐 문제가 있어요')).toBeOnTheScreen();
    expect((await client.authHeaders()).Authorization).toBe('Bearer test-token');
  });

  it('링크가 없으면 지우기 버튼이 없다', async () => {
    const s = { ...settings, _links: { self: settings._links.self } };
    await renderScreen(<DeleteAccountScreen navigation={fakeNavigation()} route={{ params: { settings: s as never } }} />, {});
    expect(screen.queryByRole('button', { name: '계정 지우기' })).not.toBeOnTheScreen();
  });
});
