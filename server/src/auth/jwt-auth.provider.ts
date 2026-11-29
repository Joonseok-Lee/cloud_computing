import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, JwtBearerProvider, type JwtClaims } from '@nestjs/authentication';
import { UsersRepository } from '../users/users.repository.js';
import type { AuthUser } from '../users/user.js';

/** Authorization: Bearer <토큰>. 역할은 토큰이 아니라 DB 에서 매번 읽는다 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    // 관리자 고정 토큰(order 0) 다음에 본다
    registry.registerProvider(this, { order: 1 });
  }

  /** 지워진 사용자, 로그아웃 전에 받은 토큰(버전이 다름)은 401 */
  async validate({ sub, ver }: JwtClaims & { ver?: unknown }) {
    if (!sub) return null;
    const user = await this.users.findById(sub);
    if (!user || ver !== user.tokenVersion) return null;
    return user;
  }
}
