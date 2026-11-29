import { timingSafeEqual, createHash } from 'node:crypto';
import { Body, Controller, Headers, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { z } from 'zod';
import { AccountService } from '../users/account.service.js';
import type { AuthUser } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';

const digest = (v: string) => createHash('sha256').update(v).digest();

const unlinkSchema = z.object({
  app_id: z.coerce.string(),
  user_id: z.coerce.string().min(1),
  referrer_type: z.string().optional(),
});

@Controller('auth')
export class SessionController {
  constructor(
    private readonly users: UsersRepository,
    private readonly accounts: AccountService,
  ) {}

  /** 로그아웃: 지금까지 받은 토큰을 모두 끊는다 (모든 기기) */
  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUser() user: AuthUser) {
    await this.users.bumpTokenVersion(user.id);
  }

  /**
   * 카카오 '연결 끊기' 알림 콜백. 카카오가 Authorization: KakaoAK <Admin 키> 로 부른다.
   * 사용자가 카카오에서 앱 연결을 끊으면 탈퇴와 똑같이 지운다.
   */
  @Public()
  @Post('kakao/unlink')
  @HttpCode(200)
  async kakaoUnlink(
    @Headers('authorization') authorization: string | undefined,
    @Body({ schema: unlinkSchema }) body: z.infer<typeof unlinkSchema>,
  ) {
    const key = process.env.KAKAO_ADMIN_KEY;
    const expected = key ? `KakaoAK ${key}` : '';
    if (!key || !authorization || !timingSafeEqual(digest(authorization), digest(expected))) {
      throw new UnauthorizedException('카카오 Admin 키가 맞지 않아요');
    }
    if (body.app_id !== process.env.KAKAO_APP_ID) throw new UnauthorizedException('다른 앱의 요청이에요');
    const user = await this.users.findByKakaoId(body.user_id);
    if (user && user.role !== 'admin') await this.accounts.delete(user.id);
    return { ok: true };
  }
}
