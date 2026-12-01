import { readVideoDuration } from './duration'

/** 서버가 받는 영상 (record 의 contentType) */
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm']
export const MAX_CLIP_MS = 5000
/** upload 한도 — 넘으면 서버가 413 */
export const MAX_CLIP_BYTES = 30 * 1024 * 1024

export interface ClipMeta {
  durationMs: number
  /** 찍은 시각을 알 수 없어 파일의 마지막 수정 시각을 쓴다 (서버는 '첨부 시각' 으로 보여 준다) */
  recordedAt: string
  contentType: string
}

export type ClipCheck = { ok: true; meta: ClipMeta } | { ok: false; reason: string }

export function secondsLabel(ms: number): string {
  return `${(ms / 1000).toFixed(1)}초`
}

/** 고른 파일이 붙일 수 있는 영상인지 — 종류·크기·길이(5초). */
export async function checkClip(file: File): Promise<ClipCheck> {
  if (!VIDEO_TYPES.includes(file.type)) return { ok: false, reason: 'mp4 · mov · webm 영상만 붙일 수 있어요' }
  if (file.size > MAX_CLIP_BYTES) return { ok: false, reason: '영상은 30MB 까지 붙일 수 있어요' }
  let seconds: number
  try {
    seconds = await readVideoDuration(file)
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : '영상 길이를 읽지 못했어요' }
  }
  // 읽은 길이가 숫자가 아니면(NaN·Infinity) 5초 검사를 할 수 없다 — 통과시키지 않는다
  if (!Number.isFinite(seconds) || seconds <= 0) return { ok: false, reason: '영상 길이를 읽지 못했어요' }
  const durationMs = Math.round(seconds * 1000)
  if (durationMs > MAX_CLIP_MS) {
    return { ok: false, reason: `5초가 넘는 영상은 붙일 수 없어요 (${secondsLabel(durationMs)})` }
  }
  return {
    ok: true,
    meta: {
      durationMs,
      recordedAt: new Date(file.lastModified || Date.now()).toISOString(),
      contentType: file.type,
    },
  }
}
