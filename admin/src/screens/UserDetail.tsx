import { useState } from 'react'
import { embeddedOne, hasLink } from '../hal/client'
import type { Resource } from '../hal/client'
import { Avatar, Badge, Button, DiaryPage, EmptyState, ExchangeRow } from '../design-system'
import { formatDay, formatJoined, formatTime } from '../format/date'
import { useSession } from '../session'
import { ATTACH_STEP_TEXT, attachClip } from '../video/attach'
import type { AttachStep } from '../video/attach'
import { ClipPicker } from '../video/ClipPicker'
import { useClip } from '../video/useClip'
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

      {detail ? <DetailBody detail={detail} adminName={String(me.name)} onChanged={reload} /> : null}
    </>
  )
}

function DetailBody({
  detail,
  adminName,
  onChanged,
}: {
  detail: Detail
  adminName: string
  /** 영상을 붙인 뒤 다시 불러오기 */
  onChanged: () => void
}) {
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
        {/* 그 날이 오늘이고 관리자 영상이 없으면 서버가 record 를 준다 — 일기를 이미 보냈어도 */}
        {today && hasLink(today, 'record') ? <AttachClip today={today} onDone={onChanged} /> : null}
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

/** 이미 보낸 날에 관리자 영상만 붙이기: 그 날 → record → upload. */
function AttachClip({ today, onDone }: { today: Resource; onDone: () => void }) {
  const { client, errorText } = useSession()
  const { clip, pick, clear } = useClip()
  const [step, setStep] = useState<AttachStep | null>(null)
  const [error, setError] = useState('')
  // record 까지 된 뒤 실패하면 그 영상 자리에 이어 올린다
  const [video, setVideo] = useState<Resource | undefined>()

  async function upload() {
    if (clip?.status !== 'ok' || step) return
    setError('')
    let made = video
    try {
      await attachClip(client, () => client.follow(today, 'self'), clip, setStep, (v) => (made = v), video)
      onDone()
    } catch (e) {
      setVideo(made)
      setError(e instanceof Error && !('status' in e) ? e.message : errorText(e))
      setStep(null)
    }
  }

  return (
    <section className="admin-section">
      <h2 className="title admin-reset">영상 붙이기</h2>
      <span className="caption admin-muted">오늘 보낸 일기에 5초 영상을 붙여요. 받는 사람의 영상 칸에 바로 보여요.</span>
      <ClipPicker
        label="5초 영상"
        clip={clip}
        onPick={(file) => {
          setVideo(undefined)
          setError('')
          void pick(file)
        }}
        onRemove={clear}
        disabled={step !== null}
      />
      {step ? (
        <p className="body admin-muted admin-reset" role="status">
          {ATTACH_STEP_TEXT[step]}
        </p>
      ) : null}
      {error ? (
        <p className="admin-error body admin-reset" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <Button variant="clay" disabled={clip?.status !== 'ok' || step !== null} onClick={() => void upload()}>
          영상 올리기
        </Button>
      </div>
    </section>
  )
}
