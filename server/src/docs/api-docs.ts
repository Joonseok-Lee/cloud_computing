import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { apiSpecDir, readSpec } from './spec-source.js';

/**
 * openapi.yaml 을 읽고, examples/*.json 을 가리키는 externalValue 를 본문(value)으로 펼친다.
 * Swagger UI 는 externalValue 를 따라가 읽지 않기 때문이다. 명세는 고치지 않는다 — 읽을 때만 펼친다.
 */
export function loadApiSpec(dir = apiSpecDir()): OpenAPIObject {
  const spec = readSpec(dir) as unknown as OpenAPIObject;
  const inline = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(inline);
    if (!node || typeof node !== 'object') return node;
    const record = node as Record<string, unknown>;
    if (typeof record.externalValue === 'string' && record.externalValue.startsWith('.')) {
      const file = join(dir, record.externalValue);
      // 예시 파일이 없다고 서버가 못 뜨면 안 된다: 없으면 펼치지 않고 그대로 둔다
      if (!existsSync(file)) return record;
      const { externalValue: _ignored, ...rest } = record;
      return { ...rest, value: JSON.parse(readFileSync(file, 'utf8')) as unknown };
    }
    return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, inline(v)]));
  };
  return inline(spec) as OpenAPIObject;
}

/**
 * Swagger UI: /api/docs, 원문은 /api/docs/openapi.json · /api/docs/openapi.yaml.
 * 데코레이터로 문서를 만들지 않는다 — api-spec/openapi.yaml 이 단일 출처다. SWAGGER=off 로 끈다.
 */
export function setupApiDocs(app: INestApplication): void {
  if (process.env.SWAGGER === 'off') return;
  SwaggerModule.setup('docs', app, loadApiSpec(), {
    useGlobalPrefix: true,
    jsonDocumentUrl: 'docs/openapi.json',
    yamlDocumentUrl: 'docs/openapi.yaml',
    customSiteTitle: '일기 교환 API',
    swaggerOptions: { persistAuthorization: false, docExpansion: 'none' },
  });
}
