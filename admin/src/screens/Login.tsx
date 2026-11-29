import { useState } from 'react'
import type { FormEvent } from 'react'
import { Badge, Button, TextField } from '../design-system'

interface Props {
  initialError?: string
  /** 실패하면 보여줄 문구, 성공하면 null */
  onSubmit(email: string, password: string): Promise<string | null>
}

export function Login({ initialError, onSubmit }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(initialError ?? '')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const message = await onSubmit(email, password)
    if (message !== null) {
      setError(message)
      setBusy(false)
    }
  }

  return (
    <main className="admin-login">
      <form className="admin-login__card" onSubmit={submit} aria-labelledby="login-title">
        <div className="admin-brand">
          <span className="diary-title">일기 교환</span>
          <Badge tone="clay">관리자</Badge>
        </div>
        <h1 id="login-title" className="display admin-reset">
          관리자 로그인
        </h1>
        <TextField
          label="이메일"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="비밀번호"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error ? (
          <p className="admin-error body" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" block disabled={busy}>
          로그인
        </Button>
      </form>
    </main>
  )
}
