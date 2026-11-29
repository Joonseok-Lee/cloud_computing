import { AppController, rootResource } from './app.controller.js';
import type { AuthUser } from './users/user.js';

const user: AuthUser = {
  id: 'u1',
  kakaoId: 'k1',
  email: null,
  name: '아',
  role: 'user',
  notificationPrefs: {},
  tokenVersion: 0,
  createdAt: new Date(),
};

describe('AppController', () => {
  describe('health', () => {
    it('배포 확인용으로 살아 있음을 알린다', () => {
      expect(new AppController().health()).toEqual({ status: 'ok' });
    });
  });

  describe('진입점', () => {
    it('로그인 전: kakao-login 하나', () => {
      expect(Object.keys(rootResource(null).toJSON()._links).sort()).toEqual(['kakao-login', 'self']);
    });

    it('로그인 후: 탭과 내 정보', () => {
      expect(Object.keys(rootResource(user).toJSON()._links).sort()).toEqual([
        'calendar',
        'exchanges',
        'invitations',
        'me',
        'notifications',
        'self',
        'settings',
      ]);
    });
  });
});
