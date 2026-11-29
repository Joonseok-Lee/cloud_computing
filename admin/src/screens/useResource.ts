import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Resource } from '../hal/client'
import { useSession } from '../session'

export type Load<T> =
  | { status: 'loading' }
  | { status: 'ok'; data: T }
  | { status: 'error'; message: string }

/**
 * 링크를 따라가 자원을 불러온다. `key` (보통 출발점 자원) 가 바뀌거나 reload 하면 다시 부른다.
 */
export function useResource<T = Resource>(key: unknown, load: () => Promise<T>) {
  const { errorText } = useSession()
  const latest = useRef({ load, errorText })
  useLayoutEffect(() => {
    latest.current = { load, errorText }
  })
  const [state, setState] = useState<Load<T>>({ status: 'loading' })
  const [round, setRound] = useState(0)

  useEffect(() => {
    let alive = true
    latest.current.load().then(
      (data) => alive && setState({ status: 'ok', data }),
      (error: unknown) => alive && setState({ status: 'error', message: latest.current.errorText(error) }),
    )
    return () => {
      alive = false
    }
  }, [key, round])

  return { state, setState, reload: () => setRound((n) => n + 1) }
}
