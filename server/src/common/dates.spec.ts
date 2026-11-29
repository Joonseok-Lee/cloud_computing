import { addDays, localDate, localTime, monthDays, parseMonth } from './dates.js';

describe('날짜 규칙 (앱 시간대 기준)', () => {
  it('UTC 시각을 서울 날짜로 바꾼다 — 자정을 넘기면 다음 날', () => {
    expect(localDate(new Date('2026-11-28T14:59:00Z'), 'Asia/Seoul')).toBe('2026-11-28');
    expect(localDate(new Date('2026-11-28T15:00:00Z'), 'Asia/Seoul')).toBe('2026-11-29');
  });

  it('영상 시각은 HH:mm 로 낸다', () => {
    expect(localTime(new Date('2026-11-28T05:07:00Z'), 'Asia/Seoul')).toBe('14:07');
    expect(localTime(new Date('2026-11-28T15:00:00Z'), 'Asia/Seoul')).toBe('00:00');
  });

  it('날짜를 더하고 뺀다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('YYYY-MM 만 달로 받는다', () => {
    expect(parseMonth('2026-11')).toEqual({ year: 2026, month: 11 });
    expect(parseMonth('2026-13')).toBeNull();
    expect(parseMonth('26-1')).toBeNull();
    // 범위: 1900~2999 (그 밖은 날짜 계산이 깨지거나 쓸 일이 없다)
    expect(parseMonth('9999-12')).toBeNull();
    expect(parseMonth('0000-01')).toBeNull();
    expect(parseMonth('1900-01')).toEqual({ year: 1900, month: 1 });
  });

  it('달의 첫날과 마지막 날', () => {
    expect(monthDays({ year: 2026, month: 2 })).toEqual({ first: '2026-02-01', last: '2026-02-28' });
  });
});
