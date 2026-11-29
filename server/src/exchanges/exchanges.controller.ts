import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Clock } from '../common/clock.js';
import { monthDays } from '../common/dates.js';
import { dateParam, monthQuery, uuidParam } from '../common/params.js';
import {
  type RecordVideo,
  type WriteDiary,
  recordVideoSchema,
  writeDiarySchema,
} from '../diaries/diary-rules.js';
import { hal } from '../hal/hal.js';
import { routes } from '../hal/routes.js';
import type { AuthUser } from '../users/user.js';
import { calendarDays, calendarResource, monthOrToday } from './calendar.js';
import { DiariesService } from './diaries.service.js';
import { ExchangesService } from './exchanges.service.js';
import {
  dayResource,
  diaryResource,
  exchangeResource,
  videoResource,
} from './representations.js';

@Controller('exchanges')
export class ExchangesController {
  constructor(
    private readonly exchanges: ExchangesService,
    private readonly diaries: DiariesService,
    private readonly clock: Clock,
  ) {}

  /** 교환 목록 (DM 형식, 최근 순) */
  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const views = await this.exchanges.listFor(user.id);
    return hal({ total: views.length })
      .link('self', routes.exchanges(), '내 일기 교환 목록')
      .link('invitations', routes.invitations(), '새 상대는 초대장으로')
      .embed('exchanges', views.map(exchangeResource));
  }

  @Get(':id')
  async get(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    return exchangeResource(await this.exchanges.getFor(user.id, id));
  }

  @Post(':id/diaries')
  async write(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: writeDiarySchema }) body: WriteDiary,
  ) {
    return diaryResource(
      await this.diaries.write(user.id, id, body.body),
      this.clock.today(),
    );
  }

  @Get(':id/days/:date')
  async day(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('date', { schema: dateParam }) date: string,
  ) {
    const exchange = await this.exchanges.getFor(user.id, id);
    const { diaries, videos } = await this.exchanges.day(id, date);
    const authors = new Map([
      [user.id, { id: user.id, name: user.name }],
      [exchange.partner.id, exchange.partner],
    ]);
    const entries = diaries.map((row) => ({
      ...row,
      author: authors.get(row.diary.authorId) ?? {
        id: row.diary.authorId,
        name: '',
      },
      exchange,
      viewerId: user.id,
    }));
    return dayResource(
      exchange,
      date,
      entries,
      videos,
      user.id,
      this.clock.today(),
    );
  }

  /** 그 날 내 영상 자리 (rel record). 내 일기와 상관없다 */
  @Post(':id/days/:date/video')
  async record(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('date', { schema: dateParam }) date: string,
    @Body({ schema: recordVideoSchema }) body: RecordVideo,
  ) {
    return videoResource(await this.diaries.record(user.id, id, date, body));
  }

  @Get(':id/calendar')
  async calendar(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
    @Query('month', { schema: monthQuery }) monthValue: string | undefined,
  ) {
    const exchange = await this.exchanges.getFor(user.id, id);
    const month = monthOrToday(monthValue, this.clock.today());
    const { first, last } = monthDays(month);
    const rows = await this.exchanges.month([id], first, last);
    return calendarResource(
      month,
      calendarDays(user.id, [exchange], rows),
      (m) => routes.exchangeCalendar(id, m),
      (r) => r.link('exchange', routes.exchange(id), '교환'),
    );
  }
}

/** 달력 탭: 내 모든 교환을 한 달력에 */
@Controller('calendar')
export class CalendarController {
  constructor(
    private readonly exchanges: ExchangesService,
    private readonly clock: Clock,
  ) {}

  @Get()
  async calendar(
    @CurrentUser() user: AuthUser,
    @Query('month', { schema: monthQuery }) monthValue: string | undefined,
  ) {
    const month = monthOrToday(monthValue, this.clock.today());
    const { first, last } = monthDays(month);
    const views = await this.exchanges.listFor(user.id);
    const rows = await this.exchanges.month(
      views.map((v) => v.exchange.id),
      first,
      last,
    );
    return calendarResource(month, calendarDays(user.id, views, rows), (m) =>
      routes.calendar(m),
    );
  }
}
