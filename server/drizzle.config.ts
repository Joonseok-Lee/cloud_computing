import { defineConfig } from 'drizzle-kit';

// 마이그레이션 만들기: npm run db:generate -- --name=<무엇이 바뀌었나>
// 만든 drizzle/<시각>_<이름>/migration.sql 은 읽어 보고 커밋한다. 서버는 시작할 때 적용한다.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
