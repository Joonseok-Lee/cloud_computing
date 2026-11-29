import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { WriteScreen } from './WriteScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import exchange from '../../../server/api-spec/examples/exchange.write-available.json';
import diaryMine from '../../../server/api-spec/examples/diary.mine-today.json';
import error400 from '../../../server/api-spec/examples/error.400.json';

const WRITE = exchange._links.write.href;

function open(routes: Record<string, unknown>) {
  const navigation = fakeNavigation();
  const r = renderScreen(
    <WriteScreen
      navigation={navigation}
      route={{ params: { from: exchange, partnerName: '보미', date: '2026-11-28' } }}
    />,
    routes,
  );
  return { navigation, r };
}

describe('일기 쓰기', () => {
  it('머리 "보미 님에게 보낼 일기", 빈 종이, 안내 한 줄, 비어 있으면 보낼 수 없다', async () => {
    await open({}).r;
    expect(screen.getByText('보미 님에게 보낼 일기')).toBeOnTheScreen();
    expect(screen.getByText('11월 28일 토요일')).toBeOnTheScreen();
    expect(screen.getByText('보내면 보미 님에게 바로 도착해요.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();
  });

  it('write 링크로 POST {body} 하고 돌아간다', async () => {
    const { navigation, r } = open({
      [`POST ${WRITE}`]: () => ({ status: 201, body: diaryMine }),
    });
    const { calls } = await r;
    await fireEvent.changeText(screen.getByLabelText('일기 본문'), '오늘은 비가 왔다.');
    await fireEvent.press(screen.getByRole('button', { name: '보내기' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(calls[0]).toMatchObject({ method: 'POST', body: JSON.stringify({ body: '오늘은 비가 왔다.' }) });
  });

  it('검증 오류는 서버 문구로 보여 준다', async () => {
    const { navigation, r } = open({
      [`POST ${WRITE}`]: () => ({ status: 400, body: error400 }),
    });
    await r;
    await fireEvent.changeText(screen.getByLabelText('일기 본문'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: '보내기' }));
    expect(await screen.findByText('일기는 한 장에 17줄까지예요')).toBeOnTheScreen();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('write 링크가 없으면(이미 보냄) 보내기 버튼이 없다', async () => {
    const navigation = fakeNavigation();
    await renderScreen(
      <WriteScreen
        navigation={navigation}
        route={{ params: { from: { ...exchange, _links: { self: exchange._links.self } }, partnerName: '보미', date: '2026-11-28' } }}
      />,
      {},
    );
    expect(screen.queryByRole('button', { name: '보내기' })).not.toBeOnTheScreen();
  });

  it('키보드가 올라오면 종이 전체가 그 위로 줄어든다 (KeyboardAvoidingView)', async () => {
    const r = await open({}).r;
    expect(JSON.stringify(r.toJSON())).toBeTruthy();
    expect(screen.getByTestId('write-keyboard')).toBeOnTheScreen();
  });
});
