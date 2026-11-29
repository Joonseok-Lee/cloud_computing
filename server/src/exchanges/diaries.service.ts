import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, lt, or } from 'drizzle-orm';
import { Clock } from '../common/clock.js';
import type { Database } from '../db/database.js';
import { isUniqueViolation } from '../db/errors.js';
import {
  type Diary,
  type Video,
  diaries,
  users,
  videos,
} from '../db/schema.js';
import { type RecordVideo, videoMaxBytes } from '../diaries/diary-rules.js';
import { routes } from '../hal/routes.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import {
  type ByteRange,
  type StagedUpload,
  VideoStorage,
  discardBody,
} from '../videos/video-storage.js';
import { RateLimiter } from '../common/rate-limit.js';
import {
  type ExchangeView,
  ExchangesService,
  sameDayVideo,
} from './exchanges.service.js';

/** uploading 이 이만큼 머물면 (서버가 죽었거나 끊겼다) 다시 올릴 수 있다 */
const UPLOAD_STALE_MS = 10 * 60 * 1000;

export interface DiaryView {
  diary: Diary;
  video: Video | null;
  author: { id: string; name: string };
  exchange: ExchangeView;
  viewerId: string;
}

@Injectable()
export class DiariesService {
  /** 영상 올리기·붙이기는 사용자마다 10분에 20번까지 */
  private readonly uploads = new RateLimiter(
    Number(process.env.UPLOAD_LIMIT ?? 20),
    10 * 60 * 1000,
  );
  private readonly records = new RateLimiter(
    Number(process.env.UPLOAD_LIMIT ?? 20),
    10 * 60 * 1000,
  );

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly exchanges: ExchangesService,
    private readonly notifications: NotificationsService,
    private readonly storage: VideoStorage,
    private readonly clock: Clock,
  ) {}

  /** 오늘 한 장. 같은 날 두 번은 409 */
  async write(
    userId: string,
    exchangeId: string,
    body: string,
  ): Promise<DiaryView> {
    const exchange = await this.exchanges.getFor(userId, exchangeId);
    let diary: Diary;
    try {
      [diary] = await this.db
        .insert(diaries)
        .values({
          exchangeId,
          authorId: userId,
          date: this.clock.today(),
          body,
        })
        .returning();
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('오늘 일기는 이미 보냈어요');
      throw error;
    }
    const author = await this.authorOf(userId);
    await this.notifications.notify(
      exchange.partner.id,
      'partner-diary',
      `${author.name}님이 오늘 일기를 보냈어요`,
      routes.exchangeDay(exchangeId, diary.date),
    );
    return this.get(userId, diary.id);
  }

  /** 내 교환의 일기만 보인다. 남의 것은 404 */
  async get(userId: string, diaryId: string): Promise<DiaryView> {
    const [row] = await this.db
      .select({ diary: diaries, video: videos })
      .from(diaries)
      .leftJoin(videos, sameDayVideo)
      .where(eq(diaries.id, diaryId));
    if (!row) throw new NotFoundException('일기를 찾을 수 없어요');
    const exchange = await this.exchanges
      .getFor(userId, row.diary.exchangeId)
      .catch(() => {
        throw new NotFoundException('일기를 찾을 수 없어요');
      });
    return {
      ...row,
      author: await this.authorOf(row.diary.authorId),
      exchange,
      viewerId: userId,
    };
  }

  /** 오늘 쓴 내 일기만 고친다 */
  async edit(
    userId: string,
    diaryId: string,
    body: string,
  ): Promise<DiaryView> {
    const view = await this.get(userId, diaryId);
    if (!canEdit(view, this.clock.today()))
      throw new ForbiddenException('오늘 쓴 내 일기만 고칠 수 있어요');
    await this.db
      .update(diaries)
      .set({ body, updatedAt: this.clock.now() })
      .where(eq(diaries.id, diaryId));
    return this.get(userId, diaryId);
  }

  /**
   * 그 날 내 영상 자리를 만든다 (메타데이터 먼저, 바이트는 upload 링크로).
   * 내 일기와 상관없다: 일기 없이 영상만 붙일 수 있고, 나중에 쓴 일기가 이 영상을 보여 준다. 오늘만.
   */
  async record(
    userId: string,
    exchangeId: string,
    date: string,
    input: RecordVideo,
  ): Promise<VideoView> {
    await this.exchanges.getFor(userId, exchangeId);
    if (date !== this.clock.today())
      throw new ForbiddenException('영상은 오늘 칸에만 붙일 수 있어요');
    this.records.take(userId);
    try {
      const [video] = await this.db
        .insert(videos)
        .values({
          exchangeId,
          authorId: userId,
          date,
          durationMs: input.durationMs,
          recordedAt: new Date(input.recordedAt),
          contentType: input.contentType,
          storageKey: randomUUID(),
        })
        .returning();
      return { video, viewerId: userId, diaryId: await this.diaryIdOf(video) };
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('그 날 내 영상은 이미 있어요');
      throw error;
    }
  }

  /** 그 교환의 두 사람만 본다. 남의 것은 404 */
  async video(userId: string, videoId: string): Promise<VideoView> {
    const [row] = await this.db
      .select()
      .from(videos)
      .where(eq(videos.id, videoId));
    if (!row) throw new NotFoundException('영상을 찾을 수 없어요');
    await this.exchanges.getFor(userId, row.exchangeId).catch(() => {
      throw new NotFoundException('영상을 찾을 수 없어요');
    });
    return { video: row, viewerId: userId, diaryId: await this.diaryIdOf(row) };
  }

  /** 그 날 영상 작성자의 일기 (있으면) */
  private async diaryIdOf(video: Video): Promise<string | null> {
    const [diary] = await this.db
      .select({ id: diaries.id })
      .from(diaries)
      .where(
        and(
          eq(diaries.exchangeId, video.exchangeId),
          eq(diaries.authorId, video.authorId),
          eq(diaries.date, video.date),
        ),
      );
    return diary?.id ?? null;
  }

  /**
   * 바이트는 업로드마다 임시 파일로 받고, DB 에서 awaiting_upload → ready 를 이긴 쪽만 보이게 한다.
   * 동시에 두 번 올리거나 올리는 중에 지워도 파일이 섞이거나 고아로 남지 않는다.
   */
  async upload(
    userId: string,
    videoId: string,
    headers: { contentType?: string; contentLength?: string },
    body: Readable,
  ): Promise<VideoView> {
    try {
      const view = await this.video(userId, videoId);
      if (view.video.authorId !== userId)
        throw new ForbiddenException('내 영상만 올릴 수 있어요');
      if (
        headers.contentType?.split(';')[0].trim() !== view.video.contentType
      ) {
        throw new UnsupportedMediaTypeException(
          `Content-Type 은 ${view.video.contentType} 이어야 해요`,
        );
      }
      const limit = videoMaxBytes();
      if (Number(headers.contentLength) > limit)
        throw new PayloadTooLargeException('영상 파일이 너무 커요');
      this.uploads.take(userId);

      // 바이트를 받기 전에 자리부터 잡는다: 동시에 온 다른 요청은 디스크에 쓰기 전에 409
      const now = this.clock.now();
      const stale = new Date(now.getTime() - UPLOAD_STALE_MS);
      const [claimed] = await this.db
        .update(videos)
        .set({ status: 'uploading', uploadStartedAt: now })
        .where(
          and(
            eq(videos.id, videoId),
            or(
              eq(videos.status, 'awaiting_upload'),
              and(
                eq(videos.status, 'uploading'),
                lt(videos.uploadStartedAt, stale),
              ),
            ),
          ),
        )
        .returning();
      if (!claimed)
        throw new ConflictException('이미 올렸거나 올리는 중인 영상이에요');

      const release = () =>
        this.db
          .update(videos)
          .set({ status: 'awaiting_upload', uploadStartedAt: null, size: null })
          .where(and(eq(videos.id, videoId), eq(videos.status, 'uploading')));

      let staged: StagedUpload;
      try {
        staged = await this.storage.save(claimed.storageKey, body, limit);
      } catch (error) {
        await release();
        throw error;
      }
      const [video] = await this.db
        .update(videos)
        .set({ status: 'ready', size: staged.size, uploadStartedAt: null })
        .where(and(eq(videos.id, videoId), eq(videos.status, 'uploading')))
        .returning();
      if (!video) {
        // 올리는 사이에 영상이 지워졌다
        await staged.discard();
        throw new ConflictException('올리는 사이에 지운 영상이에요');
      }
      try {
        await staged.commit();
      } catch (error) {
        // 파일을 못 옮겼으면 다시 올릴 수 있게 되돌린다 (ready 인데 파일이 없는 상태를 남기지 않는다)
        await this.db
          .update(videos)
          .set({ status: 'awaiting_upload', size: null })
          .where(eq(videos.id, videoId));
        await staged.discard();
        throw error;
      }
      // 옮기는 사이에 영상이 지워졌으면 방금 옮긴 파일도 지운다 (고아 파일 막기)
      const [still] = await this.db
        .select({ id: videos.id })
        .from(videos)
        .where(eq(videos.id, videoId));
      if (!still) await this.storage.remove(view.video.storageKey);
      return { ...view, video };
    } catch (error) {
      // 읽지 않은 본문은 버린다: 연결을 끊지 않고 오류 응답이 닿게 (상한까지만)
      if (!body.readableEnded) discardBody(body, videoMaxBytes());
      throw error;
    }
  }

  /** 재생할 영상과 크기. 파일이 없으면 404 */
  async content(userId: string, videoId: string) {
    const { video } = await this.video(userId, videoId);
    if (video.status !== 'ready')
      throw new NotFoundException('아직 올리지 않은 영상이에요');
    return { video, size: await this.storage.size(video.storageKey) };
  }

  openContent(storageKey: string, range?: ByteRange) {
    return this.storage.open(storageKey, range);
  }

  async removeVideo(userId: string, videoId: string): Promise<void> {
    const view = await this.video(userId, videoId);
    if (view.video.authorId !== userId)
      throw new ForbiddenException('내 영상만 지울 수 있어요');
    await this.db.delete(videos).where(eq(videos.id, videoId));
    await this.storage.remove(view.video.storageKey);
  }

  private async authorOf(userId: string) {
    const [author] = await this.db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(eq(users.id, userId));
    return author ?? { id: userId, name: '' };
  }
}

export interface VideoView {
  video: Video;
  viewerId: string;
  /** 그 날 작성자의 일기 (없으면 null) */
  diaryId: string | null;
}

export function canEdit(view: DiaryView, today: string): boolean {
  return view.diary.authorId === view.viewerId && view.diary.date === today;
}
