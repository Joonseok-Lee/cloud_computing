/**
 * 좌우 넘김 판정 (일기 상세 두 장, 영상 전체 화면 상대 ↔ 나).
 *
 * - 망설이지 않은 손짓: 아주 짧게(QUICK_PX) 밀어도 그 자리에서 바로 넘어가고, 햅틱도 바로.
 * - 망설임: 손가락이 HESITATE_MS 넘게 멈춘 순간부터. 그때부터는 손가락을 따라오기만 하고,
 *   화면 가로의 50% 를 넘겨 손을 뗐을 때만 넘어간다. 햅틱은 손을 뗄 때로 미룬다.
 * - 갈 곳이 없는 쪽: 15% 만 따라오다 탄성으로 돌아온다. 햅틱 없음.
 *
 * 시각은 터치 이벤트의 timestamp(ms) 를 그대로 받는다 — 타이머 없이 순수하게 판정한다.
 */
export const HESITATE_MS = 150;
export const QUICK_PX = 10;
/** 이보다 작은 떨림은 멈춘 것으로 본다 */
export const STILL_PX = 3;
export const HESITANT_RATIO = 0.5;
export const EDGE_RESISTANCE = 0.15;
/** 이만큼 움직이면 가로·세로를 정한다 (QUICK_PX 보다 작다) */
const AXIS_SLOP = 6;

export type Dir = 1 | -1;

export type SwipeStep =
  | { type: 'none' }
  | { type: 'drag'; dx: number; edge?: true }
  | { type: 'commit'; dir: Dir; haptic: 'now' | 'release' }
  | { type: 'settle' }
  | { type: 'bounce' };

export function createSwipe(o: {
  width: number;
  /** dir 쪽(1 = 다음, -1 = 이전)으로 갈 수 있나 */
  canGo: (dir: Dir) => boolean;
  quickPx?: number;
}) {
  const quick = o.quickPx ?? QUICK_PX;
  let x0 = 0;
  let y0 = 0;
  let anchor = { x: 0, t: 0 };
  let axis: 'x' | 'y' | null = null;
  let hesitated = false;
  let done = false;
  let active = false;

  /** 마지막으로 의미 있게 움직인 뒤로 HESITATE_MS 가 지났으면 망설인 것 */
  function track(x: number, t: number) {
    if (t - anchor.t >= HESITATE_MS) {
      hesitated = true;
    }
    if (Math.abs(x - anchor.x) >= STILL_PX) {
      anchor = { x, t };
    }
  }

  const dirOf = (dx: number): Dir => (dx < 0 ? 1 : -1);

  return {
    start(x: number, t: number, y = 0) {
      x0 = x;
      y0 = y;
      anchor = { x, t };
      axis = null;
      hesitated = false;
      done = false;
      active = true;
    },

    move(x: number, t: number, y = y0): SwipeStep {
      if (!active || done || axis === 'y') {
        return { type: 'none' };
      }
      const dx = x - x0;
      const dy = y - y0;
      track(x, t);
      if (!axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_SLOP) {
          return { type: 'drag', dx: 0 };
        }
        axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        if (axis === 'y') {
          return { type: 'none' };
        }
      }
      if (dx === 0) {
        return { type: 'drag', dx: 0 };
      }
      const dir = dirOf(dx);
      if (!o.canGo(dir)) {
        return { type: 'drag', dx: dx * EDGE_RESISTANCE, edge: true };
      }
      if (!hesitated && Math.abs(dx) >= quick) {
        done = true;
        return { type: 'commit', dir, haptic: 'now' };
      }
      return { type: 'drag', dx };
    },

    release(x: number, t: number): SwipeStep {
      if (!active || done) {
        active = false;
        return { type: 'none' };
      }
      active = false;
      if (axis === 'y') {
        return { type: 'none' };
      }
      track(x, t);
      const dx = x - x0;
      if (dx === 0) {
        return { type: 'settle' };
      }
      const dir = dirOf(dx);
      if (!o.canGo(dir)) {
        return { type: 'bounce' };
      }
      if (hesitated && Math.abs(dx) >= o.width * HESITANT_RATIO) {
        return { type: 'commit', dir, haptic: 'release' };
      }
      return { type: 'settle' };
    },

    hesitated: () => hesitated,
    axis: () => axis,
    /** 지금 가로 넘김을 하고 있나 (세로로 판정되면 false) */
    horizontal: () => active && axis !== 'y',
  };
}
