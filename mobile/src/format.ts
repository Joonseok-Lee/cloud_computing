import { clock } from './clock';

/** 화면 문구용 날짜·시간. 기기 시간대 기준. */
const WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

/** "2026-11-29" → "11월 29일 일요일" */
export function formatDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const w = new Date(y, m - 1, d).getDay();
  return `${m}월 ${d}일 ${WEEKDAYS[w]}`;
}

/** "오후 5:12" */
export function formatTime(d: Date): string {
  const h = d.getHours();
  const ampm = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ampm} ${h12}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** 교환 목록의 시간: 오늘 → "오후 5:12", 어제 → "어제", 그 전 → "11월 27일" */
export function formatListTime(iso: string | null | undefined, now = clock.now()): string {
  if (!iso) {
    return '';
  }
  const d = new Date(iso);
  if (sameDay(d, now)) {
    return formatTime(d);
  }
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(d, y)) {
    return '어제';
  }
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export function hhmm(d = clock.now()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function monthOf(month: string): { year: number; month: number } {
  const [y, m] = month.split('-').map(Number);
  return { year: y, month: m };
}

export function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function firstLine(text: string): string {
  return (
    text
      .split('\n')
      .map(s => s.trim())
      .find(Boolean) ?? ''
  );
}
