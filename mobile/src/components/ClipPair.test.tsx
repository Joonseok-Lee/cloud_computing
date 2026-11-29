import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ClipPair } from './ClipPair';

describe('ClipPair', () => {
  it('영상이 있으면 가운데 HH:mm, 소리 없이 반복 자동 재생, 누르면 열기', async () => {
    const onOpen = jest.fn();
    await render(
      <ClipPair
        clips={[
          { who: 'partner', name: '하린', postedAt: '15:48', source: { uri: 'https://x/v.mp4' }, onOpen },
          { who: 'me', name: '나', empty: true, onRecord: () => {} },
        ]}
      />,
    );
    expect(screen.getByText('15:48')).toBeOnTheScreen();
    const video = screen.getByTestId('clip-video-partner');
    expect(video.props.muted).toBe(true);
    expect(video.props.repeat).toBe(true);
    expect(video.props.paused).toBe(false);
    expect(screen.queryByLabelText(/재생/)).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /하린 15:48 영상/ }));
    expect(onOpen).toHaveBeenCalled();
  });

  it('내 칸이 비면 00:00 과 "눌러서 촬영" 칩, 칸 전체가 버튼', async () => {
    const onRecord = jest.fn();
    await render(
      <ClipPair
        clips={[
          { who: 'partner', name: '하린', empty: true },
          { who: 'me', name: '나', empty: true, onRecord },
        ]}
      />,
    );
    expect(screen.getAllByText('00:00')).toHaveLength(2);
    expect(screen.getByText('눌러서 촬영')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /눌러서 촬영/ }));
    expect(onRecord).toHaveBeenCalled();
  });

  it('상대 칸이 비면 문구 없이 00:00 만, 누를 수 없다', async () => {
    await render(<ClipPair clips={[{ who: 'partner', name: '하린', empty: true }]} />);
    expect(screen.getByText('00:00')).toBeOnTheScreen();
    expect(screen.queryByText('눌러서 촬영')).not.toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('내 칸이 비었어도 촬영 링크가 없으면(onRecord 없음) 칩을 띄우지 않는다', async () => {
    await render(<ClipPair clips={[{ who: 'me', name: '나', empty: true }]} />);
    expect(screen.queryByText('눌러서 촬영')).not.toBeOnTheScreen();
    expect(screen.getByText('00:00')).toBeOnTheScreen();
  });

  it('보이지 않을 때(visible=false)는 영상을 멈춰 둔다', async () => {
    await render(
      <ClipPair visible={false} clips={[{ who: 'partner', name: '하린', postedAt: '15:48', source: { uri: 'v' } }]} />,
    );
    expect(screen.getByTestId('clip-video-partner').props.paused).toBe(true);
  });
});
