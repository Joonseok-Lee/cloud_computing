import React from 'react';
import { Share } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { InviteScreen } from './InviteScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import invitations from '../../../server/api-spec/examples/invitations.json';
import invInviter from '../../../server/api-spec/examples/invitation.inviter-pending.json';
import me from '../../../server/api-spec/examples/me.json';

const SHARE = invInviter._links.share.href;

describe('새 교환 (초대장)', () => {
  it('열 때마다 create 로 새 초대장을 만든다 (1:1 이라 한 사람에 한 장): 내 아바타, "일기 교환 초대장", 링크 옆 복사', async () => {
    const navigation = fakeNavigation();
    const { calls } = await renderScreen(<InviteScreen navigation={navigation} route={{ params: undefined }} />, {
      'GET /api/invitations': invitations,
      'POST /api/invitations': () => ({ status: 201, body: invInviter }),
      'GET /api/me': me,
    });
    expect(await screen.findByText('일기 교환 초대장')).toBeOnTheScreen();
    expect(screen.getByText(SHARE.replace(/^https?:\/\//, ''))).toBeOnTheScreen();
    expect(screen.getByRole('image', { name: '아리' })).toBeOnTheScreen();
    expect(calls.filter(c => c.method === 'POST')).toHaveLength(1);
    expect(screen.queryByText(/청했어요/)).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: '복사' }));
    expect(Clipboard.setString).toHaveBeenCalledWith(SHARE);
  });

  it("'링크 공유하기'는 기기 공유 시트를 '○○ 님의 일기 교환 초대'로 연다", async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await renderScreen(<InviteScreen navigation={fakeNavigation()} route={{ params: undefined }} />, {
      'GET /api/invitations': invitations,
      'POST /api/invitations': () => ({ status: 201, body: invInviter }),
      'GET /api/me': me,
    });
    await fireEvent.press(await screen.findByRole('button', { name: '링크 공유하기' }));
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ title: '아리 님의 일기 교환 초대', url: SHARE }),
      expect.anything(),
    );
  });

  it('보낸 초대장이 없으면 create 링크로 하나 만든다', async () => {
    const { calls } = await renderScreen(<InviteScreen navigation={fakeNavigation()} route={{ params: undefined }} />, {
      'GET /api/invitations': { total: 0, _links: invitations._links },
      'POST /api/invitations': () => ({ status: 201, body: invInviter }),
      'GET /api/me': me,
    });
    expect(await screen.findByText(SHARE.replace(/^https?:\/\//, ''))).toBeOnTheScreen();
    await waitFor(() => expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/api/invitations'))).toBe(true));
  });
});
