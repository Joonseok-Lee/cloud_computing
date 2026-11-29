import { useState } from 'react'
import { embedded, hasLink } from '../hal/client'
import type { Resource } from '../hal/client'
import { SettingsRow } from '../design-system'
import { useSession } from '../session'
import { Status } from './Status'
import { useResource } from './useResource'

export function Notifications() {
  const { client, admin, errorText } = useSession()
  const { state, setState, reload } = useResource(admin, () => client.follow(admin, 'notifications'))
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function toggle(list: Resource, item: Resource) {
    // 켜져 있으면 disable, 꺼져 있으면 enable 링크가 붙어 온다
    const rel = hasLink(item, 'disable') ? 'disable' : 'enable'
    setBusy(String(item.type))
    setError('')
    try {
      const next = await client.follow(item, rel)
      const items = embedded(list, 'notifications').map((n) => (n.type === next.type ? next : n))
      setState({ status: 'ok', data: { ...list, _embedded: { notifications: items } } })
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const list = state.status === 'ok' ? state.data : null

  return (
    <>
      <header className="admin-header">
        <span className="mono admin-muted">/admin/notifications</span>
        <h1 className="display admin-reset">보낼 알림 고르기</h1>
      </header>
      <p className="body admin-muted admin-reset admin-measure">
        끈 알림은 누구에게도 쌓이지 않아요. 켜 둔 알림도 받는 사람이 설정에서 끄면 그 사람에게는 쌓이지 않아요.
      </p>

      <Status state={state} onRetry={reload} />

      {list ? (
        <div className="ig-group admin-measure">
          {embedded(list, 'notifications').map((item) => (
            <SettingsRow
              key={String(item.type)}
              label={String(item.title)}
              control="switch"
              checked={item.enabled === true}
              disabled={busy !== null || !(hasLink(item, 'enable') || hasLink(item, 'disable'))}
              onChange={() => void toggle(list, item)}
            />
          ))}
        </div>
      ) : null}

      {error ? (
        <p className="admin-error body admin-reset" role="alert">
          {error}
        </p>
      ) : null}
    </>
  )
}
