import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { InviteAcceptScreen } from './InviteAcceptScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import invInvitee from '../../../server/api-spec/examples/invitation.invitee-pending.json';
import invGuest from '../../../server/api-spec/examples/invitation.guest-pending.json';
import invAccepted from '../../../server/api-spec/examples/invitation.accepted.json';
import invInviter from '../../../server/api-spec/examples/invitation.inviter-pending.json';
import token from '../../../server/api-spec/examples/token.json';
import rootSignedIn from '../../../server/api-spec/examples/root.signed-in.json';
import rootAnonymous from '../../../server/api-spec/examples/root.anonymous.json';

const HREF = 'https://diary.example.com/api/invitations/x3X575enVqKvdupi-5DPsDPn';
const PATH = '/api/invitations/x3X575enVqKvdupi-5DPsDPn';

function open(routes: Record<string, unknown>, opts = {}) {
  const navigation = fakeNavigation();
  const r = renderScreen(<InviteAcceptScreen navigation={navigation} route={{ params: { href: HREF } }} />, routes, opts);
  return { navigation, r };
}

describe('받은 초대', () => {
  it('accept · decline 링크가 있으면 "아리 님이 일기 교환을 청했어요"와 수락하기 · 거절하기', async () => {
    await open({ [`GET ${PATH}`]: invInvitee }).r;
    expect(await screen.findByText(/아리 님이\s*일기 교환을 청했어요/)).toBeOnTheScreen();
    expect(screen.getByText('줄글 일기 한 장')).toBeOnTheScreen();
    expect(screen.getByText('5초 영상 하나')).toBeOnTheScreen();
    expect(screen.getByText('둘만 보는 교환 달력')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '수락하기' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '거절하기' })).toBeOnTheScreen();
  });

  it('수락하면 accept 링크로 POST 하고 교환 탭으로', async () => {
    const { navigation, r } = open({
      [`GET ${PATH}`]: invInvitee,
      [`POST ${invInvitee._links.accept.href}`]: () => ({ status: 200, body: invAccepted }),
    });
    const { calls } = await r;
    await fireEvent.press(await screen.findByRole('button', { name: '수락하기' }));
    await waitFor(() => expect(navigation.reset).toHaveBeenCalled());
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: expect.stringContaining('/accept') });
  });

  it('로그인 전이면 초대장의 login · signup 링크로 가입하고 같은 링크를 다시 연다', async () => {
    const { r } = open(
      {
        [`GET ${PATH}`]: (req: { headers: Record<string, string> }) => ({
          status: 200,
          body: req.headers.Authorization ? invInvitee : invGuest,
        }),
        'POST /api/auth/signup': () => ({ status: 201, body: token }),
        'GET /api': rootSignedIn,
      },
      { signedOut: true, root: rootAnonymous },
    );
    await r;
    expect(screen.queryByRole('button', { name: '수락하기' })).not.toBeOnTheScreen();
    await fireEvent.press(await screen.findByRole('button', { name: '가입하고 시작하기' }));
    await fireEvent.changeText(screen.getByLabelText('이메일'), 'b@b.c');
    await fireEvent.changeText(screen.getByLabelText('비밀번호'), '12345678');
    await fireEvent.changeText(screen.getByLabelText('닉네임'), '보미');
    await fireEvent.press(screen.getByRole('button', { name: '가입하기' }));
    expect(await screen.findByRole('button', { name: '수락하기' })).toBeOnTheScreen();
  });

  it('내가 보낸 초대장이면 수락 버튼 없이 알려 준다', async () => {
    await open({ [`GET ${PATH}`]: invInviter }).r;
    expect(await screen.findByText('내가 보낸 초대장이에요')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '수락하기' })).not.toBeOnTheScreen();
  });

  it('이미 수락한 초대장이면 exchange 링크로 교환 보기', async () => {
    const { navigation, r } = open({ [`GET ${PATH}`]: invAccepted });
    await r;
    await fireEvent.press(await screen.findByRole('button', { name: '교환 보기' }));
    expect(navigation.reset).toHaveBeenCalled();
  });
});
