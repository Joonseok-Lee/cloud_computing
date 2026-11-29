import { Body, Controller, Delete, Get, HttpCode, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { hal } from '../hal/hal.js';
import { routes } from '../hal/routes.js';
import { NOTIFICATION_TYPES } from '../notifications/notification-types.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { AuthUser } from '../users/user.js';
import { AccountService } from '../users/account.service.js';
import { UsersRepository } from '../users/users.repository.js';

const updateSettingsSchema = z.strictObject({
  name: z.string().trim().min(1, '이름을 적어 주세요').max(30).optional(),
  notifications: z.record(z.string(), z.boolean()).optional(),
});
type UpdateSettings = z.infer<typeof updateSettingsSchema>;

export function meResource(user: AuthUser) {
  return hal({ id: user.id, email: user.email, name: user.name, role: user.role, createdAt: user.createdAt })
    .link('self', routes.me(), '내 정보')
    .link('root', routes.root(), '진입점')
    .link('exchanges', routes.exchanges(), '교환 탭')
    .link('calendar', routes.calendar(), '달력 탭 (month=YYYY-MM, 없으면 이번 달)')
    .link('invitations', routes.invitations(), '초대장')
    .link('settings', routes.settings(), '설정 탭')
    .link('notifications', routes.notifications(), '알림')
    .action('logout', 'POST', routes.logout(), '로그아웃 (모든 기기의 토큰을 끊는다)')
    .when(user.role === 'admin', (r) => r.link('admin', routes.admin(), '관리자'));
}

@Controller()
export class MeController {
  constructor(
    private readonly users: UsersRepository,
    private readonly notifications: NotificationsService,
    private readonly accounts: AccountService,
  ) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return meResource(user);
  }

  @Get('settings')
  async settings(@CurrentUser() user: AuthUser) {
    return this.settingsResource(user);
  }

  @Patch('settings')
  async update(@CurrentUser() user: AuthUser, @Body({ schema: updateSettingsSchema }) body: UpdateSettings) {
    const enabled = await this.notifications.enabledTypes();
    const patch: Record<string, boolean> = {};
    for (const [type, on] of Object.entries(body.notifications ?? {})) {
      // 지금 보내지 않는 종류나 없는 종류는 고를 수 없다
      if (!enabled.get(type as never)) continue;
      patch[type] = on;
    }
    await this.users.mergeNotificationPrefs(user.id, patch);
    const updated = body.name ? await this.users.update(user.id, { name: body.name }) : await this.users.findById(user.id);
    return this.settingsResource(updated!);
  }

  /** 탈퇴: 되돌릴 수 없다 */
  @Delete('me')
  @HttpCode(204)
  async deleteAccount(@CurrentUser() user: AuthUser) {
    await this.accounts.delete(user.id);
  }

  private async settingsResource(user: AuthUser) {
    const enabled = await this.notifications.enabledTypes();
    const available = NOTIFICATION_TYPES.filter((t) => enabled.get(t.type));
    return hal({
      name: user.name,
      email: user.email,
      /** 켜고 끌 수 있는 알림만 들어 있다 (관리자가 끈 종류는 빠진다) */
      notifications: Object.fromEntries(available.map((t) => [t.type, user.notificationPrefs[t.type] !== false])),
      notificationTitles: Object.fromEntries(available.map((t) => [t.type, t.title])),
    })
      .link('self', routes.settings(), '설정')
      .link('me', routes.me(), '내 정보')
      .action('update', 'PATCH', routes.settings(), '이름 · 알림 바꾸기')
      .action('delete-account', 'DELETE', routes.me(), '탈퇴 — 내 계정과 교환·일기·영상을 모두 지운다 (되돌릴 수 없음)');
  }
}
