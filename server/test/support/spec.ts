import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsPlugin from 'ajv-formats';
import { readSpec } from '../../src/docs/spec-source.js';

/**
 * api-spec/openapi.yaml 이 단일 출처다.
 * e2e 의 모든 응답을 여기 스키마로 검사해, 구현이 명세에서 벗어나면 테스트가 깨지게 한다.
 */
export const SPEC_DIR = join(process.cwd(), 'api-spec');

interface Operation {
  responses: Record<
    string,
    {
      content?: Record<
        string,
        {
          schema?: object;
          examples?: Record<string, { externalValue?: string }>;
        }
      >;
    }
  >;
}
type Spec = {
  paths: Record<string, Record<string, Operation>>;
  components: {
    schemas: Record<string, object>;
    responses: Operation['responses'];
  };
};

export const spec = readSpec(SPEC_DIR) as unknown as Spec;

// ajv 를 위해 명세 전체를 한 스키마로 등록하고 #/components/... 로 가리킨다
const ajv = new Ajv2020({ strict: false, allErrors: true });
// ajv-formats 는 CommonJS: 기본 내보내기가 곧 함수다
(addFormatsPlugin as unknown as (ajv: Ajv2020) => void)(ajv);
ajv.addSchema({ $id: 'openapi', components: spec.components }, 'openapi');

const templates = Object.keys(spec.paths).map((path) => ({
  path,
  regex: new RegExp(`^${path.replace(/\{[^}]+\}/g, '[^/]+')}$`),
}));

/** 실제 요청 경로 → 명세의 경로 템플릿 */
export function findPath(pathname: string): string | null {
  const exact = templates.find((t) => t.path === pathname);
  return (
    exact?.path ?? templates.find((t) => t.regex.test(pathname))?.path ?? null
  );
}

function rewriteRefs(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(rewriteRefs);
  if (schema && typeof schema === 'object') {
    return Object.fromEntries(
      Object.entries(schema).map(([k, v]) => [
        k,
        k === '$ref' && typeof v === 'string' ? `openapi${v}` : rewriteRefs(v),
      ]),
    );
  }
  return schema;
}

function responseSchema(
  path: string,
  method: string,
  status: number,
): { schema: object | null; declared: boolean } {
  const op = spec.paths[path]?.[method.toLowerCase()];
  const res = op?.responses[String(status)];
  if (!res) return { schema: null, declared: false };
  // components.responses 참조는 오류 응답뿐이다: 모양은 Error
  if ('$ref' in res)
    return {
      schema: { $ref: 'openapi#/components/schemas/Error' },
      declared: true,
    };
  const media =
    res.content?.['application/hal+json'] ?? res.content?.['application/json'];
  return {
    schema: media?.schema ? (rewriteRefs(media.schema) as object) : null,
    declared: true,
  };
}

/** 응답이 명세에 선언돼 있고, 본문이 그 스키마에 맞는지 */
export function specErrors(
  method: string,
  url: string,
  status: number,
  body: unknown,
): string[] {
  const pathname = new URL(url, 'http://x').pathname;
  const path = findPath(pathname);
  if (!path) return [`명세에 없는 경로: ${pathname}`];
  const { schema, declared } = responseSchema(path, method, status);
  if (!declared)
    return [`명세에 없는 응답: ${method.toUpperCase()} ${path} → ${status}`];
  if (!schema) return [];
  const validate = ajv.compile(schema);
  if (validate(body)) return [];
  return (validate.errors ?? []).map(
    (e: { instancePath: string; message?: string }) =>
      `${method.toUpperCase()} ${path} ${status}: ${e.instancePath || '/'} ${e.message}`,
  );
}

/** 명세가 가리키는 예시 파일들: [경로, 메서드, 상태, 파일] */
export function referencedExamples(): {
  path: string;
  method: string;
  status: number;
  file: string;
}[] {
  const out: { path: string; method: string; status: number; file: string }[] =
    [];
  for (const [path, ops] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(ops)) {
      if (method === 'parameters') continue;
      for (const [status, res] of Object.entries(op.responses ?? {})) {
        for (const media of Object.values(res.content ?? {})) {
          for (const ex of Object.values(media.examples ?? {})) {
            if (ex.externalValue)
              out.push({
                path,
                method,
                status: Number(status),
                file: ex.externalValue,
              });
          }
        }
      }
    }
  }
  for (const res of Object.values(spec.components.responses ?? {})) {
    for (const media of Object.values(res.content ?? {})) {
      for (const ex of Object.values(media.examples ?? {})) {
        if (ex.externalValue)
          out.push({
            path: '/api',
            method: 'error',
            status: 0,
            file: ex.externalValue,
          });
      }
    }
  }
  return out;
}
