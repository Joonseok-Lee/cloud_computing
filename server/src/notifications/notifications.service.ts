import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { count, desc, eq } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { notificationToggles, notifications, users } from '../db/schema.js';
import { NOTIFICATION_TYPES, type NotificationType } from './notification-types.js';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** 관리자가 끈 종류는 빠진다 */
  async enabledTypes(): Promise<Map<NotificationType, boolean>> {
    const rows = await this.db.select().from(notificationToggles);
    const off = new Set(rows.filter((r) => !r.enabled).map((r) => r.type));
    return new Map(NOTIFICATION_TYPES.map((t) => [t.type, !off.has(t.type)]));
  }

  async setEnabled(type: NotificationType, enabled: boolean): Promise<void> {
    await this.db
      .insert(notificationToggles)
      .values({ type, enabled })
      .onConflictDoUpdate({ target: notificationToggles.type, set: { enabled, updatedAt: new Date() } });
  }

  /**
   * 지금 보내는 종류이고, 받는 사람도 끄지 않았을 때만 쌓는다.
   * 부가 효과다: 실패해도 던지지 않는다 (일기 쓰기·초대 수락이 알림 때문에 실패하지 않게).
   */
  async notify(userId: string, type: NotificationType, message: string, targetHref: string | null): Promise<void> {
    try {
      const enabled = await this.enabledTypes();
      if (!enabled.get(type)) return;
      const [user] = await this.db.select({ prefs: users.notificationPrefs }).from(users).where(eq(users.id, userId));
      if (!user || user.prefs[type] === false) return;
      await this.insert({ userId, type, message, targetHref });
    } catch (error) {
      this.logger.warn(`알림을 쌓지 못했어요 (${type}): ${(error as Error).message}`);
    }
  }

  private async insert(row: typeof notifications.$inferInsert): Promise<void> {
    await this.db.insert(notifications).values(row);
  }

  async list(userId: string, limit = 50) {
    const items = await this.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(notifications)
      .where(eq(notifications.userId, userId));
    return { items, total };
  }
}
