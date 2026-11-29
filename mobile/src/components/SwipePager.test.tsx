import React from 'react';
import { Dimensions, Pressable, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SwipePager } from './SwipePager';

const haptics = require('../native/haptics');

function ev(dx: number, t: number) {
  const x = 300 + dx;
  return { nativeEvent: { pageX: x, pageY: 400, timestamp: t, touches: [], changedTouches: [] } };
}

async function gesture(dx: number, moveAt: number, releaseAt: number) {
  const pager = screen.getByTestId('pager');
  await fireEvent(pager, 'touchStart', ev(0, 0));
  await fireEvent(pager, 'responderGrant', ev(0, 0));
  await fireEvent(pager, 'responderMove', ev(dx, moveAt));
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
});
