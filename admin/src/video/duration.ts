/** 브라우저로 영상 길이(초)를 읽는다. 서버는 영상을 디코드하지 않아서 5초 검사는 여기서 읽은 길이로 한다. */
export function readVideoDuration(file: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    // 끝낼 때 video 를 비운다. 길이는 비우기 전에 읽어 두어야 한다 (비우면 NaN)
    const done = (fn: () => void) => {
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
      fn()
    }
    const finish = () => {
      const seconds = video.duration
      clearTimeout(timer)
      done(() => resolve(seconds))
    }
    const timer = setTimeout(() => done(() => reject(new Error('영상 길이를 읽지 못했어요'))), 10_000)
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration)) {
        finish()
        return
      }
      // 브라우저로 녹화한 webm 은 길이가 Infinity 로 나온다 — 끝으로 넘겨 실제 길이를 받는다
      video.ondurationchange = () => {
        if (Number.isFinite(video.duration)) finish()
      }
      video.currentTime = Number.MAX_SAFE_INTEGER
    }
    video.onerror = () => {
      clearTimeout(timer)
      done(() => reject(new Error('이 영상은 브라우저에서 열 수 없어요')))
    }
    video.src = url
  })
}
