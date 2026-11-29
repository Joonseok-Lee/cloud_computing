import type { User } from '../db/schema.js';

/** 요청마다 들고 다니는 사용자 */
export type AuthUser = User;

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}
