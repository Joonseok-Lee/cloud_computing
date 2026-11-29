import { ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { AuthUser } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';
import { KakaoClient } from './kakao.client.js';

const DEFAULT_NAME = '카카오 사용자';

@Injectable()
export class KakaoLoginService {
  constructor(
    private readonly kakao: KakaoClient,
    private readonly users: UsersRepository,
  ) {}

  /** 처음 보는 카카오 계정이면 가입시킨다. 이름은 처음 닉네임으로 정하고, 그 뒤로는 설정에서 바꾼다 */
  async login(kakaoAccessToken: string): Promise<{ user: AuthUser; isNewUser: boolean }> {
    if (!process.env.KAKAO_APP_ID) {
      throw new ServiceUnavailableException('카카오 로그인이 아직 설정되지 않았어요 (KAKAO_APP_ID)');
    }
    const profile = await this.kakao.verify(kakaoAccessToken);
    const existing = await this.users.findByKakaoId(profile.id);
    if (existing) return { user: existing, isNewUser: false };

    // 코드 포인트로 자른다 (이모지가 반쪽으로 잘리지 않게)
    const name = Array.from(profile.nickname?.trim() || DEFAULT_NAME).slice(0, 30).join('');
    try {
      const user = await this.users.create({ kakaoId: profile.id, email: profile.email, name, role: 'user' });
      return { user, isNewUser: true };
    } catch (error) {
      // 같은 사람이 동시에 두 번 처음 로그인한 경우: 먼저 만든 쪽을 쓴다
      if (!(error instanceof ConflictException)) throw error;
      const user = await this.users.findByKakaoId(profile.id);
      if (!user) throw error;
      return { user, isNewUser: false };
    }
  }
}
