import { BadRequestException } from '@nestjs/common';
import {
  type Month,
  formatMonth,
  monthInRange,
  parseMonth,
  shiftMonth,
} from '../common/dates.js';
import { hal } from '../hal/hal.js';
import { routes } from '../hal/routes.js';
import type { ExchangeView } from './exchanges.service.js';

export function monthOrToday(value: string | undefined, today: string): Month {
  const month = parseMonth(value ?? today.slice(0, 7));
  if (!month)
    throw new BadRequestException(
      'month 는 YYYY-MM 이에요 (1900-01 ~ 2999-12)',
    );
  return month;
}

/**
 * 달력 칸: 둘 다 보낸 날 'both'(초록), 한쪽만 보낸 날 'one'(노랑), 아무도 안 보낸 날은 없다.
 * 교환이 여럿이면 그 날 어느 교환에서든 둘 다 보냈으면 both.
 */
export function calendarDays(
  viewerId: string,
  exchanges: ExchangeView[],
  rows: { exchangeId: string; authorId: string; date: string }[],
) {
  const byDate = new Map<string, Map<string, Set<string>>>();
  for (const row of rows) {
    const perExchange = byDate.get(row.date) ?? new Map<string, Set<string>>();
    const authors = perExchange.get(row.exchangeId) ?? new Set<string>();
    authors.add(row.authorId);
    perExchange.set(row.exchangeId, authors);
    byDate.set(row.date, perExchange);
  }
  const exchangeById = new Map(exchanges.map((e) => [e.exchange.id, e]));

  return [...byDate.keys()].sort().map((date) => {
    const entries = [...byDate.get(date)!.entries()].map(
      ([exchangeId, authors]) => {
        const view = exchangeById.get(exchangeId)!;
        const mine = authors.has(viewerId);
        const partnerSent = authors.has(view.partner.id);
        return hal({
          exchangeId,
          partner: view.partner,
          mineSent: mine,
          partnerSent,
          state: mine && partnerSent ? ('both' as const) : ('one' as const),
        })
          .link(
            'day',
            routes.exchangeDay(exchangeId, date),
            `${date} ${view.partner.name}님과의 일기`,
          )
          .link('exchange', routes.exchange(exchangeId), '교환');
      },
    );
    const both = entries.some((e) => e.toJSON().state === 'both');
    return hal({
      date,
      state: both ? ('both' as const) : ('one' as const),
    }).embed('exchanges', entries);
  });
}

export function calendarResource(
  month: Month,
  days: ReturnType<typeof calendarDays>,
  hrefFor: (month: string) => string,
  extra?: (r: ReturnType<typeof hal>) => unknown,
) {
  const m = formatMonth(month);
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  return hal({ month: m })
    .link('self', hrefFor(m), `${m} 달력`)
    .when(monthInRange(prev), (r) =>
      r.link('prev', hrefFor(formatMonth(prev)), '지난달'),
    )
    .when(monthInRange(next), (r) =>
      r.link('next', hrefFor(formatMonth(next)), '다음 달'),
    )
    .when(!!extra, (r) => extra!(r))
    .embed('days', days);
}
