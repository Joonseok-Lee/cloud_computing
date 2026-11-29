import { Platform } from 'react-native';

/**
 * 디자인 시스템 토큰 (일기 교환 디자인 시스템 tokens.json → RN 테마).
 * 원본 팔레트 green · sunlight · terracotta · linen 만 쓴다. 화면은 의미 토큰(colors.*)만 쓴다.
 */
export const palette = {
  'green-10': '#012200',
  'green-20': '#043900',
  'green-30': '#15520b',
  'green-40': '#2f6b23',
  'green-50': '#488539',
  'green-60': '#61a050',
  'green-70': '#6ead5c',
  'green-80': '#95d781',
  'green-90': '#b1f49a',
  'green-95': '#cbffb7',
  'green-99': '#f7ffee',
  'sunlight-10': '#291800',
  'sunlight-20': '#452b00',
  'sunlight-30': '#614006',
  'sunlight-40': '#7c571e',
  'sunlight-50': '#987034',
  'sunlight-60': '#b4894b',
  'sunlight-70': '#d1a362',
  'sunlight-80': '#efbe7a',
  'sunlight-90': '#ffddb2',
  'sunlight-95': '#ffeedc',
  'sunlight-99': '#fffbff',
  'terracotta-10': '#331200',
  'terracotta-20': '#4d260d',
  'terracotta-30': '#683b21',
  'terracotta-40': '#845236',
  'terracotta-50': '#a06a4d',
  'terracotta-60': '#bd8364',
  'terracotta-70': '#db9d7c',
  'terracotta-80': '#f9b895',
  'terracotta-90': '#ffdbca',
  'terracotta-95': '#ffede5',
  'terracotta-99': '#fffbff',
  'linen-10': '#1e1b13',
  'linen-20': '#333027',
  'linen-30': '#4a473c',
  'linen-40': '#625e53',
  'linen-50': '#7b776b',
  'linen-60': '#959084',
  'linen-70': '#b0ab9e',
  'linen-80': '#ccc6b9',
  'linen-90': '#e9e2d4',
  'linen-95': '#f7f0e2',
  'linen-99': '#fffbff',
  'sage-mist': '#dde5d4',
} as const;

const p: Record<keyof typeof palette, string> = palette;

const light = {
  surface: p['linen-95'],
  surfaceRaised: p['linen-99'],
  line: p['linen-90'],
  lineStrong: p['linen-50'],
  ink: p['linen-20'],
  inkMuted: p['linen-40'],
  leaf: p['green-70'],
  onLeaf: p['green-10'],
  leafStrong: p['green-40'],
  onLeafStrong: '#ffffff',
  leafSoft: p['sage-mist'],
  sun: p['sunlight-80'],
  onSun: p['sunlight-20'],
  sunStrong: p['sunlight-40'],
  sunSoft: p['sunlight-90'],
  clay: p['terracotta-60'],
  onClay: p['terracotta-10'],
  clayStrong: p['terracotta-30'],
  claySoft: p['terracotta-90'],
  stampBoth: p['green-70'],
  stampBothRing: p['green-40'],
  stampOne: p['sunlight-80'],
  stampOnePale: p['sunlight-95'],
  stampOneRing: p['sunlight-40'],
  scrim: '#1e1b13b3',
  onScrim: p['linen-99'],
  onScrimTrack: '#fffbff59',
  glass: '#fffbffb3',
  glassEdge: '#fffbff80',
  glassHighlight: '#fffbffe6',
  shadow: p['linen-20'],
  /** 영상 칸 바탕 (두 테마 같음) */
  clipPartner: p['terracotta-40'],
  clipMine: p['green-40'],
  clipEmpty: p['linen-20'],
  clipEmptyHover: p['linen-30'],
  clipOff: p['linen-60'],
  viewer: p['linen-10'],
  camera: p['linen-30'],
};


export type Colors = typeof light;

const dark: Colors = {
  ...light,
  surface: p['linen-10'],
  surfaceRaised: p['linen-20'],
  line: p['linen-30'],
  lineStrong: p['linen-60'],
  ink: p['linen-90'],
  inkMuted: p['linen-70'],
  leafStrong: p['green-80'],
  onLeafStrong: p['green-20'],
  leafSoft: p['green-20'],
  stampBothRing: p['green-80'],
  sunStrong: p['sunlight-80'],
  stampOneRing: p['sunlight-80'],
  sunSoft: p['sunlight-20'],
  clayStrong: p['terracotta-80'],
  claySoft: p['terracotta-20'],
  stampOnePale: p['sunlight-90'],
  glass: '#333027b3',
  glassEdge: '#fffbff1a',
  glassHighlight: '#fffbff33',
  shadow: p['linen-10'],
};

export const themes = { light, dark };

export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  12: 48,
} as const;

export const radius = { sm: 8, md: 12, lg: 20, full: 9999 } as const;

export const size = {
  touchIos: 44,
  touchAndroid: 48,
  controlSm: 36,
  tabBar: 64,
  avatarSm: 32,
  avatarMd: 52,
  avatarLg: 80,
  avatarViewer: 38,
  stamp: 36,
  diaryPaperWidth: 335,
} as const;

export const DIARY_LINES = 17;
export const CLIP_SECONDS = 5;
export const LINE_HEIGHT = 28;

/** Pretendard 한 벌. iOS 는 PostScript 이름, Android 는 assets/fonts 파일 이름으로 찾는다 — 둘이 같다. */
export const font = {
  regular: 'Pretendard-Regular',
  medium: 'Pretendard-Medium',
  semibold: 'Pretendard-SemiBold',
  bold: 'Pretendard-Bold',
  /** 기기 기본 고정폭 (iOS Menlo · Android monospace) */
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
} as const;

export const type = {
  display: { fontFamily: font.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.56 },
  diaryTitle: { fontFamily: font.semibold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2 },
  diaryBody: { fontFamily: font.regular, fontSize: 16, lineHeight: LINE_HEIGHT, letterSpacing: -0.16 },
  title: { fontFamily: font.semibold, fontSize: 18, lineHeight: 26, letterSpacing: -0.18 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  tab: { fontFamily: font.semibold, fontSize: 11, lineHeight: 14 },
  mono: { fontFamily: font.mono, fontSize: 13, lineHeight: 20, fontWeight: '500' as const },
  clipTime: {
    fontFamily: font.semibold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 0.56,
    fontVariant: ['tabular-nums' as const],
  },
} as const;

export const motion = {
  page: 280,
  toggle: 200,
  close: 260,
  bounce: 500,
  dragCloseThreshold: 140,
  edgeResistance: 0.15,
} as const;
