import { firstLine, formatDay, formatListTime, formatTime, hhmm, monthOf } from './format';

describe('날짜·시간 문구', () => {
  it('날짜는 "11월 29일 일요일"', () => {
    expect(formatDay('2026-11-29')).toBe('11월 29일 일요일');
    expect(formatDay('2026-11-28')).toBe('11월 28일 토요일');
  });

  it('시간은 "오후 5:12" / "오전 9:20"', () => {
    expect(formatTime(new Date(2026, 10, 29, 17, 12))).toBe('오후 5:12');
    expect(formatTime(new Date(2026, 10, 29, 9, 20))).toBe('오전 9:20');
    expect(formatTime(new Date(2026, 10, 29, 0, 5))).toBe('오전 12:05');
    expect(formatTime(new Date(2026, 10, 29, 12, 0))).toBe('오후 12:00');
  });

  it('목록 시간: 오늘이면 시각, 어제면 "어제", 그 전은 날짜', () => {
    const now = new Date(2026, 10, 29, 20, 0);
    expect(formatListTime(new Date(2026, 10, 29, 17, 12).toISOString(), now)).toBe('오후 5:12');
    expect(formatListTime(new Date(2026, 10, 28, 23, 0).toISOString(), now)).toBe('어제');
    expect(formatListTime(new Date(2026, 10, 27, 8, 0).toISOString(), now)).toBe('11월 27일');
    expect(formatListTime(null, now)).toBe('');
  });

  it('HH:mm 과 YYYY-MM', () => {
    expect(hhmm(new Date(2026, 10, 29, 8, 5))).toBe('08:05');
    expect(monthOf('2026-11')).toEqual({ year: 2026, month: 11 });
  });

  it('첫 줄', () => {
    expect(firstLine('\n  첫 줄\n둘째')).toBe('첫 줄');
  });
});
