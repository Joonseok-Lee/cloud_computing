import { useCallback, useEffect, useMemo, useState } from 'react'
import { HalError, hasLink } from './hal/client'
import type { HalClient, Resource } from './hal/client'
import { TokenEntry } from './screens/TokenEntry'
import { Shell } from './screens/Shell'
import { SessionContext } from './session'
import type { Session, View } from './session'

type State =
  | { phase: 'loading' }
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
    enter(client).then(finishEntering, (error: unknown) => signOut(messageOf(error)))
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
