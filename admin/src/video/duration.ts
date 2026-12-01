// 고른 영상 파일의 길이 — 보내기 전에 5초를 넘는지 본다.
// 서버의 recordVideoSchema(server/src/diaries/diary-rules.ts)와 같은 한도·형식이다.

/** 영상은 5초까지 */
export const VIDEO_MAX_MS = 5000
/** 서버가 받는 영상 형식 (mp4 · mov · webm) */
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm']

/** 브라우저가 메타데이터만 읽어 길이(ms)를 알려 준다. 재생하지 않는다. */
export function readVideoDuration(file: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    const finish = (ms: number | null) => {
      video.onloadedmetadata = null
      video.onerror = null
      URL.revokeObjectURL(url)
      if (ms !== null && Number.isFinite(ms) && ms > 0) resolve(ms)
      else reject(new Error('영상 길이를 읽지 못했어요'))
    }
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => finish(Math.round(video.duration * 1000))
    video.onerror = () => finish(null)
    video.src = url
  })
}
