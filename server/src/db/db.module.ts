import { resolve } from 'node:path';
import { Logger, Module } from '@nestjs/common';
import { DrizzleModule } from '@nestjs/drizzle';
import type { Database } from './database.js';

const logger = new Logger('Database');

function migrationsFolder(): string {
  return resolve(process.env.MIGRATIONS_DIR ?? resolve(process.cwd(), 'drizzle'));
}

/**
 * DATABASE_URL 로 고른다.
 * - postgres://…  운영 (deploy/docker-compose.yml)
 * - memory:       메모리 PGlite — e2e 테스트, Docker 없는 로컬 개발
 * - pglite:<폴더> 파일 PGlite — 껐다 켜도 남는 로컬 개발
 * 어느 쪽이든 시작할 때 drizzle/ 의 마이그레이션을 적용한다.
 */
export async function createDatabase(url = process.env.DATABASE_URL): Promise<Database> {
  if (!url) {
    if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL 이 필요해요');
    logger.warn('DATABASE_URL 이 없어 메모리 DB(PGlite)로 띄워요. 끄면 데이터가 사라져요');
    url = 'memory:';
  }

  if (url === 'memory:' || url.startsWith('pglite:')) {
    // devDependency: 운영 이미지에는 없고, 이 분기로도 오지 않는다
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    const client = url === 'memory:' ? new PGlite() : new PGlite(url.slice('pglite:'.length));
    const db = drizzle({ client });
    await migrate(db, { migrationsFolder: migrationsFolder() });
    return db as unknown as Database;
  }

  const { drizzle } = await import('drizzle-orm/node-postgres');
  const { migrate } = await import('drizzle-orm/node-postgres/migrator');
  const db = drizzle({ connection: url });
  await migrate(db, { migrationsFolder: migrationsFolder() });
  return db;
}

@Module({
  imports: [
    DrizzleModule.forRootAsync({
      useFactory: async () => ({ db: await createDatabase() }),
    }),
  ],
})
export class DbModule {}
