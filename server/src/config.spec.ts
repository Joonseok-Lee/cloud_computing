import { validateConfig } from './config.js';

describe('시작할 때 설정 검증', () => {
  const base = { NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32), PUBLIC_URL: 'https://d.example', DATABASE_URL: 'postgres://x' };

  it('정상 값은 통과', () => {
    expect(() => validateConfig({ ...base, APP_TIMEZONE: 'Asia/Seoul', KAKAO_APP_ID: '123' })).not.toThrow();
  });

  it('없는 시간대면 바로 죽는다 (요청마다 500 이 나기 전에)', () => {
    expect(() => validateConfig({ ...base, APP_TIMEZONE: 'Mars/Base' })).toThrow(/APP_TIMEZONE/);
  });

  it('운영에서 JWT_SECRET 이 32바이트보다 짧거나 없으면 죽는다', () => {
    expect(() => validateConfig({ ...base, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
    expect(() => validateConfig({ ...base, JWT_SECRET: undefined })).toThrow(/JWT_SECRET/);
  });

  it('운영에서 PUBLIC_URL 이 없으면 죽는다 (공유 링크를 Host 헤더로 만들지 않게)', () => {
    expect(() => validateConfig({ ...base, PUBLIC_URL: undefined })).toThrow(/PUBLIC_URL/);
    expect(() => validateConfig({ ...base, PUBLIC_URL: 'not a url' })).toThrow(/PUBLIC_URL/);
  });

  it('KAKAO_APP_ID 는 숫자', () => {
    expect(() => validateConfig({ ...base, KAKAO_APP_ID: 'abc' })).toThrow(/KAKAO_APP_ID/);
  });

  it('ADMIN_TOKEN 을 주면 32자 이상', () => {
    expect(() => validateConfig({ ...base, ADMIN_TOKEN: 'short' })).toThrow(/ADMIN_TOKEN/);
  });

  it('빈 문자열은 없는 것으로 본다 (compose 의 ${X:-})', () => {
    expect(() => validateConfig({ ...base, KAKAO_APP_ID: '', ADMIN_TOKEN: '' })).not.toThrow();
  });

  it('개발에서는 비밀값이 없어도 된다', () => {
    expect(() => validateConfig({ NODE_ENV: 'development' })).not.toThrow();
  });
});
