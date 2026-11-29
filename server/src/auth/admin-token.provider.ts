import { createHash, timingSafeEqual } from 'node:crypto';
import { type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { AuthenticationProvider, AuthenticationRegistry } from '@nestjs/authentication';
import { isInternal } from '../common/channel.js';
import type { AuthUser } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';

const MIN_LENGTH = 32;
const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Authorization: Bearer <ADMIN_TOKEN> → 관리자. 만료 없는 고정 토큰 하나.
 * 바꾸려면 ADMIN_TOKEN 을 바꾸고 다시 띄운다. 32자보다 짧거나 없으면 관리자는 꺼진다.
 * 내부 채널(앞단 내부 사이트가 비밀 헤더를 붙인 요청)에서만 받는다.
 * 일반 JWT 보다 먼저 본다: 맞지 않으면 null 을 돌려 JWT 검증으로 넘긴다.
 */
@Injectable()
export class AdminTokenAuth extends AuthenticationProvider<AuthUser> {
  private readonly logger = new Logger(AdminTokenAuth.name);
  private warned = false;

  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this, { order: 0 });
  }

  async authenticate(context: ExecutionContext) {
    const header = this.header(context, 'authorization');
    if (!header?.startsWith('Bearer ')) return null;
    // 내부 채널에서만 관리자 토큰을 본다. 공개 채널에서는 그냥 틀린 토큰과 같다
    const req = context.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
    if (!isInternal(req.headers)) return null;
    const expected = process.env.ADMIN_TOKEN ?? '';
    if (expected.length < MIN_LENGTH) {
      if (expected && !this.warned) {
        this.logger.warn(`ADMIN_TOKEN 이 ${MIN_LENGTH}자보다 짧아 관리자 토큰을 받지 않아요`);
        this.warned = true;
      }
      return null;
    }
    // 길이가 달라도 같은 시간이 걸리게 해시끼리 비교한다
    if (!timingSafeEqual(digest(header.slice('Bearer '.length)), digest(expected))) return null;
    const admin = await this.users.findAdmin();
    return admin ? { user: admin } : null;
  }

  challenge() {
    return 'Bearer';
  }
}
