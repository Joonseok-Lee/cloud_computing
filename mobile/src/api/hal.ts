/** HAL(application/hal+json) 모양과 도우미. 주소는 만들지 않고 받은 링크만 쓴다. */
export type Link = {
  href: string;
  method?: string;
  title?: string;
  templated?: boolean;
  type?: string;
};

export type Links = Record<string, Link | undefined>;

export type Resource<T extends object = Record<string, unknown>> = T & {
  _links: Links;
  _embedded?: Record<string, unknown>;
};

/** 링크만 있으면 따라갈 수 있다. */
export type Linked = { _links?: Links; _embedded?: unknown };

export function link(r: Linked | null | undefined, rel: string): Link | undefined {
  return r?._links?.[rel];
}

/** 링크가 있으면 할 수 있고, 없으면 못 한다 — 버튼을 보일지 정하는 유일한 기준. */
export function hasLink(r: Linked | null | undefined, rel: string): boolean {
  return !!link(r, rel);
}

function embeddedMap(r: Linked | null | undefined): Record<string, unknown> {
  const e = r?._embedded;
  return e && typeof e === 'object' ? (e as Record<string, unknown>) : {};
}

export function embedded<T = Resource>(r: Linked | null | undefined, name: string): T[] {
  const v = embeddedMap(r)[name];
  return Array.isArray(v) ? (v as T[]) : [];
}

export function embeddedOne<T = Resource>(
  r: Linked | null | undefined,
  name: string,
): T | undefined {
  const v = embeddedMap(r)[name];
  return v && !Array.isArray(v) ? (v as T) : undefined;
}

/** RFC 6570 중 이 API 가 쓰는 두 모양만: `{name}` (경로) 와 `{?name,...}` (쿼리). */
export function expand(href: string, params: Record<string, string | undefined> = {}): string {
  return href
    .replace(/\{\?([^}]+)\}/g, (_, names: string) => {
      const pairs = names
        .split(',')
        .map(n => n.trim())
        .filter(n => params[n] !== undefined && params[n] !== '')
        .map(n => `${encodeURIComponent(n)}=${encodeURIComponent(params[n] as string)}`);
      return pairs.length ? `?${pairs.join('&')}` : '';
    })
    .replace(/\{([^}?]+)\}/g, (_, n: string) => encodeURIComponent(params[n.trim()] ?? ''));
}
