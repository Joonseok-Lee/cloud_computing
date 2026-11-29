import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'
import { createHalClient, memoryTokenStore } from './hal/client'
import { createMockTransport, MOCK_ADMIN_TOKEN, MOCK_USER_TOKEN } from './mock/transport'

function setup(initialToken: string | null = null) {
  const tokens = memoryTokenStore(initialToken)
  const client = createHalClient({ transport: createMockTransport(), tokens })
  const user = userEvent.setup()
  render(<App client={client} />)
  return { user, tokens }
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
