/** ClipPair · ClipViewer 가 함께 쓰는 영상 칸 하나. 순서는 상대 → 나. */
export type Clip = {
  who: 'partner' | 'me';
  name: string;
  /** 촬영·첨부 시각 "HH:mm". 없으면 00:00 을 비활성 색으로 */
  postedAt?: string;
  /** 아직 안 남김 */
  empty?: boolean;
  /** <Video source> — 주소와 Bearer 헤더 */
  source?: { uri: string; headers?: Record<string, string> };
  avatar?: string;
  /** 영상이 있는 칸을 누름 → 전체 화면 */
  onOpen?: () => void;
  /** 내 빈 칸을 누름 → 촬영 (record 링크가 있을 때만 넘긴다) */
  onRecord?: () => void;
};

export const hasVideo = (c?: Clip) => !!c && !c.empty && !!c.postedAt;
