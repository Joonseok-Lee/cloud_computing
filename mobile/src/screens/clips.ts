/** 그 날(day) 자원에서 영상 칸 두 개(상대 → 나)를 만든다. 재생 주소는 영상의 content 링크에서만. */
import type { Client } from '../api/client';
import { embeddedOne, hasLink, type Resource } from '../api/hal';
import type { Clip } from '../components/Clip';

/** 그 날(day) 자원의 rel · _embedded 이름 */
export const MY_DIARY = 'my-diary';
export const PARTNER_DIARY = 'partner-diary';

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

async function clipOf(client: Client, who: Clip['who'], name: string, diary?: Diary): Promise<Clip> {
  const video = embeddedOne<Video>(diary, 'video');
  if (!video || video.status !== 'ready' || !hasLink(video, 'content')) {
    return { who, name, empty: true };
  }
  return { who, name, postedAt: video.time, source: await client.media(video, 'content') };
}

export async function clipsOf(client: Client, day: Day): Promise<Clip[]> {
  const partner = embeddedOne<Diary>(day, PARTNER_DIARY);
  const mine = embeddedOne<Diary>(day, MY_DIARY);
  return Promise.all([
    clipOf(client, 'partner', day.partner.name, partner),
    clipOf(client, 'me', '나', mine),
  ]);
}

/**
 * 촬영할 수 있나: 내 일기에 record 링크가 있거나,
 * 올리다 만 내 영상(awaiting_upload)에 upload 링크가 있을 때 (그때는 그 영상으로 다시 올린다).
 */
export function recordable(day: Day): { diary: Diary; video?: Video } | undefined {
  const mine = embeddedOne<Diary>(day, MY_DIARY);
  if (!mine) {
    return undefined;
  }
  if (hasLink(mine, 'record')) {
    return { diary: mine };
  }
  const video = embeddedOne<Video>(mine, 'video');
  if (video && video.status === 'awaiting_upload' && hasLink(video, 'upload')) {
    return { diary: mine, video };
  }
  return undefined;
}
