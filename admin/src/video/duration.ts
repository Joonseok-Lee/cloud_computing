// 고른 영상 파일의 길이 — 보내기 전에 5초를 넘는지 본다.
// 서버의 recordVideoSchema · VIDEO_MAX_BYTES(server/src/diaries/diary-rules.ts)와 같은 한도·형식이다.

/** 영상은 5초까지 */
export const VIDEO_MAX_MS = 5000
/** 영상 파일은 30MB 까지 (서버 기본값) */
export const VIDEO_MAX_BYTES = 30 * 1024 * 1024
/** 서버가 받는 영상 형식 (mp4 · mov · webm) */
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm']

/** 파일에서 바로 길이를 읽는 형식 (ISO BMFF 상자) */
const BOX_TYPES = ['video/mp4', 'video/quicktime']
/** <video> 가 이만큼 답이 없으면(CSP 로 blob: 이 막혔거나 코덱을 못 풀면) 포기한다 */
const ELEMENT_TIMEOUT_MS = 5000

const UNREADABLE = '영상 길이를 읽지 못했어요'

/**
 * 고른 파일의 길이(ms).
 * mp4 · mov 는 파일의 moov → mvhd 상자에서 바로 읽는다 (브라우저가 못 푸는 코덱이어도, blob: 재생이 막혀 있어도 된다).
 * 그 밖(webm)이나 상자를 못 읽으면 <video> 로 메타데이터만 읽는다.
 */
export async function readVideoDuration(file: Blob): Promise<number> {
  if (BOX_TYPES.includes(file.type)) {
    try {
      const ms = mp4DurationMs(await file.arrayBuffer())
      if (ms !== null) return ms
    } catch {
      // 못 읽으면 <video> 로
    }
  }
  return viaElement(file)
}

/** mp4 · mov(ISO BMFF): 맨 위 상자에서 moov 를 찾고(파일 끝에 있어도 된다) 그 안 mvhd 의 duration / timescale. 못 읽으면 null */
export function mp4DurationMs(buffer: ArrayBuffer): number | null {
  const view = new DataView(buffer)
  const moov = findBox(view, 0, view.byteLength, 'moov')
  const mvhd = moov && findBox(view, moov.start, moov.end, 'mvhd')
  if (!mvhd) return null
  const at = mvhd.start
  if (at + 4 > mvhd.end) return null
  let timescale: number
  let duration: number
  if (view.getUint8(at) === 1) {
    // 버전 1: 생성·수정 시각 64비트, timescale 32비트, duration 64비트
    if (at + 32 > mvhd.end) return null
    timescale = view.getUint32(at + 20)
    const high = view.getUint32(at + 24)
    const low = view.getUint32(at + 28)
    if (high === 0xffffffff && low === 0xffffffff) return null // 길이 모름
    duration = high * 2 ** 32 + low
  } else {
    // 버전 0: 생성·수정 시각 32비트, timescale 32비트, duration 32비트
    if (at + 20 > mvhd.end) return null
    timescale = view.getUint32(at + 12)
    duration = view.getUint32(at + 16)
    if (duration === 0xffffffff) return null // 길이 모름
  }
  if (!timescale || !duration) return null
  return Math.round((duration / timescale) * 1000)
}

/** [start, end) 안의 상자 중 type 인 것의 본문 범위. 크기가 1 이면 64비트 크기, 0 이면 끝까지 */
function findBox(view: DataView, start: number, end: number, type: string): { start: number; end: number } | null {
  let at = start
  while (at + 8 <= end) {
    let size = view.getUint32(at)
    let header = 8
    if (size === 1) {
      if (at + 16 > end) return null
      size = view.getUint32(at + 8) * 2 ** 32 + view.getUint32(at + 12)
      header = 16
    } else if (size === 0) {
      size = end - at
    }
    if (size < header || at + size > end) return null
    const name = String.fromCharCode(
      view.getUint8(at + 4),
      view.getUint8(at + 5),
      view.getUint8(at + 6),
      view.getUint8(at + 7),
    )
    if (name === type) return { start: at + header, end: at + size }
    at += size
  }
  return null
}

/** 브라우저가 메타데이터만 읽어 길이(ms)를 알려 준다. 재생하지 않는다. */
function viaElement(file: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    const finish = (ms: number | null) => {
      clearTimeout(timer)
      video.onloadedmetadata = null
      video.onerror = null
      URL.revokeObjectURL(url)
      if (ms !== null && Number.isFinite(ms) && ms > 0) resolve(ms)
      else reject(new Error(UNREADABLE))
    }
    const timer = setTimeout(() => finish(null), ELEMENT_TIMEOUT_MS)
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => finish(Math.round(video.duration * 1000))
    video.onerror = () => finish(null)
    video.src = url
  })
}
