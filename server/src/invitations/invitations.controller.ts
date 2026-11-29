import type { Request } from 'express';
import { Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { hal } from '../hal/hal.js';
import { absolute, routes } from '../hal/routes.js';
import type { AuthUser } from '../users/user.js';
import { type InvitationView, InvitationsService } from './invitations.service.js';

const codeParam = z.string().regex(/^[\w-]{10,64}$/, '잘못된 초대장 주소예요');

const origin = (req: Request) => `${req.protocol}://${req.get('host')}`;

/**
 * 보는 사람에 따라 행동이 다르다.
 * - 보낸 사람, 대기 중: share · cancel
 * - 로그인한 다른 사람, 대기 중: accept · decline
 * - 로그인 안 한 사람, 대기 중: kakao-login (하고 나서 같은 링크를 다시 연다)
 * - 수락됨: 두 사람에게 exchange
 */
export function invitationResource(view: InvitationView, viewer: AuthUser | null, req: Request) {
  const { invitation, inviter } = view;
  const pending = invitation.status === 'pending';
  const isInviter = viewer?.id === invitation.inviterId;
  const isResponder = !!viewer && viewer.id === invitation.responderId;
  return hal({
    code: invitation.code,
    title: '일기 교환 초대장',
    status: invitation.status,
    inviter,
    createdAt: invitation.createdAt,
    respondedAt: invitation.respondedAt,
  })
    .link('self', routes.invitation(invitation.code), `${inviter.name}님의 일기 교환 초대장`)
    .when(isInviter && pending, (r) =>
      r
        .link('share', absolute(routes.invitation(invitation.code), origin(req)), '상대에게 보낼 초대장 링크')
        .action('cancel', 'POST', routes.invitationCancel(invitation.code), '초대 거둬들이기'),
    )
    .when(!!viewer && !isInviter && pending, (r) =>
      r
        .action('accept', 'POST', routes.invitationAccept(invitation.code), '초대 수락하고 일기 교환 시작')
        .action('decline', 'POST', routes.invitationDecline(invitation.code), '초대 거절'),
    )
    .when(!viewer && pending, (r) =>
      r.action('kakao-login', 'POST', routes.kakaoLogin(), '카카오로 시작하고 이 링크를 다시 열기'),
    )
    .when(invitation.status === 'accepted' && !!invitation.exchangeId && (isInviter || isResponder), (r) =>
      r.link('exchange', routes.exchange(invitation.exchangeId!), '시작된 일기 교환'),
    );
}

@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Req() req: Request) {
    const sent = await this.invitations.sentBy(user.id);
    return hal({ total: sent.total })
      .link('self', routes.invitations(), '내가 보낸 초대장 (최근 50개)')
      .action('create', 'POST', routes.invitations(), '일기 교환 초대장 만들기')
      .embed(
        'invitations',
        sent.items.map((v) => invitationResource(v, user, req)),
      );
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return invitationResource(await this.invitations.create(user.id), user, req);
  }

  /** 공유 링크가 가리키는 곳. 로그인 안 해도 열린다 */
  @Get(':code')
  @Authenticate({ optional: true })
  async get(@CurrentUser() user: AuthUser | null, @Param('code', { schema: codeParam }) code: string, @Req() req: Request) {
    return invitationResource(await this.invitations.get(code), user, req);
  }

  @Post(':code/accept')
  @HttpCode(200)
  async accept(@CurrentUser() user: AuthUser, @Param('code', { schema: codeParam }) code: string, @Req() req: Request) {
    return invitationResource(await this.invitations.accept(user.id, code), user, req);
  }

  @Post(':code/decline')
  @HttpCode(200)
  async decline(@CurrentUser() user: AuthUser, @Param('code', { schema: codeParam }) code: string, @Req() req: Request) {
    return invitationResource(await this.invitations.decline(user.id, code), user, req);
  }

  @Post(':code/cancel')
  @HttpCode(200)
  async cancel(@CurrentUser() user: AuthUser, @Param('code', { schema: codeParam }) code: string, @Req() req: Request) {
    return invitationResource(await this.invitations.cancel(user.id, code), user, req);
  }
}
