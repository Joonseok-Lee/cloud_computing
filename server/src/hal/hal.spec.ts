import { HAL_JSON, hal } from './hal.js';

describe('hal 빌더', () => {
  it('속성과 _links 를 HAL 모양으로 낸다', () => {
    const body = hal({ name: '민지' })
      .link('self', '/api/me', '내 정보')
      .toJSON();

    expect(body).toEqual({
      name: '민지',
      _links: { self: { href: '/api/me', title: '내 정보' } },
    });
  });

  it('행동 링크에는 method 를 단다', () => {
    const body = hal({})
      .action('write', 'POST', '/api/exchanges/1/diaries', '오늘 일기 쓰기')
      .toJSON();

    expect(body._links.write).toEqual({
      href: '/api/exchanges/1/diaries',
      method: 'POST',
      title: '오늘 일기 쓰기',
    });
  });

  it('{…} 가 들어간 href 는 templated 로 표시한다', () => {
    const body = hal({})
      .link('calendar', '/api/calendar{?month}', '달력')
      .toJSON();

    expect(body._links.calendar.templated).toBe(true);
  });

  it('when 의 조건이 거짓이면 링크를 달지 않는다', () => {
    const body = hal({})
      .when(false, (r) => r.action('accept', 'POST', '/x', '수락'))
      .when(true, (r) => r.action('decline', 'POST', '/y', '거절'))
      .toJSON();

    expect(body._links.accept).toBeUndefined();
    expect(body._links.decline).toBeDefined();
  });

  it('목록은 _embedded 에 넣고, 안의 자원도 HAL 로 펼친다', () => {
    const body = hal({ count: 1 })
      .embed('exchanges', [hal({ id: 'a' }).link('self', '/api/exchanges/a', '교환')])
      .toJSON();

    expect(body._embedded!.exchanges).toEqual([
      { id: 'a', _links: { self: { href: '/api/exchanges/a', title: '교환' } } },
    ]);
  });

  it('null 을 embed 하면 그 칸을 비운다', () => {
    const body = hal({}).embed('video', null).toJSON();
    expect(body._embedded).toBeUndefined();
  });

  it('미디어 타입은 application/hal+json 이다', () => {
    expect(HAL_JSON).toBe('application/hal+json');
  });
});
