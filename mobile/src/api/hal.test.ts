import { embedded, embeddedOne, expand, hasLink, link } from './hal';
import day from '../../../server/api-spec/examples/day.both-sent.json';
import exchanges from '../../../server/api-spec/examples/exchanges.json';
import notifications from '../../../server/api-spec/examples/notifications.json';

describe('HAL 도우미', () => {
  it('rel 로 링크를 찾고, 없으면 undefined', () => {
    expect(link(day, 'partner-diary')?.href).toBe(`/api/diaries/${day._embedded['partner-diary'].id}`);
    expect(link(day, 'next')).toBeUndefined();
    expect(hasLink(day, 'prev')).toBe(true);
    expect(hasLink(day, 'write')).toBe(false);
  });

  it('_embedded 배열을 꺼내고, _embedded 가 없으면 빈 배열', () => {
    expect(embedded(exchanges, 'exchanges')).toHaveLength(1);
    expect(embedded({ _links: {} }, 'exchanges')).toEqual([]);
    expect(embedded(notifications, 'notifications')[0]).toMatchObject({
      type: 'partner-diary',
    });
  });

  it('_embedded 하나짜리 자원을 꺼낸다', () => {
    expect(embeddedOne(day, 'my-diary')).toMatchObject({ body: day._embedded['my-diary'].body, isMine: true });
    expect(embeddedOne(day, 'nothing')).toBeUndefined();
  });

  it('{date} 경로 템플릿을 채운다', () => {
    expect(
      expand('/api/exchanges/1/days/{date}', { date: '2026-11-28' }),
    ).toBe('/api/exchanges/1/days/2026-11-28');
  });

  it('{?month} 쿼리 템플릿을 채우고, 비우면 뺀다', () => {
    expect(expand('/api/calendar{?month}', { month: '2026-11' })).toBe(
      '/api/calendar?month=2026-11',
    );
    expect(expand('/api/calendar{?month}', {})).toBe('/api/calendar');
  });
});
