import { ForbiddenException } from '@nestjs/common';
import type { AuthUser } from '../users/user.js';

/**
 * 로그인은 전역 가드가 확인한다(401). 관리자 라우트는 여기서 역할만 본다(403).
 * 가드로 두지 않는 이유: @nestjs/authentication 의 사용자 문맥은 가드 다음(인터셉터)에서 열린다.
 */
export function assertAdmin(user: AuthUser): AuthUser {
  if (user.role !== 'admin') throw new ForbiddenException('관리자만 볼 수 있어요');
  return user;
}
