import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mp4DurationMs, readVideoDuration } from './duration'

// ---- 손으로 만든 mp4 · mov 상자 (ISO BMFF) ----
const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
const u32 = (n: number) => {
  const b = new Uint8Array(4)
  new DataView(b.buffer).setUint32(0, n)
  return b
}
const u64 = (n: number) => {
  const b = new Uint8Array(8)
  new DataView(b.buffer).setBigUint64(0, BigInt(n))
  return b
}
const ascii = (s: string) => new TextEncoder().encode(s)
const box = (type: string, ...parts: Uint8Array[]) => {
  const body = concat(parts)
  return concat([u32(8 + body.length), ascii(type), body])
}
/** mvhd 버전 0: 생성·수정 시각 32비트, timescale, duration 32비트 */
const mvhd0 = (timescale: number, duration: number) =>
  box('mvhd', new Uint8Array([0, 0, 0, 0]), u32(0), u32(0), u32(timescale), u32(duration), new Uint8Array(80))
/** mvhd 버전 1: 생성·수정 시각 64비트, timescale, duration 64비트 */
const mvhd1 = (timescale: number, duration: number) =>
  box('mvhd', new Uint8Array([1, 0, 0, 0]), u64(0), u64(0), u32(timescale), u64(duration), new Uint8Array(80))
const ftyp = box('ftyp', ascii('isom'), u32(0), ascii('isommp41'))
const buffer = (...parts: Uint8Array[]) => concat(parts).buffer

describe('mp4DurationMs', () => {
  it('moov → mvhd(버전 0) 의 duration / timescale', () => {
    expect(mp4DurationMs(buffer(ftyp, box('moov', mvhd0(1000, 4200))))).toBe(4200)
  })

  it('mvhd 버전 1 (64비트)', () => {
    expect(mp4DurationMs(buffer(ftyp, box('moov', mvhd1(600, 2520))))).toBe(4200)
  })

  it('moov 가 mdat 뒤(파일 끝)에 있어도, mvhd 앞에 다른 상자가 있어도 찾는다', () => {
    const mdat = box('mdat', new Uint8Array(4096))
    const moov = box('moov', box('udta', new Uint8Array(12)), mvhd0(90000, 405000))
    expect(mp4DurationMs(buffer(ftyp, mdat, moov))).toBe(4500)
  })

  it('64비트 크기(size = 1)인 상자를 건너뛴다', () => {
    const payload = new Uint8Array(32)
    const large = concat([u32(1), ascii('mdat'), u64(16 + payload.length), payload])
    expect(mp4DurationMs(buffer(ftyp, large, box('moov', mvhd0(1000, 3000))))).toBe(3000)
  })

  it('moov 나 mvhd 가 없거나, 잘렸거나, timescale 이 0 이면 null', () => {
    expect(mp4DurationMs(buffer(ftyp, box('mdat', new Uint8Array(16))))).toBeNull()
    expect(mp4DurationMs(buffer(ftyp, box('moov', box('trak'))))).toBeNull()
    expect(mp4DurationMs(buffer(ftyp, box('moov', mvhd0(1000, 4200))).slice(0, 40))).toBeNull()
    expect(mp4DurationMs(buffer(box('moov', mvhd0(0, 4200))))).toBeNull()
    expect(mp4DurationMs(new ArrayBuffer(3))).toBeNull()
  })
})

describe('readVideoDuration', () => {
  const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL }

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:clip')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    URL.createObjectURL = original.create
    URL.revokeObjectURL = original.revoke
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  /** <video> 로 읽을 때: 브라우저 대신 그 요소에 이벤트를 보낸다 */
  function viaElement(file: File, event?: 'loadedmetadata' | 'error', duration = 0) {
    const create = vi.spyOn(document, 'createElement')
    const pending = readVideoDuration(file)
    return {
      pending,
      async fire() {
        await vi.waitFor(() => expect(create).toHaveBeenCalledWith('video'))
        const video = create.mock.results[0].value as HTMLVideoElement
        Object.defineProperty(video, 'duration', { value: duration })
        if (event) video.dispatchEvent(new Event(event))
        return video
      },
    }
  }

  const webm = () => new File(['webm'], 'clip.webm', { type: 'video/webm' })

  it('mp4 · mov 는 파일에서 바로 읽는다 (<video> 를 쓰지 않는다)', async () => {
    const create = vi.spyOn(document, 'createElement')
    const bytes = concat([ftyp, box('mdat', new Uint8Array(64)), box('moov', mvhd0(600, 2520))])
    await expect(readVideoDuration(new File([bytes], 'clip.mov', { type: 'video/quicktime' }))).resolves.toBe(4200)
    expect(create).not.toHaveBeenCalled()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('그 밖(webm)은 <video> 메타데이터의 길이(초)를 ms 로, 만든 주소는 놓아 준다', async () => {
    const read = viaElement(webm(), 'loadedmetadata', 4.2)
    const video = await read.fire()
    await expect(read.pending).resolves.toBe(4200)
    expect(video.preload).toBe('metadata')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip')
  })

  it('mp4 인데 상자를 못 읽으면 <video> 로 다시 읽는다', async () => {
    const read = viaElement(new File(['not-mp4'], 'clip.mp4', { type: 'video/mp4' }), 'loadedmetadata', 3)
    await read.fire()
    await expect(read.pending).resolves.toBe(3000)
  })

  it('길이를 알 수 없으면(Infinity) 실패한다', async () => {
    const read = viaElement(webm(), 'loadedmetadata', Infinity)
    await read.fire()
    await expect(read.pending).rejects.toThrow('영상 길이를 읽지 못했어요')
  })

  it('영상이 아니면(error) 실패하고 주소를 놓아 준다', async () => {
    const read = viaElement(webm(), 'error')
    await read.fire()
    await expect(read.pending).rejects.toThrow('영상 길이를 읽지 못했어요')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip')
  })

  it('5초 안에 아무 소식이 없으면(CSP 로 막혔거나 못 푸는 코덱) 실패하고 주소를 놓아 준다', async () => {
    vi.useFakeTimers()
    const read = viaElement(webm())
    const settled = read.pending.catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(5000)
    expect(await settled).toEqual(new Error('영상 길이를 읽지 못했어요'))
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip')
  })
})
