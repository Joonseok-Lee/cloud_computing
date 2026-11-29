import { useCallback, useEffect, useMemo, useState } from 'react'
import { HalError, hasLink } from './hal/client'
import type { HalClient, Resource } from './hal/client'
import { Login } from './screens/Login'
import { Shell } from './screens/Shell'
import { SessionContext } from './session'
import type { Session, View } from './session'

type State =
  | { phase: 'loading' }
  | { phase: 'signed-out'; message?: string }
  | { phase: 'ready'; me: Resource; admin: Resource }

/** 진입점 → me → admin. admin 링크가 없으면 관리자가 아니다. */
async function enter(client: HalClient, signedInRoot?: Resource) {
  const root = signedInRoot ?? (await client.root())
  const me = await client.follow(root, 'me')
  if (!hasLink(me, 'admin')) return null
  const admin = await client.follow(me, 'admin')
  return { me, admin }
}

const NOT_ADMIN = '관리자 계정이 아니에요'

function messageOf(error: unknown): string {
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
    enter(client).then(finishEntering, () => signOut())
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
          signOut('다시 로그인해 주세요')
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

  if (!session) {
    return (
      <Login
        initialError={state.phase === 'signed-out' ? state.message : undefined}
        onSubmit={async (email, password) => {
          try {
            const entered = await enter(client, await client.signIn(email, password))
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
