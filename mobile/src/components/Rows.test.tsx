import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ExchangeRow } from './ExchangeRow';
import { SettingsRow } from './SettingsRow';
import { TabBar } from './TabBar';

describe('ExchangeRow', () => {
  it('이름·미리보기·시간, 둘 다 보냈을 때만 교환 완료 배지', async () => {
    const onPress = jest.fn();
    await render(
      <ExchangeRow name="도윤" preview="비 오는 날엔 역시 창가 자리." time="오전 9:20" status="done" onPress={onPress} />,
    );
    expect(screen.getByText('도윤')).toBeOnTheScreen();
    expect(screen.getByText('교환 완료')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalled();
  });

  it('진행 상태 배지는 없다', async () => {
    await render(<ExchangeRow name="지아" preview="아직 오늘의 일기가 없어요" time="어제" />);
    expect(screen.queryByText('교환 완료')).not.toBeOnTheScreen();
  });

  it('unread 면 읽지 않은 일기 점', async () => {
    await render(<ExchangeRow name="하린" preview="…" time="오후 5:12" unread />);
    expect(screen.getByLabelText('읽지 않은 일기')).toBeOnTheScreen();
  });
});

describe('SettingsRow', () => {
  it('chevron 줄은 버튼, 값 표시', async () => {
    const onPress = jest.fn();
    await render(<SettingsRow label="교환 상대" value="4명" onPress={onPress} />);
    expect(screen.getByText('4명')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /교환 상대/ }));
    expect(onPress).toHaveBeenCalled();
  });

  it('switch 줄은 스위치', async () => {
    const onChange = jest.fn();
    await render(<SettingsRow label="새 일기 알림" control="switch" checked onChange={onChange} />);
    await fireEvent.press(screen.getByRole('switch', { name: '새 일기 알림' }));
    expect(onChange).toHaveBeenCalledWith(false);
  });
});

describe('TabBar', () => {
  it('교환 · 달력 · 설정, 켜진 탭과 새 일기 점', async () => {
    const onChange = jest.fn();
    await render(
      <TabBar
        active="exchange"
        onChange={onChange}
        badges={{ exchange: true }}
      />,
    );
    expect(screen.getByRole('tab', { name: /교환/ })).toBeSelected();
    expect(screen.getByLabelText('새 일기')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: '달력' }));
    expect(onChange).toHaveBeenCalledWith('calendar');
    expect(screen.getByRole('tab', { name: '설정' })).toBeOnTheScreen();
  });
});
