import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readVideoDuration } from './duration'

describe('readVideoDuration', () => {
  const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL }

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:clip')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    URL.createObjectURL = original.create
    URL.revokeObjectURL = original.revoke
    vi.restoreAllMocks()
  })

  /** 파일을 넘기고, 브라우저 대신 그 video 요소에 이벤트를 보낸다 */
  function read(event: 'loadedmetadata' | 'error', duration = 0) {
    const create = vi.spyOn(document, 'createElement')
    const pending = readVideoDuration(new File(['x'], 'clip.mp4', { type: 'video/mp4' }))
    const video = create.mock.results[0].value as HTMLVideoElement
    Object.defineProperty(video, 'duration', { value: duration })
    video.dispatchEvent(new Event(event))
    return { pending, video }
  }

  it('메타데이터의 길이(초)를 ms 로 돌려주고, 만든 주소를 놓아 준다', async () => {
    const { pending, video } = read('loadedmetadata', 4.2)
    await expect(pending).resolves.toBe(4200)
    expect(video.preload).toBe('metadata')
    expect(URL.createObjectURL).toHaveBeenCalledOnce()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip')
  })

  it('길이를 알 수 없으면(Infinity) 실패한다', async () => {
    await expect(read('loadedmetadata', Infinity).pending).rejects.toThrow('영상 길이를 읽지 못했어요')
  })

  it('영상이 아니면(error) 실패하고 주소를 놓아 준다', async () => {
    await expect(read('error').pending).rejects.toThrow('영상 길이를 읽지 못했어요')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip')
  })
})
