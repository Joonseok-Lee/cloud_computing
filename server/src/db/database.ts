import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

/**
 * 주입되는 DB 타입. 운영은 node-postgres, 로컬·테스트는 PGlite(같은 Postgres 문법)로
 * 같은 쿼리를 돌린다 — 둘 다 drizzle 의 pg 방언이라 이 타입 하나로 쓴다.
 */
export type Database = NodePgDatabase;
