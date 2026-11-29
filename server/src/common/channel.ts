import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** 앞단의 내부 사이트만 이 헤더에 비밀을 넣는다. 공개 사이트는 들어온 같은 헤더를 지운다 */
export const CHANNEL_HEADER = 'x-diary-channel';
/** 라우트가 없는 404 표시. 공개 앞단은 이 응답을 끊는다 */
export const UNROUTED_HEADER = 'x-diary-unrouted';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * 내부 채널로 온 요청인가.
 * INTERNAL_CHANNEL_SECRET 이 없으면: 운영(NODE_ENV=production)은 아무것도 내부가 아니고, 로컬 개발은 전부 내부다.
 */
export function isInternal(headers: Record<string, string | string[] | undefined>): boolean {
  const secret = process.env.INTERNAL_CHANNEL_SECRET;
  if (!secret) return process.env.NODE_ENV !== 'production';
  const got = headers[CHANNEL_HEADER];
  if (typeof got !== 'string' || !got) return false;
  return timingSafeEqual(digest(got), digest(secret));
}

/** Nest 가 라우트를 못 찾았을 때와 똑같은 404 */
export function sendUnrouted(req: Request, res: Response): void {
  res
    .status(404)
    .setHeader(UNROUTED_HEADER, '1')
    .json({ message: `Cannot ${req.method} ${req.path}`, error: 'Not Found', statusCode: 404 });
}

/** 내부 채널에서만 있는 경로 */
const INTERNAL_ONLY = [/^\/api\/admin(\/|$)/, /^\/api\/docs(\/|$|-)/];

/** 공개 채널에서는 내부 전용 경로를 '없는 경로'로 답한다 (Nest 라우팅·Swagger 보다 먼저) */
export function hideInternalRoutes(req: Request, res: Response, next: NextFunction): void {
  if (INTERNAL_ONLY.some((re) => re.test(req.path)) && !isInternal(req.headers)) {
    req.resume();
    sendUnrouted(req, res);
    return;
  }
  next();
}
