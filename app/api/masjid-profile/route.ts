import { eq } from "drizzle-orm";
import { getAdminRequestContext } from "@/lib/auth/admin-session";
import {
  isMasjidProfileSchemaMismatchError,
  normalizeMasjidProfile,
} from "@/lib/masjid/masjid-profile";
import { deleteFromR2, toR2StoragePath } from "@/lib/storage/r2";
import { UPLOAD_FOLDERS } from "@/lib/storage/upload-folders";
import { apiError, apiSuccess } from "@/lib/utils";
import { db } from "@/src";
import { masjidProfile } from "@/src/db/schema";

const PROFILE_ID = "main";

function getRemovedManagedImagePaths(previous: string[], next: string[], folder: string) {
  const nextSet = new Set(next.map((item) => toR2StoragePath(item)).filter(Boolean));

  return previous
    .map((item) => toR2StoragePath(item))
    .filter((item): item is string => Boolean(item?.startsWith(`${folder}/`)) && !nextSet.has(item));
}

async function deleteRemovedManagedImages(paths: string[]) {
  await Promise.allSettled(paths.map((path) => deleteFromR2(path)));
}

export async function PUT(request: Request) {
  try {
    const context = await getAdminRequestContext();
    if (!context) {
      return apiError("Unauthorized", 401);
    }

    const existing = await db.query.masjidProfile.findFirst({
      where: eq(masjidProfile.id, PROFILE_ID),
    });
    const currentProfile = normalizeMasjidProfile(existing);
    const incomingPayload = await request.json();
    const payload = normalizeMasjidProfile({
      ...currentProfile,
      ...(incomingPayload as Record<string, unknown>),
    });
    const primaryBankAccount =
      payload.donationBankAccounts.find(
        (item) =>
          item.isActive &&
          (item.bankName.trim() || item.bankAccount.trim() || item.bankHolder.trim()),
      ) ??
      payload.donationBankAccounts.find(
        (item) =>
          item.bankName.trim() || item.bankAccount.trim() || item.bankHolder.trim(),
      ) ?? null;
    const baseValues = {
      id: PROFILE_ID,
      name: payload.name,
      description: payload.description,
      address: payload.address,
      city: payload.city,
      province: payload.province,
      postalCode: payload.postalCode,
      phone: payload.phone,
      email: payload.email,
      website: payload.website,
      latitude: payload.latitude,
      longitude: payload.longitude,
      logoUrl: toR2StoragePath(payload.logoUrl) ?? "",
      bannerUrl: toR2StoragePath(payload.bannerUrl) ?? "",
      facebook: payload.facebook,
      instagram: payload.instagram,
      youtube: payload.youtube,
      tiktok: payload.tiktok,
      qrisEnabled: payload.qrisEnabled,
      qrisImageUrl: toR2StoragePath(payload.qrisImageUrl) ?? "",
      qrisIconUrl: toR2StoragePath(payload.qrisIconUrl) ?? "",
      qrisHolderName: payload.qrisHolderName,
      donationBankAccounts: payload.donationBankAccounts.map((account) => ({
        ...account,
        logoUrl: toR2StoragePath(account.logoUrl) ?? "",
      })),
      bankName: primaryBankAccount?.bankName || payload.bankName,
      bankAccount: primaryBankAccount?.bankAccount || payload.bankAccount,
      bankHolder: primaryBankAccount?.bankHolder || payload.bankHolder,
      foundationName: payload.foundationName,
      movementName: payload.movementName,
      heroTitle: payload.heroTitle,
      heroSubtitle: payload.heroSubtitle,
      homepageFeatureBadge: payload.homepageFeatureBadge,
      homepageFeatureTitle: payload.homepageFeatureTitle,
      homepageFeatureDescription: payload.homepageFeatureDescription,
      homepageFeatureDonationEnabled: payload.homepageFeatureDonationEnabled,
      homepageFeatureCampaignId: payload.homepageFeatureCampaignId || null,
      homepageFeaturePrimaryButtonText: payload.homepageFeaturePrimaryButtonText,
      homepageFeatureProfileButtonText: payload.homepageFeatureProfileButtonText,
      homepageTestimonials: payload.homepageTestimonials.map((item) => ({
        ...item,
        imageUrl: toR2StoragePath(item.imageUrl) ?? "",
      })),
      homepageCtaTitle: payload.homepageCtaTitle,
      homepageCtaDescription: payload.homepageCtaDescription,
      homepageCtaButtonText: payload.homepageCtaButtonText,
      homepageCtaCards: payload.homepageCtaCards.map((item) => ({
        ...item,
        imageUrl: toR2StoragePath(item.imageUrl) ?? "",
      })),
      backgroundText: payload.backgroundText,
      visionStatement: payload.visionStatement,
      visionItems: payload.visionItems,
      timelineItems: payload.timelineItems,
      committeeItems: payload.committeeItems.map((item) => ({
        ...item,
        imageUrl: toR2StoragePath(item.imageUrl) ?? "",
      })),
      fundingItems: payload.fundingItems,
      roadmapItems: payload.roadmapItems,
    };

    const removedImagePaths = [
      ...getRemovedManagedImagePaths([currentProfile.logoUrl], [baseValues.logoUrl], UPLOAD_FOLDERS.homepageMainLogo),
      ...getRemovedManagedImagePaths([currentProfile.bannerUrl], [baseValues.bannerUrl], UPLOAD_FOLDERS.homepageMainHeroBanner),
      ...getRemovedManagedImagePaths([currentProfile.qrisImageUrl], [baseValues.qrisImageUrl], UPLOAD_FOLDERS.profileDonationQris),
      ...getRemovedManagedImagePaths([currentProfile.qrisIconUrl], [baseValues.qrisIconUrl], UPLOAD_FOLDERS.profileDonationQrisIcon),
      ...getRemovedManagedImagePaths(
        currentProfile.donationBankAccounts.map((item) => item.logoUrl),
        baseValues.donationBankAccounts.map((item) => item.logoUrl),
        UPLOAD_FOLDERS.profileDonationBanks,
      ),
      ...getRemovedManagedImagePaths(
        currentProfile.homepageTestimonials.map((item) => item.imageUrl),
        baseValues.homepageTestimonials.map((item) => item.imageUrl),
        UPLOAD_FOLDERS.homepageTestimonials,
      ),
      ...getRemovedManagedImagePaths(
        currentProfile.homepageCtaCards.map((item) => item.imageUrl),
        baseValues.homepageCtaCards.map((item) => item.imageUrl),
        UPLOAD_FOLDERS.homepageCtaCards,
      ),
      ...getRemovedManagedImagePaths(
        currentProfile.committeeItems.map((item) => item.imageUrl),
        baseValues.committeeItems.map((item) => item.imageUrl),
        UPLOAD_FOLDERS.profileCommittee,
      ),
    ];

    const saved = existing
      ? (
          await db
            .update(masjidProfile)
            .set({ ...baseValues, updatedAt: new Date() })
            .where(eq(masjidProfile.id, PROFILE_ID))
            .returning()
        )[0]
      : (await db.insert(masjidProfile).values(baseValues).returning())[0];

    await deleteRemovedManagedImages(removedImagePaths);

    return apiSuccess(saved, "Profil masjid berhasil diperbarui.");
  } catch (error) {
    if (isMasjidProfileSchemaMismatchError(error)) {
      return apiError(
        "Schema database untuk masjid profile belum sinkron. Jalankan migration terbaru lalu coba lagi.",
        409,
      );
    }

    throw error;
  }
}
