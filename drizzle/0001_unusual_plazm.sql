ALTER TABLE "donation" DROP CONSTRAINT "donation_campaign_id_donation_campaign_id_fk";
--> statement-breakpoint
ALTER TABLE "donation" ADD CONSTRAINT "donation_campaign_id_donation_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."donation_campaign"("id") ON DELETE cascade ON UPDATE no action;