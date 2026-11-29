import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { RecordScreen } from './RecordScreen';
import { fakeNavigation, renderScreen, without } from '../test/harness';
import dayVideoOnly from '../../../server/api-spec/examples/day.video-only.json';
import videoAwaiting from '../../../server/api-spec/examples/video.awaiting-upload.json';
import videoReady from '../../../server/api-spec/examples/video.ready.json';

jest.mock('../native/files', () => ({
  readFile: jest.fn(async () => ({ blob: true })),
}));

const camera = require('../native/camera');

/** 오늘, 내 일기도 내 영상도 아직 없는 날 — 그 날 자원에 record 가 있다 (일기 없이 영상만 붙일 수 있다) */
const SELF = dayVideoOnly._links.self.href;
const dayToday = {
  ...dayVideoOnly,
  _links: {
    self: dayVideoOnly._links.self,
    write: dayVideoOnly._links.write,
    record: { href: `${SELF}/video`, method: 'POST', title: '5초 영상 붙이기' },
  },
  _embedded: without(dayVideoOnly._embedded, 'my-video'),
};

describe('영상 촬영', () => {
  it('화면 전체 카메라, 안내 문구 없음, 녹화 → 완료 → record 메타 → upload 바이트', async () => {
    const navigation = fakeNavigation();
    const { calls } = await renderScreen(
      <RecordScreen
        navigation={navigation}
        route={{ params: { from: dayToday as never } }}
      />,
      {
        [`POST ${dayToday._links.record.href}`]: () => ({
          status: 201,
          body: videoAwaiting,
        }),
        [`PUT ${videoAwaiting._links.upload.href}`]: () => ({
          status: 200,
          body: videoReady,
        }),
      },
    );
    expect(screen.getByTestId('camera-preview')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '촬영 그만두기' }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: '완료' }),
    ).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: '녹화 시작' }));
    expect(camera.__recorder.start).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: '녹화 멈추기' }));
    await act(async () => {});

    expect(screen.getByRole('button', { name: '다시 찍기' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());

    expect(calls[0].method).toBe('POST');
    expect(JSON.parse(calls[0].body as string)).toMatchObject({
      durationMs: 4800,
      contentType: 'video/mp4',
    });
    expect(typeof JSON.parse(calls[0].body as string).recordedAt).toBe(
      'string',
    );
    expect(calls[1]).toMatchObject({ method: 'PUT', body: { blob: true } });
    expect(calls[1].headers['Content-Type']).toBe('video/mp4');
  });

  it('record 링크가 없으면 녹화 버튼이 없다', async () => {
    const navigation = fakeNavigation();
    const noRecord = {
      ...dayToday,
      _links: { self: dayToday._links.self },
    } as typeof dayToday;
    await renderScreen(
      <RecordScreen
        navigation={navigation}
        route={{ params: { from: noRecord as never } }}
      />,
      {},
    );
    expect(
      screen.queryByRole('button', { name: '녹화 시작' }),
    ).not.toBeOnTheScreen();
  });

  it('올리기가 실패하면 다시 "완료" 때 record 는 다시 보내지 않고 upload 만 다시 한다', async () => {
    const navigation = fakeNavigation();
    let puts = 0;
    const { calls } = await renderScreen(
      <RecordScreen
        navigation={navigation}
        route={{ params: { from: dayToday as never } }}
      />,
      {
        [`POST ${dayToday._links.record.href}`]: () => ({
          status: 201,
          body: videoAwaiting,
        }),
        [`PUT ${videoAwaiting._links.upload.href}`]: () =>
          ++puts === 1
            ? {
                status: 413,
                body: { statusCode: 413, message: '영상이 너무 커요' },
              }
            : { status: 200, body: videoReady },
      },
    );
    await fireEvent.press(screen.getByRole('button', { name: '녹화 시작' }));
    await fireEvent.press(screen.getByRole('button', { name: '녹화 멈추기' }));
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    expect(await screen.findByText('영상이 너무 커요')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(calls.filter(c => c.method === 'POST')).toHaveLength(1);
    expect(calls.filter(c => c.method === 'PUT')).toHaveLength(2);
  });

  it('녹화를 시작하지 못하면 갇히지 않고 처음으로 돌아온다', async () => {
    camera.__recorder.start.mockImplementationOnce(() => {
      throw new Error('카메라 없음');
    });
    await renderScreen(
      <RecordScreen
        navigation={fakeNavigation()}
        route={{ params: { from: dayToday as never } }}
      />,
      {},
    );
    await fireEvent.press(screen.getByRole('button', { name: '녹화 시작' }));
    expect(
      await screen.findByRole('button', { name: '녹화 시작' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('카메라를 쓸 수 없어요')).toBeOnTheScreen();
  });

  it('영상 파일은 mp4 로 신고한다', async () => {
    expect(camera.VIDEO_CONTENT_TYPE).toBe('video/mp4');
  });

  it('429 면 "잠시 뒤에 다시 해 주세요"', async () => {
    await renderScreen(
      <RecordScreen
        navigation={fakeNavigation()}
        route={{ params: { from: dayToday as never } }}
      />,
      {
        [`POST ${dayToday._links.record.href}`]: () => ({
          status: 429,
          body: { statusCode: 429, message: 'Too Many Requests' },
        }),
      },
    );
    await fireEvent.press(screen.getByRole('button', { name: '녹화 시작' }));
    await fireEvent.press(screen.getByRole('button', { name: '녹화 멈추기' }));
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    expect(
      await screen.findByText('잠시 뒤에 다시 해 주세요'),
    ).toBeOnTheScreen();
  });

  it('녹화 도중 오류가 나면 멈춘 채로 두지 않고 처음으로 돌아와 알린다', async () => {
    await renderScreen(
      <RecordScreen
        navigation={fakeNavigation()}
        route={{ params: { from: dayToday as never } }}
      />,
      {},
    );
    await fireEvent.press(screen.getByRole('button', { name: '녹화 시작' }));
    expect(
      screen.getByRole('button', { name: '녹화 멈추기' }),
    ).toBeOnTheScreen();
    await act(async () => camera.__error(new Error('interrupted')));
    expect(screen.getByRole('button', { name: '녹화 시작' })).toBeOnTheScreen();
    expect(
      screen.getByText('녹화가 끊겼어요. 다시 찍어 주세요'),
    ).toBeOnTheScreen();
  });

  it('올리기 실패 뒤 다시 찍으면 앞 영상은 remove 로 지우고 새 메타데이터로 record 한다', async () => {
    const navigation = fakeNavigation();
    let puts = 0;
    const { calls } = await renderScreen(
      <RecordScreen
        navigation={navigation}
        route={{ params: { from: dayToday as never } }}
      />,
      {
        [`POST ${dayToday._links.record.href}`]: () => ({
          status: 201,
          body: videoAwaiting,
        }),
        [`PUT ${videoAwaiting._links.upload.href}`]: () =>
          ++puts === 1
            ? { status: 500, body: { statusCode: 500, message: '잠깐 문제' } }
            : { status: 200, body: videoReady },
        [`DELETE ${videoAwaiting._links.remove.href}`]: () => ({ status: 204 }),
        [`GET ${dayToday._links.self.href}`]: dayToday,
      },
    );
    await fireEvent.press(screen.getByRole('button', { name: '녹화 시작' }));
    await fireEvent.press(screen.getByRole('button', { name: '녹화 멈추기' }));
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    await screen.findByText('잠깐 문제');
    await fireEvent.press(screen.getByRole('button', { name: '다시 찍기' }));
    camera.__recorder.stop.mockResolvedValueOnce({
      path: '/tmp/clip2.mp4',
      durationMs: 3000,
    });
    await fireEvent.press(screen.getByRole('button', { name: '녹화 멈추기' }));
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(calls.map(c => c.method)).toEqual([
      'POST',
      'PUT',
      'DELETE',
      'GET',
      'POST',
      'PUT',
    ]);
    expect(JSON.parse(calls[4].body as string).durationMs).toBe(3000);
  });

  it('넘겨받은(올리다 만) 영상이 있는데 새로 찍으면 그 영상을 지우고 새로 record 한다', async () => {
    const navigation = fakeNavigation();
    const noRecord = {
      ...dayToday,
      _links: { self: dayToday._links.self },
    } as typeof dayToday;
    const { calls } = await renderScreen(
      <RecordScreen
        navigation={navigation}
        route={{
          params: { from: noRecord as never, video: videoAwaiting as never },
        }}
      />,
      {
        [`DELETE ${videoAwaiting._links.remove.href}`]: () => ({ status: 204 }),
        [`GET ${dayToday._links.self.href}`]: dayToday,
        [`POST ${dayToday._links.record.href}`]: () => ({
          status: 201,
          body: videoAwaiting,
        }),
        [`PUT ${videoAwaiting._links.upload.href}`]: () => ({
          status: 200,
          body: videoReady,
        }),
      },
    );
    await fireEvent.press(screen.getByRole('button', { name: '녹화 시작' }));
    await fireEvent.press(screen.getByRole('button', { name: '녹화 멈추기' }));
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(calls.map(c => c.method)).toEqual(['DELETE', 'GET', 'POST', 'PUT']);
  });
});
