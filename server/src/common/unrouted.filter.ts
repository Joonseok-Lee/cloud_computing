import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';
import { UNROUTED_HEADER } from './channel.js';

/**
 * - 라우트가 없어서 난 404 에만 표시를 단다 (없는 교환 같은 보통의 404 는 그대로)
 * - 429 에는 Retry-After 를 단다
 */
@Catch()
export class UnroutedFilter extends BaseExceptionFilter implements ExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof NotFoundException) {
      const message = (exception.getResponse() as { message?: unknown }).message;
      if (typeof message === 'string' && /^Cannot [A-Z]+ \//.test(message)) res.setHeader(UNROUTED_HEADER, '1');
    }
    if (exception instanceof HttpException && exception.getStatus() === 429) {
      const retryAfter = (exception.getResponse() as { retryAfter?: unknown }).retryAfter;
      if (typeof retryAfter === 'number' && !res.getHeader('retry-after')) res.setHeader('Retry-After', String(retryAfter));
    }
    super.catch(exception, host);
  }
}
