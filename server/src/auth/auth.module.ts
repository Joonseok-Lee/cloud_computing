import { Module } from '@nestjs/common';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { ThrottlerModule } from '@nestjs/throttler';
import { UsersModule } from '../users/users.module.js';
import { AdminAccount } from './admin-account.js';
import { AdminTokenAuth } from './admin-token.provider.js';
import { AuthController } from './auth.controller.js';
import { SessionController } from './session.controller.js';
import { KakaoLoginService } from './kakao-login.service.js';
import { KakaoClient } from './kakao.client.js';
import { JwtAuth } from './jwt-auth.provider.js';

import { randomBytes } from 'node:crypto';
import { Logger } from '@nestjs/common';


function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET 이 필요해요 (32바이트 이상)');
  // 개발: 저장소에 있는 고정 키를 쓰지 않는다. 띄울 때마다 새 키 (다시 띄우면 다시 로그인)
  new Logger('Auth').warn('JWT_SECRET 이 없어 이번 실행에만 쓰는 키를 만들었어요');
  return randomBytes(48).toString('base64');
}

@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      useFactory: () => ({
        // 모바일 앱이 들고 다니는 토큰. 리프레시 토큰 저장소 없이 가므로 수명을 넉넉히,
        // 대신 사용자는 요청마다 DB 에서 다시 읽는다 — 지워진 사용자는 바로 401.
        accessToken: { key: jwtSecret(), ttl: (process.env.JWT_TTL ?? '30d') as Duration },
        refreshToken: false,
      }),
    }),
    // 카카오 로그인은 요청마다 카카오 API 를 부른다: IP 마다 제한. 저장은 메모리 (VM 한 대)
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'ip', ttl: 60_000, limit: Number(process.env.AUTH_IP_LIMIT ?? 60) }],
    }),
    UsersModule,
  ],
  controllers: [AuthController, SessionController],
  providers: [KakaoClient, KakaoLoginService, AdminAccount, AdminTokenAuth, JwtAuth],
})
export class AuthModule {}
