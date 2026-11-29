import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  /** 카카오 회원번호. 사용자는 카카오로만 로그인한다. 관리자 계정만 비어 있다 */
  kakaoId: text('kakao_id').unique(),
  /** 카카오가 검증된 이메일을 줄 때만 (참고용, 로그인에 쓰지 않는다) */
  email: text(),
  name: text().notNull(),
  role: text().$type<'user' | 'admin'>().notNull().default('user'),
  /** 알림 종류별 켜고 끄기. 없는 키는 켜짐 */
  notificationPrefs: jsonb('notification_prefs')
    .$type<Record<string, boolean>>()
    .notNull()
    .default({}),
  /** 토큰에 넣는 버전. 로그아웃하면 올려서 그 전 토큰을 모두 끊는다 */
  tokenVersion: integer('token_version').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** 1:1 교환. 같은 두 사람 사이에 하나만 — userA < userB 로 순서를 정해 둔다 */
export const exchanges = pgTable(
  'exchanges',
  {
    id: uuid().primaryKey().defaultRandom(),
    userA: uuid('user_a')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userB: uuid('user_b')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique('exchanges_pair_unique').on(t.userA, t.userB),
    check('exchanges_pair_order', sql`${t.userA} < ${t.userB}`),
    index('exchanges_user_b_idx').on(t.userB),
  ],
);

export const invitations = pgTable(
  'invitations',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** 공유 링크에 들어가는 추측할 수 없는 값 */
    code: text().notNull().unique(),
    inviterId: uuid('inviter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    responderId: uuid('responder_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    status: text()
      .$type<'pending' | 'accepted' | 'declined' | 'cancelled'>()
      .notNull()
      .default('pending'),
    exchangeId: uuid('exchange_id').references(() => exchanges.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (t) => [index('invitations_inviter_idx').on(t.inviterId, t.createdAt)],
);

/** 하루 한 장: 교환·작성자·날짜마다 하나 */
export const diaries = pgTable(
  'diaries',
  {
    id: uuid().primaryKey().defaultRandom(),
    exchangeId: uuid('exchange_id')
      .notNull()
      .references(() => exchanges.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: date({ mode: 'string' }).notNull(),
    body: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique('diaries_one_per_day').on(t.exchangeId, t.authorId, t.date),
    index('diaries_exchange_date_idx').on(t.exchangeId, t.date),
  ],
);

/**
 * 그 날 한 사람의 영상 하나 (5초 이하): 교환·작성자·날짜마다 하나. 일기와 따로 있을 수 있다.
 * 그 날 그 사람의 일기가 있으면 그 일기의 영상으로 보인다. 메타데이터 먼저, 바이트는 upload 링크로.
 */
export const videos = pgTable(
  'videos',
  {
    id: uuid().primaryKey().defaultRandom(),
    exchangeId: uuid('exchange_id')
      .notNull()
      .references(() => exchanges.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: date({ mode: 'string' }).notNull(),
    durationMs: integer('duration_ms').notNull(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull(),
    contentType: text('content_type').notNull(),
    status: text()
      .$type<'awaiting_upload' | 'uploading' | 'ready'>()
      .notNull()
      .default('awaiting_upload'),
    /** 올리기를 시작한 시각 (uploading 이 오래 머물면 다시 올릴 수 있게) */
    uploadStartedAt: timestamp('upload_started_at', { withTimezone: true }),
    size: integer(),
    storageKey: text('storage_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique('videos_one_per_day').on(t.exchangeId, t.authorId, t.date)],
);

/** 관리자가 고른 '보낼 알림'. 행이 없으면 켜짐 */
export const notificationToggles = pgTable('notification_toggles', {
  type: text().primaryKey(),
  enabled: boolean().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** 사용자에게 쌓이는 알림. 푸시 발송은 이걸 읽어 나중에 붙인다 */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text().notNull(),
    message: text().notNull(),
    /** 눌렀을 때 갈 API 자원 */
    targetHref: text('target_href'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type Exchange = typeof exchanges.$inferSelect;
export type Invitation = typeof invitations.$inferSelect;
export type Diary = typeof diaries.$inferSelect;
export type Video = typeof videos.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
