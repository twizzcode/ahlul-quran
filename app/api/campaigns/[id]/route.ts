import { eq, inArray } from "drizzle-orm";
import { getAdminRequestContext } from "@/lib/auth/admin-session";
import { deleteFromR2, extractKeyFromUrl, isManagedR2Url, toR2StoragePath } from "@/lib/storage/r2";
import { resolveR2PublicUrl } from "@/lib/storage/public-url";
import { apiError, apiSuccess } from "@/lib/utils";
import { db } from "@/src";
import { article, donation, donationCampaign, gallery } from "@/src/db/schema";

function getManagedCampaignCoverKey(value: string | null | undefined) {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.startsWith("/") || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return null;
  }

  if (isManagedR2Url(trimmed)) {
    return extractKeyFromUrl(trimmed);
  }

  const key = toR2StoragePath(trimmed);
  return key && !/^https?:\/\//i.test(key) ? key : null;
}

async function deleteCampaignCoverIfUnused(value: string | null | undefined, excludeCampaignId?: string) {
  const key = getManagedCampaignCoverKey(value);
  if (!key) return;

  const stillUsed = await db.query.donationCampaign.findFirst({
    where: (table, { and, eq, ne }) =>
      excludeCampaignId
        ? and(eq(table.coverImage, key), ne(table.id, excludeCampaignId))
        : eq(table.coverImage, key),
    columns: { id: true },
  });

  if (stillUsed) return;

  try {
    await deleteFromR2(key);
  } catch (error) {
    console.error("Failed to delete campaign cover from R2:", key, error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getAdminRequestContext();
  if (!context) {
    return apiError("Unauthorized", 401);
  }

  const { id } = await params;
  const payload = await request.json();
  const title = String(payload.title ?? "").trim();
  const description = String(payload.description ?? "").trim();
  const targetAmount = Number(payload.targetAmount);
  const linkedArticleIds = Array.isArray(payload.linkedArticleIds)
    ? payload.linkedArticleIds
        .map((item: unknown) => String(item ?? "").trim())
        .filter(Boolean)
        .slice(0, 20)
    : [];
  const linkedGalleryIds = Array.isArray(payload.linkedGalleryIds)
    ? payload.linkedGalleryIds
        .map((item: unknown) => String(item ?? "").trim())
        .filter(Boolean)
        .slice(0, 20)
    : [];

  if (title.length < 3 || description.length < 10 || !Number.isFinite(targetAmount) || targetAmount < 100000) {
    return apiError("Data kampanye tidak valid.", 400);
  }

  const existing = await db.query.donationCampaign.findFirst({
    where: eq(donationCampaign.id, id),
    columns: { id: true, coverImage: true },
  });
  if (!existing) {
    return apiError("Kampanye tidak ditemukan.", 404);
  }

  const nextCoverImage = toR2StoragePath(payload.coverImage);

  const [updated] = await db.update(donationCampaign).set({
    title,
    description,
    coverImage: nextCoverImage,
    targetAmount,
    isActive: payload.isActive !== false,
    endDate: payload.endDate ? new Date(String(payload.endDate)) : null,
    updatedAt: new Date(),
  }).where(eq(donationCampaign.id, id)).returning();

  if (!updated) {
    return apiError("Kampanye tidak ditemukan.", 404);
  }

  if (getManagedCampaignCoverKey(existing.coverImage) !== getManagedCampaignCoverKey(nextCoverImage)) {
    await deleteCampaignCoverIfUnused(existing.coverImage, id);
  }

  await db
    .update(article)
    .set({ donationCampaignId: null })
    .where(eq(article.donationCampaignId, id));

  if (linkedArticleIds.length > 0) {
    await db
      .update(article)
      .set({ donationCampaignId: id })
      .where(inArray(article.id, linkedArticleIds));
  }

  await db
    .update(gallery)
    .set({ donationCampaignId: null })
    .where(eq(gallery.donationCampaignId, id));

  if (linkedGalleryIds.length > 0) {
    await db
      .update(gallery)
      .set({ donationCampaignId: id })
      .where(inArray(gallery.id, linkedGalleryIds));
  }

  const linkedArticles = linkedArticleIds.length
    ? await db.query.article.findMany({
        where: inArray(article.id, linkedArticleIds),
        columns: {
          id: true,
          title: true,
          slug: true,
          publishedAt: true,
          createdAt: true,
        },
      })
    : [];

  const linkedGalleries = linkedGalleryIds.length
    ? await db.query.gallery.findMany({
        where: inArray(gallery.id, linkedGalleryIds),
        with: {
          images: true,
        },
      })
    : [];

  return apiSuccess({
    ...updated,
    coverImage: resolveR2PublicUrl(updated.coverImage),
    endDate: updated.endDate ? updated.endDate.toISOString() : null,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
    linkedArticles: linkedArticles.map((item) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      publishedAt: (item.publishedAt ?? item.createdAt).toISOString(),
    })),
    linkedGalleries: linkedGalleries.map((item) => ({
      id: item.id,
      title: item.title,
      createdAt: item.createdAt.toISOString(),
      imageCount: item.images.length,
      coverImage: resolveR2PublicUrl(item.images.sort((a, b) => a.order - b.order)[0]?.url),
    })),
  }, "Kampanye berhasil diperbarui.");
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getAdminRequestContext();
  if (!context) {
    return apiError("Unauthorized", 401);
  }

  const { id } = await params;
  const existing = await db.query.donationCampaign.findFirst({
    where: eq(donationCampaign.id, id),
    columns: { id: true, coverImage: true },
  });
  if (!existing) {
    return apiError("Kampanye tidak ditemukan.", 404);
  }

  await db.update(article).set({ donationCampaignId: null }).where(eq(article.donationCampaignId, id));
  await db.delete(donation).where(eq(donation.campaignId, id));
  await db.update(gallery).set({ donationCampaignId: null }).where(eq(gallery.donationCampaignId, id));
  const [deleted] = await db.delete(donationCampaign).where(eq(donationCampaign.id, id)).returning({ id: donationCampaign.id });

  if (!deleted) {
    return apiError("Kampanye tidak ditemukan.", 404);
  }

  await deleteCampaignCoverIfUnused(existing.coverImage, id);

  return apiSuccess({ id }, "Kampanye berhasil dihapus.");
}
