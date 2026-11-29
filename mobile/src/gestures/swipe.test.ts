import { HESITATE_MS, QUICK_PX, createSwipe } from './swipe';

const W = 390;

describe('좌우 넘김 판정', () => {
  it('망설이지 않으면 아주 짧게 밀어도 그 자리에서 바로 넘어가고, 햅틱도 바로', () => {
    const s = createSwipe({ width: W, canGo: () => true });
    s.start(200, 0);
    expect(s.move(200 - (QUICK_PX - 1), 16)).toEqual({ type: 'drag', dx: -(QUICK_PX - 1) });
    expect(s.axis()).toBe('x');
    expect(s.move(200 - QUICK_PX, 32)).toEqual({ type: 'commit', dir: 1, haptic: 'now' });
    // 넘어간 뒤의 움직임·손 떼기는 아무 일도 하지 않는다
    expect(s.move(100, 48)).toEqual({ type: 'none' });
    expect(s.release(100, 60)).toEqual({ type: 'none' });
  });

  it('오른쪽으로 밀면 이전(-1)', () => {
    const s = createSwipe({ width: W, canGo: () => true });
    s.start(100, 0);
    expect(s.move(100 + QUICK_PX, 20)).toEqual({ type: 'commit', dir: -1, haptic: 'now' });
  });

  it('누른 채 잠깐 멈췄다가 밀면 망설임 → 손가락을 따라오기만 하고, 50% 를 넘겨 떼야 넘어간다 (햅틱은 뗄 때)', () => {
    const s = createSwipe({ width: W, canGo: () => true });
    s.start(300, 0);
    expect(s.move(300 - 40, HESITATE_MS + 10)).toEqual({ type: 'drag', dx: -40 });
    expect(s.hesitated()).toBe(true);
    expect(s.move(300 - 150, HESITATE_MS + 100)).toEqual({ type: 'drag', dx: -150 });
    expect(s.release(300 - 150, HESITATE_MS + 120)).toEqual({ type: 'settle' });

    s.start(300, 1000);
    s.move(296, 1000 + HESITATE_MS + 5);
    s.move(300 - W / 2 - 1, 1000 + HESITATE_MS + 80);
    expect(s.release(300 - W / 2 - 1, 1000 + HESITATE_MS + 90)).toEqual({ type: 'commit', dir: 1, haptic: 'release' });
  });

  it('밀다가 중간에 멈추면 그때부터 망설임 (작은 떨림은 멈춤으로 본다)', () => {
    const s = createSwipe({ width: W, canGo: () => true, quickPx: 60 });
    s.start(300, 0);
    s.move(280, 20); // 아직 빠른 넘김 거리 전
    s.move(279, 20 + HESITATE_MS + 1); // 1px 떨림 + 멈춤
    expect(s.hesitated()).toBe(true);
    expect(s.move(200, 400)).toEqual({ type: 'drag', dx: -100 });
    expect(s.release(200, 420)).toEqual({ type: 'settle' });
  });

  it('뗄 때까지 멈춰 있다가 떼도 망설임으로 본다', () => {
    const s = createSwipe({ width: W, canGo: () => true, quickPx: 60 });
    s.start(300, 0);
    s.move(270, 20);
    expect(s.release(270, 20 + HESITATE_MS + 50)).toEqual({ type: 'settle' });
  });

  it('갈 곳이 없는 쪽은 15% 만 따라오고 넘어가지 않는다, 햅틱 없음', () => {
    const s = createSwipe({ width: W, canGo: dir => dir === 1 });
    s.start(100, 0);
    expect(s.move(100 + 100, 16)).toEqual({ type: 'drag', dx: 15, edge: true });
    expect(s.release(200, 30)).toEqual({ type: 'bounce' });
  });

  it('세로 움직임이 더 크면 가로 넘김이 아니다', () => {
    const s = createSwipe({ width: W, canGo: () => true });
    s.start(100, 0, 100);
    expect(s.move(100 - QUICK_PX, 16, 100 + QUICK_PX * 3)).toEqual({ type: 'none' });
    expect(s.axis()).toBe('y');
    expect(s.release(100 - QUICK_PX, 30)).toEqual({ type: 'none' });
  });
});
