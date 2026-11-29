import { useState } from 'react'
import type { FormEvent } from 'react'
import { Badge, Button, TextField } from '../design-system'

interface Props {
  initialError?: string
  /** 실패하면 보여줄 문구, 성공하면 null */
  onSubmit(token: string): Promise<string | null>
}

/** 관리자는 로그인하지 않는다. 서버의 ADMIN_TOKEN 을 한 번 넣어 두면 이 브라우저에 남는다. */
export function TokenEntry({ initialError, onSubmit }: Props) {
  const [token, setToken] = useState('')
  const [error, setError] = useState(initialError ?? '')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const message = await onSubmit(token)
    if (message !== null) {
      setError(message)
      setBusy(false)
    }
  }

  return (
    <main className="admin-login">
      <form className="admin-login__card" onSubmit={submit}>
        <div className="admin-brand">
          <span className="diary-title">일기 교환</span>
          <Badge tone="clay">관리자</Badge>
        </div>
        <h1 className="display admin-reset">
          관리자 토큰
        </h1>
        <TextField
          label="관리자 토큰"
          type="password"
          autoComplete="off"
          spellCheck={false}
          mono
          required
          hint="서버의 ADMIN_TOKEN 이에요. 이 브라우저에만 저장돼요."
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        {error ? (
          <p className="admin-error body" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" block disabled={busy || !token.trim()}>
          들어가기
        </Button>
      </form>
    </main>
  )
}
