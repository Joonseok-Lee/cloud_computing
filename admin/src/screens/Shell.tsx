import type { MouseEvent, ReactNode } from 'react'
import { Badge, Button } from '../design-system'
import { useSession } from '../session'
import type { View } from '../session'
import { Notifications } from './Notifications'
import { Send } from './Send'
import { UserDetail } from './UserDetail'
import { Users } from './Users'

const MENU: { key: View['name']; label: string; view: View; hash: string }[] = [
  { key: 'users', label: '사용자', view: { name: 'users' }, hash: '#users' },
  { key: 'send', label: '일기 바로 보내기', view: { name: 'send' }, hash: '#send' },
  { key: 'notifications', label: '보낼 알림 고르기', view: { name: 'notifications' }, hash: '#notifications' },
]

/** 화면 안의 이동 링크. 주소창 해시만 쓰고 실제 이동은 상태로 한다 (API 주소와는 상관없다). */
export function NavLink({
  view,
  hash,
  className,
  current,
  children,
}: {
  view: View
  hash: string
  className?: string
  current?: boolean
  children: ReactNode
}) {
  const { navigate } = useSession()
  return (
    <a
      href={hash}
      className={className}
      aria-current={current ? 'page' : undefined}
      onClick={(event: MouseEvent) => {
        event.preventDefault()
        navigate(view)
      }}
    >
      {children}
    </a>
  )
}

function Screen() {
  const { view } = useSession()
  switch (view.name) {
    case 'users':
      return <Users />
    case 'user':
      return <UserDetail key={view.user._links.self?.href} user={view.user} />
    case 'send':
      return <Send key={view.user?._links.self?.href ?? 'pick'} initialUser={view.user} />
    case 'notifications':
      return <Notifications />
  }
}

export function Shell() {
  const { view, me, signOut } = useSession()
  // 사용자 상세는 '사용자' 메뉴 아래에 있다
  const active = view.name === 'user' ? 'users' : view.name

  return (
    <div className="admin-shell">
      <nav aria-label="관리자 메뉴" className="admin-nav">
        <div className="admin-brand">
          <span className="diary-title">일기 교환</span>
          <Badge tone="clay">관리자</Badge>
        </div>
        <div className="admin-nav__items">
          {MENU.map((item) => (
            <NavLink
              key={item.key}
              view={item.view}
              hash={item.hash}
              current={active === item.key}
              className="admin-nav__item label"
            >
              <span>{item.label}</span>
            </NavLink>
          ))}
        </div>
        <div className="admin-nav__me">
          <span className="caption admin-muted">{String(me.name)} · 관리자 토큰으로 들어옴</span>
          <Button variant="quiet" size="sm" onClick={signOut}>
            토큰 지우기
          </Button>
        </div>
      </nav>
      <main className="admin-main">
        <div className="admin-page">
          <Screen />
        </div>
      </main>
    </div>
  )
}
