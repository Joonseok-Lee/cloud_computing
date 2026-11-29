import type { INestApplication } from '@nestjs/common';

/**
 * 실행 중인 앱과 e2e 테스트가 같은 설정을 쓰도록 한곳에 모은다.
 * 모든 API 는 /api 아래에 둔다 — 같은 도메인의 /admin 은 관리자 웹이 쓴다.
 */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  return app;
}
