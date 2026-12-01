import { embeddedOne, hasLink } from '../hal/client'
import type { Resource } from '../hal/client'
import { Avatar, Badge, Button, DiaryPage, EmptyState, ExchangeRow } from '../design-system'
import { formatDay, formatJoined, formatTime } from '../format/date'
import { useSession } from '../session'
import { NavLink } from './Shell'
import { Status } from './Status'
import { useResource } from './useResource'

interface Detail {
  user: Resource
  /** 관리자와 이 사용자의 교환 (user 의 rel exchange) */
  exchange?: Resource
  /** 그 교환의 오늘 (exchange 의 rel today). 내가 보냈으면 _embedded['my-diary'] */
  today?: Resource
}

export function UserDetail({ user: from }: { user: Resource }) {
  const { client, me, navigate } = useSession()
  const { state, reload } = useResource<Detail>(from, async () => {
    const user = await client.follow(from, 'self')
    if (!hasLink(user, 'exchange')) return { user }
    const exchange = await client.follow(user, 'exchange')
    const today = hasLink(exchange, 'today') ? await client.follow(exchange, 'today') : undefined
    return { user, exchange, today }
  })

  const name = String(from.name)
  const detail = state.status === 'ok' ? state.data : null
  const user = detail?.user ?? from

  return (
    <>
      <nav aria-label="위치" className="admin-crumbs caption">
        <NavLink view={{ name: 'users' }} hash="#users" className="admin-crumbs__link">
          사용자
        </NavLink>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{name}</span>
      </nav>

      <header className="admin-header admin-header--person">
        <Avatar name={name} size="lg" decorative />
        <div className="admin-header__title admin-grow">
          <div className="admin-inline">
            <h1 className="display admin-reset">{name}</h1>
            {user.role === 'admin' ? <Badge tone="clay">관리자</Badge> : <Badge>사용자</Badge>}
          </div>
          <span className="mono admin-muted">
            {user.email ? `${String(user.email)} · ` : ''}
            {formatJoined(String(user.createdAt))}
          </span>
        </div>
        {detail && hasLink(detail.user, 'send-diary') ? (
          <Button
            variant="clay"
            title={detail.user._links['send-diary']?.title}
            onClick={() => navigate({ name: 'send', user: detail.user })}
          >
            {name} 님에게 바로 보내기
          </Button>
        ) : null}
      </header>

      <Status state={state} onRetry={reload} />

      {detail ? <DetailBody detail={detail} adminName={String(me.name)} /> : null}
    </>
  )
}

function DetailBody({ detail, adminName }: { detail: Detail; adminName: string }) {
  const { navigate } = useSession()
  const { user, exchange, today } = detail
  const mine = today ? embeddedOne(today, 'my-diary') : undefined
  // 상대(이 사용자)가 그 날 보냈을 때만 들어 있다
  const reply = today ? embeddedOne(today, 'partner-diary') : undefined
  const canSend = hasLink(user, 'send-diary')

  if (!exchange) {
    return (
      <div className="admin-columns">
        <section className="admin-section admin-col-wide">
          <h2 className="title admin-reset">교환 상대</h2>
          <div className="ig-group">
            <EmptyState
              compact
              title="아직 교환 상대가 없어요"
              description={canSend ? '일기를 바로 보내면 수락 없이 교환이 시작돼요.' : undefined}
              actionLabel={canSend ? '일기 바로 보내기' : undefined}
              actionVariant="clay"
              onAction={() => navigate({ name: 'send', user })}
            />
          </div>
        </section>
        <section className="admin-section admin-col-narrow">
          <h2 className="title admin-reset">최근 일기</h2>
          <div className="ig-group">
            <EmptyState compact title="아직 주고받은 일기가 없어요" />
          </div>
        </section>
      </div>
    )
  }

  const partner = exchange.partner as { name: string }
  const lastDiaryAt = exchange.lastDiaryAt as string | null
  return (
    <div className="admin-columns">
      <section className="admin-section admin-col-wide">
        <div className="admin-section__head">
          <h2 className="title admin-reset">교환 상대</h2>
          <span className="caption admin-muted">{adminName} 님과의 교환</span>
        </div>
        <div className="ig-group">
          <ExchangeRow
            name={partner.name}
            preview={mine ? `나: ${String(mine.body)}` : String(exchange._links.self?.title ?? '')}
            time={lastDiaryAt ? formatTime(lastDiaryAt) : ''}
            status={exchange.status === 'completed' ? 'done' : undefined}
          />
        </div>
      </section>
      <div className="admin-col-narrow admin-stack">
        {reply && today ? (
          <DiarySection
            title={`${formatDay(String(today.date))} ${partner.name} 님이 보낸 일기`}
            diary={reply}
            author={partner.name}
            hasVideo={hasLink(today, 'partner-video')}
          />
        ) : null}
        {mine && today ? (
          <DiarySection
            title={`${formatDay(String(today.date))} ${adminName} 님이 보낸 일기`}
            diary={mine}
            author={adminName}
            hasVideo={hasLink(today, 'my-video')}
          />
        ) : null}
        {!mine && !reply ? (
          <section className="admin-section">
            <h2 className="title admin-reset">최근 일기</h2>
            <div className="ig-group">
              <EmptyState compact title="아직 오늘의 일기가 없어요" />
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}

function DiarySection({
  title,
  diary,
  author,
  hasVideo,
}: {
  title: string
  diary: Resource
  author: string
  /** 그 날 이 사람의 영상이 있으면 (day 의 my-video · partner-video) */
  hasVideo: boolean
}) {
  return (
    <section className="admin-section admin-section--start">
      <h2 className="title admin-reset">{title}</h2>
      <DiaryPage
        date={formatDay(String(diary.date))}
        author={author}
        body={String(diary.body)}
        footer={`${formatTime(String(diary.createdAt))}에 보냄 · ${hasVideo ? '영상 있음' : '영상 없음'}`}
      />
    </section>
  )
}
