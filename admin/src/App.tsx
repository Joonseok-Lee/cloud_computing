import { useCallback, useEffect, useMemo, useState } from 'react'
import { HalError, hasLink } from './hal/client'
import type { HalClient, Resource } from './hal/client'
import { Badge, Button } from './design-system'
import { TokenEntry } from './screens/TokenEntry'
import { Shell } from './screens/Shell'
import { SessionContext } from './session'
import type { Session, View } from './session'

type State =
  | { phase: 'loading' }
  /** 저장한 토큰은 있는데 서버에 닿지 않음 — 토큰은 그대로 두고 다시 시도 */
  | { phase: 'unavailable'; message: string }
  | { phase: 'signed-out'; message?: string }
  | { phase: 'ready'; me: Resource; admin: Resource }

/** (ADMIN_TOKEN 을 붙여) 진입점 → me → admin. admin 링크가 없으면 관리자 토큰이 아니다. */
async function enter(client: HalClient, signedInRoot?: Resource) {
  const root = signedInRoot ?? (await client.root())
  const me = await client.follow(root, 'me')
  if (!hasLink(me, 'admin')) return null
  const admin = await client.follow(me, 'admin')
  return { me, admin }
}

const NOT_ADMIN = '관리자 토큰이 아니에요'
const BAD_TOKEN = '토큰이 맞지 않아요'

function messageOf(error: unknown): string {
  if (error instanceof HalError && error.status === 401) return BAD_TOKEN
  if (error instanceof HalError) return error.messages.join('\n')
  return '서버에 닿지 않았어요. 잠시 뒤에 다시 해 보세요.'
}

export default function App({ client }: { client: HalClient }) {
  const [state, setState] = useState<State>(() =>
    client.isSignedIn() ? { phase: 'loading' } : { phase: 'signed-out' },
  )
  const [view, setView] = useState<View>({ name: 'users' })

  const signOut = useCallback(
    (message?: string) => {
      client.signOut()
      setView({ name: 'users' })
      setState({ phase: 'signed-out', message })
    },
    [client],
  )

  const finishEntering = useCallback(
    (entered: Awaited<ReturnType<typeof enter>>) => {
      if (!entered) signOut(NOT_ADMIN)
      else setState({ phase: 'ready', ...entered })
    },
    [signOut],
  )

  useEffect(() => {
    if (state.phase !== 'loading') return
    enter(client).then(finishEntering, (error: unknown) => {
      // 401 이면 클라이언트가 이미 토큰을 지웠다. 그 밖의 오류(재배포 중, 네트워크)는 토큰을 지우지 않는다
      if (error instanceof HalError && error.status === 401) signOut(BAD_TOKEN)
      else setState({ phase: 'unavailable', message: messageOf(error) })
    })
  }, [client, state.phase, finishEntering, signOut])

  const session = useMemo<Session | null>(() => {
    if (state.phase !== 'ready') return null
    return {
      client,
      me: state.me,
      admin: state.admin,
      view,
      navigate: setView,
      signOut: () => signOut(),
      errorText(error) {
        if (error instanceof HalError && error.status === 401) {
          signOut(BAD_TOKEN)
          return ''
        }
        return messageOf(error)
      },
    }
  }, [client, state, view, signOut])

  if (state.phase === 'loading') {
    return (
      <p className="admin-loading caption" role="status">
        불러오는 중
      </p>
    )
  }

  if (state.phase === 'unavailable') {
    return (
      <main className="admin-login">
        <div className="admin-login__card">
          <div className="admin-brand">
            <span className="diary-title">일기 교환</span>
            <Badge tone="clay">관리자</Badge>
          </div>
          <p className="admin-error body admin-reset" role="alert">
            {state.message}
          </p>
          <Button block onClick={() => setState({ phase: 'loading' })}>
            다시 시도
          </Button>
          <Button variant="quiet" size="sm" onClick={() => signOut()}>
            토큰 지우기
          </Button>
        </div>
      </main>
    )
  }

  if (!session) {
    return (
      <TokenEntry
        initialError={state.phase === 'signed-out' ? state.message : undefined}
        onSubmit={async (token) => {
          try {
            const entered = await enter(client, await client.enterWithToken(token))
            if (!entered) {
              client.signOut()
              return NOT_ADMIN
            }
            setState({ phase: 'ready', ...entered })
            return null
          } catch (error) {
            client.signOut()
            return messageOf(error)
          }
        }}
      />
    )
  }

  return (
    <SessionContext.Provider value={session}>
      <Shell />
    </SessionContext.Provider>
  )
}
