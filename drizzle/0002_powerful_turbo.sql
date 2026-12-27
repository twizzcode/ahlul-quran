CREATE INDEX "user_role_idx" ON "user" USING btree ("role");--> statement-breakpoint
CREATE INDEX "article_updatedAt_idx" ON "article" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "donation_campaignId_idx" ON "donation" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "donation_createdAt_idx" ON "donation" USING btree ("created_at");