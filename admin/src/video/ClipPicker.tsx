import { useId } from 'react'
import { Button } from '../design-system'
import { secondsLabel, VIDEO_TYPES } from './clip'
import type { Clip } from './useClip'

interface Props {
  label: string
  clip: Clip | null
  onPick(file: File): void
  onRemove(): void
  disabled?: boolean
  /** false 면 '영상 빼기' 를 숨긴다 (일기만 가고 영상이 남았을 때처럼 바꾸면 안 될 때) */
  removable?: boolean
}

/** 5초 영상 고르기 — 파일 입력, 미리보기, 길이·오류 표시. 검사는 useClip 이 한다. */
export function ClipPicker({ label, clip, onPick, onRemove, disabled, removable = true }: Props) {
  const id = useId()
  return (
    <div className="admin-sender">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept={VIDEO_TYPES.join(',')}
        className="ig-sr admin-file"
        aria-describedby={`${id}-hint`}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = '' // 같은 파일을 다시 골라도 바뀌게
          if (file) onPick(file)
        }}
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
            {removable ? (
              <Button variant="secondary" size="sm" disabled={disabled} onClick={onRemove}>
                영상 빼기
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <label htmlFor={id} className="admin-dropzone label">
          영상 고르기
        </label>
      )}
      <p id={`${id}-hint`} className="caption admin-muted admin-reset">
        5초를 넘는 영상은 붙지 않아요. mp4 · mov · webm, 30MB 까지.
      </p>
    </div>
  )
}
