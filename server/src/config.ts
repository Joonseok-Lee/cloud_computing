/**
 * 시작할 때 환경 변수를 한 번 검사한다. 틀린 값으로 떠서 요청마다 500 이 나기 전에 바로 멈춘다.
 * 돌려주는 것은 경고(멈추지는 않음).
 */
export function validateConfig(raw: Record<string, string | undefined> = process.env): string[] {
  // compose 의 ${X:-} 는 값이 없으면 빈 문자열이다: 없는 것으로 본다
  const env = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== '')) as Record<string, string | undefined>;
  const errors: string[] = [];
  const warnings: string[] = [];
  const production = env.NODE_ENV === 'production';

  const tz = env.APP_TIMEZONE ?? 'Asia/Seoul';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    errors.push(`APP_TIMEZONE 이 없는 시간대예요: ${tz}`);
  }

  const jwt = env.JWT_SECRET;
  if (jwt !== undefined && Buffer.byteLength(jwt) < 32) errors.push('JWT_SECRET 은 32바이트 이상이어야 해요');
  if (production && !jwt) errors.push('JWT_SECRET 이 필요해요 (32바이트 이상)');

  if (production) {
    if (!env.DATABASE_URL) errors.push('DATABASE_URL 이 필요해요');
    if (!env.PUBLIC_URL) errors.push('PUBLIC_URL 이 필요해요 (공유 링크의 앞부분)');
  }
  if (env.PUBLIC_URL !== undefined && !/^https?:\/\/[^\s/]+/.test(env.PUBLIC_URL)) {
    errors.push(`PUBLIC_URL 이 주소 모양이 아니에요: ${env.PUBLIC_URL}`);
  }

  if (env.KAKAO_APP_ID !== undefined && !/^\d+$/.test(env.KAKAO_APP_ID)) errors.push('KAKAO_APP_ID 는 숫자예요 (카카오 앱 ID)');
  if (production && !env.KAKAO_APP_ID) warnings.push('KAKAO_APP_ID 가 없어 카카오 로그인이 503 이에요');

  if (env.ADMIN_TOKEN !== undefined && env.ADMIN_TOKEN.length < 32) errors.push('ADMIN_TOKEN 은 32자 이상이어야 해요');

  for (const name of ['VIDEO_MAX_BYTES', 'AUTH_IP_LIMIT', 'UPLOAD_LIMIT']) {
    const v = env[name];
    if (v !== undefined && !(Number.isInteger(Number(v)) && Number(v) > 0)) errors.push(`${name} 는 양의 정수예요`);
  }

  if (errors.length) throw new Error(`설정이 잘못됐어요:\n- ${errors.join('\n- ')}`);
  return warnings;
}
