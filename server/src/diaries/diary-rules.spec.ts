import { DIARY_MAX_LINES, countLines, diaryBodySchema } from './diary-rules.js';

describe('일기 본문 규칙', () => {
  it('한 장은 17줄이다', () => {
    expect(DIARY_MAX_LINES).toBe(17);
  });

  it('줄 수는 줄바꿈으로 센다 (\\r\\n 도 한 줄)', () => {
    expect(countLines('한 줄')).toBe(1);
    expect(countLines('하나\n둘\r\n셋')).toBe(3);
  });

  it('17줄은 받고 18줄은 거절한다', () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `${i + 1}번째 줄`).join('\n');
    expect(diaryBodySchema.safeParse(lines(17)).success).toBe(true);
    const result = diaryBodySchema.safeParse(lines(18));
    expect(result.success).toBe(false);
  });

  it('글자 수는 코드 포인트로 센다 (이모지 하나 = 1자)', () => {
    expect(diaryBodySchema.safeParse('😀'.repeat(1000)).success).toBe(true);
    expect(diaryBodySchema.safeParse('😀'.repeat(1001)).success).toBe(false);
  });

  it('빈 본문은 거절한다', () => {
    expect(diaryBodySchema.safeParse('   ').success).toBe(false);
  });
});
