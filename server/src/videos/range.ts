import type { ByteRange } from './video-storage.js';

/**
 * Range: bytes=… 하나만 읽는다 (RFC 9110). iOS AVPlayer 는 이것으로 영상을 나눠 받는다.
 * - null: Range 가 없거나 모양이 다름 → 전체(200)
 * - 'unsatisfiable': 파일 밖 → 416
 */
export function parseRange(header: string | undefined, size: number): ByteRange | 'unsatisfiable' | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  if (m[1] === '') {
    // bytes=-N: 끝에서 N 바이트
    const suffix = Number(m[2]);
    if (suffix === 0 || size === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || start > end) return 'unsatisfiable';
  return { start, end };
}
