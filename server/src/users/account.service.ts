import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq, or } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { diaries, exchanges, users, videos } from '../db/schema.js';
import { VideoStorage } from '../videos/video-storage.js';

/** 탈퇴: 사용자와, 그 사용자가 들어 있는 교환(두 사람의 일기·영상)을 모두 지운다 */
@Injectable()
export class AccountService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly storage: VideoStorage,
  ) {}

  async delete(userId: string): Promise<void> {
    const [user] = await this.db.select({ role: users.role }).from(users).where(eq(users.id, userId));
    if (!user) return;
    if (user.role === 'admin') throw new ForbiddenException('이 계정은 지울 수 없어요');
    const keys = await this.db
      .select({ key: videos.storageKey })
      .from(videos)
      .innerJoin(diaries, eq(diaries.id, videos.diaryId))
      .innerJoin(exchanges, eq(exchanges.id, diaries.exchangeId))
      .where(or(eq(exchanges.userA, userId), eq(exchanges.userB, userId)));
    // 행은 외래 키 cascade 로 함께 지워진다 (교환 → 일기 → 영상, 초대장, 알림)
    await this.db.delete(users).where(eq(users.id, userId));
    await Promise.all(keys.map(({ key }) => this.storage.remove(key)));
  }
}
