import { eq } from "drizzle-orm";
import { getAdminRequestContext } from "@/lib/auth/admin-session";
import {
  deleteUnusedArticleAssets,
  getRemovedArticleAssetUrls,
} from "@/lib/content/article-assets";
import type { PublicArticleType } from "@/lib/content/public-articles";
import { toR2StoragePath } from "@/lib/storage/r2";
import { apiError, apiSuccess } from "@/lib/utils";
import { db } from "@/src";
import { article } from "@/src/db/schema";

export async function DELETE(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const context = await getAdminRequestContext();
  if (!context) {
    return apiError("Unauthorized", 401);
  }

  const { slug } = await params;
  const existing = await db.query.article.findFirst({ where: eq(article.slug, slug) });
  if (!existing) {
    return apiError("Artikel tidak ditemukan.", 404);
  }

  const [deleted] = await db
    .delete(article)
    .where(eq(article.slug, slug))
    .returning({ id: article.id });

  if (!deleted) {
    return apiError("Artikel tidak ditemukan.", 404);
  }

  await deleteUnusedArticleAssets(
    getRemovedArticleAssetUrls(existing, { coverImage: null, content: null }),
    existing.id,
  );

  return apiSuccess({ id: deleted.id }, "Artikel berhasil dihapus.");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const context = await getAdminRequestContext();
  if (!context) {
    return apiError("Unauthorized", 401);
  }

  const { slug } = await params;
  const existing = await db.query.article.findFirst({ where: eq(article.slug, slug) });
  if (!existing) {
    return apiError("Artikel tidak ditemukan.", 404);
  }

  const payload = await request.json();
  const title = String(payload.title ?? "").trim();
  const content = String(payload.content ?? "").trim();
  const excerpt = payload.excerpt ? String(payload.excerpt).trim() : null;
  const coverImage = toR2StoragePath(payload.coverImage);
  const type: PublicArticleType = payload.type === "berita" ? "berita" : "artikel";

  if (title.length < 3 || content.length < 10) {
    return apiError("Data artikel tidak valid.", 400);
  }

  const [updated] = await db.update(article).set({
    title,
    excerpt,
    content,
    coverImage,
    type,
    donationCampaignId: type === "berita" ? (payload.donationCampaignId ? String(payload.donationCampaignId).trim() : null) : null,
    updatedAt: new Date(),
  }).where(eq(article.slug, slug)).returning();

  await deleteUnusedArticleAssets(
    getRemovedArticleAssetUrls(existing, { coverImage, content }),
    existing.id,
  );

  return apiSuccess(updated, `${type === "berita" ? "Berita" : "Artikel"} berhasil diperbarui.`);
}
