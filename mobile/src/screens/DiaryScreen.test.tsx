import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { DiaryScreen } from './DiaryScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import dayBoth from '../../../server/api-spec/examples/day.both-sent.json';
import dayPartnerNot from '../../../server/api-spec/examples/day.partner-not-sent.json';
import { formatTime } from '../format';

const HREF = dayBoth._links.self.href;

/** 오늘 아직 아무도 안 쓴 날: mine·partner 없고 write 가 있다 */
const dayEmpty = {
  ...dayBoth,
  mineSent: false,
  partnerSent: false,
  _links: {
    self: dayBoth._links.self,
    exchange: dayBoth._links.exchange,
    prev: dayBoth._links.prev,
    write: { href: '/api/exchanges/b43f49d6-4057-4854-aeb2-76b611232841/diaries', method: 'POST', title: '오늘 일기 보내기' },
  },
  _embedded: {},
};

function open(day: object, partnerName = '아리') {
  const navigation = fakeNavigation();
  const r = renderScreen(
    <DiaryScreen navigation={navigation} route={{ params: { href: HREF, partnerName } }} />,
    { [`GET ${HREF}`]: day },
  );
  return { navigation, r };
}

describe('일기 상세', () => {
  it('첫 장: 상대 일기 한 장, 날짜·보낸 시각, 머리는 "아리 님과의 일기"', async () => {
    await open(dayBoth).r;
    expect(await screen.findByText(/오늘은 비가 왔다/)).toBeOnTheScreen();
    expect(screen.getByText('아리 님과의 일기')).toBeOnTheScreen();
    expect(screen.getByText('11월 28일 토요일')).toBeOnTheScreen();
    const sent = formatTime(new Date(dayBoth._embedded['partner-diary'].createdAt));
    expect(screen.getByText(`${sent}에 보냄`)).toBeOnTheScreen();
  });

  it('write 링크가 없으면 "내 일기 쓰기" 버튼이 없다', async () => {
    await open(dayBoth).r;
    await screen.findByText(/오늘은 비가 왔다/);
    expect(screen.queryByRole('button', { name: '내 일기 쓰기' })).not.toBeOnTheScreen();
  });

  it('write 링크가 있으면 "내 일기 쓰기" → 쓰기 화면에 그 자원을 넘긴다', async () => {
    const { navigation, r } = open(dayEmpty);
    await r;
    await fireEvent.press(await screen.findByRole('button', { name: '내 일기 쓰기' }));
    expect(navigation.navigate).toHaveBeenCalledWith(
      'Write',
      expect.objectContaining({ partnerName: '아리', date: '2026-11-28' }),
    );
    const from = navigation.navigate.mock.calls[0][1].from;
    expect(from._links.write.href).toBe(dayEmpty._links.write.href);
  });

  it('상대가 오늘 아직 안 썼으면 빈 종이에 기다리는 문구', async () => {
    await open(dayPartnerNot, '보미').r;
    expect(await screen.findByText('보미 님의 오늘 일기를 기다리고 있어요')).toBeOnTheScreen();
  });

  it('지난날 상대가 안 보냈으면 "이날은 일기가 없어요"', async () => {
    await open({ ...dayPartnerNot, isToday: false }, '보미').r;
    expect(await screen.findByText('이날은 일기가 없어요')).toBeOnTheScreen();
  });

  it('둘째 장: 위 상대 영상(14:07), 아래 내 칸이 비었고 record 링크가 있으면 "눌러서 촬영" → 촬영', async () => {
    const { navigation, r } = open(dayBoth);
    await r;
    expect(await screen.findByText('14:07')).toBeOnTheScreen();
    await fireEvent.press(await screen.findByRole('button', { name: /눌러서 촬영/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('Record', {
      diary: expect.objectContaining({ id: dayBoth._embedded['my-diary'].id }),
    });
    expect(navigation.navigate.mock.calls[0][1].video).toBeUndefined();
  });

  it('영상 칸을 누르면 전체 화면(상대 = 0번)', async () => {
    const { navigation, r } = open(dayBoth);
    await r;
    await fireEvent.press(await screen.findByRole('button', { name: /아리 14:07 영상/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('Clip', { day: expect.anything(), index: 0 });
  });

  it('내 영상이 이미 있으면(record 없음) 촬영 칩이 없고 내 시각이 보인다', async () => {
    await open(dayPartnerNot, '보미').r;
    await screen.findByText('보미 님의 오늘 일기를 기다리고 있어요');
    expect(screen.queryByText('눌러서 촬영')).not.toBeOnTheScreen();
    expect(screen.getByText('14:07')).toBeOnTheScreen();
    expect(screen.getByText('00:00')).toBeOnTheScreen();
  });

  it('아직 내 일기도 없으면 촬영 칩이 없다 (record 링크가 없으니까)', async () => {
    await open(dayEmpty).r;
    await screen.findByRole('button', { name: '내 일기 쓰기' });
    expect(screen.queryByText('눌러서 촬영')).not.toBeOnTheScreen();
    expect(screen.getAllByText('00:00')).toHaveLength(2);
  });

  it('페이지 점 같은 넘김 표시는 없다', async () => {
    await open(dayBoth).r;
    await screen.findByText(/오늘은 비가 왔다/);
    expect(screen.queryByLabelText(/페이지/)).not.toBeOnTheScreen();
  });

  it('내 영상이 올리다 만 채(awaiting_upload, upload 링크)면 내 칸에서 다시 올리러 간다', async () => {
    const awaiting = {
      ...dayBoth._embedded['my-diary'],
      _links: { ...dayBoth._embedded['my-diary']._links, record: undefined },
      _embedded: { video: { ...dayBoth._embedded['partner-diary']._embedded.video, status: 'awaiting_upload', _links: { self: { href: '/api/videos/v' }, upload: { href: '/api/videos/v/content', method: 'PUT', type: 'video/mp4' } } } },
    };
    const day = { ...dayBoth, _embedded: { ...dayBoth._embedded, 'my-diary': awaiting } };
    const { navigation, r } = open(day);
    await r;
    await fireEvent.press(await screen.findByRole('button', { name: /눌러서 촬영/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('Record', {
      diary: expect.objectContaining({ id: awaiting.id }),
      video: expect.objectContaining({ status: 'awaiting_upload' }),
    });
  });

  it('내 영상을 누가 올리는 중(uploading, upload 링크 없음)이면 촬영 칩이 없다', async () => {
    const mine = dayBoth._embedded['my-diary'];
    const uploading = {
      ...mine,
      _links: { ...mine._links, record: undefined },
      _embedded: { video: { ...dayBoth._embedded['partner-diary']._embedded.video, status: 'uploading', _links: { self: { href: '/api/videos/v' } } } },
    };
    await open({ ...dayBoth, _embedded: { ...dayBoth._embedded, 'my-diary': uploading } }).r;
    await screen.findByText(dayBoth._embedded['partner-diary']._embedded.video.time);
    expect(screen.queryByText('눌러서 촬영')).not.toBeOnTheScreen();
  });

  it('머리·종이·아래 버튼 어디서든 옆으로 밀 수 있게 화면 전체가 넘김 영역이다', async () => {
    await open(dayEmpty).r;
    const pager = await screen.findByTestId('diary-pager');
    expect(pager).toContainElement(screen.getByText('아리 님과의 일기'));
    expect(pager).toContainElement(screen.getByRole('button', { name: '내 일기 쓰기' }));
    expect(pager).toContainElement(screen.getByText('11월 28일 토요일'));
  });

  it('영상 장에 있는 동안은 화면 뒤로가기 제스처를 끄고, 첫 장에서 오른쪽으로 밀면 교환 목록으로', async () => {
    const { navigation, r } = open(dayBoth);
    await r;
    const pager = await screen.findByTestId('diary-pager');
    const ev = (x: number, t: number) => ({ nativeEvent: { pageX: x, pageY: 400, timestamp: t, touches: [], changedTouches: [] } });
    const swipe = async (dx: number) => {
      await fireEvent(pager, 'touchStart', ev(200, 0));
      await fireEvent(pager, 'responderGrant', ev(200, 0));
      await fireEvent(pager, 'responderMove', ev(200 + dx, 20));
      await fireEvent(pager, 'responderRelease', ev(200 + dx, 30));
    };
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
    await swipe(-12);
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
    await swipe(12);
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
    await swipe(12);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});
