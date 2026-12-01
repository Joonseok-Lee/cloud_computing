import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { readVideoDuration } from './video/duration'

// 브라우저(jsdom)는 영상 길이를 읽지 못한다 — 길이 읽기만 바꿔 끼운다
vi.mock('./video/duration', () => ({ readVideoDuration: vi.fn() }))
const duration = vi.mocked(readVideoDuration)
beforeEach(() => duration.mockReset())
import { createHalClient, embedded, memoryTokenStore } from './hal/client'
import type { HalRequest, Transport } from './hal/client'
import { createMockTransport, MOCK_ADMIN_TOKEN, MOCK_USER_TOKEN } from './mock/transport'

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

    // 다른 탭에서 먼저 보냄
    const other = createHalClient({ transport, tokens: memoryTokenStore(MOCK_ADMIN_TOKEN) })
    const admin = await other.follow(await other.follow(await other.root(), 'me'), 'admin')
    const users = await other.follow(admin, 'users')
    const bomi = embedded(users, 'users')[1]
    await other.follow(bomi, 'send-diary', { body: { body: '먼저' } })

    await user.click(button)
    expect(await screen.findByText('오늘 일기를 보낼 수 있는 사람이 없어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /바로 보내기/ })).toBeNull()
  })
})

describe('일기 바로 보내기 — 5초 영상', () => {
  const clip = (type = 'video/mp4') => new File(['abcd'], 'clip.mp4', { type, lastModified: Date.UTC(2026, 10, 28, 5, 7) })

  async function openSend(user: ReturnType<typeof userEvent.setup>) {
    await user.click(within(rowOf(await usersTable(), '보미')).getByRole('button', { name: '일기 보내기' }))
    await user.type(await screen.findByLabelText('일기 본문'), '영상과 함께 보내요')
  }

  it('5초 이하 영상을 고르면 미리보기가 나오고, 보내면 일기와 영상이 함께 붙는다', async () => {
    duration.mockResolvedValue(4.8)
    const { user } = setup(MOCK_ADMIN_TOKEN)
    await openSend(user)
    await user.upload(screen.getByLabelText('5초 영상 (선택)'), clip())

    expect(await screen.findByLabelText('고른 영상 미리보기')).toBeInTheDocument()
    expect(screen.getByText(/4\.8초/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '보미 님에게 바로 보내기' }))

    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(await screen.findByText(/영상 있음/)).toBeInTheDocument()
  })

  it('5초를 넘는 영상은 보내기 전에 막고 이유를 보여 준다', async () => {
    duration.mockResolvedValue(6.2)
    const { user } = setup(MOCK_ADMIN_TOKEN)
    await openSend(user)
    await user.upload(screen.getByLabelText('5초 영상 (선택)'), clip())

    expect(await screen.findByText('5초가 넘는 영상은 붙일 수 없어요 (6.2초)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '보미 님에게 바로 보내기' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '영상 빼기' }))
    expect(screen.getByRole('button', { name: '보미 님에게 바로 보내기' })).toBeEnabled()
  })

  it('영상이 아닌 파일은 받지 않는다', async () => {
    const { user } = setup(MOCK_ADMIN_TOKEN)
    await openSend(user)
    // accept 를 넘어 들어온 파일 (드래그·'모든 파일' 로 고른 경우)
    fireEvent.change(screen.getByLabelText('5초 영상 (선택)'), { target: { files: [clip('image/png')] } })
    expect(await screen.findByText('mp4 · mov · webm 영상만 붙일 수 있어요')).toBeInTheDocument()
    expect(duration).not.toHaveBeenCalled()
  })

  it('일기는 갔는데 영상만 실패하면 그렇게 알리고, 다시 올릴 수 있다', async () => {
    duration.mockResolvedValue(4)
    let failUpload = true
    const { user } = setup(
      MOCK_ADMIN_TOKEN,
      flaky((req) =>
        failUpload && req.method === 'PUT'
          ? { status: 500, body: { statusCode: 500, message: '저장소에 쓰지 못했어요', error: 'Internal Server Error' } }
          : null,
      ),
    )
    await openSend(user)
    await user.upload(screen.getByLabelText('5초 영상 (선택)'), clip())
    await screen.findByLabelText('고른 영상 미리보기')
    await user.click(screen.getByRole('button', { name: '보미 님에게 바로 보내기' }))

    expect(await screen.findByText('일기는 보냈어요. 영상은 올리지 못했어요.')).toBeInTheDocument()
    expect(screen.getByText('저장소에 쓰지 못했어요')).toBeInTheDocument()
    // 일기를 다시 보내는 버튼은 없다
    expect(screen.queryByRole('button', { name: '보미 님에게 바로 보내기' })).toBeNull()

    failUpload = false
    await user.click(screen.getByRole('button', { name: '영상 다시 올리기' }))
    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(await screen.findByText(/영상 있음/)).toBeInTheDocument()
  })

  it('영상만 실패했을 때 영상 없이 마칠 수도 있다', async () => {
    duration.mockResolvedValue(4)
    const { user } = setup(
      MOCK_ADMIN_TOKEN,
      flaky((req) => (req.method === 'PUT' ? { status: 413, body: { statusCode: 413, message: '파일이 너무 커요', error: 'Payload Too Large' } } : null)),
    )
    await openSend(user)
    await user.upload(screen.getByLabelText('5초 영상 (선택)'), clip())
    await screen.findByLabelText('고른 영상 미리보기')
    await user.click(screen.getByRole('button', { name: '보미 님에게 바로 보내기' }))

    await user.click(await screen.findByRole('button', { name: '영상 없이 마치기' }))
    expect(await screen.findByRole('heading', { level: 1, name: '보미' })).toBeInTheDocument()
    expect(screen.getByText('영상과 함께 보내요')).toBeInTheDocument()
  })
})

describe('사용자 상세 — 이미 보낸 날에 영상만 붙이기', () => {
  const clip = () => new File(['abcd'], 'later.mp4', { type: 'video/mp4', lastModified: Date.UTC(2026, 10, 28, 6, 0) })

  /** 영상 없이 일기만 보내고 상세에 도착 */
  async function sendDiaryOnly(user: ReturnType<typeof userEvent.setup>) {
    await user.click(within(rowOf(await usersTable(), '보미')).getByRole('button', { name: '일기 보내기' }))
    await user.type(await screen.findByLabelText('일기 본문'), '일기만 먼저')
    await user.click(screen.getByRole('button', { name: '보미 님에게 바로 보내기' }))
    await screen.findByRole('heading', { level: 1, name: '보미' })
    await screen.findByText(/영상 없음/)
  }

  it('그 날 record 링크가 있으면 영상을 붙일 수 있고, 붙이면 영상 있음이 되고 붙이기는 사라진다', async () => {
    duration.mockResolvedValue(3.5)
    const { user } = setup(MOCK_ADMIN_TOKEN)
    await sendDiaryOnly(user)

    expect(screen.getByRole('heading', { name: '영상 붙이기' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '영상 올리기' })).toBeDisabled()
    await user.upload(screen.getByLabelText('5초 영상'), clip())
    expect(await screen.findByLabelText('고른 영상 미리보기')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '영상 올리기' }))

    expect(await screen.findByText(/영상 있음/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '영상 붙이기' })).toBeNull()
  })

  it('5초가 넘으면 올리지 못하게 막는다', async () => {
    duration.mockResolvedValue(7)
    const { user } = setup(MOCK_ADMIN_TOKEN)
    await sendDiaryOnly(user)
    await user.upload(screen.getByLabelText('5초 영상'), clip())
    expect(await screen.findByText('5초가 넘는 영상은 붙일 수 없어요 (7.0초)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '영상 올리기' })).toBeDisabled()
  })

  it('올리기가 실패하면 이유를 보여 주고 다시 올릴 수 있다', async () => {
    duration.mockResolvedValue(3)
    let failUpload = true
    const { user } = setup(
      MOCK_ADMIN_TOKEN,
      flaky((req) =>
        failUpload && req.method === 'PUT'
          ? { status: 500, body: { statusCode: 500, message: '저장소에 쓰지 못했어요', error: 'Internal Server Error' } }
          : null,
      ),
    )
    await sendDiaryOnly(user)
    await user.upload(screen.getByLabelText('5초 영상'), clip())
    await screen.findByLabelText('고른 영상 미리보기')
    await user.click(screen.getByRole('button', { name: '영상 올리기' }))
    expect(await screen.findByText('저장소에 쓰지 못했어요')).toBeInTheDocument()

    failUpload = false
    await user.click(screen.getByRole('button', { name: '영상 올리기' }))
    expect(await screen.findByText(/영상 있음/)).toBeInTheDocument()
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
