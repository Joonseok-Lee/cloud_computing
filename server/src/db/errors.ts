/** drizzle 은 드라이버 오류를 감싼다 — cause 를 따라가며 Postgres 고유 제약 위반(23505)을 찾는다 */
export function isUniqueViolation(error: unknown): boolean {
  for (let e = error as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.code === '23505') return true;
  }
  return false;
}
