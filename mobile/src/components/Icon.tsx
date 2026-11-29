/**
 * 선 아이콘 한 벌 (24px 격자, 1.75 선, 둥근 끝, 글자색). 이동 표시에만 쓴다:
 * 뒤로, 달 넘김, 탭 바, 설정 줄 끝 '>'.
 */
import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type Part =
  | ['path', { d: string; fill?: 'currentColor' }]
  | ['rect', { x: number; y: number; width: number; height: number; rx: number }]
  | ['circle', { cx: number; cy: number; r: number }];

const ICONS = {
  diary: [
    ['path', { d: 'M3 5.5c2.6-1.1 5.6-1 9 1 3.4-2 6.4-2.1 9-1V19c-2.6-1.1-5.6-1-9 1-3.4-2-6.4-2.1-9-1z' }],
    ['path', { d: 'M12 6.5V20' }],
  ],
  calendar: [
    ['rect', { x: 3.5, y: 5, width: 17, height: 15.5, rx: 3 }],
    ['path', { d: 'M3.5 10h17M8 3v4M16 3v4' }],
  ],
  settings: [
    ['path', { d: 'M4 7h9M17 7h3M4 17h3M11 17h9' }],
    ['circle', { cx: 15, cy: 7, r: 2 }],
    ['circle', { cx: 9, cy: 17, r: 2 }],
  ],
  'chevron-right': [['path', { d: 'M9.5 6l6 6-6 6' }]],
  'chevron-left': [['path', { d: 'M14.5 6l-6 6 6 6' }]],
} satisfies Record<string, Part[]>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 24,
  color,
  strokeWidth = 1.75,
  title,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** 뜻이 아이콘에만 있을 때만 — 스크린 리더가 읽는다 */
  title?: string;
}) {
  const parts: Part[] = ICONS[name];
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={!!title}
      accessibilityLabel={title}
      accessibilityElementsHidden={!title}
      importantForAccessibility={title ? 'yes' : 'no-hide-descendants'}
    >
      {parts.map((pt, i) => {
        if (pt[0] === 'path') {
          return <Path key={i} d={pt[1].d} fill={pt[1].fill ? color : 'none'} />;
        }
        if (pt[0] === 'rect') {
          return <Rect key={i} {...pt[1]} />;
        }
        return <Circle key={i} {...pt[1]} />;
      })}
    </Svg>
  );
}
