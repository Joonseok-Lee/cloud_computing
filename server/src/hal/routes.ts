/**
 * 이 API 의 모든 주소. 서버만 주소를 안다 — 클라이언트는 응답의 링크를 따라갈 뿐이다.
 * 컨트롤러 경로(@Controller/@Get)와 여기가 어긋나면 e2e 테스트가 링크를 못 따라가 깨진다.
 */
const API = '/api';

const withMonth = (base: string, month?: string) => (month ? `${base}?month=${month}` : `${base}{?month}`);

export const routes = {
  root: () => API,
  health: () => `${API}/health`,

  kakaoLogin: () => `${API}/auth/kakao`,
  logout: () => `${API}/auth/logout`,

  me: () => `${API}/me`,
  settings: () => `${API}/settings`,
  notifications: () => `${API}/notifications`,

  exchanges: () => `${API}/exchanges`,
  exchange: (id: string) => `${API}/exchanges/${id}`,
  exchangeDiaries: (id: string) => `${API}/exchanges/${id}/diaries`,
  exchangeDay: (id: string, date: string) => `${API}/exchanges/${id}/days/${date}`,
  exchangeDayTemplate: (id: string) => `${API}/exchanges/${id}/days/{date}`,
  /** 그 날 내 영상 자리 (record) */
  dayVideo: (id: string, date: string) => `${API}/exchanges/${id}/days/${date}/video`,
  exchangeCalendar: (id: string, month?: string) => withMonth(`${API}/exchanges/${id}/calendar`, month),
  calendar: (month?: string) => withMonth(`${API}/calendar`, month),

  diary: (id: string) => `${API}/diaries/${id}`,
  video: (id: string) => `${API}/videos/${id}`,
  videoContent: (id: string) => `${API}/videos/${id}/content`,

  invitations: () => `${API}/invitations`,
  invitation: (code: string) => `${API}/invitations/${code}`,
  invitationAccept: (code: string) => `${API}/invitations/${code}/accept`,
  invitationDecline: (code: string) => `${API}/invitations/${code}/decline`,
  invitationCancel: (code: string) => `${API}/invitations/${code}/cancel`,

  admin: () => `${API}/admin`,
  adminUsers: (page?: number) => (page ? `${API}/admin/users?page=${page}` : `${API}/admin/users`),
  adminUser: (id: string) => `${API}/admin/users/${id}`,
  adminUserDiaries: (id: string) => `${API}/admin/users/${id}/diaries`,
  adminUserVideos: (id: string) => `${API}/admin/users/${id}/videos`,
  adminNotifications: () => `${API}/admin/notifications`,
  adminNotification: (type: string) => `${API}/admin/notifications/${type}`,
  adminNotificationEnable: (type: string) => `${API}/admin/notifications/${type}/enable`,
  adminNotificationDisable: (type: string) => `${API}/admin/notifications/${type}/disable`,
};

/** 공유 링크처럼 앱 밖으로 나가는 주소는 절대 주소로. PUBLIC_URL(예: https://diary.example.com) */
export function absolute(path: string, fallbackOrigin: string): string {
  const origin = (process.env.PUBLIC_URL ?? fallbackOrigin).replace(/\/+$/, '');
  return `${origin}${path}`;
}
