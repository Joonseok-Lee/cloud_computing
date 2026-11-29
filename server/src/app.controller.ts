import { Controller, Get } from '@nestjs/common';
import { Authenticate, CurrentUser, Public } from '@nestjs/authentication';
import { hal } from './hal/hal.js';
import { routes } from './hal/routes.js';
import type { AuthUser } from './users/user.js';

/** 진입점이 주는 링크. 클라이언트는 여기서 시작해 링크만 따라간다 */
export function rootResource(user: AuthUser | null) {
  const root = hal({
    name: '일기 교환 API',
    signedIn: !!user,
  }).link('self', routes.root(), '진입점');
  if (!user) {
    return root.action(
      'kakao-login',
      'POST',
      routes.kakaoLogin(),
      '카카오로 시작하기 — { accessToken: 카카오 SDK 의 액세스 토큰 } → accessToken (처음이면 가입)',
    );
  }
  return root
    .link('me', routes.me(), '내 정보')
    .link('exchanges', routes.exchanges(), '교환 탭: 상대별 일기 교환 목록')
    .link('calendar', routes.calendar(), '달력 탭 (month=YYYY-MM, 없으면 이번 달)')
    .link('invitations', routes.invitations(), '일기 교환 초대장')
    .link('settings', routes.settings(), '설정 탭')
    .link('notifications', routes.notifications(), '알림');
}

@Controller()
export class AppController {
  @Get()
  @Authenticate({ optional: true })
  root(@CurrentUser() user: AuthUser | null) {
    return rootResource(user);
  }

  /** 배포 후 CD 와 VM 이 살아 있는지 확인하는 곳 */
  @Public()
  @Get('health')
  health(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
