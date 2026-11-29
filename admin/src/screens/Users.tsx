import { useState } from 'react'
import { embedded, hasLink } from '../hal/client'
import type { Resource } from '../hal/client'
import { Avatar, Badge, Button, Icon } from '../design-system'
import { formatJoined } from '../format/date'
import { useSession } from '../session'
import { NavLink } from './Shell'
import { Status } from './Status'
import { useResource } from './useResource'

export function Users() {
  const { client, admin, navigate } = useSession()
  // 지금 보고 있는 쪽. 처음엔 admin → users, 넘길 때는 prev·next 링크
  const [page, setPage] = useState<{ from: Resource; rel: string }>({ from: admin, rel: 'users' })
  const { state, reload } = useResource(page, () => client.follow(page.from, page.rel))

  const list = state.status === 'ok' ? state.data : null
  const users = list ? embedded(list, 'users') : []

  return (
    <>
      <header className="admin-header admin-header--split">
        <div className="admin-header__title">
          <span className="mono admin-muted">/admin/users</span>
          <h1 className="display admin-reset">사용자</h1>
        </div>
        <NavLink view={{ name: 'send' }} hash="#send" className="admin-action label">
          <span>일기 바로 보내기</span>
        </NavLink>
      </header>

      <Status state={state} onRetry={reload} />

      {list ? (
        <>
          <div className="ig-table-wrap">
            <table className="ig-table">
              <thead>
                <tr>
                  <th scope="col" className="caption">
                    사용자
                  </th>
                  <th scope="col" className="caption">
                    이메일
                  </th>
                  <th scope="col" className="caption">
                    가입
                  </th>
                  <th scope="col" className="caption">
                    역할
                  </th>
                  <th scope="col" className="caption">
                    <span className="ig-sr">작업</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user._links.self?.href}>
                    <td>
                      <button
                        type="button"
                        className="admin-user-link ig-table__user label"
                        onClick={() => navigate({ name: 'user', user })}
                      >
                        <Avatar name={String(user.name)} size="sm" decorative />
                        {String(user.name)}
                      </button>
                    </td>
                    <td className="ig-table__muted">
                      {/* 카카오가 검증된 이메일을 줄 때만 있다 */}
                      {user.email ? (
                        <span className="mono">{String(user.email)}</span>
                      ) : (
                        <span className="caption">이메일 없음</span>
                      )}
                    </td>
                    <td className="ig-table__muted body">{formatJoined(String(user.createdAt))}</td>
                    <td>
                      {user.role === 'admin' ? <Badge tone="clay">관리자</Badge> : <Badge>사용자</Badge>}
                    </td>
                    <td className="ig-table__action">
                      {hasLink(user, 'send-diary') ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          title={user._links['send-diary']?.title}
                          onClick={() => navigate({ name: 'send', user })}
                        >
                          일기 보내기
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-pager">
            <span className="caption admin-muted">
              {String(list.total)}명 · {String(list.page)}/{String(list.pages)}쪽 · 이름을 누르면 사용자
              상세가 열려요
            </span>
            <div className="admin-pager__buttons">
              <button
                type="button"
                className="ig-iconbtn"
                aria-label="이전 쪽"
                disabled={!hasLink(list, 'prev')}
                onClick={() => setPage({ from: list, rel: 'prev' })}
              >
                <Icon name="chevron-left" size={20} />
              </button>
              <button
                type="button"
                className="ig-iconbtn"
                aria-label="다음 쪽"
                disabled={!hasLink(list, 'next')}
                onClick={() => setPage({ from: list, rel: 'next' })}
              >
                <Icon name="chevron-right" size={20} />
              </button>
            </div>
          </div>
        </>
      ) : null}
    </>
  )
}
