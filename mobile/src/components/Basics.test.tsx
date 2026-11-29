import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { Button } from './Button';
import { Switch } from './Switch';
import { EmptyState } from './EmptyState';
import { TextField } from './TextField';
import { Icon } from './Icon';

describe('Avatar', () => {
  it('사진이 없으면 닉네임 첫 글자, 접근성 이름은 닉네임', async () => {
    await render(<Avatar name="하린" />);
    expect(screen.getByRole('image', { name: '하린' })).toBeOnTheScreen();
    expect(screen.getByText('하')).toBeOnTheScreen();
  });

  it('decorative 면 스크린 리더가 읽지 않는다', async () => {
    await render(<Avatar name="하린" decorative />);
    expect(screen.queryByRole('image', { name: '하린' })).not.toBeOnTheScreen();
  });
});

describe('Badge', () => {
  it('글자를 그대로 붙인다', async () => {
    await render(<Badge tone="leaf">교환 완료</Badge>);
    expect(screen.getByText('교환 완료')).toBeOnTheScreen();
  });
});

describe('Button', () => {
  it('누르면 onPress, disabled 면 누를 수 없다', async () => {
    const onPress = jest.fn();
    await render(<Button onPress={onPress}>보내기</Button>);
    await fireEvent.press(screen.getByRole('button', { name: '보내기' }));
    expect(onPress).toHaveBeenCalledTimes(1);

    await render(
      <Button onPress={onPress} disabled>
        보내기
      </Button>,
    );
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();
  });
});

describe('Switch', () => {
  it('켜고 끈다', async () => {
    const onChange = jest.fn();
    await render(<Switch label="새 일기 알림" checked={false} onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: '새 일기 알림' });
    expect(sw).not.toBeChecked();
    await fireEvent.press(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('EmptyState', () => {
  it('제목, 설명, 행동 하나', async () => {
    const onAction = jest.fn();
    await render(
      <EmptyState
        title="아직 일기를 주고받는 사람이 없어요"
        description="한 사람을 초대하면 오늘부터 하루 한 장씩 주고받아요."
        actionLabel="초대하기"
        onAction={onAction}
      />,
    );
    expect(screen.getByText('아직 일기를 주고받는 사람이 없어요')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '초대하기' }));
    expect(onAction).toHaveBeenCalled();
  });

  it('행동이 없으면 버튼도 없다', async () => {
    await render(<EmptyState title="비었어요" />);
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });
});

describe('TextField', () => {
  it('라벨과 오류 문구를 보여 준다', async () => {
    await render(<TextField label="이메일" value="" onChangeText={() => {}} error="이메일을 적어 주세요" />);
    expect(screen.getByLabelText('이메일')).toBeOnTheScreen();
    expect(screen.getByText('이메일을 적어 주세요')).toBeOnTheScreen();
  });
});

describe('Icon', () => {
  it('title 이 있을 때만 읽힌다', async () => {
    await render(<Icon name="chevron-left" title="뒤로" />);
    expect(screen.getByLabelText('뒤로')).toBeOnTheScreen();
  });
});
