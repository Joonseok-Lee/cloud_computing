// 디자인 시스템 말투: 날짜 "11월 29일 일요일", 시간 "오후 5:12". 모두 서울 기준.
const TZ = 'Asia/Seoul'

const dayFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: TZ,
  month: 'long',
  day: 'numeric',
  weekday: 'long',
})
const monthDayFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, month: 'long', day: 'numeric' })
const clockFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const isoDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function toDate(value: string): Date | null {
  // 'YYYY-MM-DD' 는 서울의 그 날로 읽는다
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+09:00`) : new Date(value)
  return value && !Number.isNaN(date.getTime()) ? date : null
}

export function formatDay(value: string): string {
  const date = toDate(value)
  return date ? dayFormat.format(date) : ''
}

export function formatTime(value: string): string {
  // 오전·오후는 직접 붙인다 (ICU 마다 'PM' 으로 나오는 곳이 있다)
  const date = toDate(value)
  if (!date) return ''
  const [hour, minute] = clockFormat.format(date).split(':').map(Number)
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${String(minute).padStart(2, '0')}`
}

export function formatJoined(value: string): string {
  const date = toDate(value)
  return date ? `${monthDayFormat.format(date)} 가입` : ''
}

export function todayInSeoul(now = new Date()): string {
  return isoDayFormat.format(now)
}
