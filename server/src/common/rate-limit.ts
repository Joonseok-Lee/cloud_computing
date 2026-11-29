import { HttpException, HttpStatus } from '@nestjs/common';

/** 사용자마다 창(window) 안에서 몇 번까지. 메모리에 둔다 (VM 한 대) */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** 넘으면 429 + Retry-After 에 쓸 초 */
  take(key: string, now = Date.now()): void {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      const retryAfter = Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000));
      throw new HttpException({ statusCode: 429, message: '잠시 뒤에 다시 해 주세요', retryAfter }, HttpStatus.TOO_MANY_REQUESTS);
    }
    recent.push(now);
    this.hits.set(key, recent);
  }
}
