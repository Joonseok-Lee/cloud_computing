import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, count, eq, inArray, sql } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { isUniqueViolation } from '../db/errors.js';
import { users } from '../db/schema.js';
import type { AuthUser } from './user.js';

@Injectable()
export class UsersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async create(input: {
    kakaoId?: string;
    email?: string | null;
    name: string;
    role: 'user' | 'admin';
  }): Promise<AuthUser> {
    try {
      const [user] = await this.db.insert(users).values(input).returning();
      return user;
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('이미 가입한 카카오 계정이에요');
      throw error;
    }
  }

  async findByKakaoId(kakaoId: string): Promise<AuthUser | null> {
    const [user] = await this.db.select().from(users).where(eq(users.kakaoId, kakaoId));
    return user ?? null;
  }

  /** 관리자 계정 (하나) */
  async findAdmin(): Promise<AuthUser | null> {
    const [user] = await this.db.select().from(users).where(eq(users.role, 'admin')).orderBy(asc(users.createdAt)).limit(1);
    return user ?? null;
  }

  async findById(id: string): Promise<AuthUser | null> {
    const [user] = await this.db.select().from(users).where(eq(users.id, id));
    return user ?? null;
  }

  async findByIds(ids: string[]): Promise<AuthUser[]> {
    if (!ids.length) return [];
    return this.db.select().from(users).where(inArray(users.id, ids));
  }

  /** 지금까지 발급한 토큰을 모두 끊는다 */
  async bumpTokenVersion(id: string): Promise<void> {
    await this.db
      .update(users)
      .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.id, id));
  }

  /** 알림 설정은 DB 에서 합친다: 동시에 두 번 바꿔도 하나가 사라지지 않는다 */
  async mergeNotificationPrefs(id: string, patch: Record<string, boolean>): Promise<void> {
    if (!Object.keys(patch).length) return;
    await this.db
      .update(users)
      .set({ notificationPrefs: sql`${users.notificationPrefs} || ${JSON.stringify(patch)}::jsonb` })
      .where(eq(users.id, id));
  }

  async update(id: string, changes: { name?: string; notificationPrefs?: Record<string, boolean> }): Promise<AuthUser> {
    const [user] = await this.db.update(users).set(changes).where(eq(users.id, id)).returning();
    return user;
  }

  async page(page: number, size: number): Promise<{ items: AuthUser[]; total: number }> {
    const items = await this.db
      .select()
      .from(users)
      .orderBy(asc(users.createdAt), asc(users.id))
      .limit(size)
      .offset((page - 1) * size);
    const [{ total }] = await this.db.select({ total: count() }).from(users);
    return { items, total };
  }
}
