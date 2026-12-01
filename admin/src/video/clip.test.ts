import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkClip } from './clip'
import { readVideoDuration } from './duration'

vi.mock('./duration', () => ({ readVideoDuration: vi.fn() }))
const duration = vi.mocked(readVideoDuration)
beforeEach(() => duration.mockReset())

const file = (type = 'video/mp4', size = 4) =>
  new File([new Uint8Array(size)], 'clip', { type, lastModified: Date.UTC(2026, 10, 28, 5, 7) })

describe('checkClip', () => {
  it('5초 이하 영상은 record 에 보낼 값(ms·찍은 시각·종류)을 돌려준다', async () => {
    duration.mockResolvedValue(4.8)
    expect(await checkClip(file())).toEqual({
      ok: true,
      meta: { durationMs: 4800, recordedAt: '2026-11-28T05:07:00.000Z', contentType: 'video/mp4' },
    })
  })

  it('5초가 넘으면 막는다', async () => {
    duration.mockResolvedValue(5.2)
    expect(await checkClip(file())).toEqual({ ok: false, reason: '5초가 넘는 영상은 붙일 수 없어요 (5.2초)' })
  })

  it('길이를 숫자로 읽지 못하면(NaN·Infinity·0) 통과시키지 않는다', async () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 0]) {
      duration.mockResolvedValue(bad)
      expect(await checkClip(file())).toEqual({ ok: false, reason: '영상 길이를 읽지 못했어요' })
    }
  })

  it('종류·크기는 길이를 읽기 전에 막는다', async () => {
    expect((await checkClip(file('video/x-msvideo'))).ok).toBe(false)
    expect((await checkClip(file('video/mp4', 30 * 1024 * 1024 + 1))).ok).toBe(false)
    expect(duration).not.toHaveBeenCalled()
  })
})
