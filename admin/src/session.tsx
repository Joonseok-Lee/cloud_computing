import { createContext, useContext } from 'react'
import type { HalClient, Resource } from './hal/client'

export type View =
  | { name: 'users' }
  | { name: 'user'; user: Resource }
  | { name: 'send'; user?: Resource }
  | { name: 'notifications' }

export interface Session {
  client: HalClient
  /** 로그인한 관리자 (rel me) */
  me: Resource
  /** 관리자 진입점 (me 의 rel admin) — users, notifications 링크가 있다 */
  admin: Resource
  view: View
  navigate(view: View): void
  signOut(): void
  /** 401 이면 로그아웃, 아니면 화면에 보일 문구 */
  errorText(error: unknown): string
}

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('SessionContext 밖에서 썼어요')
  return session
}
