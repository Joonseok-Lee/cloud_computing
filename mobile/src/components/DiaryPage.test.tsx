import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DiaryPage } from './DiaryPage';

describe('DiaryPage', () => {
  it('읽기: 날짜·글쓴이·본문·보낸 시각', async () => {
    await render(
      <DiaryPage date="11월 29일 일요일" author="하린" body={'오늘은 비가 왔다.\n그래도 좋았다.'} footer="오후 5:12에 보냄" />,
    );
    expect(screen.getByText('11월 29일 일요일')).toBeOnTheScreen();
    expect(screen.getByText('하린')).toBeOnTheScreen();
    expect(screen.getByText(/오늘은 비가 왔다/)).toBeOnTheScreen();
    expect(screen.getByText('오후 5:12에 보냄')).toBeOnTheScreen();
  });

  it('읽기: 본문이 없으면 emptyText 한 줄', async () => {
    await render(<DiaryPage date="11월 29일 일요일" author="하린" emptyText="하린 님의 오늘 일기를 기다리고 있어요" />);
    expect(screen.getByText('하린 님의 오늘 일기를 기다리고 있어요')).toBeOnTheScreen();
  });

  it('본문은 스크롤하지 않는다 (ScrollView 가 없다)', async () => {
    const r = await render(<DiaryPage date="d" body="x" />);
    expect(JSON.stringify(r.toJSON())).not.toMatch(/RCTScrollView/);
  });

  it('쓰기: 빈칸 문구, 입력을 넘겨 준다', async () => {
    const onChange = jest.fn();
    await render(<DiaryPage date="d" author="나" editable value="" onChange={onChange} />);
    const input = screen.getByLabelText('일기 본문');
    expect(input.props.placeholder).toBe('오늘 하루를 한 장에 적어 보세요.');
    expect(input.props.scrollEnabled).toBe(false);
    await fireEvent.changeText(input, '안녕');
    expect(onChange).toHaveBeenCalledWith('안녕');
  });

  it('쓰기: 17줄을 넘는 입력은 받지 않고 "한 장을 다 채웠어요"', async () => {
    const onChange = jest.fn();
    const seventeen = Array.from({ length: 17 }, (_, i) => `${i + 1}`).join('\n');
    await render(<DiaryPage date="d" editable value={seventeen} onChange={onChange} />);
    expect(screen.queryByText('한 장을 다 채웠어요')).not.toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('일기 본문'), `${seventeen}\n18`);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('한 장을 다 채웠어요')).toBeOnTheScreen();
  });

  it('쓰기: 줄바꿈이 없어도 감싼 줄이 넘치면(내용 높이) 받지 않는다', async () => {
    const seen: string[] = [];
    function Harness() {
      const [v, setV] = React.useState('짧음');
      return (
        <DiaryPage
          date="d"
          editable
          value={v}
          onChange={next => {
            seen.push(next);
            setV(next);
          }}
        />
      );
    }
    await render(<Harness />);
    const input = screen.getByLabelText('일기 본문');
    await fireEvent(input, 'contentSizeChange', {
      nativeEvent: { contentSize: { width: 295, height: 28 } },
    });
    await fireEvent.changeText(input, '아주 긴 글');
    await fireEvent(input, 'contentSizeChange', {
      nativeEvent: { contentSize: { width: 295, height: 18 * 28 } },
    });
    expect(seen).toEqual(['아주 긴 글', '짧음']);
    expect(screen.getByLabelText('일기 본문')).toHaveDisplayValue('짧음');
    expect(screen.getByText('한 장을 다 채웠어요')).toBeOnTheScreen();
  });
});
