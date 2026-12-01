import { z } from 'zod';

/** 일기는 한 장에 17줄, 스크롤하지 않는다 */
export const DIARY_MAX_LINES = 17;
/** 줄마다 길이는 화면이 정하지만, 한 장이 터무니없이 길어지지 않게 */
export const DIARY_MAX_CHARS = 1000;

export function countLines(body: string): number {
  return body.split(/\r\n|\r|\n/).length;
}

export const diaryBodySchema = z
  .string()
  .trim()
  .min(1, '일기가 비어 있어요')
  .max(DIARY_MAX_CHARS, `일기는 ${DIARY_MAX_CHARS}자까지예요`)
  .refine((body) => countLines(body) <= DIARY_MAX_LINES, `일기는 한 장에 ${DIARY_MAX_LINES}줄까지예요`);

export const writeDiarySchema = z.object({ body: diaryBodySchema });
export type WriteDiary = z.infer<typeof writeDiarySchema>;

/** 영상은 5초 이하 */
export const VIDEO_MAX_MS = 5000;
export const VIDEO_MAX_BYTES = 30 * 1024 * 1024;
/** VIDEO_MAX_BYTES 환경 변수로 바꿀 수 있다 (테스트는 작게) */
export function videoMaxBytes(): number {
  const fromEnv = Number(process.env.VIDEO_MAX_BYTES);
  return Number.isInteger(fromEnv) && fromEnv > 0 ? fromEnv : VIDEO_MAX_BYTES;
}
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const;

/** uploading 이 이만큼 머물면 (서버가 죽었거나 끊겼다) 다시 올릴 수 있다 */
export const UPLOAD_STALE_MS = 10 * 60 * 1000;

/** 이 영상 자리에 바이트를 (다시) 올릴 수 있나: 아직 안 올렸거나, 올리다 오래 멈췄을 때 */
export function canUpload(video: { status: string; uploadStartedAt: Date | null }, now: Date): boolean {
  if (video.status === 'awaiting_upload') return true;
  return (
    video.status === 'uploading' &&
    !!video.uploadStartedAt &&
    video.uploadStartedAt.getTime() < now.getTime() - UPLOAD_STALE_MS
  );
}

export const recordVideoSchema = z.object({
  durationMs: z.number().int().positive().max(VIDEO_MAX_MS, '영상은 5초까지예요'),
  /** 촬영(없으면 첨부) 시각 — 화면의 HH:mm 표기에 쓴다 */
  recordedAt: z.iso.datetime({ offset: true }),
  contentType: z.enum(VIDEO_TYPES),
});
export type RecordVideo = z.infer<typeof recordVideoSchema>;
