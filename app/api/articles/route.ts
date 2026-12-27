import { eq } from "drizzle-orm";
import { getAdminRequestContext } from "@/lib/auth/admin-session";
import type { PublicArticleType } from "@/lib/content/public-articles";
import { toR2StoragePath } from "@/lib/storage/r2";
import { apiError, apiSuccess, generateSlug } from "@/lib/utils";
import { db } from "@/src";
import { article } from "@/src/db/schema";

async function ensureUniqueArticleSlug(base: string) {
  let slug = generateSlug(base) || crypto.randomUUID().slice(0, 8);
  let counter = 1;

  while (await db.query.article.findFirst({ where: eq(article.slug, slug), columns: { id: true } })) {
    slug = `${generateSlug(base)}-${counter}`;
    counter += 1;
  }

  return slug;
}

export async function POST(request: Request) {
  const context = await getAdminRequestContext();
  if (!context) {
    return apiError("Unauthorized", 401);
  }

  const payload = await request.json();
  const title = String(payload.title ?? "").trim();
  const content = String(payload.content ?? "").trim();
  const excerpt = payload.excerpt ? String(payload.excerpt).trim() : null;
  const coverImage = toR2StoragePath(payload.coverImage);
  const type: PublicArticleType = payload.type === "berita" ? "berita" : "artikel";
  const donationCampaignId = payload.donationCampaignId ? String(payload.donationCampaignId).trim() : null;

  if (title.length < 3 || content.length < 10) {
    return apiError("Data artikel tidak valid.", 400);
  }

  const slug = await ensureUniqueArticleSlug(title);
  const publishedAt = new Date();

  const [created] = await db.insert(article).values({
    id: crypto.randomUUID(),
    title,
    slug,
    excerpt,
    content,
    coverImage,
    type,
    status: "PUBLISHED",
    publishedAt,
    authorId: context.user.id,
    donationCampaignId: type === "berita" ? donationCampaignId : null,
  }).returning();

  return apiSuccess(created, `${type === "berita" ? "Berita" : "Artikel"} berhasil dibuat.`);
}
