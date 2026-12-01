import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { createHalClient, embedded, memoryTokenStore } from './hal/client'
import type { HalRequest, HalResponse, Transport } from './hal/client'
import { createMockTransport, MOCK_ADMIN_TOKEN, MOCK_USER_TOKEN } from './mock/transport'
import { readVideoDuration } from './video/duration'

// jsdom 은 영상을 읽지 못한다 — 고른 파일의 길이는 테스트가 정한다 (기본 4초)
vi.mock('./video/duration', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./video/duration')>()),
  readVideoDuration: vi.fn(async () => 4000),
}))

function setup(initialToken: string | null = null, transport: Transport = createMockTransport()) {
  const tokens = memoryTokenStore(initialToken)
  const client = createHalClient({ transport, tokens })
  const user = userEvent.setup()
  render(<App client={client} />)
  return { user, tokens, transport }
}

/** 조건에 맞는 요청을 한 번(또는 계속) 다른 응답으로 바꾸는 목. */
function flaky(fail: (req: HalRequest) => { status: number; body: unknown } | null) {
  const mock = createMockTransport()
  const transport: Transport = async (req) => fail(req) ?? mock(req)
  return transport
}

/** 관리자는 로그인하지 않는다 — 서버의 ADMIN_TOKEN 을 넣어 둔다. */
async function signIn(user: ReturnType<typeof userEvent.setup>, token = MOCK_ADMIN_TOKEN) {
  await user.type(await screen.findByLabelText('관리자 토큰'), token)
  await user.click(screen.getByRole('button', { name: '들어가기' }))
}

async function usersTable() {
  return screen.findByRole('table')
}

function menu() {
  return screen.getByRole('navigation', { name: '관리자 메뉴' })
}

function rowOf(table: HTMLElement, name: string) {
  return within(table)
    .getAllByRole('row')
    .find((r) => within(r).queryByRole('button', { name })) as HTMLElement
}

const clipMeta = { durationMs: 3000, recordedAt: '2026-11-28T05:00:00Z', contentType: 'video/mp4' }

function clipFile() {
  return new File(['clip'], 'clip.mp4', { type: 'video/mp4' })
}

/**
 * 목에 가는 요청을 적어 둔다. 바꾸는 요청(GET 이 아닌 것)만 [메서드, 주소 끝] 으로 본다.
 * swap 이 응답을 주면 그것으로 바꾼다 (null 이면 목 그대로).
 */
function recording(swap?: (req: HalRequest, mock: Transport) => Promise<HalResponse | null> | HalResponse | null) {
  const mock = createMockTransport()
  const calls: HalRequest[] = []
  const transport: Transport = async (req) => {
    calls.push(req)
    return (await swap?.(req, mock)) ?? mock(req)
  }
  const writes = () => calls.filter((c) => c.method !== 'GET')
  const steps = () => writes().map((c) => [c.method, c.href.split('/').pop()])
  return { transport, writes, steps }
}

describe('관리자 토큰', () => {
  it('관리자 토큰을 넣으면 전체 사용자 목록이 나오고 토큰을 저장해 둔다', async () => {
    const { user, tokens } = setup()
    await signIn(user)

    expect(await screen.findByRole('heading', { level: 1, name: '사용자' })).toBeInTheDocument()
    const table = await usersTable()
    expect(within(table).getAllByRole('row')).toHaveLength(3) // 머리글 + 2명
    expect(tokens.get()).toBe(MOCK_ADMIN_TOKEN)
  })

  it('저장해 둔 토큰이 있으면 바로 들어간다', async () => {
    setup(MOCK_ADMIN_TOKEN)
    expect(await usersTable()).toBeInTheDocument()
    expect(screen.queryByLabelText('관리자 토큰')).toBeNull()
  })

  it('틀린 토큰은 들어가지 못하고 지운다', async () => {
    const { user, tokens } = setup()
    await signIn(user, 'wrong-token')
    expect(await screen.findByText('토큰이 맞지 않아요')).toBeInTheDocument()
    expect(tokens.get()).toBeNull()
  })

  it('사용자 토큰은 들어가지 못한다', async () => {
    const { user, tokens } = setup()
    await signIn(user, MOCK_USER_TOKEN)
    expect(await screen.findByText('관리자 토큰이 아니에요')).toBeInTheDocument()
    expect(tokens.get()).toBeNull()
  })

  it('토큰 지우기를 누르면 토큰 넣는 화면으로 돌아간다', async () => {
    const { user, tokens } = setup(MOCK_ADMIN_TOKEN)
    await user.click(await screen.findByRole('button', { name: '토큰 지우기' }))
    expect(await screen.findByLabelText('관리자 토큰')).toBeInTheDocument()
    expect(tokens.get()).toBeNull()
  })
})

