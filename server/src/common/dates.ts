/** 날짜는 'YYYY-MM-DD' 문자열, 앱 시간대(APP_TIMEZONE, 기본 Asia/Seoul) 기준 */
export type LocalDate = string;

export interface Month {
  year: number;
  month: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** 받는 해의 범위. 밖은 날짜 계산이 깨지거나 쓸 일이 없다 */
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2999;

const inRange = (year: number) => year >= MIN_YEAR && year <= MAX_YEAR;

function parts(at: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return Object.fromEntries(fmt.formatToParts(at).map((p) => [p.type, p.value]));
}

export function localDate(at: Date, timeZone: string): LocalDate {
  const p = parts(at, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function localTime(at: Date, timeZone: string): string {
  const p = parts(at, timeZone);
  return `${p.hour}:${p.minute}`;
}

export function isLocalDate(value: string): boolean {
  if (!DATE.test(value) || !inRange(Number(value.slice(0, 4)))) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function parseMonth(value: string): Month | null {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12 || !inRange(Number(m[1]))) return null;
  return { year: Number(m[1]), month };
}

export function formatMonth({ year, month }: Month): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function shiftMonth({ year, month }: Month, delta: number): Month {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function monthDays(m: Month): { first: LocalDate; last: LocalDate } {
  const first = `${formatMonth(m)}-01`;
  const last = addDays(`${formatMonth(shiftMonth(m, 1))}-01`, -1);
  return { first, last };
}

export function monthInRange({ year }: Month): boolean {
  return inRange(year);
}

export function dateInRange(date: LocalDate): boolean {
  return isLocalDate(date);
}
