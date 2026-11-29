/**
 * HAL(application/hal+json) 자원을 만드는 단 하나의 빌더.
 * 모든 컨트롤러는 이것으로만 링크를 단다 — 링크 모양이 한곳에서 정해진다.
 */
export const HAL_JSON = 'application/hal+json';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface HalLink {
  href: string;
  /** GET 이 아닌 행동에만 붙는다 */
  method?: Exclude<HttpMethod, 'GET'>;
  /** RFC 6570 URI 템플릿이면 true */
  templated?: boolean;
  /** 사람이 읽는 짧은 설명 */
  title?: string;
  /** 링크가 가리키는(또는 보내야 하는) 미디어 타입 */
  type?: string;
}

export interface LinkOptions {
  type?: string;
}

type Embeddable = HalResource | HalResource[] | null | undefined;

export class HalResource<T extends object = object> {
  private readonly links: Record<string, HalLink> = {};
  private readonly embedded: Record<string, HalResource | HalResource[]> = {};

  constructor(private readonly properties: T) {}

  /** 따라가서 읽는 링크 (GET) */
  link(rel: string, href: string, title: string, options: LinkOptions = {}): this {
    return this.put(rel, { href, title, ...options });
  }

  /** 상태를 바꾸는 행동 링크 — 지금 할 수 있을 때만 단다 */
  action(rel: string, method: HttpMethod, href: string, title: string, options: LinkOptions = {}): this {
    return this.put(rel, method === 'GET' ? { href, title, ...options } : { href, method, title, ...options });
  }

  /** 조건이 참일 때만 fn 으로 링크를 단다: 상태에 따라 있고/없는 링크 */
  when(condition: boolean, fn: (resource: this) => unknown): this {
    if (condition) fn(this);
    return this;
  }

  embed(rel: string, value: Embeddable): this {
    if (value) this.embedded[rel] = value;
    return this;
  }

  toJSON(): T & { _links: Record<string, HalLink>; _embedded?: Record<string, unknown> } {
    const out: Record<string, unknown> = { ...this.properties, _links: this.links };
    const embeddedKeys = Object.keys(this.embedded);
    if (embeddedKeys.length) {
      out._embedded = Object.fromEntries(
        embeddedKeys.map((rel) => {
          const value = this.embedded[rel];
          return [rel, Array.isArray(value) ? value.map((r) => r.toJSON()) : value.toJSON()];
        }),
      );
    }
    return out as never;
  }

  private put(rel: string, link: HalLink): this {
    const templated = /\{[^}]+\}/.test(link.href);
    this.links[rel] = templated ? { ...link, templated: true } : link;
    return this;
  }
}

export function hal<T extends object>(properties: T): HalResource<T> {
  return new HalResource(properties);
}