describe('오류', () => {
  it('시작할 때 서버에 닿지 않으면 토큰을 지우지 않고 다시 시도할 수 있다', async () => {
    let down = true
    const { user, tokens } = setup(
      MOCK_ADMIN_TOKEN,
      flaky((req) => (down && req.href === '/api' ? { status: 502, body: null } : null)),
    )
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(tokens.get()).toBe(MOCK_ADMIN_TOKEN)

    down = false
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await usersTable()).toBeInTheDocument()
  })

  it('쓰는 중에 토큰이 막히면(401) 토큰을 지우고 토큰 화면으로 돌아간다', async () => {
    let revoked = false
    const { user, tokens } = setup(
      MOCK_ADMIN_TOKEN,
      flaky(() => (revoked ? { status: 401, body: { statusCode: 401, message: 'Unauthorized' } } : null)),
    )
    await usersTable()
    revoked = true
    await user.click(within(menu()).getByRole('link', { name: '보낼 알림 고르기' }))
    expect(await screen.findByText('토큰이 맞지 않아요')).toBeInTheDocument()
    expect(screen.getByLabelText('관리자 토큰')).toBeInTheDocument()
    expect(tokens.get()).toBeNull()
  })

  it('목록을 못 불러오면 오류와 다시 시도 버튼을 보여 준다', async () => {
    let fails = 1
    const { user } = setup(
      MOCK_ADMIN_TOKEN,
      flaky((req) =>
        req.href.startsWith('/api/admin/users') && fails-- > 0
          ? { status: 500, body: { statusCode: 500, message: '잠시 문제가 있어요', error: 'Internal Server Error' } }
          : null,
      ),
    )
    expect(await screen.findByText('잠시 문제가 있어요')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await usersTable()).toBeInTheDocument()
  })
})

describe('사용자 목록', () => {
  it('send-diary 링크가 있는 사용자에게만 일기 보내기 버튼이 있다', async () => {
    const { user } = setup()
    await signIn(user)
    const table = await usersTable()

    expect(within(rowOf(table, '보미')).getByRole('button', { name: '일기 보내기' })).toBeInTheDocument()
    expect(within(rowOf(table, '운영자')).queryByRole('button', { name: '일기 보내기' })).toBeNull()
    expect(within(rowOf(table, '운영자')).getByText('관리자')).toBeInTheDocument()
    expect(within(rowOf(table, '보미')).getByText('bomi@kakao.example')).toBeInTheDocument()
    // 이메일은 카카오가 검증된 이메일을 줄 때만 있다 (운영자는 늘 null)
    expect(within(rowOf(table, '운영자')).getByText('이메일 없음')).toBeInTheDocument()
  })
})

