import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { RecordScreen } from './RecordScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import diaryMine from '../../../server/api-spec/examples/diary.mine-today.json';
import videoAwaiting from '../../../server/api-spec/examples/video.awaiting-upload.json';
import videoReady from '../../../server/api-spec/examples/video.ready.json';

jest.mock('../native/files', () => ({ readFile: jest.fn(async () => ({ blob: true })) }));

const camera = require('../native/camera');

describe('영상 촬영', () => {
  it('화면 전체 카메라, 안내 문구 없음, 녹화 → 완료 → record 메타 → upload 바이트', async () => {
    const navigation = fakeNavigation();
    const { calls } = await renderScreen(
      <RecordScreen navigation={navigation} route={{ params: { diary: diaryMine as never } }} />,
      {
        [`POST ${diaryMine._links.record.href}`]: () => ({ status: 201, body: videoAwaiting }),
        [`PUT ${videoAwaiting._links.upload.href}`]: () => ({ status: 200, body: videoReady }),
      },
    );
    expect(screen.getByTestId('camera-preview')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '촬영 그만두기' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '완료' })).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: '녹화 시작' }));
    expect(camera.__recorder.start).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: '녹화 멈추기' }));
    await act(async () => {});

    expect(screen.getByRole('button', { name: '다시 찍기' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '완료' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());

    expect(calls[0].method).toBe('POST');
    expect(JSON.parse(calls[0].body as string)).toMatchObject({ durationMs: 4800, contentType: 'video/mp4' });
    expect(typeof JSON.parse(calls[0].body as string).recordedAt).toBe('string');
    expect(calls[1]).toMatchObject({ method: 'PUT', body: { blob: true } });
    expect(calls[1].headers['Content-Type']).toBe('video/mp4');
  });

  it('record 링크가 없으면 녹화 버튼이 없다', async () => {
    const navigation = fakeNavigation();
    const noRecord = { ...diaryMine, _links: { self: diaryMine._links.self } };
    await renderScreen(<RecordScreen navigation={navigation} route={{ params: { diary: noRecord as never } }} />, {});
    expect(screen.queryByRole('button', { name: '녹화 시작' })).not.toBeOnTheScreen();
  });
});
