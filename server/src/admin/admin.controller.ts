import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { assertAdmin } from '../auth/admin.js';
import { Clock } from '../common/clock.js';
import { uuidParam } from '../common/params.js';
import {
  type RecordVideo,
  type WriteDiary,
  canUpload,
  recordVideoSchema,
  writeDiarySchema,
} from '../diaries/diary-rules.js';
import { DiariesService } from '../exchanges/diaries.service.js';
import { ExchangesService } from '../exchanges/exchanges.service.js';
import { diaryResource, videoResource } from '../exchanges/representations.js';
import { hal } from '../hal/hal.js';
import { routes } from '../hal/routes.js';
import { NOTIFICATION_TYPES, type NotificationType, isNotificationType } from '../notifications/notification-types.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { AuthUser } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';

const PAGE_SIZE = 20;
const pageQuery = z.coerce.number().int().min(1).default(1);
const typeParam = z.string().refine(isNotificationType, '없는 알림 종류예요');

@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: UsersRepository,
    private readonly exchanges: ExchangesService,
    private readonly diaries: DiariesService,
    private readonly notifications: NotificationsService,
    private readonly clock: Clock,
  ) {}

  @Get()
  root(@CurrentUser() admin: AuthUser) {
    assertAdmin(admin);
    return hal({})
      .link('self', routes.admin(), '관리자')
      .link('users', routes.adminUsers(), '전체 사용자')
      .link('notifications', routes.adminNotifications(), '보낼 알림 고르기');
  }

  @Get('users')
  async list(@CurrentUser() admin: AuthUser, @Query('page', { schema: pageQuery }) page: number) {
    assertAdmin(admin);
    const { items, total } = await this.users.page(page, PAGE_SIZE);
    const rows = await Promise.all(items.map((u) => this.userResource(admin, u)));
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    return hal({ total, page, pages })
      .link('self', routes.adminUsers(page), `전체 사용자 ${page}/${pages}쪽`)
      .link('admin', routes.admin(), '관리자')
      .when(page > 1, (r) => r.link('prev', routes.adminUsers(page - 1), '앞 쪽'))
      .when(page < pages, (r) => r.link('next', routes.adminUsers(page + 1), '다음 쪽'))
      .embed('users', rows);
  }

  @Get('users/:id')
  async user(@CurrentUser() admin: AuthUser, @Param('id', { schema: uuidParam }) id: string) {
    assertAdmin(admin);
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException('사용자를 찾을 수 없어요');
    return this.userResource(admin, user);
  }

  /** 공유 링크 · 수락 없이 바로 일기를 보낸다 — 관리자와 그 사용자의 교환이 없으면 만든다 */
  @Post('users/:id/diaries')
  async sendDiary(
    @CurrentUser() admin: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: writeDiarySchema }) body: WriteDiary,
  ) {
    assertAdmin(admin);
    const exchange = await this.exchangeWith(admin, id);
    return diaryResource(await this.diaries.write(admin.id, exchange.id, body.body), this.clock.today());
  }

  /**
   * 오늘 5초 영상 자리를 바로 만든다 (앱의 record 와 같다) — 교환이 없으면 만든다.
   * 바이트는 응답의 upload 링크로 올린다. 일기와 따로라 일기 없이 영상만 보낼 수 있다.
   */
  @Post('users/:id/videos')
  async sendVideo(
    @CurrentUser() admin: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: recordVideoSchema }) body: RecordVideo,
  ) {
    assertAdmin(admin);
    const exchange = await this.exchangeWith(admin, id);
    return videoResource(await this.diaries.record(admin.id, exchange.id, this.clock.today(), body));
  }

  @Get('notifications')
  async notificationTypes(@CurrentUser() admin: AuthUser) {
    assertAdmin(admin);
    const enabled = await this.notifications.enabledTypes();
    return hal({ total: NOTIFICATION_TYPES.length })
      .link('self', routes.adminNotifications(), '보낼 알림 고르기')
      .link('admin', routes.admin(), '관리자')
      .embed(
        'notifications',
        NOTIFICATION_TYPES.map((t) => notificationTypeResource(t.type, enabled.get(t.type) ?? true)),
      );
  }

  @Get('notifications/:type')
  async notificationType(@CurrentUser() admin: AuthUser, @Param('type', { schema: typeParam }) type: NotificationType) {
    assertAdmin(admin);
    const enabled = await this.notifications.enabledTypes();
    return notificationTypeResource(type, enabled.get(type) ?? true);
  }

  @Post('notifications/:type/enable')
  @HttpCode(200)
  async enable(@CurrentUser() admin: AuthUser, @Param('type', { schema: typeParam }) type: NotificationType) {
    assertAdmin(admin);
    await this.notifications.setEnabled(type, true);
    return notificationTypeResource(type, true);
  }

  @Post('notifications/:type/disable')
  @HttpCode(200)
  async disable(@CurrentUser() admin: AuthUser, @Param('type', { schema: typeParam }) type: NotificationType) {
    assertAdmin(admin);
    await this.notifications.setEnabled(type, false);
    return notificationTypeResource(type, false);
  }

  /** 받는 사람과의 교환. 없는 사용자면 404, 자기 자신이면 400, 교환이 없으면 만든다 */
  private async exchangeWith(admin: AuthUser, id: string) {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException('사용자를 찾을 수 없어요');
    // 찾은 뒤에 비교한다: uuid 는 대소문자를 가리지 않아 주소의 id 문자열로는 자기 자신을 못 거른다
    if (user.id === admin.id) throw new BadRequestException('자기 자신에게는 보낼 수 없어요');
    return this.exchanges.ensureBetween(admin.id, user.id);
  }

  /**
   * 자기 자신이 아니면: 오늘 일기를 아직 안 보냈으면 send-diary, 오늘 영상을 아직 안 보냈으면 send-video.
   * 오늘 영상 자리는 만들었는데 바이트를 못 올렸으면(다시 올릴 수 있으면) today-video 로 그 자리를 준다 —
   * upload 로 이어 올리거나 remove 로 지우고 send-video 를 다시 받는다.
   */
  private async userResource(admin: AuthUser, user: AuthUser) {
    const exchange = user.id === admin.id ? null : await this.exchanges.findBetween(admin.id, user.id);
    const today = exchange ? await this.exchanges.day(exchange.id, this.clock.today()) : null;
    const myDiary = today?.diaries.find((d) => d.diary.authorId === admin.id) ?? null;
    const myVideo = today?.videos.find((v) => v.authorId === admin.id) ?? null;
    const unfinished = myVideo && canUpload(myVideo, this.clock.now()) ? myVideo : null;
    return hal({ id: user.id, email: user.email, name: user.name, role: user.role, createdAt: user.createdAt })
      .link('self', routes.adminUser(user.id), user.email ? `${user.name} (${user.email})` : user.name)
      .when(!!exchange, (r) => r.link('exchange', routes.exchange(exchange!.id), '이 사용자와의 교환'))
      .when(user.id !== admin.id && !myDiary, (r) =>
        r.action('send-diary', 'POST', routes.adminUserDiaries(user.id), '초대 없이 바로 오늘 일기 보내기'),
      )
      .when(user.id !== admin.id && !myVideo, (r) =>
        r.action('send-video', 'POST', routes.adminUserVideos(user.id), '초대 없이 바로 오늘 5초 영상 보내기'),
      )
      .when(!!unfinished, (r) =>
        r.link('today-video', routes.video(unfinished!.id), '오늘 보내다 만 영상 (upload 로 이어 올리기)'),
      )
      .embed(
        'today-video',
        unfinished
          ? videoResource({ video: unfinished, viewerId: admin.id, diaryId: myDiary?.diary.id ?? null })
          : null,
      );
  }
}

function notificationTypeResource(type: NotificationType, enabled: boolean) {
  const { title } = NOTIFICATION_TYPES.find((t) => t.type === type)!;
  return hal({ type, title, enabled })
    .link('self', routes.adminNotification(type), title)
    .when(enabled, (r) => r.action('disable', 'POST', routes.adminNotificationDisable(type), '이 알림 보내지 않기'))
    .when(!enabled, (r) => r.action('enable', 'POST', routes.adminNotificationEnable(type), '이 알림 보내기'));
}