describe('사용자 상세', () => {
  it('교환이 없으면 빈 상태와 바로 보내기 행동을 보여준다', async () => {
    const { user } = setup()
    await signIn(user)
    await user.click(within(rowOf(await usersTable(), '보미')).getByRole('button', { name: '보미' }))

    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(screen.getByText('아직 교환 상대가 없어요')).toBeInTheDocument()
    expect(screen.getByText('아직 주고받은 일기가 없어요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '보미 님에게 바로 보내기' })).toBeInTheDocument()
  })

  it('자기 자신에게는 보내기 버튼이 없다', async () => {
    const { user } = setup()
    await signIn(user)
    await user.click(within(rowOf(await usersTable(), '운영자')).getByRole('button', { name: '운영자' }))

    expect(await screen.findByRole('heading', { level: 1, name: '운영자' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /바로 보내기/ })).toBeNull()
  })
})

describe('일기 바로 보내기', () => {
  it('목록에서 고른 사용자에게 보내면 상세에 교환과 보낸 일기가 보이고 버튼은 사라진다', async () => {
    const { user } = setup()
    await signIn(user)
    await user.click(within(rowOf(await usersTable(), '보미')).getByRole('button', { name: '일기 보내기' }))

    expect(await screen.findByRole('heading', { level: 1, name: '일기 바로 보내기' })).toBeInTheDocument()
    expect(screen.getByLabelText('받는 사람')).toHaveValue(
      screen.getByRole('option', { name: /보미/ }).getAttribute('value'),
    )
    await user.type(screen.getByLabelText('일기 본문'), '운영자가 보내는 일기예요.')
    await user.click(screen.getByRole('button', { name: '보미 님에게 바로 보내기' }))

    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(await screen.findByText('운영자가 보내는 일기예요.')).toBeInTheDocument()
    expect(screen.queryByText('아직 교환 상대가 없어요')).toBeNull()
    expect(screen.queryByRole('button', { name: /바로 보내기/ })).toBeNull()
  })

  it('메뉴에서 열면 받는 사람을 고를 수 있고, 이미 보낸 사람은 목록에 없다', async () => {
    const { user } = setup()
    await signIn(user)
    await usersTable()
    await user.click(within(menu()).getByRole('link', { name: '일기 바로 보내기' }))

    const select = await screen.findByLabelText('받는 사람')
    const names = within(select)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(names.some((n) => n?.includes('운영자'))).toBe(false)
    expect(names.some((n) => n?.includes('보미'))).toBe(true)
  })

  it('본문이 비면 보낼 수 없다', async () => {
    const { user } = setup()
    await signIn(user)
    await user.click(within(rowOf(await usersTable(), '보미')).getByRole('button', { name: '일기 보내기' }))
    expect(await screen.findByRole('button', { name: '보미 님에게 바로 보내기' })).toBeDisabled()
  })

  it('서버가 거절하면 그 문구를 보여준다', async () => {
    const { user } = setup()
    await signIn(user)
    await user.click(within(rowOf(await usersTable(), '보미')).getByRole('button', { name: '일기 보내기' }))
    const body = await screen.findByLabelText('일기 본문')
    await user.click(body)
    await user.paste(Array(18).fill('줄').join('\n'))
    await user.click(screen.getByRole('button', { name: '보미 님에게 바로 보내기' }))
    expect(await screen.findByText('body: 일기는 한 장에 17줄까지예요')).toBeInTheDocument()
  })
})

/** 목록에서 보미의 '일기 보내기' 로 보내기 화면을 열고 영상 칸을 돌려준다 */
async function openSendFor(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(rowOf(await usersTable(), '보미')).getByRole('button', { name: '일기 보내기' }))
  return screen.findByLabelText('5초 영상 (선택)')
}

/** 처음 한 번만 실패하는 응답. lost 면 목은 처리하고(서버에는 들어가고) 응답만 잃는다 */
function failOnce(match: (req: HalRequest) => boolean, res: HalResponse, { lost = false } = {}) {
  let left = 1
  return async (req: HalRequest, mock: Transport) => {
    if (!match(req) || left-- <= 0) return null
    if (lost) await mock(req)
    return res
  }
}

const isUpload = (req: HalRequest) => req.method === 'PUT'
const isDiary = (req: HalRequest) => req.method === 'POST' && req.href.endsWith('/diaries')
const TOO_LARGE = { status: 413, body: null } // Caddy 는 HTML 로 답한다
const BAD_GATEWAY = { status: 502, body: null }
const TOO_LARGE_TEXT = '영상 파일이 너무 커요. 30MB까지 보낼 수 있어요.'

describe('5초 영상 바로 보내기', () => {
  it('일기와 영상을 함께 보내면 send-diary 다음 send-video → upload 순서로 요청한다', async () => {
    const { transport, writes, steps } = recording()
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    const input = await openSendFor(user)
    await user.type(screen.getByLabelText('일기 본문'), '운영자 일기')
    const file = clipFile()
    await user.upload(input, file)
    expect(await screen.findByText(/4\.0초/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '보미 님에게 바로 보내기' }))

    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(steps()).toEqual([
      ['POST', 'diaries'],
      ['POST', 'videos'],
      ['PUT', 'content'],
    ])
    const [, record, upload] = writes()
    expect(JSON.parse(record.body ?? '')).toEqual({
      durationMs: 4000,
      recordedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      contentType: 'video/mp4',
    })
    expect(upload.file).toBe(file)
    expect(upload.headers['Content-Type']).toBe('video/mp4')
  })

  it('일기 없이 영상만 보낼 수 있다', async () => {
    const { transport, steps } = recording()
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    const input = await openSendFor(user)
    const button = screen.getByRole('button', { name: '보미 님에게 바로 보내기' })
    expect(button).toBeDisabled()

    await user.upload(input, clipFile())
    expect(await screen.findByText(/4\.0초/)).toBeInTheDocument()
    expect(button).toBeEnabled()
    await user.click(button)

    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(steps()).toEqual([
      ['POST', 'videos'],
      ['PUT', 'content'],
    ])
  })

  it('5초를 넘는 파일은 보내기 전에 막고 이유를 보여 준다', async () => {
    vi.mocked(readVideoDuration).mockResolvedValueOnce(6200)
    const { transport, steps } = recording()
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    const input = await openSendFor(user)
    await user.type(screen.getByLabelText('일기 본문'), '운영자 일기')
    await user.upload(input, clipFile())

    expect(await screen.findByText('영상은 5초까지예요. 고른 영상은 6.2초예요.')).toBeInTheDocument()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    const button = screen.getByRole('button', { name: '보미 님에게 바로 보내기' })
    expect(button).toBeDisabled()
    await user.click(button)
    expect(steps()).toEqual([])
  })

  it('오늘 일기를 이미 받은 사람도 받는 사람에 있고, 영상만 보낼 수 있다', async () => {
    const { transport, steps } = recording()
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    await usersTable()
    const other = createHalClient({ transport, tokens: memoryTokenStore(MOCK_ADMIN_TOKEN) })
    const admin = await other.follow(await other.follow(await other.root(), 'me'), 'admin')
    await other.follow(embedded(await other.follow(admin, 'users'), 'users')[1], 'send-diary', {
      body: { body: '먼저' },
    })

    await user.click(within(menu()).getByRole('link', { name: '일기 바로 보내기' }))
    const input = await screen.findByLabelText('5초 영상 (선택)')
    expect(screen.getByRole('option', { name: /보미/ })).toBeInTheDocument()
    expect(screen.getByText('오늘 일기는 이미 보냈어요')).toBeInTheDocument()
    expect(screen.queryByLabelText('일기 본문')).toBeNull()

    await user.upload(input, clipFile())
    await screen.findByText(/4\.0초/)
    await user.click(screen.getByRole('button', { name: '보미 님에게 바로 보내기' }))
    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(steps().slice(-2)).toEqual([
      ['POST', 'videos'],
      ['PUT', 'content'],
    ])
  })
})

