import { useEffect, useId, useRef, useState } from 'react'
import { embedded, hasLink } from '../hal/client'
import type { HalClient, Resource } from '../hal/client'
import { ATTACH_STEP_TEXT, attachClip } from '../video/attach'
import type { AttachStep } from '../video/attach'
import type { ClipMeta } from '../video/clip'
import { ClipPicker } from '../video/ClipPicker'
import { useClip } from '../video/useClip'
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

type Step = 'diary' | AttachStep
const STEP_TEXT: Record<Step, string> = { diary: '일기를 보내는 중', ...ATTACH_STEP_TEXT }

/** 일기는 갔고 영상만 남았을 때 — 다시 올릴 때 이어서 쓴다 */
interface VideoLeft {
  recipient: Resource
  diary: Resource
  /** record 까지 됐으면 그 영상 (upload 링크가 있는) */
  video?: Resource
  message: string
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
  const { clip, pick, clear } = useClip()
  const [videoLeft, setVideoLeft] = useState<VideoLeft | null>(null)
  // 토큰 지우기 등으로 화면이 내려간 뒤 늦게 온 응답이 화면을 옮기지 않게
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  function messageOf(e: unknown) {
    return e instanceof Error && !('status' in e) ? e.message : errorText(e)
  }

  async function uploadClip(left: Omit<VideoLeft, 'message'>, ready: { file: File; meta: ClipMeta }) {
    let video = left.video
    try {
      await attachClip(client, () => client.follow(left.diary, 'day'), ready, setStep, (v) => (video = v), left.video)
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
              <ClipPicker
                label="5초 영상 (선택)"
                clip={clip}
                onPick={(file) => void pick(file)}
                onRemove={clear}
                disabled={sending || videoLeft !== null}
                removable={videoLeft === null}
              />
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
