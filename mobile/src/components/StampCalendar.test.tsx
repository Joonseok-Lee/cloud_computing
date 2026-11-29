import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StampCalendar } from './StampCalendar';
import { Stamp } from './Stamp';

describe('Stamp', () => {
  it('모양과 함께 읽어 주는 라벨', async () => {
    await render(
      <>
        <Stamp day={28} state="both" />
        <Stamp day={29} state="one" who="me" today />
        <Stamp day={27} state="one" who="partner" />
        <Stamp day={26} />
      </>,
    );
    expect(screen.getByLabelText('28일, 서로 교환')).toBeOnTheScreen();
    expect(screen.getByLabelText('29일, 나만 보냄, 오늘')).toBeOnTheScreen();
    expect(screen.getByLabelText('27일, 상대만 보냄')).toBeOnTheScreen();
    expect(screen.getByLabelText('26일, 기록 없음')).toBeOnTheScreen();
  });
});

describe('StampCalendar', () => {
  it('월 제목, 일요일부터 머리글, 그 달 날짜 수만큼 칸', async () => {
    await render(<StampCalendar year={2026} month={11} days={{}} />);
    expect(screen.getByText('2026년 11월')).toBeOnTheScreen();
    expect(screen.getAllByText(/^[일월화수목금토]$/, { includeHiddenElements: true }).map(e => e.props.children)).toEqual(['일', '월', '화', '수', '목', '금', '토']);
    expect(screen.getByLabelText('30일, 기록 없음')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^31일/)).not.toBeOnTheScreen();
  });

  it('날짜를 누르면 onSelect, 오늘 이후는 누를 수 없다', async () => {
    const onSelect = jest.fn();
    await render(
      <StampCalendar year={2026} month={11} today={28} days={{ 28: 'both' }} onSelect={onSelect} />,
    );
    await fireEvent.press(screen.getByLabelText('28일, 서로 교환, 오늘'));
    expect(onSelect).toHaveBeenCalledWith(28);
    expect(screen.getByLabelText('29일, 기록 없음')).toBeDisabled();
  });

  it('이전·다음 달 버튼은 핸들러가 있을 때만', async () => {
    const onPrev = jest.fn();
    await render(<StampCalendar year={2026} month={11} onPrev={onPrev} />);
    await fireEvent.press(screen.getByRole('button', { name: '이전 달' }));
    expect(onPrev).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: '다음 달' })).not.toBeOnTheScreen();
  });
});
