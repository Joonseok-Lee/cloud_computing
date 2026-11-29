import type { Load } from './useResource'

/** 불러오는 중·실패를 한 줄로. 성공이면 아무것도 그리지 않는다. */
export function Status({ state }: { state: Load<unknown> }) {
  if (state.status === 'loading') {
    return (
      <p className="caption admin-muted admin-reset" role="status">
        불러오는 중
      </p>
    )
  }
  if (state.status === 'error' && state.message) {
    return (
      <p className="admin-error body admin-reset" role="alert">
        {state.message}
      </p>
    )
  }
  return null
}
