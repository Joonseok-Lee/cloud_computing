import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { embedded, hasLink } from '../hal/client'
import type { HalClient, Resource } from '../hal/client'
import { checkClip, secondsLabel, VIDEO_TYPES } from '../video/clip'
import type { ClipMeta } from '../video/clip'
import { Button, DiaryPage, EmptyState } from '../design-system'
import { formatDay, todayInSeoul } from '../format/date'
import { useSession } from '../session'
import { NavLink } from './Shell'
import { Status } from './Status'
import { useResource } from './useResource'

/** 오늘 일기를 보낼 수 있는 사용자 (send-diary 링크가 있는 사람). 쪽은 next 링크로 끝까지 따라간다. */
async function recipients(client: HalClient, admin: Resource): Promise<Resource[]> {
  const found: Resource[] = []
  let page: Resource | null = await client.follow(admin, 'users')
  while (page) {
    found.push(...embedded(page, 'users').filter((u) => hasLink(u, 'send-diary')))
    page = hasLink(page, 'next') ? await client.follow(page, 'next') : null
  }
  return found
}

type Clip =
  | { status: 'checking'; file: File; url: string }
  | { status: 'ok'; file: File; url: string; meta: ClipMeta }
  | { status: 'error'; file: File; url: string; reason: string }

type Step = 'diary' | 'record' | 'upload'
const STEP_TEXT: Record<Step, string> = {
  diary: '일기를 보내는 중',
  record: '영상 자리를 만드는 중',
  upload: '영상을 올리는 중',
}

/** 일기는 갔고 영상만 남았을 때 — 다시 올릴 때 이어서 쓴다 */
interface VideoLeft {
  recipient: Resource
  diary: Resource
  /** record 까지 됐으면 그 영상 (upload 링크가 있는) */
  video?: Resource
  message: string
}

/**
 * 보낸 일기의 그 날 → record → upload. 링크만 따라간다.
 * 이미 만든 영상 자리(video)가 있으면 그걸 다시 확인해서 이어 올린다.
 */
async function attachClip(
  client: HalClient,
  diary: Resource,
  clip: { file: File; meta: ClipMeta },
  onStep: (step: Step) => void,
  onVideo: (video: Resource) => void,
  existing?: Resource,
): Promise<void> {
  let video = existing ? await client.follow(existing, 'self') : undefined
  if (!video) {
    onStep('record')
    const day = await client.follow(diary, 'day')
    if (hasLink(day, 'my-video')) video = await client.follow(day, 'my-video')
    else if (hasLink(day, 'record')) video = await client.follow(day, 'record', { body: clip.meta })
    else throw new Error('오늘은 이 교환에 영상을 붙일 수 없어요')
    onVideo(video)
  }
  if (video.status === 'ready') return
  // 올리는 중(uploading)에는 upload 링크가 없다
  if (!hasLink(video, 'upload')) throw new Error('다른 곳에서 이 영상을 올리는 중이에요. 잠시 뒤에 다시 해 보세요')
  onStep('upload')
  await client.follow(video, 'upload', { raw: clip.file })
}

