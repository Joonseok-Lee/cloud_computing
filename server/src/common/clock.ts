import { Injectable } from '@nestjs/common';
import { type LocalDate, localDate } from './dates.js';

/** 날짜 경계를 정하는 시간대. 일기의 '오늘'은 이 시간대의 오늘이다 */
export function appTimezone(): string {
  return process.env.APP_TIMEZONE ?? 'Asia/Seoul';
}

/** 지금 시각. 테스트가 바꿔 끼운다 */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }

  today(): LocalDate {
    return localDate(this.now(), appTimezone());
  }
}
