import { Button } from '../design-system'
import type { Load } from './useResource'

/** 불러오는 중·실패를 한 줄로. 성공이면 아무것도 그리지 않는다. */
export function Status({ state, onRetry }: { state: Load<unknown>; onRetry?: () => void }) {
  if (state.status === 'loading') {
    return (
      <p className="caption admin-muted admin-reset" role="status">
        불러오는 중
      </p>
    )
  }
  if (state.status === 'error' && state.message) {
    return (
      <div className="admin-inline admin-wrap">
        <p className="admin-error body admin-reset" role="alert">
          {state.message}
        </p>
        {onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            다시 시도
          </Button>
        ) : null}
      </div>
    )
  }
  return null
}