describe('5초 영상 — 보내다 실패했을 때', () => {
  const sendButton = () => screen.getByRole('button', { name: '보미 님에게 바로 보내기' })

  it('30MB 를 넘는 파일은 길이를 읽기 전에 막고 이유를 보여 준다', async () => {
    vi.mocked(readVideoDuration).mockClear()
    const { transport, steps } = recording()
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    const input = await openSendFor(user)
    const big = clipFile()
    Object.defineProperty(big, 'size', { value: 31 * 1024 * 1024 })
    await user.upload(input, big)

    expect(await screen.findByText('영상 파일은 30MB까지예요. 고른 파일은 31.0MB예요.')).toBeInTheDocument()
    expect(readVideoDuration).not.toHaveBeenCalled()
    expect(sendButton()).toBeDisabled()
    expect(steps()).toEqual([])
  })

  it('올리기가 413 이면 알아볼 수 있는 이유를 보여 주고, 다시 누르면 upload 만 다시 한다', async () => {
    const { transport, steps } = recording(failOnce(isUpload, TOO_LARGE))
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    await user.upload(await openSendFor(user), clipFile())
    await screen.findByText(/4\.0초/)
    await user.click(sendButton())
    expect(await screen.findByText(TOO_LARGE_TEXT)).toBeInTheDocument()

    await user.click(sendButton())
    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(steps()).toEqual([
      ['POST', 'videos'],
      ['PUT', 'content'],
      ['PUT', 'content'],
    ])
  })

  it('올리다 실패한 뒤 다른 파일(길이가 다름)을 고르면 그 자리를 지우고 새로 만든다', async () => {
    const { transport, writes, steps } = recording(failOnce(isUpload, TOO_LARGE))
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    const input = await openSendFor(user)
    await user.upload(input, clipFile())
    await screen.findByText(/4\.0초/)
    await user.click(sendButton())
    await screen.findByText(TOO_LARGE_TEXT)

    vi.mocked(readVideoDuration).mockResolvedValueOnce(3000)
    await user.upload(input, new File(['other'], 'other.mp4', { type: 'video/mp4' }))
    await screen.findByText(/3\.0초/)
    await user.click(sendButton())

    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(steps()).toEqual([
      ['POST', 'videos'],
      ['PUT', 'content'],
      ['DELETE', expect.stringMatching(/^mock-video-/)],
      ['POST', 'videos'],
      ['PUT', 'content'],
    ])
    expect(JSON.parse(writes()[3].body ?? '')).toMatchObject({ durationMs: 3000 })
  })

  it('올리다 실패한 뒤 다른 화면에 갔다 와도 받는 사람에 남고, 서버가 준 그 자리(today-video)로 이어 올린다', async () => {
    const { transport, steps } = recording(failOnce(isUpload, TOO_LARGE))
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    await user.upload(await openSendFor(user), clipFile())
    await screen.findByText(/4\.0초/)
    await user.click(sendButton())
    await screen.findByText(TOO_LARGE_TEXT)

    await user.click(within(menu()).getByRole('link', { name: '사용자' }))
    await usersTable()
    await user.click(within(menu()).getByRole('link', { name: '일기 바로 보내기' }))
    const input = await screen.findByLabelText('5초 영상 (선택)')
    expect(screen.getByRole('option', { name: /보미/ })).toBeInTheDocument()
    await user.upload(input, clipFile())
    await screen.findByText(/4\.0초/)
    await user.click(sendButton())

    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(steps()).toEqual([
      ['POST', 'videos'],
      ['PUT', 'content'],
      ['PUT', 'content'],
    ])
  })

  it('일기는 갔는데 영상이 실패하면 일기 칸은 보낸 것으로 잠기고, 다시 누르면 영상만 보낸다', async () => {
    const { transport, steps } = recording(failOnce(isUpload, TOO_LARGE))
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    const input = await openSendFor(user)
    await user.type(screen.getByLabelText('일기 본문'), '운영자 일기')
    await user.upload(input, clipFile())
    await screen.findByText(/4\.0초/)
    await user.click(sendButton())

    expect(await screen.findByText(`일기는 보냈어요. 영상은 보내지 못했어요: ${TOO_LARGE_TEXT}`)).toBeInTheDocument()
    expect(screen.queryByLabelText('일기 본문')).toBeNull()
    expect(screen.getByText('운영자 일기')).toBeInTheDocument()
    expect(screen.getByText('일기는 보냈어요')).toBeInTheDocument()

    await user.click(sendButton())
    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(steps()).toEqual([
      ['POST', 'diaries'],
      ['POST', 'videos'],
      ['PUT', 'content'],
      ['PUT', 'content'],
    ])
  })

  it('올린 응답만 잃었으면(다시 올리면 409) 영상을 다시 읽어 ready 면 끝낸다', async () => {
    const { transport, steps } = recording(failOnce(isUpload, BAD_GATEWAY, { lost: true }))
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    await user.upload(await openSendFor(user), clipFile())
    await screen.findByText(/4\.0초/)
    await user.click(sendButton())
    expect(await screen.findByText('서버가 잠시 답하지 않아요 (502)')).toBeInTheDocument()

    await user.click(sendButton())
    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(steps()).toEqual([
      ['POST', 'videos'],
      ['PUT', 'content'],
      ['PUT', 'content'],
    ])
  })

  it('일기 응답만 잃었으면(다시 보내면 409) 사용자를 다시 읽어 send-diary 가 없을 때만 보낸 것으로 본다', async () => {
    const { transport, steps } = recording(failOnce(isDiary, BAD_GATEWAY, { lost: true }))
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    await openSendFor(user)
    await user.type(screen.getByLabelText('일기 본문'), '운영자 일기')
    await user.click(sendButton())
    expect(await screen.findByText('서버가 잠시 답하지 않아요 (502)')).toBeInTheDocument()

    await user.click(sendButton())
    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(steps()).toEqual([
      ['POST', 'diaries'],
      ['POST', 'diaries'],
    ])
  })

  it('send-diary 가 409 인데 사용자에게 아직 send-diary 가 있으면 그 오류를 보여 준다', async () => {
    const conflict = { status: 409, body: { statusCode: 409, message: '오늘 일기는 이미 보냈어요', error: 'Conflict' } }
    const { transport } = recording(failOnce(isDiary, conflict))
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    await openSendFor(user)
    await user.type(screen.getByLabelText('일기 본문'), '운영자 일기')
    await user.click(sendButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('오늘 일기는 이미 보냈어요')
    expect(screen.getByRole('heading', { level: 1, name: '일기 바로 보내기' })).toBeInTheDocument()
    expect(screen.getByLabelText('일기 본문')).toBeInTheDocument()
  })
})

describe('사용자 상세 — 답장', () => {
  it('사용자가 오늘 답장했으면(partner-diary) 그 일기도 보인다', async () => {
    const mock = createMockTransport()
    const transport: Transport = async (req) => {
      const res = await mock(req)
      const body = res.body as Record<string, unknown> | null
      if (req.href.includes('/days/') && body?._embedded) {
        const mine = (body._embedded as Record<string, Record<string, unknown>>)['my-diary']
        const reply = { ...mine, id: 'reply', body: '보미가 쓴 답장이에요.', isMine: false, author: { id: 'b', name: '보미' } }
        return { ...res, body: { ...body, partnerSent: true, _embedded: { ...body._embedded, 'partner-diary': reply } } }
      }
      return res
    }
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    await user.click(within(rowOf(await usersTable(), '보미')).getByRole('button', { name: '일기 보내기' }))
    await user.type(await screen.findByLabelText('일기 본문'), '운영자 일기')
    await user.click(screen.getByRole('button', { name: '보미 님에게 바로 보내기' }))

    expect(await screen.findByText('보미가 쓴 답장이에요.')).toBeInTheDocument()
    expect(screen.getByText('운영자 일기')).toBeInTheDocument()
  })
})

describe('받는 사람이 그사이 바뀌었을 때', () => {
  it('목록에서 고른 사람이 그사이 이미 받았으면 받는 사람으로 남기지 않는다', async () => {
    const transport = createMockTransport()
    const { user } = setup(MOCK_ADMIN_TOKEN, transport)
    const button = within(rowOf(await usersTable(), '보미')).getByRole('button', { name: '일기 보내기' })

    // 다른 탭에서 오늘 일기와 영상을 먼저 다 보냄 (영상은 올리기까지 — 올리다 만 자리는 받는 사람에 남는다)
    const other = createHalClient({ transport, tokens: memoryTokenStore(MOCK_ADMIN_TOKEN) })
    const admin = await other.follow(await other.follow(await other.root(), 'me'), 'admin')
    const users = await other.follow(admin, 'users')
    const bomi = embedded(users, 'users')[1]
    await other.follow(bomi, 'send-diary', { body: { body: '먼저' } })
    await other.follow(await other.follow(bomi, 'send-video', { body: clipMeta }), 'upload', { file: clipFile() })

    await user.click(button)
    expect(await screen.findByText('오늘 일기를 보낼 수 있는 사람이 없어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /바로 보내기/ })).toBeNull()
  })
})

describe('보낼 알림 고르기', () => {
  it('알림 종류를 끄고 켤 수 있다', async () => {
    const { user } = setup()
    await signIn(user)
    await usersTable()
    await user.click(within(menu()).getByRole('link', { name: '보낼 알림 고르기' }))

    const toggle = await screen.findByRole('switch', { name: '상대가 일기를 보냈을 때' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(screen.getAllByRole('switch')).toHaveLength(3)

    await user.click(toggle)
    expect(await screen.findByRole('switch', { name: '상대가 일기를 보냈을 때' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })
})
