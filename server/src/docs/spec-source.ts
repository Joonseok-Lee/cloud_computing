import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

/** api-spec/ 폴더. 이미지에서는 /app/api-spec */
export function apiSpecDir(): string {
  return resolve(process.env.API_SPEC_DIR ?? join(process.cwd(), 'api-spec'));
}

type Spec = {
  paths: Record<string, unknown>;
  tags?: { name: string }[];
  components: Record<string, Record<string, unknown>>;
};

/**
 * openapi.yaml 에, 있으면 ../private/api-spec/*.openapi.yaml 을 합친다 (저장소에 없는 운영 전용 명세).
 * 경로는 더하고, components 는 이름별로 덮어쓰고, tags 는 잇는다.
 */
export function readSpec(dir = apiSpecDir()): Spec {
  const spec = parse(readFileSync(join(dir, 'openapi.yaml'), 'utf8')) as Spec;
  const extra = resolve(dir, '..', 'private', 'api-spec');
  if (!existsSync(extra)) return spec;
  for (const file of readdirSync(extra).filter((f) => f.endsWith('.openapi.yaml')).sort()) {
    const more = parse(readFileSync(join(extra, file), 'utf8')) as Partial<Spec>;
    Object.assign(spec.paths, more.paths ?? {});
    for (const [section, entries] of Object.entries(more.components ?? {})) {
      spec.components[section] = { ...spec.components[section], ...entries };
    }
    spec.tags = [...(spec.tags ?? []), ...(more.tags ?? [])];
  }
  return spec;
}
