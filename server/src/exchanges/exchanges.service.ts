import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, between, desc, eq, inArray, max, or } from 'drizzle-orm';
import { Clock } from '../common/clock.js';
import type { LocalDate } from '../common/dates.js';
import type { Database } from '../db/database.js';
import {
  type Diary,
  type Exchange,
  type Video,
  diaries,
  exchanges,
  users,
  videos,
} from '../db/schema.js';

export interface Partner {
  id: string;
  name: string;
}

/** 보는 사람 쪽에서 본 교환 */
export interface ExchangeView {
  exchange: Exchange;
  partner: Partner;
  today: { date: LocalDate; mineSent: boolean; partnerSent: boolean };
  lastDiaryAt: Date | null;
}

export interface DiaryWithVideo {
  diary: Diary;
  video: Video | null;
}

/** 일기와 같은 교환·작성자·날짜의 영상 */
export const sameDayVideo = and(
  eq(videos.exchangeId, diaries.exchangeId),
  eq(videos.authorId, diaries.authorId),
  eq(videos.date, diaries.date),
);

const ordered = (a: string, b: string) =>
  a < b ? { userA: a, userB: b } : { userA: b, userB: a };

@Injectable()
export class ExchangesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  /** 두 사람 사이의 교환. 없으면 만든다 (초대 수락, 관리자 바로 보내기). tx 를 주면 그 트랜잭션 안에서 */
  async ensureBetween(
    a: string,
    b: string,
    tx: Database = this.db,
  ): Promise<Exchange> {
    const pair = ordered(a, b);
    await tx.insert(exchanges).values(pair).onConflictDoNothing();
    const [exchange] = await tx
      .select()
      .from(exchanges)
      .where(
        and(eq(exchanges.userA, pair.userA), eq(exchanges.userB, pair.userB)),
      );
    return exchange;
  }

  async findBetween(a: string, b: string): Promise<Exchange | null> {
    const pair = ordered(a, b);
    const [exchange] = await this.db
      .select()
      .from(exchanges)
      .where(
        and(eq(exchanges.userA, pair.userA), eq(exchanges.userB, pair.userB)),
      );
    return exchange ?? null;
  }

  /** 내 교환들, 최근에 일기가 오간 순 (DM 목록) */
  async listFor(userId: string): Promise<ExchangeView[]> {
    const rows = await this.db
      .select()
      .from(exchanges)
      .where(or(eq(exchanges.userA, userId), eq(exchanges.userB, userId)))
      .orderBy(desc(exchanges.createdAt));
    const views = await this.views(userId, rows);
    return views.sort(
      (x, y) =>
        (y.lastDiaryAt ?? y.exchange.createdAt).getTime() -
        (x.lastDiaryAt ?? x.exchange.createdAt).getTime(),
    );
  }

  /** 내 교환이 아니면 있는지조차 알리지 않는다: 404 */
  async getFor(userId: string, exchangeId: string): Promise<ExchangeView> {
    const [row] = await this.db
      .select()
      .from(exchanges)
      .where(
        and(
          eq(exchanges.id, exchangeId),
          or(eq(exchanges.userA, userId), eq(exchanges.userB, userId)),
        ),
      );
    if (!row) throw new NotFoundException('교환을 찾을 수 없어요');
    const [view] = await this.views(userId, [row]);
    return view;
  }

  /** 그 날 두 사람의 일기(작성자의 영상 포함)와, 일기와 따로 그 날의 영상들 */
  async day(
    exchangeId: string,
    date: LocalDate,
  ): Promise<{ diaries: DiaryWithVideo[]; videos: Video[] }> {
    const [rows, dayVideos] = await Promise.all([
      this.db
        .select({ diary: diaries, video: videos })
        .from(diaries)
        .leftJoin(videos, sameDayVideo)
        .where(and(eq(diaries.exchangeId, exchangeId), eq(diaries.date, date))),
      this.db
        .select()
        .from(videos)
        .where(and(eq(videos.exchangeId, exchangeId), eq(videos.date, date))),
    ]);
    return { diaries: rows, videos: dayVideos };
  }

  /** 한 달 동안의 일기 — 어느 교환에서 누가 썼는지만 */
  async month(exchangeIds: string[], first: LocalDate, last: LocalDate) {
    if (!exchangeIds.length) return [];
    return this.db
      .select({
        exchangeId: diaries.exchangeId,
        authorId: diaries.authorId,
        date: diaries.date,
      })
      .from(diaries)
      .where(
        and(
          inArray(diaries.exchangeId, exchangeIds),
          between(diaries.date, first, last),
        ),
      )
      .orderBy(asc(diaries.date));
  }

  private async views(
    userId: string,
    rows: Exchange[],
  ): Promise<ExchangeView[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const partnerIds = rows.map((r) =>
      r.userA === userId ? r.userB : r.userA,
    );
    const today = this.clock.today();

    const [partners, todays, last] = await Promise.all([
      this.db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, partnerIds)),
      this.db
        .select({ exchangeId: diaries.exchangeId, authorId: diaries.authorId })
        .from(diaries)
        .where(and(inArray(diaries.exchangeId, ids), eq(diaries.date, today))),
      this.db
        .select({ exchangeId: diaries.exchangeId, at: max(diaries.createdAt) })
        .from(diaries)
        .where(inArray(diaries.exchangeId, ids))
        .groupBy(diaries.exchangeId),
    ]);
    const partnerById = new Map(partners.map((p) => [p.id, p]));
    const lastById = new Map(
      last.map((l) => [l.exchangeId, l.at ? new Date(l.at) : null]),
    );

    return rows.map((exchange) => {
      const partnerId =
        exchange.userA === userId ? exchange.userB : exchange.userA;
      const wrote = (authorId: string) =>
        todays.some(
          (d) => d.exchangeId === exchange.id && d.authorId === authorId,
        );
      return {
        exchange,
        partner: partnerById.get(partnerId) ?? { id: partnerId, name: '' },
        today: {
          date: today,
          mineSent: wrote(userId),
          partnerSent: wrote(partnerId),
        },
        lastDiaryAt: lastById.get(exchange.id) ?? null,
      };
    });
  }
}
