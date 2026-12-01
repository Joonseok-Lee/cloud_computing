import { useEffect, useId, useRef, useState } from 'react'
import { embedded, hasLink } from '../hal/client'
import type { HalClient, Resource } from '../hal/client'
import { Button, DiaryPage, EmptyState } from '../design-system'
import { formatDay, todayInSeoul } from '../format/date'
import { useSession } from '../session'
import { readVideoDuration, VIDEO_MAX_MS, VIDEO_TYPES } from '../video/duration'
import { NavLink } from './Shell'
import { Status } from './Status'
import { useResource } from './useResource'

/**
 * 오늘 일기나 영상을 보낼 수 있는 사용자 (send-diary 나 send-video 링크가 있는 사람).
 * 쪽은 next 링크로 끝까지 따라간다.
 */
async function recipients(client: HalClient, admin: Resource): Promise<Resource[]> {
  const found: Resource[] = []
  let page: Resource | null = await client.follow(admin, 'users')
  while (page) {
    found.push(...embedded(page, 'users').filter((u) => hasLink(u, 'send-diary') || hasLink(u, 'send-video')))
    page = hasLink(page, 'next') ? await client.follow(page, 'next') : null
  }
  return found
}

/** 고른 영상: 길이를 읽는 중 · 보낼 수 있음 · 막힘(이유) */
type Clip =
  | { status: 'reading'; file: File }
  | { status: 'ok'; file: File; durationMs: number }
  | { status: 'error'; file: File; message: string }

/** 5.04초가 5.0초로 보이지 않게 올려서 한 자리 */
const seconds = (ms: number) => `${(Math.ceil(ms / 100) / 10).toFixed(1)}초`

