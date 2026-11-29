-- 영상을 일기가 아니라 (교환, 작성자, 날짜)에 붙인다. 있는 영상은 연결된 일기에서 값을 채운다.
ALTER TABLE "videos" ADD COLUMN "exchange_id" uuid;--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN "author_id" uuid;--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN "date" date;--> statement-breakpoint
UPDATE "videos" AS v SET "exchange_id" = d."exchange_id", "author_id" = d."author_id", "date" = d."date" FROM "diaries" AS d WHERE d."id" = v."diary_id";--> statement-breakpoint
DELETE FROM "videos" WHERE "exchange_id" IS NULL;--> statement-breakpoint
ALTER TABLE "videos" ALTER COLUMN "exchange_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "videos" ALTER COLUMN "author_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "videos" ALTER COLUMN "date" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "videos" DROP CONSTRAINT "videos_diary_id_diaries_id_fkey";--> statement-breakpoint
ALTER TABLE "videos" DROP CONSTRAINT "videos_diary_id_key";--> statement-breakpoint
ALTER TABLE "videos" DROP COLUMN "diary_id";--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_one_per_day" UNIQUE("exchange_id","author_id","date");--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_exchange_id_exchanges_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchanges"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_author_id_users_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE;
