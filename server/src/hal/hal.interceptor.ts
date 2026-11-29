import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';
import { HAL_JSON, HalResource } from './hal.js';

/** 컨트롤러가 HalResource 를 돌려주면 application/hal+json 으로 내보낸다 */
@Injectable()
export class HalInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (!(value instanceof HalResource)) return value;
        const res = context.switchToHttp().getResponse<Response>();
        res.type(HAL_JSON);
        return value.toJSON();
      }),
    );
  }
}
