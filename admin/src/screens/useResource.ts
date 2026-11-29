import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Resource } from '../hal/client'
import { useSession } from '../session'

export type Load<T> =
  | { status: 'loading' }
  | { status: 'ok'; data: T }
  | { status: 'error'; message: string }

interface Loaded<T> {
  key: unknown
  round: number
  value: Load<T>
}

/**
 * 링크를 따라가 자원을 불러온다. `key` (보통 출발점 자원) 가 바뀌거나 reload 하면 다시 부른다.
 * 결과는 그 key·회차에 묶여 있어서, 다른 쪽을 부르는 동안에는 이전 결과 대신 loading 이 된다.
 */
export function useResource<T = Resource>(key: unknown, load: () => Promise<T>) {
  const { errorText } = useSession()
  const latest = useRef({ load, errorText })
  useLayoutEffect(() => {
    latest.current = { load, errorText }
  })
  const [round, setRound] = useState(0)
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null)

  useEffect(() => {
    let alive = true
    latest.current.load().then(
      (data) => alive && setLoaded({ key, round, value: { status: 'ok', data } }),
      (error: unknown) =>
        alive && setLoaded({ key, round, value: { status: 'error', message: latest.current.errorText(error) } }),
    )
    return () => {
      alive = false
    }
  }, [key, round])

  const state: Load<T> =
    loaded && loaded.key === key && loaded.round === round ? loaded.value : { status: 'loading' }

  /** 받은 결과를 화면에서 바꿀 때 (알림 켜고 끄기처럼 응답으로 갈아 끼우기) */
  const setState = useCallback((value: Load<T>) => setLoaded({ key, round, value }), [key, round])

  return { state, setState, reload: () => setRound((n) => n + 1) }
}
