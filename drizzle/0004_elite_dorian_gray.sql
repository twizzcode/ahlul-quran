ALTER TABLE "article" DROP CONSTRAINT IF EXISTS "article_category_id_article_category_id_fk";--> statement-breakpoint
ALTER TABLE "article" DROP COLUMN IF EXISTS "category_id";--> statement-breakpoint
DROP TABLE "article_category" CASCADE;