import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public, TokenService } from '@nestjs/authentication';
import { hal } from '../hal/hal.js';
import { routes } from '../hal/routes.js';
import { AuthThrottlerGuard } from './auth-throttler.guard.js';
import { type KakaoLogin, kakaoLoginSchema } from './auth.schemas.js';
import { KakaoLoginService } from './kakao-login.service.js';

@Public()
@UseGuards(AuthThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly kakaoLogin: KakaoLoginService,
    private readonly tokens: TokenService,
  ) {}

  /** 온보딩: 카카오로만 로그인한다. 처음이면 가입된다 */
  @Post('kakao')
  @HttpCode(200)
  async kakao(@Body({ schema: kakaoLoginSchema }) body: KakaoLogin) {
    const { user, isNewUser } = await this.kakaoLogin.login(body.accessToken);
    const { accessToken, expiresIn } = await this.tokens.issue(user.id, {
      method: 'kakao',
      claims: { ver: user.tokenVersion },
    });
    return hal({ tokenType: 'Bearer', accessToken, expiresIn, isNewUser })
      .link('root', routes.root(), '진입점 — 이 토큰을 Authorization: Bearer 로 붙여 다시 부르세요')
      .link('me', routes.me(), '내 정보');
  }
}
