import type * as React from 'react';

export type IconName =
  | 'diary' | 'calendar' | 'settings' | 'chevron-left' | 'chevron-right' | 'play' | 'pause' | 'send'
  | 'bell' | 'bell-off' | 'pen' | 'video' | 'user' | 'search' | 'check' | 'plus' | 'moon' | 'lock'
  | 'share' | 'copy';

/** 누르면 무언가 일어나는 것. 화면당 primary 하나, clay 는 관리자 웹 전용. */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'quiet' | 'clay';
  /** md = 48px (touch-android), sm = 36px (control-sm, 관리자 웹 전용) */
  size?: 'md' | 'sm';
  icon?: IconName;
  block?: boolean;
}
export declare function Button(props: ButtonProps): React.ReactElement;

/** 설정 하나를 바로 켜고 끈다. */
export interface SwitchProps {
  /** 스크린 리더용 이름 — 보이는 라벨과 같은 문구 */
  label: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  className?: string;
}
export declare function Switch(props: SwitchProps): React.ReactElement;

/** 교환 완료나 역할 한두 단어. 진행 상태(내 차례 등)는 붙이지 않는다. */
export interface BadgeProps {
  /** leaf = 교환 완료, clay = 관리자, neutral = 사용자 (관리자 웹) */
  tone?: 'neutral' | 'leaf' | 'sun' | 'clay';
  children?: React.ReactNode;
  className?: string;
}
export declare function Badge(props: BadgeProps): React.ReactElement;

/** 달력 하루 칸의 도장. */
export interface StampProps {
  day: number;
  /** both = 꽉 찬 초록 원, one = 금색 반쪽 원, none = 도장 없음 */
  state?: 'both' | 'one' | 'none';
  /** state="one" 일 때 보낸 사람: me = 왼쪽 절반, partner = 오른쪽 절반 */
  who?: 'me' | 'partner';
  today?: boolean;
  selected?: boolean;
  /** 오지 않은 날 — disabled 와 함께 */
  muted?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}
export declare function Stamp(props: StampProps): React.ReactElement;

/** 교환 상대를 나타내는 원. */
export interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'leaf' | 'sun' | 'clay';
  /** 읽지 않은 일기가 있을 때 leaf-strong 링 */
  ring?: boolean;
  /** 바로 옆에 이름이 보이면 true — 스크린 리더가 이름을 두 번 읽지 않게 */
  decorative?: boolean;
  label?: string;
  className?: string;
}
export declare function Avatar(props: AvatarProps): React.ReactElement;

/** 24px 격자 선 아이콘. currentColor 를 따른다. */
export interface IconProps {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  /** 뜻이 아이콘에만 있을 때만 — 스크린 리더가 읽는다 */
  title?: string;
  className?: string;
}
export declare function Icon(props: IconProps): React.ReactElement;

export interface TabItem { key: string; label: string; icon: IconName; badge?: boolean }
/** 맨 아래 세 탭: 교환 · 달력 · 설정. */
export interface TabBarProps {
  active?: string;
  onChange?: (key: string) => void;
  /** 기본: exchange / calendar / settings */
  items?: TabItem[];
  className?: string;
}
export declare function TabBar(props: TabBarProps): React.ReactElement;

/** 교환 탭 목록의 한 줄. */
export interface ExchangeRowProps {
  name: string;
  preview: string;
  time: string;
  /** 오늘 둘 다 보냈을 때만 'done' → 교환 완료 배지 */
  status?: 'done';
  unread?: boolean;
  avatar?: string;
  onClick?: () => void;
  className?: string;
}
export declare function ExchangeRow(props: ExchangeRowProps): React.ReactElement;

/** 설정 탭의 한 줄. <div class="ig-group"> 으로 묶는다. */
export interface SettingsRowProps {
  label: string;
  description?: string;
  icon?: IconName;
  control?: 'chevron' | 'switch';
  /** chevron: 현재 값 */
  value?: string;
  onClick?: () => void;
  /** switch */
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  className?: string;
}
export declare function SettingsRow(props: SettingsRowProps): React.ReactElement;

/** 일기 한 장. 스크롤 없음, 넘치는 입력은 받지 않는다. */
export interface DiaryPageProps {
  date: string;
  author?: string;
  title?: string;
  /** 읽기 모드 본문 */
  body?: string;
  /** 읽기 모드에서 body 가 없을 때 종이 가운데에 보일 한 줄 ("하린 님의 오늘 일기를 기다리고 있어요") */
  emptyText?: string;
  footer?: React.ReactNode;
  editable?: boolean;
  defaultValue?: string;
  onChange?: (text: string) => void;
  placeholder?: string;
  /** 기본 diary-lines (17). 바꾸지 않는다. */
  lines?: number;
  className?: string;
}
export declare function DiaryPage(props: DiaryPageProps): React.ReactElement;

