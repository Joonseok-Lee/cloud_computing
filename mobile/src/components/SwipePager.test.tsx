import React from 'react';
import { BackHandler, Pressable, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SwipePager } from './SwipePager';

const haptics = require('../native/haptics');

/** 네이티브 페이저가 한 장을 골랐다고 알리는 것 (손짓 판정은 OS 가 한다) */
async function select(position: number) {
  await fireEvent(screen.getByTestId('pager'), 'pageSelected', {
    nativeEvent: { position },
  });
}

describe('SwipePager (일기 두 장, 네이티브 페이저)', () => {
  beforeEach(() => haptics.pageHaptic.mockClear());

  function setup(extra: Partial<React.ComponentProps<typeof SwipePager>> = {}) {
    const onChange = jest.fn();
    const onBackGestureChange = jest.fn();
    return render(
      <SwipePager
        testID="pager"
        onChange={onChange}
        onBackGestureChange={onBackGestureChange}
        {...extra}
      >
        <Text>첫 장</Text>
        <Text>둘째 장</Text>
      </SwipePager>,
    ).then(() => ({ onChange, onBackGestureChange }));
  }

  it('넘김 표시(페이지 점) 없이 두 장을 네이티브 페이저에 둔다', async () => {
    await setup();
    const pager = screen.getByTestId('pager');
    expect(pager).toContainElement(screen.getByText('첫 장'));
    expect(pager).toContainElement(
      screen.getByText('둘째 장', { includeHiddenElements: true }),
    );
    expect(screen.queryByLabelText(/페이지/)).not.toBeOnTheScreen();
  });

  it('손짓 판정은 OS 에 맡긴다: 직접 만든 터치 가로채기가 없다', async () => {
    await setup();
    const pager = screen.getByTestId('pager');
    expect(pager.props.onMoveShouldSetResponderCapture).toBeUndefined();
    expect(pager.props.onResponderMove).toBeUndefined();
  });

  it('갈 곳 없는 쪽으로 튕겨 나가지 않는다 (overdrag 끔)', async () => {
    await setup();
    expect(screen.getByTestId('pager').props.overdrag).toBe(false);
  });

  it('한 장을 고를 때마다 한 번: onChange · 햅틱', async () => {
    const { onChange } = await setup();
    await select(1);
    expect(onChange).toHaveBeenLastCalledWith(1);
    expect(haptics.pageHaptic).toHaveBeenCalledTimes(1);
    await select(0);
    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(haptics.pageHaptic).toHaveBeenCalledTimes(2);
  });

  it('같은 장을 다시 알려도 넘어간 것으로 치지 않는다', async () => {
    const { onChange } = await setup();
    await select(0);
    expect(onChange).not.toHaveBeenCalled();
    expect(haptics.pageHaptic).not.toHaveBeenCalled();
  });

  it('페이지 함수 자식에는 지금 보이는지를 넘겨 준다', async () => {
    await render(
      <SwipePager testID="pager">
        {(visible: boolean) => <Text>{visible ? '첫 장 보임' : '첫 장 숨음'}</Text>}
        {(visible: boolean) => <Text>{visible ? '둘째 보임' : '둘째 숨음'}</Text>}
      </SwipePager>,
    );
    expect(screen.getByText('첫 장 보임')).toBeOnTheScreen();
    expect(screen.getByText('둘째 숨음', { includeHiddenElements: true })).toBeOnTheScreen();
    await select(1);
    expect(screen.getByText('둘째 보임', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('첫 장 숨음', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('안쪽 버튼은 그대로 눌린다', async () => {
    const onPress = jest.fn();
    await render(
      <SwipePager testID="pager">
        <Pressable accessibilityRole="button" onPress={onPress}>
          <Text>버튼</Text>
        </Pressable>
        <Text>둘째</Text>
      </SwipePager>,
    );
    await fireEvent.press(screen.getByRole('button', { name: '버튼' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('머리는 넘어가지 않고 페이저 위에 고정된다', async () => {
    await setup({ header: <Text>머리</Text> });
    expect(screen.getByText('머리')).toBeOnTheScreen();
    expect(screen.getByTestId('pager')).not.toContainElement(screen.getByText('머리'));
  });

  describe('한 번 밀면 한 번만 넘어간다', () => {
    it('화면 뒤로가기 제스처는 첫 장일 때만 켠다 — 둘째 장에서 오른쪽으로 밀면 첫 장으로만', async () => {
      const { onBackGestureChange } = await setup();
      expect(onBackGestureChange).toHaveBeenLastCalledWith(true);
      await select(1);
      expect(onBackGestureChange).toHaveBeenLastCalledWith(false);
      await select(0);
      expect(onBackGestureChange).toHaveBeenLastCalledWith(true);
    });

    it('Android 뒤로(버튼·제스처)는 둘째 장에서 첫 장으로만, 첫 장에서는 화면에 맡긴다', async () => {
      type Handler = Parameters<typeof BackHandler.addEventListener>[1];
      const handlers: Handler[] = [];
      jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, h) => {
        handlers.push(h);
        return { remove: () => handlers.splice(handlers.indexOf(h), 1) };
      });
      const { onChange } = await setup();
      const press = () => handlers.reduce<boolean>((done, h) => done || !!h({} as never), false);
      expect(press()).toBe(false);
      await select(1);
      let handled = false;
      await act(async () => {
        handled = press();
      });
      expect(handled).toBe(true);
      expect(onChange).toHaveBeenLastCalledWith(0);
      expect(press()).toBe(false);
    });
  });
});
