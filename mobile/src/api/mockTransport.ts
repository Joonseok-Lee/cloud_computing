/**
 * 서버 없이 개발·테스트하는 목 어댑터. 응답은 server/api-spec/examples/*.json (실제 서버 캡처) 그대로다.
 * 상태는 꼭 필요한 만큼만 흉내 낸다: 로그인 여부(Authorization 헤더), 오늘 일기를 썼는지, 영상 업로드.
 */
import type { Request, Response, Transport } from './client';
import rootAnonymous from '../../../server/api-spec/examples/root.anonymous.json';
import rootSignedIn from '../../../server/api-spec/examples/root.signed-in.json';
import token from '../../../server/api-spec/examples/token.json';
import me from '../../../server/api-spec/examples/me.json';
import exchanges from '../../../server/api-spec/examples/exchanges.json';
import exchangeWrite from '../../../server/api-spec/examples/exchange.write-available.json';
import exchangeDone from '../../../server/api-spec/examples/exchange.completed.json';
import dayBoth from '../../../server/api-spec/examples/day.both-sent.json';
import dayPartnerNot from '../../../server/api-spec/examples/day.partner-not-sent.json';
import diaryMine from '../../../server/api-spec/examples/diary.mine-today.json';
import diaryPartner from '../../../server/api-spec/examples/diary.partner.json';
import videoAwaiting from '../../../server/api-spec/examples/video.awaiting-upload.json';
import videoReady from '../../../server/api-spec/examples/video.ready.json';
import calendar from '../../../server/api-spec/examples/calendar.json';
import invitations from '../../../server/api-spec/examples/invitations.json';
import invInviter from '../../../server/api-spec/examples/invitation.inviter-pending.json';
import invGuest from '../../../server/api-spec/examples/invitation.guest-pending.json';
import invInvitee from '../../../server/api-spec/examples/invitation.invitee-pending.json';
import invAccepted from '../../../server/api-spec/examples/invitation.accepted.json';
import settings from '../../../server/api-spec/examples/settings.json';
import notifications from '../../../server/api-spec/examples/notifications.json';

type Handler = (req: Request, m: RegExpMatchArray, s: State) => Response;
type State = { wrote: string | null; settings: typeof settings };

const ok = (body: unknown, status = 200): Response => ({
  status,
  body: JSON.parse(JSON.stringify(body)),
});
const notFound = (): Response => ({
  status: 404,
  body: { statusCode: 404, message: 'Not Found', error: 'Not Found' },
});
const unauthorized = (): Response => ({
  status: 401,
  body: { statusCode: 401, message: 'Unauthorized' },
});

const parse = (req: Request) =>
  typeof req.body === 'string' ? (JSON.parse(req.body) as Record<string, unknown>) : {};

const ended = (status: string) => ({
  ...invInvitee,
  status,
  respondedAt: new Date().toISOString(),
  _links: { self: invInvitee._links.self },
});

const routes: Array<[string, RegExp, Handler, { open?: boolean }?]> = [
  ['GET', /^\/api$/, req => ok(req.headers.Authorization ? rootSignedIn : rootAnonymous), { open: true }],
  ['POST', /^\/api\/auth\/kakao$/, () => ok(token), { open: true }],
  ['GET', /^\/api\/me$/, () => ok(me)],
  ['DELETE', /^\/api\/me$/, () => ({ status: 204, body: null })],
  ['POST', /^\/api\/auth\/logout$/, () => ({ status: 204, body: null })],
  ['GET', /^\/api\/exchanges$/, () => ok(exchanges)],
  ['GET', /^\/api\/exchanges\/[^/]+$/, (_r, _m, s) => ok(s.wrote ? exchangeDone : exchangeWrite)],
  [
    'POST',
    /^\/api\/exchanges\/[^/]+\/diaries$/,
    (req, _m, s) => {
      const { body } = parse(req);
      if (s.wrote) {
        return { status: 409, body: { statusCode: 409, message: '오늘은 이미 보냈어요', error: 'Conflict' } };
      }
      s.wrote = String(body ?? '');
      return ok({ ...diaryMine, body: s.wrote, lines: s.wrote.split('\n').length }, 201);
    },
  ],
  ['GET', /^\/api\/exchanges\/[^/]+\/days\/[\d-]+$/, () => ok(dayBoth)],
  ['GET', /^\/api\/exchanges\/[^/]+\/calendar$/, () => ok(calendar)],
  ['GET', /^\/api\/calendar$/, () => ok(calendar)],
  ['GET', /^\/api\/diaries\/[^/]+$/, () => ok(diaryPartner)],
  [
    'PATCH',
    /^\/api\/diaries\/[^/]+$/,
    req => {
      const { body } = parse(req);
      return ok({ ...diaryMine, body: String(body ?? '') });
    },
  ],
  ['POST', /^\/api\/exchanges\/[^/]+\/days\/[\d-]+\/video$/, () => ok(videoAwaiting, 201)],
  ['GET', /^\/api\/videos\/[^/]+$/, () => ok(videoReady)],
  ['PUT', /^\/api\/videos\/[^/]+\/content$/, () => ok(videoReady)],
  ['DELETE', /^\/api\/videos\/[^/]+$/, () => ({ status: 204, body: null })],
  ['GET', /^\/api\/invitations$/, () => ok(invitations)],
  ['POST', /^\/api\/invitations$/, () => ok(invInviter, 201)],
  [
    'GET',
    /^\/api\/invitations\/[^/]+$/,
    req => ok(req.headers.Authorization ? invInvitee : invGuest),
    { open: true },
  ],
  ['POST', /^\/api\/invitations\/[^/]+\/accept$/, () => ok(invAccepted)],
  ['POST', /^\/api\/invitations\/[^/]+\/decline$/, () => ok(ended('declined'))],
  ['POST', /^\/api\/invitations\/[^/]+\/cancel$/, () => ok(ended('cancelled'))],
  ['GET', /^\/api\/settings$/, (_r, _m, s) => ok(s.settings)],
  [
    'PATCH',
    /^\/api\/settings$/,
    (req, _m, s) => {
      const b = parse(req) as Partial<typeof settings>;
      s.settings = {
        ...s.settings,
        ...(b.name ? { name: b.name } : {}),
        notifications: { ...s.settings.notifications, ...(b.notifications ?? {}) },
      };
      return ok(s.settings);
    },
  ],
  ['GET', /^\/api\/notifications$/, () => ok(notifications)],
];

/** 아직 상대가 안 보낸 날 예시가 필요할 때 (화면 확인용). */
export const examples = { dayBoth, dayPartnerNot, diaryMine, diaryPartner };

export function createMockTransport(o: { delayMs?: number } = {}): Transport {
  const state: State = { wrote: null, settings: JSON.parse(JSON.stringify(settings)) };
  return async req => {
    if (o.delayMs) {
      await new Promise<void>(r => setTimeout(r, o.delayMs));
    }
    const path = req.url.replace(/^https?:\/\/[^/]+/i, '').replace(/\?.*$/, '');
    for (const [method, re, handler, opts] of routes) {
      const m = path.match(re);
      if (m && method === req.method) {
        if (!opts?.open && !req.headers.Authorization) {
          return unauthorized();
        }
        return handler(req, m, state);
      }
    }
    return notFound();
  };
}