export interface Clip {
  who: 'partner' | 'me';
  name: string;
  src?: string;
  poster?: string;
  /** 촬영·첨부 시각 "HH:mm" (활성 색). 없으면 00:00 을 비활성 색으로 */
  postedAt?: string;
  /** 아직 안 남김: 00:00 비활성. me 는 '눌러서 촬영' 칩이 뜨고 칸 전체가 버튼 */
  empty?: boolean;
  /** 영상이 있는 칸을 누름 → 전체 화면 재생 (웹·와이어프레임은 openHref 로 이동) */
  onOpen?: () => void;
  openHref?: string;
  /** 내 빈 칸을 누름 → 촬영 화면 (웹·와이어프레임은 recordHref 로 이동) */
  onRecord?: () => void;
  recordHref?: string;
  recordLabel?: string;
  /** 전체 화면 머리의 프로필 사진 */
  avatar?: string;
}
/** 일기 상세 둘째 페이지: 상대(위)와 나(아래)의 영상. 영상은 소리 없이 반복 자동 재생. 높이는 감싸는 쪽이 정한다. */
export interface ClipPairProps {
  clips: Clip[];
  className?: string;
}
export declare function ClipPair(props: ClipPairProps): React.ReactElement;

/** 영상 전체 화면. 아래로 끌어 닫기, 좌우로 순서대로(상대 → 나) 넘기기, 끝에서는 탄성으로 되돌아옴. */
export interface ClipViewerProps {
  clips: Clip[];
  /** 처음 보여줄 칸 (0 = 상대) */
  index?: number;
  /** 게시 후 지난 시간 계산용 현재 시각 "HH:mm" — 시 단위 차이로 "n시간" */
  now?: string;
  onClose?: () => void;
  closeHref?: string;
  /** 내 빈 칸으로 넘겼을 때 → 촬영 화면 */
  onRecord?: () => void;
  recordHref?: string;
  className?: string;
}
export declare function ClipViewer(props: ClipViewerProps): React.ReactElement;

/** 달력 탭: 한 상대와의 한 달 도장. */
export interface StampCalendarProps {
  year: number;
  /** 1–12 */
  month: number;
  days?: Record<number, 'both' | 'one-me' | 'one-partner' | 'none'>;
  today?: number;
  selected?: number;
  onSelect?: (day: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
  legend?: boolean;
  className?: string;
}
export declare function StampCalendar(props: StampCalendarProps): React.ReactElement;

/** 한 줄 또는 여러 줄 입력. 일기 본문에는 쓰지 않는다. */
export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'> {
  label?: string;
  hint?: string;
  error?: string;
  multiline?: boolean;
  mono?: boolean;
  className?: string;
}
export declare function TextField(props: TextFieldProps): React.ReactElement;

export interface AdminUser { id: string; name: string; partners: number; lastDiary: string; role: 'user' | 'admin' }
/** 관리자 웹의 사용자 목록. */
export interface UserTableProps {
  users: AdminUser[];
  selected?: string;
  onSend?: (user: AdminUser) => void;
  className?: string;
}
export declare function UserTable(props: UserTableProps): React.ReactElement;

/** 관리자가 바로 보낼 때 받는 사람에게 갈 알림. */
export interface NotificationPickerProps {
  sender?: string;
  value?: 'none' | 'default' | 'custom';
  defaultValue?: 'none' | 'default' | 'custom';
  onChange?: (value: 'none' | 'default' | 'custom') => void;
  defaultText?: string;
  onTextChange?: (text: string) => void;
  legend?: string;
  className?: string;
}
export declare function NotificationPicker(props: NotificationPickerProps): React.ReactElement;

/** 데이터가 없을 때: 여기에 무엇이 생길지 한 줄, 가치 한 줄(선택), 행동 하나. */
export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: IconName;
  actionLabel?: string;
  /** 있으면 행동을 링크로 그린다 */
  actionHref?: string;
  onAction?: () => void;
  actionIcon?: IconName;
  /** primary (기본) · clay (관리자 권한 행동) */
  actionVariant?: 'primary' | 'clay';
  /** 카드·패널 안처럼 좁은 곳 */
  compact?: boolean;
  className?: string;
}
export declare function EmptyState(props: EmptyStateProps): React.ReactElement;

declare global {
  interface Window {
    Ilgi: {
      Button: typeof Button; Switch: typeof Switch; Badge: typeof Badge; Stamp: typeof Stamp;
      Avatar: typeof Avatar; Icon: typeof Icon & { names: IconName[] }; TabBar: typeof TabBar;
      ExchangeRow: typeof ExchangeRow; SettingsRow: typeof SettingsRow;
      DiaryPage: typeof DiaryPage; ClipPair: typeof ClipPair; StampCalendar: typeof StampCalendar;
      TextField: typeof TextField; UserTable: typeof UserTable; NotificationPicker: typeof NotificationPicker;
      EmptyState: typeof EmptyState; ClipViewer: typeof ClipViewer;
    };
  }
}
