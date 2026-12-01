import { hasLink } from '../hal/client'
import type { HalClient, Resource } from '../hal/client'
import type { ClipMeta } from './clip'

export type AttachStep = 'record' | 'upload'

export const ATTACH_STEP_TEXT: Record<AttachStep, string> = {
  record: '영상 자리를 만드는 중',
  upload: '영상을 올리는 중',
}

/**
 * 그 날(day) → record → upload. 링크만 따라간다.
 * 이미 만든 영상 자리(existing)가 있으면 그걸 다시 확인해서 이어 올린다.
 */
export async function attachClip(
  client: HalClient,
  openDay: () => Promise<Resource>,
  clip: { file: File; meta: ClipMeta },
  onStep: (step: AttachStep) => void,
  onVideo: (video: Resource) => void,
  existing?: Resource,
): Promise<void> {
  let video = existing ? await client.follow(existing, 'self') : undefined
  if (!video) {
    onStep('record')
    const day = await openDay()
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
