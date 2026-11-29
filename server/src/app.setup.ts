import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { hideInternalRoutes } from './common/channel.js';
import { UnroutedFilter } from './common/unrouted.filter.js';
import { setupApiDocs } from './docs/api-docs.js';

/**
 * 실행 중인 앱과 e2e 테스트가 같은 설정을 쓰도록 한곳에 모은다.
 * 모든 API 는 /api 아래에 둔다 — 같은 도메인의 /admin 은 관리자 웹이 쓴다.
 */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api');
  const express = app.getHttpAdapter().getInstance() as {
    disable(k: string): void;
    use(fn: (req: unknown, res: { setHeader(k: string, v: string): void }, next: () => void) => void): void;
  };
  express.disable('x-powered-by');
  express.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  // Caddy 뒤에서 req.ip 가 실제 사용자 IP 가 되게 (속도 제한이 IP 로 센다)
  (app.getHttpAdapter().getInstance() as { set(k: string, v: string): void }).set(
    'trust proxy',
    process.env.TRUST_PROXY ?? 'loopback, linklocal, uniquelocal',
  );
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useGlobalFilters(new UnroutedFilter(app.get(HttpAdapterHost).httpAdapter));
  // 공개 채널에서는 내부 전용 경로를 없는 경로처럼 (문서 등록보다 먼저)
  app.use(hideInternalRoutes);
  // Swagger UI 는 api-spec/openapi.yaml 그대로 (/api/docs)
  setupApiDocs(app);
  app.enableShutdownHooks();
  return app;
}
