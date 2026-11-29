import React from 'react';
import { screen } from '@testing-library/react-native';
import { ClipScreen } from './ClipScreen';
import { fakeNavigation, renderScreen } from '../test/harness';
import dayBoth from '../../../server/api-spec/examples/day.both-sent.json';

describe('영상 전체 화면', () => {
  it('상대 영상을 Bearer 헤더와 함께 재생하고, 닫기 버튼은 없다', async () => {
    const navigation = fakeNavigation();
    await renderScreen(
      <ClipScreen navigation={navigation} route={{ params: { day: dayBoth as never, index: 0 } }} />,
      {},
    );
    const video = await screen.findByTestId('viewer-video-0');
    expect(video.props.source).toEqual({
      uri: `https://diary.example.com${dayBoth._embedded['partner-diary']._embedded.video._links.content.href}`,
      headers: { Authorization: 'Bearer test-token' },
    });
    expect(screen.getByText(dayBoth.partner.name)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /닫기/ })).not.toBeOnTheScreen();
  });
});
