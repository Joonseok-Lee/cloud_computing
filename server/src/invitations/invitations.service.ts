import { randomBytes } from 'node:crypto';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq } from 'drizzle-orm';
import { Clock } from '../common/clock.js';
import type { Database } from '../db/database.js';
import { type Invitation, invitations, users } from '../db/schema.js';
import { ExchangesService } from '../exchanges/exchanges.service.js';
import { routes } from '../hal/routes.js';
import { NotificationsService } from '../notifications/notifications.service.js';

export interface InvitationView {
  invitation: Invitation;
  inviter: { id: string; name: string };
}

@Injectable()
export class InvitationsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly exchanges: ExchangesService,
    private readonly notifications: NotificationsService,
    private readonly clock: Clock,
  ) {}

  async create(inviterId: string): Promise<InvitationView> {
    const code = randomBytes(18).toString('base64url');
    await this.db.insert(invitations).values({ code, inviterId });
    return this.get(code);
  }

  /** 보낸 초대장 전체 개수와 최근 50개 */
  async sentBy(inviterId: string): Promise<{ items: InvitationView[]; total: number }> {
    const rows = await this.db
      .select({ invitation: invitations, inviter: { id: users.id, name: users.name } })
      .from(invitations)
      .innerJoin(users, eq(users.id, invitations.inviterId))
      .where(eq(invitations.inviterId, inviterId))
      .orderBy(desc(invitations.createdAt))
      .limit(50);
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(invitations)
      .where(eq(invitations.inviterId, inviterId));
    return { items: rows, total };
  }

  async get(code: string): Promise<InvitationView> {
    const [row] = await this.db
      .select({ invitation: invitations, inviter: { id: users.id, name: users.name } })
      .from(invitations)
      .innerJoin(users, eq(users.id, invitations.inviterId))
      .where(eq(invitations.code, code));
    if (!row) throw new NotFoundException('초대장을 찾을 수 없어요');
    return row;
  }

  /**
   * 먼저 초대장을 '대기 중일 때만' 가져가고, 같은 트랜잭션에서 교환을 만든다.
   * 동시에 둘이 수락해도 한 사람만 이기고, 진 쪽에는 교환이 생기지 않는다.
   */
  async accept(userId: string, code: string): Promise<InvitationView> {
    const { invitation, inviter } = await this.respondable(userId, code);
    const exchange = await this.db.transaction(async (tx) => {
      await this.settle(code, { status: 'accepted', responderId: userId }, tx as unknown as Database);
      const created = await this.exchanges.ensureBetween(invitation.inviterId, userId, tx as unknown as Database);
      await tx.update(invitations).set({ exchangeId: created.id }).where(eq(invitations.code, code));
      return created;
    });
    await this.notifications.notify(
      inviter.id,
      'invitation-accepted',
      `${await this.nameOf(userId)}님이 일기 교환 초대를 수락했어요`,
      routes.exchange(exchange.id),
    );
    return this.get(code);
  }

  async decline(userId: string, code: string): Promise<InvitationView> {
    const { inviter } = await this.respondable(userId, code);
    await this.settle(code, { status: 'declined', responderId: userId });
    await this.notifications.notify(
      inviter.id,
      'invitation-declined',
      `${await this.nameOf(userId)}님이 일기 교환 초대를 거절했어요`,
      routes.invitation(code),
    );
    return this.get(code);
  }

  async cancel(userId: string, code: string): Promise<InvitationView> {
    const view = await this.get(code);
    if (view.invitation.inviterId !== userId) throw new ForbiddenException('보낸 사람만 거둬들일 수 있어요');
    await this.settle(code, { status: 'cancelled' });
    return this.get(code);
  }

  private async respondable(userId: string, code: string): Promise<InvitationView> {
    const view = await this.get(code);
    if (view.invitation.inviterId === userId) throw new ForbiddenException('내가 보낸 초대장이에요');
    if (view.invitation.status !== 'pending') throw new ConflictException('이미 끝난 초대장이에요');
    return view;
  }

  /** 대기 중일 때만 바뀐다 — 동시에 두 번 눌러도 한 번만 */
  private async settle(code: string, changes: Partial<Invitation>, tx: Database = this.db): Promise<void> {
    const [updated] = await tx
      .update(invitations)
      .set({ ...changes, respondedAt: this.clock.now() })
      .where(and(eq(invitations.code, code), eq(invitations.status, 'pending')))
      .returning({ id: invitations.id });
    if (!updated) throw new ConflictException('이미 끝난 초대장이에요');
  }

  private async nameOf(userId: string): Promise<string> {
    const [u] = await this.db.select({ name: users.name }).from(users).where(eq(users.id, userId));
    return u?.name ?? '';
  }
}
