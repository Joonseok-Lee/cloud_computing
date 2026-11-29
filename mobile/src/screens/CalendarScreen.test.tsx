import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { CalendarScreen } from './CalendarScreen';
import { clock } from '../clock';
import { fakeNavigation, renderScreen } from '../test/harness';
import exchanges from '../../../server/api-spec/examples/exchanges.json';
import calendar from '../../../server/api-spec/examples/calendar.json';
import dayBoth from '../../../server/api-spec/examples/day.both-sent.json';

const EX = exchanges._embedded.exchanges[0];
const EX_CAL = EX._links.calendar.href.replace('{?month}', '');
const exCalendar = { ...calendar, _links: { ...calendar._links, exchange: { href: EX._links.self.href, title: '교환' } } };

const base = {
  'GET /api/exchanges': exchanges,
  [`GET ${EX_CAL}`]: exCalendar,
  [`GET ${dayBoth._links.self.href}`]: dayBoth,
};

describe('달력', () => {
  beforeEach(() => {
    clock.now = () => new Date(2026, 10, 29, 20, 10);
  });

  it('제목 없이 달력: 둘 다 보낸 날 초록(서로 교환), 한쪽만 노랑(상대만 보냄)', async () => {
    await renderScreen(<CalendarScreen navigation={fakeNavigation()} route={{ params: undefined }} />, base);
    expect(await screen.findByText('2026년 11월')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^28일, 서로 교환/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^29일, 상대만 보냄/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^27일, 기록 없음/)).toBeOnTheScreen();
  });

  it('상대가 한 명이면 상대 고르기를 두지 않는다', async () => {
    await renderScreen(<CalendarScreen navigation={fakeNavigation()} route={{ params: undefined }} />, base);
    await screen.findByText('2026년 11월');
    expect(screen.queryByRole('button', { name: '보미' })).not.toBeOnTheScreen();
  });

  it('prev · next 링크로 달을 넘긴다', async () => {
    const { calls } = await renderScreen(<CalendarScreen navigation={fakeNavigation()} route={{ params: undefined }} />, {
      ...base,
      'GET /api/calendar?month=2026-10': { ...calendar, month: '2026-10', _embedded: { days: [] } },
    });
    await fireEvent.press(await screen.findByRole('button', { name: '이전 달' }));
    expect(await screen.findByText('2026년 10월')).toBeOnTheScreen();
    expect(calls.at(-1)?.url).toContain('/api/calendar?month=2026-10');
  });

  it('날짜를 누르면 그날 상대 일기 카드 → 읽기', async () => {
    const navigation = fakeNavigation();
    await renderScreen(<CalendarScreen navigation={navigation} route={{ params: undefined }} />, base);
    await fireEvent.press(await screen.findByLabelText(/^28일, 서로 교환/));
    expect(await screen.findByText('11월 28일 토요일')).toBeOnTheScreen();
    expect(screen.getByText('교환 완료')).toBeOnTheScreen();
    expect(screen.getByText(/오늘은 비가 왔다/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '아리 님의 일기 읽기' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Diary', {
      href: dayBoth._links.self.href,
      partnerName: '아리',
    });
  });

  it('상대가 안 보낸 날은 "이날은 일기가 없어요"', async () => {
    await renderScreen(<CalendarScreen navigation={fakeNavigation()} route={{ params: undefined }} />, base);
    await fireEvent.press(await screen.findByLabelText(/^27일, 기록 없음/));
    expect(await screen.findByText('이날은 일기가 없어요')).toBeOnTheScreen();
  });

  it('교환 상대가 없으면 빈 달력 + "교환을 시작하면 여기에 도장이 찍혀요" + 초대하기', async () => {
    const navigation = fakeNavigation();
    await renderScreen(<CalendarScreen navigation={navigation} route={{ params: undefined }} />, {
      'GET /api/exchanges': { total: 0, _links: exchanges._links },
      'GET /api/calendar': { ...calendar, _embedded: { days: [] } },
    });
    expect(await screen.findByText('교환을 시작하면 여기에 도장이 찍혀요')).toBeOnTheScreen();
    expect(screen.getByText('2026년 11월')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '초대하기' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Invite');
  });

  it('달 넘김이 실패해도 다시 불러오면 달력이 돌아온다', async () => {
    let fail = true;
    await renderScreen(<CalendarScreen navigation={fakeNavigation()} route={{ params: undefined }} />, {
      ...base,
      'GET /api/calendar?month=2026-10': () =>
        fail ? { status: 500, body: { statusCode: 500, message: '잠깐 문제' } } : { status: 200, body: { ...calendar, month: '2026-10', _embedded: { days: [] } } },
    });
    await fireEvent.press(await screen.findByRole('button', { name: '이전 달' }));
    fail = false;
    await fireEvent.press(await screen.findByRole('button', { name: '다시 불러오기' }));
    expect(await screen.findByText(/2026년 1[01]월/)).toBeOnTheScreen();
  });

  it('고른 상대의 기록이 없는 날은 다른 상대 일기를 보여 주지 않는다', async () => {
    const two = {
      ...exchanges,
      total: 2,
      _embedded: {
        exchanges: [EX, { ...EX, id: 'other', partner: { id: 'p2', name: '서준' }, _links: { ...EX._links, calendar: { href: '/api/exchanges/other/calendar{?month}', templated: true } } }],
      },
    };
    await renderScreen(<CalendarScreen navigation={fakeNavigation()} route={{ params: undefined }} />, {
      ...base,
      'GET /api/exchanges': two,
      'GET /api/exchanges/other/calendar': exCalendar,
    });
    await fireEvent.press(await screen.findByRole('button', { name: '서준' }));
    await fireEvent.press(await screen.findByLabelText(/^28일/));
    expect(await screen.findByText('이날은 일기가 없어요')).toBeOnTheScreen();
  });
});
