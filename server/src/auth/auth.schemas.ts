import { z } from 'zod';

/** 모바일 앱이 카카오 SDK 로 받은 카카오 액세스 토큰 */
export const kakaoLoginSchema = z.object({
  accessToken: z.string().trim().min(1, '카카오 액세스 토큰이 필요해요').max(4096),
});
export type KakaoLogin = z.infer<typeof kakaoLoginSchema>;
