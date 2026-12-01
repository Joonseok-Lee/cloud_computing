import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { DiaryScreen } from './DiaryScreen';
import { fakeNavigation, renderScreen, without } from '../test/harness';
import dayBoth from '../../../server/api-spec/examples/day.both-sent.json';
import dayPartnerNot from '../../../server/api-spec/examples/day.partner-not-sent.json';
import dayVideoOnly from '../../../server/api-spec/examples/day.video-only.json';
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
    write: {
      href: '/api/exchanges/b43f49d6-4057-4854-aeb2-76b611232841/diaries',
      method: 'POST',
      title: '오늘 일기 보내기',
    },
  },
  _embedded: {},
};

function open(day: object, partnerName = '아리') {
  const navigation = fakeNavigation();
  const r = renderScreen(
    <DiaryScreen
      navigation={navigation}
      route={{ params: { href: HREF, partnerName } }}
    />,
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
    const sent = formatTime(
      new Date(dayBoth._embedded['partner-diary'].createdAt),
    );
    expect(screen.getByText(`${sent}에 보냄`)).toBeOnTheScreen();
  });

  it('write 링크가 없으면 "내 일기 쓰기" 버튼이 없다', async () => {
    await open(dayBoth).r;
    await screen.findByText(/오늘은 비가 왔다/);
    expect(
      screen.queryByRole('button', { name: '내 일기 쓰기' }),
    ).not.toBeOnTheScreen();
  });

  it('write 링크가 있으면 "내 일기 쓰기" → 쓰기 화면에 그 자원을 넘긴다', async () => {
    const { navigation, r } = open(dayEmpty);
    await r;
    await fireEvent.press(
      await screen.findByRole('button', { name: '내 일기 쓰기' }),
    );
    expect(navigation.navigate).toHaveBeenCalledWith(
      'Write',
      expect.objectContaining({ partnerName: '아리', date: '2026-11-28' }),
    );
    const from = navigation.navigate.mock.calls[0][1].from;
    expect(from._links.write.href).toBe(dayEmpty._links.write.href);
  });

  it('상대가 오늘 아직 안 썼으면 빈 종이에 기다리는 문구', async () => {
    await open(dayPartnerNot, '보미').r;
    expect(
      await screen.findByText('보미 님의 오늘 일기를 기다리고 있어요'),
    ).toBeOnTheScreen();
  });

  it('지난날 상대가 안 보냈으면 "이날은 일기가 없어요"', async () => {
    await open({ ...dayPartnerNot, isToday: false }, '보미').r;
    expect(await screen.findByText('이날은 일기가 없어요')).toBeOnTheScreen();
  });

  it('페이지 점 같은 넘김 표시는 없다', async () => {
    await open(dayBoth).r;
    await screen.findByText(/오늘은 비가 왔다/);
    expect(screen.queryByLabelText(/페이지/)).not.toBeOnTheScreen();
  });

  describe('둘째 장 영상 — 일기와 따로 (그 날의 my-video · partner-video · record)', () => {
    const partnerVideo = dayVideoOnly._embedded['partner-video'];
    const myVideo = dayVideoOnly._embedded['my-video'];
    const RECORD = {
      href: `${HREF}/video`,
      method: 'POST',
      title: '5초 영상 붙이기',
    };
    /** 오늘, 내 영상이 아직 없음 → record */
    const withoutMyVideo = (base: typeof dayVideoOnly) => {
      return {
        ...base,
        _links: { ...without(base._links, 'my-video'), record: RECORD },
        _embedded: without(base._embedded, 'my-video'),
      };
    };

    it('영상은 그 날의 partner-video · my-video 에서 그린다 (내 일기가 없어도)', async () => {
      await open(dayVideoOnly).r;
      expect(dayVideoOnly._embedded).not.toHaveProperty('my-diary');
      expect(await screen.findByText(partnerVideo.time)).toBeOnTheScreen();
      expect(screen.getAllByText(myVideo.time).length).toBeGreaterThan(0);
      expect(
        screen.getByRole('button', { name: '내 일기 쓰기' }),
      ).toBeOnTheScreen();
    });

    it('내 일기를 안 썼어도 그 날의 record 가 있으면 "눌러서 촬영" → 촬영 화면에 그 날 자원을 넘긴다', async () => {
      const day = withoutMyVideo(dayVideoOnly);
      const { navigation, r } = open(day);
      await r;
      await fireEvent.press(
        await screen.findByRole('button', { name: /눌러서 촬영/ }),
      );
      expect(navigation.navigate).toHaveBeenCalledWith('Record', {
        from: expect.objectContaining({
          _links: expect.objectContaining({ record: RECORD }),
        }),
      });
      expect(navigation.navigate.mock.calls[0][1].video).toBeUndefined();
    });

    it('내 영상이 있으면(record 없음) 촬영 칩이 없고 내 시각이 보인다', async () => {
      await open(dayVideoOnly).r;
      await screen.findByText(partnerVideo.time);
      expect(screen.queryByText('눌러서 촬영')).not.toBeOnTheScreen();
    });

    it('record 가 없고 내 영상도 없으면(지난날) 내 칸은 00:00, 칩 없음', async () => {
      const past = withoutMyVideo(dayVideoOnly);
      await open({
        ...past,
        isToday: false,
        _links: without(past._links, 'record'),
      }).r;
      await screen.findByText(partnerVideo.time);
      expect(screen.queryByText('눌러서 촬영')).not.toBeOnTheScreen();
      expect(screen.getByText('00:00')).toBeOnTheScreen();
    });

    it('상대 일기가 없어도 상대 영상(partner-video)은 보인다', async () => {
      await open({
        ...dayVideoOnly,
        partnerSent: false,
        _embedded: without(dayVideoOnly._embedded, 'partner-diary'),
      }).r;
      expect(await screen.findByText(partnerVideo.time)).toBeOnTheScreen();
    });

    it('영상 칸을 누르면 전체 화면(상대 = 0번)', async () => {
      const { navigation, r } = open(dayVideoOnly);
      await r;
      await fireEvent.press(
        await screen.findByRole('button', {
          name: new RegExp(`${partnerVideo.time} 영상`),
        }),
      );
      expect(navigation.navigate).toHaveBeenCalledWith('Clip', {
        day: expect.anything(),
        index: 0,
      });
    });

    it('내 영상이 올리다 만 채(awaiting_upload, upload 링크)면 내 칸에서 다시 올리러 간다', async () => {
      const awaiting = {
        ...myVideo,
        status: 'awaiting_upload',
        _links: {
          self: myVideo._links.self,
          day: myVideo._links.day,
          upload: {
            href: `${myVideo._links.self.href}/content`,
            method: 'PUT',
            type: 'video/mp4',
          },
        },
      };
      const day = {
        ...dayVideoOnly,
        _embedded: { ...dayVideoOnly._embedded, 'my-video': awaiting },
      };
      const { navigation, r } = open(day);
      await r;
      await fireEvent.press(
        await screen.findByRole('button', { name: /눌러서 촬영/ }),
      );
      expect(navigation.navigate).toHaveBeenCalledWith('Record', {
        from: expect.objectContaining({ date: day.date }),
        video: expect.objectContaining({ status: 'awaiting_upload' }),
      });
    });

    it('누가 올리는 중(uploading, upload 없음)이면 촬영 칩이 없다', async () => {
      const uploading = {
        ...myVideo,
        status: 'uploading',
        _links: { self: myVideo._links.self, day: myVideo._links.day },
      };
      await open({
        ...dayVideoOnly,
        _embedded: { ...dayVideoOnly._embedded, 'my-video': uploading },
      }).r;
      await screen.findByText(partnerVideo.time);
      expect(screen.queryByText('눌러서 촬영')).not.toBeOnTheScreen();
    });
  });

  it('머리 아래 전부(종이·아래 버튼)가 네이티브 페이저 첫 장 안에 있다 — 어디서 밀어도 넘어간다', async () => {
    await open(dayEmpty).r;
    const pager = await screen.findByTestId('diary-pager');
    expect(pager).toContainElement(
      screen.getByRole('button', { name: '내 일기 쓰기' }),
    );
    expect(pager).toContainElement(screen.getByText('11월 28일 토요일'));
    expect(pager.props.onMoveShouldSetResponderCapture).toBeUndefined();
  });

  it('상대가 공유하지 않은 날에도 넘어갈 둘째 장이 있고, 영상 칸은 영상을 받기 전에도 바로 그려진다', async () => {
    const clipsModule = require('./clips');
    const pending = jest
      .spyOn(clipsModule, 'clipsOf')
      .mockReturnValue(new Promise(() => {}));
    try {
      const day = {
        ...dayPartnerNot,
        _links: {
          ...dayPartnerNot._links,
          record: { href: `${HREF}/video`, method: 'POST', title: '5초 영상 붙이기' },
        },
        _embedded: without(dayPartnerNot._embedded ?? {}, 'my-video', 'partner-video'),
      };
      await open(day).r;
      const pager = await screen.findByTestId('diary-pager');
      expect(pager).toContainElement(
        screen.getByRole('button', { name: /눌러서 촬영/ }),
      );
      expect(screen.getAllByText('00:00', { includeHiddenElements: true })).toHaveLength(2);
    } finally {
      pending.mockRestore();
    }
  });

  it('영상 장은 홈 인디케이터(아래 안전 영역) 위에서 끝난다 — 아래 칸이 화면 밖으로 넘어가지 않는다', async () => {
    await open(dayBoth).r;
    // 하네스의 아래 안전 영역은 34
    expect(
      await screen.findByTestId('clip-page', { includeHiddenElements: true }),
    ).toHaveStyle({ paddingBottom: 34 });
  });

  it('한 번 밀면 한 번만: 영상 장에 있는 동안은 화면 뒤로가기 제스처를 끄고, 첫 장으로 오면 다시 켠다', async () => {
    const { navigation, r } = open(dayBoth);
    await r;
    const pager = await screen.findByTestId('diary-pager');
    const select = (position: number) =>
      fireEvent(pager, 'pageSelected', { nativeEvent: { position } });
    expect(navigation.setOptions).toHaveBeenLastCalledWith({
      gestureEnabled: true,
    });
    await select(1);
    expect(navigation.setOptions).toHaveBeenLastCalledWith({
      gestureEnabled: false,
    });
    await select(0);
    expect(navigation.setOptions).toHaveBeenLastCalledWith({
      gestureEnabled: true,
    });
    // 넘김이 화면을 닫지 않는다 — 교환 목록으로는 OS 뒤로가기(왼쪽 가장자리 스와이프·뒤로 버튼)로만
    expect(navigation.goBack).not.toHaveBeenCalled();
  });
});
