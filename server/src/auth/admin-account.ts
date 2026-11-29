import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { AuthUser } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';

/**
 * 관리자 계정은 하나. 카카오 계정이 없고, 고정 토큰(ADMIN_TOKEN)으로만 들어온다.
 * 시작할 때 없으면 만든다. 관리자가 '바로 보내기'로 보낸 일기의 작성자가 이 계정이다.
 */
@Injectable()
export class AdminAccount implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminAccount.name);

  constructor(private readonly users: UsersRepository) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.ensure();
  }

  async ensure(): Promise<AuthUser> {
    const existing = await this.users.findAdmin();
    if (existing) return existing;
    const created = await this.users.create({ name: process.env.ADMIN_NAME ?? '운영자', role: 'admin' });
    this.logger.log('관리자 계정을 만들었어요');
    return created;
  }
}
