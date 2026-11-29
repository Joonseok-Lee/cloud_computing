import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { ExchangesScreen } from './ExchangesScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import exchanges from '../../../server/api-spec/examples/exchanges.json';
import dayBoth from '../../../server/api-spec/examples/day.both-sent.json';

const EX = exchanges._embedded.exchanges[0];

describe('교환 목록', () => {
  it('제목·개수 없이 상대 줄만, 둘 다 보냈으면 교환 완료, 미리보기는 상대 일기 첫 줄', async () => {
    const navigation = fakeNavigation();
    await renderScreen(<ExchangesScreen navigation={navigation} route={{ params: undefined }} />, {
      'GET /api/exchanges': exchanges,
      [`GET ${EX._links.today.href}`]: dayBoth,
    });
    expect(await screen.findByText('보미')).toBeOnTheScreen();
    expect(screen.getByText('교환 완료')).toBeOnTheScreen();
    expect(await screen.findByText('오늘은 비가 왔다.')).toBeOnTheScreen();
    expect(screen.queryByText(/교환 중|명$/)).not.toBeOnTheScreen();
  });

  it('줄을 누르면 오늘 링크(today)로 일기 상세', async () => {
    const navigation = fakeNavigation();
    await renderScreen(<ExchangesScreen navigation={navigation} route={{ params: undefined }} />, {
      'GET /api/exchanges': exchanges,
      [`GET ${EX._links.today.href}`]: dayBoth,
    });
    await fireEvent.press(await screen.findByRole('button', { name: /보미/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('Diary', {
      href: EX._links.today.href,
      partnerName: '보미',
    });
  });

  it("invitations 링크가 있을 때만 '새 교환'", async () => {
    const navigation = fakeNavigation();
    const noInvite = { ...exchanges, _links: { self: exchanges._links.self } };
    await renderScreen(<ExchangesScreen navigation={navigation} route={{ params: undefined }} />, {
      'GET /api/exchanges': noInvite,
      [`GET ${EX._links.today.href}`]: dayBoth,
    });
    await screen.findByText('보미');
    expect(screen.queryByRole('button', { name: '새 교환' })).not.toBeOnTheScreen();
  });

  it("'새 교환'을 누르면 초대 화면", async () => {
    const navigation = fakeNavigation();
    await renderScreen(<ExchangesScreen navigation={navigation} route={{ params: undefined }} />, {
      'GET /api/exchanges': exchanges,
      [`GET ${EX._links.today.href}`]: dayBoth,
    });
    await fireEvent.press(await screen.findByRole('button', { name: '새 교환' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Invite');
  });

  it('아무도 안 보낸 날은 "아직 오늘의 일기가 없어요", 배지 없음', async () => {
    const navigation = fakeNavigation();
    const quiet = {
      ...exchanges,
      _embedded: {
        exchanges: [{ ...EX, status: null, statusLabel: null, today: { date: '2026-11-28', mineSent: false, partnerSent: false } }],
      },
    };
    await renderScreen(<ExchangesScreen navigation={navigation} route={{ params: undefined }} />, {
      'GET /api/exchanges': quiet,
    });
    expect(await screen.findByText('아직 오늘의 일기가 없어요')).toBeOnTheScreen();
    expect(screen.queryByText('교환 완료')).not.toBeOnTheScreen();
  });

  it('교환이 없으면 빈 화면 → 초대하기', async () => {
    const navigation = fakeNavigation();
    await renderScreen(<ExchangesScreen navigation={navigation} route={{ params: undefined }} />, {
      'GET /api/exchanges': { total: 0, _links: exchanges._links },
    });
    expect(await screen.findByText('아직 일기를 주고받는 사람이 없어요')).toBeOnTheScreen();
    expect(screen.getByText('한 사람을 초대하면 오늘부터 하루 한 장씩 주고받아요.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '초대하기' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Invite');
  });
});
