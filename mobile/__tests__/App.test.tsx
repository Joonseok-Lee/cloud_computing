/**
 * @format
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../App';
import { invitationHref } from '../src/navigation/RootNavigator';

jest.mock('../src/config', () => ({
  API_ORIGIN: 'https://diary.example.com',
  USE_MOCK: true,
  MOCK_DELAY_MS: 0,
}));

const settle = () => act(async () => {});

test('목 어댑터로 진입점 → 카카오로 시작하기 → 교환 탭', async () => {
  await render(<App />);
  await settle();
  expect(await screen.findByText('일기 교환')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '카카오로 시작하기' }));
  await settle();
  expect(await screen.findByText('보미', {}, { timeout: 5000 })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: '교환' })).toBeSelected();
  expect(screen.getByRole('tab', { name: '달력' })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: '설정' })).toBeOnTheScreen();
});

test('초대 링크만 받은 초대 화면으로 연다', () => {
  expect(invitationHref('https://diary.example.com/api/invitations/x3X575')).toBe(
    'https://diary.example.com/api/invitations/x3X575',
  );
  expect(invitationHref('https://diary.example.com/api/exchanges/1')).toBeNull();
  expect(invitationHref('https://evil.example/api/invitations/x3X575')).toBeNull();
  expect(invitationHref(null)).toBeNull();
});
