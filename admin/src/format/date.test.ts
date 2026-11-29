import { describe, expect, it } from 'vitest'
import { formatDay, formatJoined, formatTime, todayInSeoul } from './date'

describe('날짜 문구 (서울 기준)', () => {
  it('날짜는 "11월 29일 일요일"', () => {
    expect(formatDay('2026-11-29')).toBe('11월 29일 일요일')
  })

  it('시간은 "오후 7:33"', () => {
    expect(formatTime('2026-11-29T10:33:01.511Z')).toBe('오후 7:33')
  })

  it('가입일은 "11월 29일 가입"', () => {
    expect(formatJoined('2026-11-29T10:33:01.431Z')).toBe('11월 29일 가입')
  })

  it('오늘은 서울 날짜 YYYY-MM-DD', () => {
    expect(todayInSeoul(new Date('2026-11-28T16:00:00Z'))).toBe('2026-11-29')
  })

  it('날짜가 없거나 잘못되면 빈 문자열 (화면이 깨지지 않게)', () => {
    expect(formatDay('nope')).toBe('')
    expect(formatTime('')).toBe('')
    expect(formatJoined('undefined')).toBe('')
  })
})
