import { useCallback, useEffect, useRef, useState } from 'react'
import { checkClip } from './clip'
import type { ClipMeta } from './clip'

export type Clip =
  | { status: 'checking'; file: File; url: string }
  | { status: 'ok'; file: File; url: string; meta: ClipMeta }
  | { status: 'error'; file: File; url: string; reason: string }

/** 고른 영상 하나 — 검사(종류·크기·5초)와 미리보기 주소를 함께 관리한다. */
export function useClip() {
  const [clip, setClip] = useState<Clip | null>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  // 미리보기 주소는 바꾸거나 화면을 떠날 때 돌려준다
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url)
    },
    [clip],
  )

  const pick = useCallback(async (file: File) => {
    const url = URL.createObjectURL(file)
    setClip({ status: 'checking', file, url })
    const check = await checkClip(file)
    if (!mounted.current) return
    setClip((now) =>
      now?.file !== file
        ? now
        : check.ok
          ? { status: 'ok', file, url, meta: check.meta }
          : { status: 'error', file, url, reason: check.reason },
    )
  }, [])

  const clear = useCallback(() => setClip(null), [])

  return { clip, pick, clear }
}
