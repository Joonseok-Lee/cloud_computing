import type { Linked, Resource } from '../api/hal';

/** 화면 사이에는 주소를 만들어 넘기지 않는다 — 받은 자원이나 링크의 href 를 그대로 넘긴다. */
export type RootStackParamList = {
  Auth: undefined;
  Tabs: undefined;
  Diary: { href: string; partnerName: string };
  Write: { from: Linked; partnerName: string; date: string };
  Clip: { day: Resource; index: number };
  /** from: record 링크가 있는 그 날 자원. video: 올리다 만 내 영상 (있으면 그 upload 링크로 다시 올린다) */
  Record: { from: Resource; video?: Resource };
  Invite: undefined;
  InviteAccept: { href: string };
  Profile: { settings: Resource };
  DeleteAccount: { settings: Resource };
};

export type TabParamList = {
  Exchanges: undefined;
  Calendar: undefined;
  Settings: undefined;
};

type Names = keyof RootStackParamList | keyof TabParamList;

/** 화면이 쓰는 navigation 의 최소 모양 (테스트는 가짜로 넘긴다). */
export type Nav = {
  navigate: (name: Names, params?: object) => void;
  replace?: (name: Names, params?: object) => void;
  goBack: () => void;
  reset?: (state: object) => void;
  addListener?: (event: 'focus', cb: () => void) => () => void;
  setOptions?: (options: { gestureEnabled?: boolean }) => void;
};

export type ScreenProps<P = undefined> = { navigation: Nav; route: { params: P } };