export function Send({ initialUser }: { initialUser?: Resource }) {
  const { client, admin, me, navigate, errorText } = useSession()
  const selectId = useId()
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
  const [sending, setSending] = useState(false)
  const [step, setStep] = useState<Step | null>(null)
  const [error, setError] = useState('')
  const [clip, setClip] = useState<Clip | null>(null)
  const [videoLeft, setVideoLeft] = useState<VideoLeft | null>(null)
  const fileId = useId()
  // 토큰 지우기 등으로 화면이 내려간 뒤 늦게 온 응답이 화면을 옮기지 않게
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // 미리보기 주소는 바꾸거나 화면을 떠날 때 돌려준다
  useEffect(() => () => {
    if (clip) URL.revokeObjectURL(clip.url)
  }, [clip])

  async function pickClip(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // 같은 파일을 다시 골라도 바뀌게
    if (!file) return
    const url = URL.createObjectURL(file)
    setClip({ status: 'checking', file, url })
    const check = await checkClip(file)
    if (!mounted.current) return
    setClip((now) =>
      now?.file !== file ? now : check.ok ? { status: 'ok', file, url, meta: check.meta } : { status: 'error', file, url, reason: check.reason },
    )
  }

  function messageOf(e: unknown) {
    return e instanceof Error && !('status' in e) ? e.message : errorText(e)
  }

  async function uploadClip(left: Omit<VideoLeft, 'message'>, ready: { file: File; meta: ClipMeta }) {
    let video = left.video
    try {
      await attachClip(client, left.diary, ready, setStep, (v) => (video = v), left.video)
      if (mounted.current) navigate({ name: 'user', user: left.recipient })
    } catch (e) {
      if (!mounted.current) return
      setVideoLeft({ ...left, video, message: messageOf(e) })
      setStep(null)
      setSending(false)
    }
  }

  async function send() {
    if (!recipient || sending || (clip && clip.status !== 'ok')) return
    setSending(true)
    setError('')
    setStep('diary')
    let diary: Resource
    try {
      diary = await client.follow(recipient, 'send-diary', { body: { body } })
    } catch (e) {
      if (!mounted.current) return
      setError(errorText(e))
      setStep(null)
      setSending(false)
      return
    }
    if (!mounted.current) return
    if (clip?.status === 'ok') await uploadClip({ recipient, diary }, clip)
    else navigate({ name: 'user', user: recipient })
  }

  async function retryClip() {
    if (!videoLeft || clip?.status !== 'ok' || sending) return
    setSending(true)
    setVideoLeft(null)
    await uploadClip(videoLeft, clip)
  }

  const name = recipient ? String(recipient.name) : ''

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
          <EmptyState compact title="오늘 일기를 보낼 수 있는 사람이 없어요" description="한 사람에게 하루에 한 장씩 보낼 수 있어요." />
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
                  onChange={(e) => setPicked(e.target.value)}
                >
                  {users.map((u) => (
                    <option key={u._links.self?.href} value={u._links.self?.href}>
                      {u.email ? `${String(u.name)} · ${String(u.email)}` : String(u.name)}
                    </option>
                  ))}
                </select>
                <p id={`${selectId}-hint`} className="ig-field__hint caption">
                  오늘 아직 일기를 받지 않은 사람만 보여요
                </p>
              </div>
              <div className="admin-sender">
                <span className="label">보낸 사람</span>
                <span className="body admin-muted">
                  {String(me.name)} · 받는 사람의 교환 목록에 이 이름이 보여요
                </span>
              </div>
              <div className="admin-sender">
                <label className="label" htmlFor={fileId}>
                  5초 영상 (선택)
                </label>
                <input
                  id={fileId}
                  type="file"
                  accept={VIDEO_TYPES.join(',')}
                  className="ig-sr admin-file"
                  aria-describedby={`${fileId}-hint`}
                  disabled={sending || videoLeft !== null}
                  onChange={(e) => void pickClip(e)}
                />
                {clip ? (
                  <div className="admin-clip">
                    <video
                      className="admin-clip__preview"
                      src={clip.url}
                      aria-label="고른 영상 미리보기"
                      muted
                      loop
                      autoPlay
                      playsInline
                      controls
                    />
                    <div className="admin-clip__meta">
                      <span className="caption admin-muted">
                        {clip.status === 'ok' ? `${secondsLabel(clip.meta.durationMs)} · ` : ''}
                        {clip.file.name}
                      </span>
                      {clip.status === 'checking' ? (
                        <span className="caption admin-muted" role="status">
                          길이를 확인하는 중
                        </span>
                      ) : null}
                      {clip.status === 'error' ? (
                        <p className="admin-error caption admin-reset" role="alert">
                          {clip.reason}
                        </p>
                      ) : null}
                      {videoLeft === null ? (
                        <Button variant="secondary" size="sm" disabled={sending} onClick={() => setClip(null)}>
                          영상 빼기
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <label htmlFor={fileId} className="admin-dropzone label">
                    영상 고르기
                  </label>
                )}
                <p id={`${fileId}-hint`} className="caption admin-muted admin-reset">
                  5초를 넘는 영상은 붙지 않아요. mp4 · mov · webm, 30MB 까지.
                </p>
              </div>
            </div>
            <section className="admin-col-narrow admin-section admin-section--start">
              <h2 className="title admin-reset">일기 본문</h2>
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
            </section>
          </div>

          {error ? (
            <p className="admin-error body admin-reset" role="alert">
              {error}
            </p>
          ) : null}

          {step ? (
            <p className="body admin-muted admin-reset" role="status">
              {STEP_TEXT[step]}
            </p>
          ) : null}

          {videoLeft ? (
            <div className="admin-note" role="alert">
              <p className="label admin-reset">일기는 보냈어요. 영상은 올리지 못했어요.</p>
              <p className="body admin-reset">{videoLeft.message}</p>
            </div>
          ) : null}

          <div className="admin-footer">
            {videoLeft ? (
              <>
                <Button
                  variant="secondary"
                  disabled={sending}
                  onClick={() => navigate({ name: 'user', user: videoLeft.recipient })}
                >
                  영상 없이 마치기
                </Button>
                <Button variant="clay" disabled={sending} onClick={() => void retryClip()}>
                  영상 다시 올리기
                </Button>
              </>
            ) : (
              <>
                <NavLink view={{ name: 'users' }} hash="#users" className="admin-action admin-action--secondary label">
                  취소
                </NavLink>
                <Button
                  type="submit"
                  variant="clay"
                  disabled={sending || !body.trim() || (clip !== null && clip.status !== 'ok')}
                >
                  {name} 님에게 바로 보내기
                </Button>
              </>
            )}
          </div>
        </form>
      ) : null}
    </>
  )
}
