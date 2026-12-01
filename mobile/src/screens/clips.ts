/** 그 날(day) 자원에서 영상 칸 두 개(상대 → 나)를 만든다. 재생 주소는 영상의 content 링크에서만. */
import type { Client } from '../api/client';
import { embeddedOne, hasLink, type Resource } from '../api/hal';
import type { Clip } from '../components/Clip';

/** 그 날(day) 자원의 rel · _embedded 이름 */
export const MY_DIARY = 'my-diary';
export const PARTNER_DIARY = 'partner-diary';
export const MY_VIDEO = 'my-video';
export const PARTNER_VIDEO = 'partner-video';

/** uploading: 누군가 올리는 중 (그동안 upload 링크 없음), 실패하면 awaiting_upload 로 돌아간다 */
export type Video = Resource<{ status: 'awaiting_upload' | 'uploading' | 'ready'; time: string; durationMs: number }>;
export type Diary = Resource<{
  id: string;
  date: string;
  body: string;
  isMine: boolean;
  author: { id: string; name: string };
  createdAt: string;
}>;
export type Day = Resource<{
  date: string;
  isToday: boolean;
  partner: { id: string; name: string };
  mineSent: boolean;
  partnerSent: boolean;
}>;

async function clipOf(client: Client, who: Clip['who'], name: string, video?: Video): Promise<Clip> {
  if (!video || video.status !== 'ready' || !hasLink(video, 'content')) {
    return { who, name, empty: true };
  }
  return { who, name, postedAt: video.time, source: await client.media(video, 'content') };
}

/** 영상을 받기 전에 바로 그리는 빈 칸 두 개 (상대 → 나). 둘째 장이 비어 보이지 않게. */
export function emptyClips(day: Day): Clip[] {
  return [
    { who: 'partner', name: day.partner.name, empty: true },
    { who: 'me', name: '나', empty: true },
  ];
}

/** 영상은 일기와 따로 — 그 날의 partner-video · my-video (일기를 안 썼어도 있을 수 있다). */
export async function clipsOf(client: Client, day: Day): Promise<Clip[]> {
  return Promise.all([
    clipOf(client, 'partner', day.partner.name, embeddedOne<Video>(day, PARTNER_VIDEO)),
    clipOf(client, 'me', '나', embeddedOne<Video>(day, MY_VIDEO)),
  ]);
}

/**
 * 촬영할 수 있나 (내 일기를 썼는지와 상관없다):
 *  - 그 날 자원에 record 링크가 있으면 (오늘이고 내 영상이 아직 없을 때) 그 날에 붙인다.
 *  - 올리다 만 내 영상(awaiting_upload)에 upload 링크가 있으면 그 영상으로 다시 올린다.
 */
export function recordable(day: Day): { from: Day; video?: Video } | undefined {
  if (hasLink(day, 'record')) {
    return { from: day };
  }
  const video = embeddedOne<Video>(day, MY_VIDEO);
  if (video && video.status === 'awaiting_upload' && hasLink(video, 'upload')) {
    return { from: day, video };
  }
  return undefined;
}
