import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SPEC_DIR, referencedExamples, specErrors } from './support/spec.js';

describe('api-spec (단일 출처)', () => {
  const examples = referencedExamples();

  it('명세가 가리키는 예시는 모두 그 응답 스키마에 맞는다', () => {
    const errors = examples
      .filter((e) => e.method !== 'error')
      .flatMap(({ path, method, status, file }) => {
        const body = JSON.parse(
          readFileSync(join(SPEC_DIR, file), 'utf8'),
        ) as unknown;
        // 경로 템플릿을 그대로 요청 경로처럼 넘긴다
        return specErrors(
          method,
          path.replace(/\{[^}]+\}/g, 'x'),
          status,
          body,
        ).map((e) => `${file}: ${e}`);
      });
    expect(errors).toEqual([]);
  });

  it('검사는 틀린 응답을 잡는다', () => {
    expect(
      specErrors('get', '/api/me', 200, { id: 'x', _links: {} }).length,
    ).toBeGreaterThan(0);
    expect(specErrors('get', '/api/me', 418, {})).toEqual([
      '명세에 없는 응답: GET /api/me → 418',
    ]);
    expect(specErrors('get', '/api/nowhere', 200, {})).toEqual([
      '명세에 없는 경로: /api/nowhere',
    ]);
  });

  it('examples/ 의 파일은 모두 명세에서 쓰인다', () => {
    const used = new Set(examples.map((e) => e.file.replace('./', '')));
    const files = readdirSync(join(SPEC_DIR, 'examples')).map(
      (f) => `examples/${f}`,
    );
    expect(files.filter((f) => !used.has(f))).toEqual([]);
  });
});