export function Send({ initialUser }: { initialUser?: Resource }) {
  const { client, admin, me, navigate, errorText } = useSession()
  const selectId = useId()
  const videoId = useId()
  const { state, reload } = useResource(initialUser ?? admin, async () => {
    const list = await recipients(client, admin)
    // 상세·목록에서 넘어온 사람이 지금도 보낼 수 있으면(새 목록에 있으면) 맨 앞에.
    // 넘어온 자원은 오래됐을 수 있으니 새 목록의 것을 쓴다
    const href = initialUser?._links.self?.href
    const fresh = list.find((u) => u._links.self?.href === href)
    return fresh ? [fresh, ...list.filter((u) => u !== fresh)] : list
  })

  const users = state.status === 'ok' ? state.data : []
  const [picked, setPicked] = useState<string | null>(null)
  const recipient = users.find((u) => u._links.self?.href === picked) ?? users[0]
  const [body, setBody] = useState('')
  const [clip, setClip] = useState<Clip | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  // 파일을 빨리 바꿔 고르면 마지막에 고른 것의 길이만 쓴다
  const picking = useRef(0)
  // 보내다가 중간에 실패하면, 다시 누를 때 이미 끝난 단계(일기 · 영상 자리)는 건너뛴다
  const progress = useRef<{ href?: string; diary?: boolean; video?: Resource }>({})
  // 토큰 지우기 등으로 화면이 내려간 뒤 늦게 온 응답이 화면을 옮기지 않게
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const canDiary = !!recipient && hasLink(recipient, 'send-diary')
  const canVideo = !!recipient && hasLink(recipient, 'send-video')
  const withDiary = canDiary && body.trim() !== ''
  const video = canVideo && clip?.status === 'ok' ? clip : null
  // 고른 영상을 읽는 중이거나 막혔으면, 영상을 빼고 보내지 않게 아예 막는다
  const clipBlocked = canVideo && !!clip && clip.status !== 'ok'
  const sendable = (withDiary || !!video) && !clipBlocked

  async function pick(file: File | null) {
    const turn = ++picking.current
    if (!file) {
      setClip(null)
      return
    }
    if (!VIDEO_TYPES.includes(file.type)) {
      setClip({ status: 'error', file, message: 'mp4 · mov · webm 영상만 보낼 수 있어요.' })
      return
    }
    setClip({ status: 'reading', file })
    let next: Clip
    try {
      const durationMs = await readVideoDuration(file)
      next =
        durationMs > VIDEO_MAX_MS
          ? { status: 'error', file, message: `영상은 5초까지예요. 고른 영상은 ${seconds(durationMs)}예요.` }
          : { status: 'ok', file, durationMs }
    } catch {
      next = { status: 'error', file, message: '영상 길이를 읽지 못했어요. 다른 파일을 골라 주세요.' }
    }
    if (mounted.current && turn === picking.current) setClip(next)
  }

  async function send() {
    if (!recipient || sending || !sendable) return
    setSending(true)
    setError('')
    const href = recipient._links.self?.href
    if (progress.current.href !== href) progress.current = { href }
    const done = progress.current
    try {
      if (withDiary && !done.diary) {
        await client.follow(recipient, 'send-diary', { body: { body } })
        done.diary = true
      }
      if (video) {
        // 영상 자리(send-video)를 만들고, 받은 upload 링크로 바이트를 올린다
        done.video ??= await client.follow(recipient, 'send-video', {
          body: { durationMs: video.durationMs, recordedAt: new Date().toISOString(), contentType: video.file.type },
        })
        await client.follow(done.video, 'upload', { file: video.file })
      }
      if (mounted.current) navigate({ name: 'user', user: recipient })
    } catch (e) {
      if (!mounted.current) return
      const message = errorText(e)
      setError(done.diary && video && message ? `일기는 보냈어요. 영상은 보내지 못했어요: ${message}` : message)
      setSending(false)
    }
  }

  const name = recipient ? String(recipient.name) : ''
  const clipHint =
    clip?.status === 'reading'
      ? '영상 길이를 읽고 있어요'
      : clip?.status === 'ok'
        ? `${seconds(clip.durationMs)} · 받는 사람의 오늘 칸에 붙어요`
        : canDiary
          ? '5초까지예요. 고르지 않으면 일기만 보내요.'
          : '5초까지예요.'

  return (
    <>
      <header className="admin-header">
        <span className="mono admin-muted">/admin/send</span>
        <h1 className="display admin-reset">일기 바로 보내기</h1>
      </header>

      <div role="note" className="admin-note">
        <p className="body admin-reset">
          받는 사람에게 수락을 묻지 않아요. 공유 링크 없이 받는 사람의 교환 목록과 달력에 바로 들어가요.
        </p>
      </div>

      <Status state={state} onRetry={reload} />

      {state.status === 'ok' && users.length === 0 ? (
        <div className="ig-group">
          <EmptyState
            compact
            title="오늘 일기를 보낼 수 있는 사람이 없어요"
            description="한 사람에게 하루에 일기 한 장, 영상 하나씩 보낼 수 있어요."
          />
        </div>
      ) : null}

      {recipient ? (
        <form
          className="admin-send"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          <div className="admin-columns admin-columns--loose">
            <div className="admin-col-wide admin-form">
              <div className="ig-field">
                <label className="ig-field__label label" htmlFor={selectId}>
                  받는 사람
                </label>
                <select
                  id={selectId}
                  className="ig-field__input body admin-select"
                  value={recipient._links.self?.href}
                  aria-describedby={`${selectId}-hint`}
                  onChange={(e) => {
                    setPicked(e.target.value)
                    // 고른 영상은 받는 사람마다 다시 고른다
                    picking.current++
                    setClip(null)
                  }}
                >
                  {users.map((u) => (
                    <option key={u._links.self?.href} value={u._links.self?.href}>
                      {u.email ? `${String(u.name)} · ${String(u.email)}` : String(u.name)}
                    </option>
                  ))}
                </select>
                <p id={`${selectId}-hint`} className="ig-field__hint caption">
                  오늘 일기나 영상을 아직 받지 않은 사람만 보여요
                </p>
              </div>
              {canVideo ? (
                <div className={clip?.status === 'error' ? 'ig-field ig-field--error' : 'ig-field'}>
                  <label className="ig-field__label label" htmlFor={videoId}>
                    5초 영상 (선택)
                  </label>
                  <input
                    key={recipient._links.self?.href}
                    id={videoId}
                    type="file"
                    accept={VIDEO_TYPES.join(',')}
                    className="ig-field__input body"
                    aria-describedby={`${videoId}-hint`}
                    aria-invalid={clip?.status === 'error'}
                    onChange={(e) => void pick(e.currentTarget.files?.[0] ?? null)}
                  />
                  {clip?.status === 'error' ? (
                    <p key="error" id={`${videoId}-hint`} className="ig-field__hint caption" role="alert">
                      {clip.message}
                    </p>
                  ) : (
                    <p key="hint" id={`${videoId}-hint`} className="ig-field__hint caption">
                      {clipHint}
                    </p>
                  )}
                </div>
              ) : (
                <div className="ig-field">
                  <span className="ig-field__label label">5초 영상</span>
                  <p className="ig-field__hint caption">오늘 영상은 이미 보냈어요</p>
                </div>
              )}
              <div className="admin-sender">
                <span className="label">보낸 사람</span>
                <span className="body admin-muted">
                  {String(me.name)} · 받는 사람의 교환 목록에 이 이름이 보여요
                </span>
              </div>
            </div>
            <section className="admin-col-narrow admin-section admin-section--start">
              <h2 className="title admin-reset">일기 본문</h2>
              {canDiary ? (
                <>
                  <span className="caption admin-muted">
                    받는 사람이 보는 한 장 그대로예요. 17줄을 넘으면 더 써지지 않아요.
                  </span>
                  <DiaryPage
                    key={recipient._links.self?.href}
                    date={formatDay(todayInSeoul())}
                    author={String(me.name)}
                    editable
                    defaultValue={body}
                    onChange={setBody}
                  />
                </>
              ) : (
                <>
                  <span className="caption admin-muted">오늘 일기는 이미 보냈어요</span>
                  <DiaryPage
                    key={recipient._links.self?.href}
                    date={formatDay(todayInSeoul())}
                    author={String(me.name)}
                    emptyText="오늘은 영상만 보낼 수 있어요"
                  />
                </>
              )}
            </section>
          </div>

          {error ? (
            <p className="admin-error body admin-reset" role="alert">
              {error}
            </p>
          ) : null}

          <div className="admin-footer">
            <NavLink view={{ name: 'users' }} hash="#users" className="admin-action admin-action--secondary label">
              취소
            </NavLink>
            <Button type="submit" variant="clay" disabled={sending || !sendable}>
              {name} 님에게 바로 보내기
            </Button>
          </div>
        </form>
      ) : null}
    </>
  )
}
