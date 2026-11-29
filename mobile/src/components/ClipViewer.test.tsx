import React from 'react';
import { Dimensions } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ClipViewer, agoLabel } from './ClipViewer';

const partner = { who: 'partner' as const, name: '하린', postedAt: '15:48', source: { uri: 'p' } };
const mine = { who: 'me' as const, name: '나', postedAt: '19:05', source: { uri: 'm' } };
const myEmpty = { who: 'me' as const, name: '나', empty: true };

const haptics = require('../native/haptics');

/** 시각(ms)을 정해 한 번에 끄는 손짓: 누름(0) → 이동(moveAt) → 뗌(releaseAt) */
function drag(el: ReturnType<typeof screen.getByTestId>, dx: number, dy: number, moveAt = 2, releaseAt = 3) {
  const t = { identifier: 1, pageX: 100, pageY: 100, locationX: 100, locationY: 100, timestamp: 0 };
  const touch = (x: number, y: number, ts: number) => ({
    nativeEvent: {
      touches: [{ ...t, pageX: 100 + x, pageY: 100 + y, timestamp: ts }],
      changedTouches: [{ ...t, pageX: 100 + x, pageY: 100 + y, timestamp: ts }],
      pageX: 100 + x,
      pageY: 100 + y,
      timestamp: ts,
      identifier: 1,
    },
    touchHistory: undefined,
  });
  return { start: touch(0, 0, 0), move: touch(dx, dy, moveAt), end: touch(dx, dy, releaseAt) };
}

describe('agoLabel', () => {
  it('시 단위 차이로 n시간, 같은 시간대면 방금', () => {
    expect(agoLabel('15:48', '20:10')).toBe('5시간');
    expect(agoLabel('20:01', '20:10')).toBe('방금');
    expect(agoLabel('23:10', '01:00')).toBe('2시간');
  });
});

