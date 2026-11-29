import { appTimezone } from '../common/clock.js';
import { addDays, dateInRange, localTime } from '../common/dates.js';
import { countLines } from '../diaries/diary-rules.js';
import { hal } from '../hal/hal.js';
import { routes } from '../hal/routes.js';
import { type DiaryView, type VideoView, canEdit } from './diaries.service.js';
import type { Video } from '../db/schema.js';
import type { ExchangeView } from './exchanges.service.js';

/** 상태 칩은 하나뿐: 오늘 둘 다 보냈으면 '교환 완료' */
export function exchangeResource(view: ExchangeView) {
  const { exchange, partner, today } = view;
  const completed = today.mineSent && today.partnerSent;
  return hal({
    id: exchange.id,
    partner,
    createdAt: exchange.createdAt,
    lastDiaryAt: view.lastDiaryAt,
    today,
    status: completed ? ('completed' as const) : null,
    statusLabel: completed ? '교환 완료' : null,
  })
    .link(
      'self',
      routes.exchange(exchange.id),
      `${partner.name}님과의 일기 교환`,
    )
    .link(
      'today',
      routes.exchangeDay(exchange.id, today.date),
      '오늘 두 사람의 일기',
    )
    .link(
      'day',
      routes.exchangeDayTemplate(exchange.id),
      '그 날 두 사람의 일기 (date=YYYY-MM-DD)',
    )
    .link(
      'calendar',
      routes.exchangeCalendar(exchange.id),
      '이 교환의 달력 (month=YYYY-MM, 없으면 이번 달)',
    )
    .when(!today.mineSent, (r) =>
      r.action(
        'write',
        'POST',
        routes.exchangeDiaries(exchange.id),
        '오늘 일기 보내기',
      ),
    );
}

export function videoResource({ video, viewerId, diaryId }: VideoView) {
  const mine = video.authorId === viewerId;
  return hal({
    id: video.id,
    date: video.date,
    isMine: mine,
    status: video.status,
    durationMs: video.durationMs,
    recordedAt: video.recordedAt,
    /** 화면에 그대로 쓰는 HH:mm (앱 시간대) */
    time: localTime(video.recordedAt, appTimezone()),
    contentType: video.contentType,
    size: video.size,
  })
    .link('self', routes.video(video.id), '영상')
    .link(
      'day',
      routes.exchangeDay(video.exchangeId, video.date),
      '그 날 두 사람의 일기·영상',
    )
    .when(!!diaryId, (r) =>
      r.link('diary', routes.diary(diaryId!), '같은 날 이 사람의 일기'),
    )
    .when(mine && video.status === 'awaiting_upload', (r) =>
      r.action(
        'upload',
        'PUT',
        routes.videoContent(video.id),
        '영상 바이트 올리기 (본문 = 파일 그대로)',
        {
          type: video.contentType,
        },
      ),
    )
    .when(video.status === 'ready', (r) =>
      r.link('content', routes.videoContent(video.id), '영상 재생', {
        type: video.contentType,
      }),
    )
    .when(mine, (r) =>
      r.action('remove', 'DELETE', routes.video(video.id), '영상 지우기'),
    );
}

export function diaryResource(view: DiaryView, today: string) {
  const { diary, video, author, viewerId } = view;
  const mine = diary.authorId === viewerId;
  return hal({
    id: diary.id,
    date: diary.date,
    body: diary.body,
    lines: countLines(diary.body),
    isMine: mine,
    author,
    createdAt: diary.createdAt,
    updatedAt: diary.updatedAt,
  })
    .link(
      'self',
      routes.diary(diary.id),
      `${author.name}님의 ${diary.date} 일기`,
    )
    .link('exchange', routes.exchange(diary.exchangeId), '교환')
    .link(
      'day',
      routes.exchangeDay(diary.exchangeId, diary.date),
      '그 날 두 사람의 일기',
    )
    .when(canEdit(view, today), (r) =>
      r.action('edit', 'PATCH', routes.diary(diary.id), '오늘 일기 고치기'),
    )
    .when(mine && !video && diary.date === today, (r) =>
      r.action(
        'record',
        'POST',
        routes.dayVideo(diary.exchangeId, diary.date),
        '5초 영상 붙이기',
      ),
    )
    .when(!!video, (r) => r.link('video', routes.video(video!.id), '영상'))
    .embed(
      'video',
      video ? videoResource({ video, viewerId, diaryId: diary.id }) : null,
    );
}

/**
 * 그 날 두 사람의 일기와 영상. 일기와 영상은 따로다: 보낸 쪽 일기만, 찍은 쪽 영상만 들어 있다.
 * 영상을 붙이는 record 는 오늘이고 내 영상이 없을 때 — 내 일기와 상관없다.
 */
export function dayResource(
  exchange: ExchangeView,
  date: string,
  entries: DiaryView[],
  dayVideos: Video[],
  viewerId: string,
  today: string,
) {
  const id = exchange.exchange.id;
  const mine = entries.find((e) => e.diary.authorId === viewerId) ?? null;
  const partner =
    entries.find((e) => e.diary.authorId === exchange.partner.id) ?? null;
  const myVideo = dayVideos.find((v) => v.authorId === viewerId) ?? null;
  const partnerVideo =
    dayVideos.find((v) => v.authorId === exchange.partner.id) ?? null;
  const isToday = date === today;
  const videoView = (video: Video, diary: DiaryView | null) =>
    videoResource({ video, viewerId, diaryId: diary?.diary.id ?? null });
  return hal({
    date,
    isToday,
    exchangeId: id,
    partner: exchange.partner,
    mineSent: !!mine,
    partnerSent: !!partner,
  })
    .link('self', routes.exchangeDay(id, date), `${date} 두 사람의 일기`)
    .link('exchange', routes.exchange(id), '교환')
    .when(dateInRange(addDays(date, -1)), (r) =>
      r.link('prev', routes.exchangeDay(id, addDays(date, -1)), '전날'),
    )
    .when(date < today && dateInRange(addDays(date, 1)), (r) =>
      r.link('next', routes.exchangeDay(id, addDays(date, 1)), '다음 날'),
    )
    .when(!!mine, (r) =>
      r.link('my-diary', routes.diary(mine!.diary.id), '내 일기'),
    )
    .when(!!partner, (r) =>
      r.link(
        'partner-diary',
        routes.diary(partner!.diary.id),
        `${exchange.partner.name}님이 보낸 일기`,
      ),
    )
    .when(!!myVideo, (r) =>
      r.link('my-video', routes.video(myVideo!.id), '내 영상'),
    )
    .when(!!partnerVideo, (r) =>
      r.link(
        'partner-video',
        routes.video(partnerVideo!.id),
        `${exchange.partner.name}님의 영상`,
      ),
    )
    .when(isToday && !mine, (r) =>
      r.action('write', 'POST', routes.exchangeDiaries(id), '오늘 일기 보내기'),
    )
    .when(isToday && !myVideo, (r) =>
      r.action(
        'record',
        'POST',
        routes.dayVideo(id, date),
        '오늘 5초 영상 붙이기',
      ),
    )
    .embed('my-diary', mine ? diaryResource(mine, today) : null)
    .embed('partner-diary', partner ? diaryResource(partner, today) : null)
    .embed('my-video', myVideo ? videoView(myVideo, mine) : null)
    .embed(
      'partner-video',
      partnerVideo ? videoView(partnerVideo, partner) : null,
    );
}
