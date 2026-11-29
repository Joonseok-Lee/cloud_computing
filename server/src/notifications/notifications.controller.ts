import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { hal } from '../hal/hal.js';
import { routes } from '../hal/routes.js';
import type { AuthUser } from '../users/user.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const { items, total } = await this.notifications.list(user.id);
    return hal({ total })
      .link('self', routes.notifications(), '내 알림 (최근 50개)')
      .link('settings', routes.settings(), '알림 설정')
      .embed(
        'notifications',
        items.map((n) =>
          hal({ id: n.id, type: n.type, message: n.message, createdAt: n.createdAt }).when(!!n.targetHref, (r) =>
            r.link('target', n.targetHref!, '알림이 가리키는 곳'),
          ),
        ),
      );
  }
}
