/** 보낼 수 있는 알림 종류. 관리자가 켜고 끄고, 사용자는 켜진 것 중에서 고른다 */
export const NOTIFICATION_TYPES = [
  { type: 'partner-diary', title: '상대가 일기를 보냈을 때' },
  { type: 'invitation-accepted', title: '내 초대를 상대가 수락했을 때' },
  { type: 'invitation-declined', title: '내 초대를 상대가 거절했을 때' },
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number]['type'];

export function isNotificationType(value: string): value is NotificationType {
  return NOTIFICATION_TYPES.some((t) => t.type === value);
}
