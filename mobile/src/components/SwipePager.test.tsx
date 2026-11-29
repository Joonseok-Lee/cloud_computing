import React from 'react';
import { BackHandler, Dimensions, Pressable, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SwipePager } from './SwipePager';

const haptics = require('../native/haptics');

function ev(dx: number, t: number) {
  const x = 300 + dx;
  return { nativeEvent: { pageX: x, pageY: 400, timestamp: t, touches: [], changedTouches: [] } };
}

async function gesture(dx: number, moveAt: number, releaseAt: number, more: number[] = []) {
  const pager = screen.getByTestId('pager');
  await fireEvent(pager, 'touchStart', ev(0, 0));
  await fireEvent(pager, 'responderGrant', ev(0, 0));
  await fireEvent(pager, 'responderMove', ev(dx, moveAt));
  for (const [i, extra] of more.entries()) {
    await fireEvent(pager, 'responderMove', ev(extra, moveAt + 1 + i));
  }
  const beforeRelease = haptics.pageHaptic.mock.calls.length;
  await fireEvent(pager, 'responderRelease', ev(dx, releaseAt));
  return beforeRelease;
}

describe('SwipePager (일기 두 장)', () => {
  beforeEach(() => haptics.pageHaptic.mockClear());

  function setup() {
    const onChange = jest.fn();
    return render(
      <SwipePager testID="pager" onChange={onChange}>
        <Text>첫 장</Text>
        <Text>둘째 장</Text>
      </SwipePager>,
    ).then(() => onChange);
  }

  it('넘김 표시(페이지 점) 없이 두 장을 나란히 둔다', async () => {
    await setup();
    expect(screen.getByText('첫 장')).toBeOnTheScreen();
    expect(screen.getByText('둘째 장', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByLabelText(/페이지/)).not.toBeOnTheScreen();
  });

  it('망설이지 않은 짧은 손짓은 바로 넘기고, 햅틱은 손을 떼기 전에', async () => {
    const onChange = await setup();
    const before = await gesture(-12, 20, 30);
    expect(onChange).toHaveBeenCalledWith(1);
    expect(before).toBe(1);
    expect(haptics.pageHaptic).toHaveBeenCalledTimes(1);
  });

  it('멈칫한 뒤에는 50% 미만이면 제자리, 넘기면 뗄 때 넘어가며 햅틱도 그때', async () => {
    const onChange = await setup();
    const half = Dimensions.get('window').width / 2;
    await gesture(-(half - 30), 400, 420);
    expect(onChange).not.toHaveBeenCalled();
    expect(haptics.pageHaptic).not.toHaveBeenCalled();
    const before = await gesture(-(half + 30), 400, 420);
    expect(before).toBe(0);
    expect(onChange).toHaveBeenCalledWith(1);
    expect(haptics.pageHaptic).toHaveBeenCalledTimes(1);
  });

  it('첫 장에서 오른쪽으로는 갈 곳이 없다', async () => {
    const onChange = await setup();
    await gesture(80, 20, 30);
    expect(onChange).not.toHaveBeenCalled();
    expect(haptics.pageHaptic).not.toHaveBeenCalled();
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

  it('페이지 함수 자식에는 지금 보이는지를 넘겨 준다', async () => {
    await render(
      <SwipePager testID="pager">
        {(visible: boolean) => <Text>{visible ? '첫 장 보임' : '첫 장 숨음'}</Text>}
        {(visible: boolean) => <Text>{visible ? '둘째 보임' : '둘째 숨음'}</Text>}
      </SwipePager>,
    );
    expect(screen.getByText('첫 장 보임')).toBeOnTheScreen();
    expect(screen.getByText('둘째 숨음')).toBeOnTheScreen();
    await gesture(-12, 20, 30);
    expect(screen.getByText('둘째 보임')).toBeOnTheScreen();
  });

  describe('넘김 영역은 화면 전체', () => {
    const at = (x: number, y: number) => ({ nativeEvent: { pageX: x, pageY: y, timestamp: 0, touches: [], changedTouches: [] } });
    const captures = (startX: number, dx: number, dy: number) => {
      const pager = screen.getByTestId('pager');
      pager.props.onTouchStart(at(startX, 400));
      return pager.props.onMoveShouldSetResponderCapture(at(startX + dx, 400 + dy));
    };

    it('머리·아래 줄도 같은 영역 안에 둔다', async () => {
      await render(
        <SwipePager testID="pager" header={<Text>머리</Text>} footer={<Text>아래 버튼</Text>}>
          <Text>첫 장</Text>
          <Text>둘째 장</Text>
        </SwipePager>,
      );
      const pager = screen.getByTestId('pager');
      expect(pager).toContainElement(screen.getByText('머리'));
      expect(pager).toContainElement(screen.getByText('아래 버튼'));
    });

    it('가로로 6px 만 움직여도 안쪽(종이·버튼)에서 손짓을 가져온다, 비스듬해도 가로가 크면', async () => {
      await setup();
      expect(captures(200, -6, 0)).toBe(true);
      expect(captures(200, -8, 7)).toBe(true);
      expect(captures(200, 8, -8)).toBe(true);
    });

    it('세로가 더 크면 가져오지 않는다 (세로 스크롤과 안 부딪힘)', async () => {
      await setup();
      expect(captures(200, -6, 12)).toBe(false);
      expect(captures(200, -3, 0)).toBe(false);
    });

    it('왼쪽 가장자리에서 시작한 손짓은 뒤로가기에 양보한다', async () => {
      await setup();
      expect(captures(10, 40, 0)).toBe(false);
      expect(captures(30, 40, 0)).toBe(true);
    });
  });

  describe('한 번 밀면 한 번만 넘어간다', () => {
    const at = (x: number) => ({ nativeEvent: { pageX: x, pageY: 400, timestamp: 0, touches: [], changedTouches: [] } });
    function setupBack() {
      const onBack = jest.fn();
      const onBackGesture = jest.fn();
      return render(
        <SwipePager testID="pager" onBack={onBack} onBackGestureChange={onBackGesture}>
          <Text>첫 장</Text>
          <Text>둘째 장</Text>
        </SwipePager>,
      ).then(() => ({ onBack, onBackGesture }));
    }

    it('첫 장에서 오른쪽으로 밀면 그때만 화면 뒤로가기 (한 번, 햅틱 바로)', async () => {
      const { onBack } = await setupBack();
      await gesture(12, 20, 30);
      expect(onBack).toHaveBeenCalledTimes(1);
      expect(haptics.pageHaptic).toHaveBeenCalledTimes(1);
    });

    it('둘째 장에서 오른쪽으로 밀면 첫 장으로만 — 같은 손짓을 더 밀어도 화면 뒤로가기는 없다', async () => {
      const { onBack } = await setupBack();
      await gesture(-12, 20, 30);
      haptics.pageHaptic.mockClear();
      await gesture(12, 20, 60, [80, 200, 300]);
      expect(onBack).not.toHaveBeenCalled();
      expect(haptics.pageHaptic).toHaveBeenCalledTimes(1);
      // 다음 손짓에서야 뒤로가기
      await gesture(12, 20, 30);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('내비게이션 뒤로가기 제스처는 첫 장일 때만 켜 두고, 첫 장으로 돌아와도 손을 뗀 뒤에 켠다', async () => {
      const { onBackGesture } = await setupBack();
      expect(onBackGesture).toHaveBeenLastCalledWith(true);
      await gesture(-12, 20, 30);
      expect(onBackGesture).toHaveBeenLastCalledWith(false);
      const pager = screen.getByTestId('pager');
      await fireEvent(pager, 'touchStart', ev(0, 0));
      await fireEvent(pager, 'responderGrant', ev(0, 0));
      await fireEvent(pager, 'responderMove', ev(12, 20));
      expect(onBackGesture).toHaveBeenLastCalledWith(false);
      await fireEvent(pager, 'responderRelease', ev(12, 30));
      expect(onBackGesture).toHaveBeenLastCalledWith(true);
    });

    it('둘째 장에서는 왼쪽 가장자리에서 시작한 손짓도 넘김이 가져온다 (첫 장에서만 OS 뒤로가기에 양보)', async () => {
      await setupBack();
      const pager = () => screen.getByTestId('pager');
      pager().props.onTouchStart(at(10));
      expect(pager().props.onMoveShouldSetResponderCapture(at(50))).toBe(false);
      await gesture(-12, 20, 30);
      pager().props.onTouchStart(at(10));
      expect(pager().props.onMoveShouldSetResponderCapture(at(50))).toBe(true);
    });

    it('Android 뒤로(버튼·제스처)는 둘째 장에서 첫 장으로만, 첫 장에서는 화면에 맡긴다', async () => {
      type Handler = Parameters<typeof BackHandler.addEventListener>[1];
      const handlers: Handler[] = [];
      jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, h) => {
        handlers.push(h);
        return { remove: () => handlers.splice(handlers.indexOf(h), 1) };
      });
      const { onBack } = await setupBack();
      const press = () => handlers.reduce<boolean>((done, h) => done || !!h({} as never), false);
      expect(press()).toBe(false);
      await gesture(-12, 20, 30);
      let handled = false;
      await act(async () => {
        handled = press();
      });
      expect(handled).toBe(true);
      expect(screen.getByText('첫 장')).toBeOnTheScreen();
      expect(onBack).not.toHaveBeenCalled();
      expect(press()).toBe(false);
    });
  });
});