describe('ClipViewer', () => {
  it('위쪽 한 줄: 아바타 38 · 이름 · n시간. 닫기 버튼·바탕 띠 없음', async () => {
    await render(<ClipViewer clips={[partner, myEmpty]} now="20:10" onClose={() => {}} />);
    expect(screen.getByText('하린')).toBeOnTheScreen();
    expect(screen.getByText('5시간')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /닫기/ })).not.toBeOnTheScreen();
    expect(screen.getByTestId('viewer-avatar', { includeHiddenElements: true })).toHaveStyle({ width: 38, height: 38 });
  });

  it('지금 보는 영상만 재생한다 (소리 켬)', async () => {
    await render(<ClipViewer clips={[partner, mine]} index={0} now="20:10" />);
    expect(screen.getByTestId('viewer-video-0').props.paused).toBe(false);
    expect(screen.getByTestId('viewer-video-0').props.muted).toBe(false);
    expect(screen.getByTestId('viewer-video-1', { includeHiddenElements: true }).props.paused).toBe(true);
  });

  beforeEach(() => haptics.pageHaptic.mockClear());

  it('망설이지 않으면 짧게 밀기만 해도 손을 떼기 전에 넘어가고 햅틱도 바로', async () => {
    await render(<ClipViewer clips={[partner, mine]} now="20:10" />);
    const stage = screen.getByTestId('viewer-stage');
    const g = drag(stage, -12, 0, 30, 40);
    await fireEvent(stage, 'responderGrant', g.start);
    await fireEvent(stage, 'responderMove', g.move);
    expect(screen.getByText('나')).toBeOnTheScreen();
    expect(haptics.pageHaptic).toHaveBeenCalledTimes(1);
    await fireEvent(stage, 'responderRelease', g.end);
    expect(haptics.pageHaptic).toHaveBeenCalledTimes(1);
  });

  it('잠깐 멈춘 뒤에는 50% 를 넘겨야 넘어가고, 햅틱은 손을 뗄 때', async () => {
    await render(<ClipViewer clips={[partner, mine]} now="20:10" />);
    const stage = screen.getByTestId('viewer-stage');
    const half = Dimensions.get('window').width / 2;
    let g = drag(stage, -(half - 20), 0, 300, 320);
    await fireEvent(stage, 'responderGrant', g.start);
    await fireEvent(stage, 'responderMove', g.move);
    await fireEvent(stage, 'responderRelease', g.end);
    expect(screen.getByText('하린')).toBeOnTheScreen();
    expect(haptics.pageHaptic).not.toHaveBeenCalled();

    g = drag(stage, -(half + 20), 0, 300, 320);
    await fireEvent(stage, 'responderGrant', g.start);
    await fireEvent(stage, 'responderMove', g.move);
    expect(screen.getByText('하린')).toBeOnTheScreen();
    expect(haptics.pageHaptic).not.toHaveBeenCalled();
    await fireEvent(stage, 'responderRelease', g.end);
    expect(screen.getByText('나')).toBeOnTheScreen();
    expect(haptics.pageHaptic).toHaveBeenCalledTimes(1);
  });

  it('왼쪽으로 밀면 상대 → 나', async () => {
    await render(<ClipViewer clips={[partner, mine]} now="20:10" />);
    const stage = screen.getByTestId('viewer-stage');
    const g = drag(stage, -200, 0);
    await fireEvent(stage, 'responderGrant', g.start);
    await fireEvent(stage, 'responderMove', g.move);
    await fireEvent(stage, 'responderRelease', g.end);
    expect(screen.getByText('나')).toBeOnTheScreen();
    expect(screen.getByText('1시간')).toBeOnTheScreen();
  });

  it('내 영상이 없는 쪽으로 넘기면 촬영으로', async () => {
    const onRecord = jest.fn();
    await render(<ClipViewer clips={[partner, myEmpty]} now="20:10" onRecord={onRecord} />);
    const stage = screen.getByTestId('viewer-stage');
    const g = drag(stage, -200, 0);
    await fireEvent(stage, 'responderGrant', g.start);
    await fireEvent(stage, 'responderMove', g.move);
    await fireEvent(stage, 'responderRelease', g.end);
    expect(onRecord).toHaveBeenCalled();
  });

  it('끝(상대에서 오른쪽)으로 밀면 넘어가지 않는다', async () => {
    const onRecord = jest.fn();
    await render(<ClipViewer clips={[partner, mine]} now="20:10" onRecord={onRecord} />);
    const stage = screen.getByTestId('viewer-stage');
    const g = drag(stage, 200, 0);
    await fireEvent(stage, 'responderGrant', g.start);
    await fireEvent(stage, 'responderMove', g.move);
    await fireEvent(stage, 'responderRelease', g.end);
    expect(screen.getByText('하린')).toBeOnTheScreen();
    expect(onRecord).not.toHaveBeenCalled();
    expect(haptics.pageHaptic).not.toHaveBeenCalled();
  });

  it('record 링크가 없으면(onRecord 없음) 내 빈 칸에 "눌러서 촬영" 칩을 그리지 않는다', async () => {
    await render(<ClipViewer clips={[partner, myEmpty]} now="20:10" />);
    expect(screen.queryByText('눌러서 촬영', { includeHiddenElements: true })).not.toBeOnTheScreen();
  });

  it('아래로 140px 넘게 끌면 닫힌다, 덜 끌면 그대로', async () => {
    jest.useFakeTimers();
    const onClose = jest.fn();
    await render(<ClipViewer clips={[partner, mine]} now="20:10" onClose={onClose} />);
    const stage = screen.getByTestId('viewer-stage');
    let g = drag(stage, 0, 100);
    await fireEvent(stage, 'responderGrant', g.start);
    await fireEvent(stage, 'responderMove', g.move);
    await fireEvent(stage, 'responderRelease', g.end);
    await act(() => jest.advanceTimersByTime(400));
    expect(onClose).not.toHaveBeenCalled();
    g = drag(stage, 0, 200);
    await fireEvent(stage, 'responderGrant', g.start);
    await fireEvent(stage, 'responderMove', g.move);
    await fireEvent(stage, 'responderRelease', g.end);
    await act(() => jest.advanceTimersByTime(400));
    expect(onClose).toHaveBeenCalled();
    jest.useRealTimers();
  });
});
