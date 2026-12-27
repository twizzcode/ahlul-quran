import { asc, count, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { DashboardDonationManagement, type DashboardCampaignGalleryOption, type DashboardCampaignItem, type DashboardCampaignLinkedArticle, type DashboardCampaignLinkedGallery } from "@/components/dashboard/donations/dashboard-donation-management";
import { resolveR2PublicUrl } from "@/lib/storage/public-url";
import { db } from "@/src";
import { article, donation, donationCampaign, gallery } from "@/src/db/schema";

export const dynamic = "force-dynamic";

const CAMPAIGN_PAGE_SIZE = 25;

export default async function DashboardKampanyePage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const currentPage = Math.max(1, Number(params.page) || 1);
  const offset = (currentPage - 1) * CAMPAIGN_PAGE_SIZE;
  const campaignWhere = q
    ? or(
        ilike(donationCampaign.title, `%${q}%`),
        ilike(donationCampaign.description, `%${q}%`),
        ilike(donationCampaign.slug, `%${q}%`),
      )
    : undefined;
  const [campaignsRaw, campaignCountRows, galleriesRaw] = await Promise.all([
    db.query.donationCampaign.findMany({
      with: {
        donations: {
          where: eq(donation.status, "SUCCESS"),
          columns: { amount: true },
        },
        updates: {
          columns: {
            id: true,
            title: true,
            slug: true,
            publishedAt: true,
            createdAt: true,
          },
          orderBy: [desc(article.publishedAt), desc(article.createdAt)],
        },
        galleries: {
          with: {
            images: true,
          },
          orderBy: (table, { asc: orderAsc }) => [orderAsc(table.createdAt)],
        },
      },
      where: campaignWhere,
      orderBy: [desc(donationCampaign.createdAt)],
      limit: CAMPAIGN_PAGE_SIZE,
      offset,
    }),
    db.select({ value: count() }).from(donationCampaign).where(campaignWhere),
    db.query.gallery.findMany({
      where: isNull(gallery.donationCampaignId),
      with: { images: true },
      orderBy: [asc(gallery.createdAt)],
    }),
  ]);

  const campaigns: DashboardCampaignItem[] = campaignsRaw.map((campaign) => {
    const collectedAmount = campaign.donations.reduce((sum, item) => sum + item.amount, 0);
    const progress = campaign.targetAmount > 0 ? Math.min(100, Math.round((collectedAmount / campaign.targetAmount) * 100)) : 0;

    return {
      id: campaign.id,
      title: campaign.title,
      slug: campaign.slug,
      description: campaign.description,
      coverImage: resolveR2PublicUrl(campaign.coverImage),
      targetAmount: campaign.targetAmount,
      collectedAmount,
      progress,
      donationCount: campaign.donations.length,
      isActive: campaign.isActive,
      endDate: campaign.endDate ? campaign.endDate.toISOString() : null,
      createdAt: campaign.createdAt.toISOString(),
      linkedArticles: campaign.updates.map(
        (item): DashboardCampaignLinkedArticle => ({
          id: item.id,
          title: item.title,
          slug: item.slug,
          publishedAt: (item.publishedAt ?? item.createdAt).toISOString(),
        }),
      ),
      linkedGalleries: campaign.galleries.map(
        (item): DashboardCampaignLinkedGallery => ({
          id: item.id,
          title: item.title,
          createdAt: item.createdAt.toISOString(),
          imageCount: item.images.length,
          coverImage: resolveR2PublicUrl(item.images.sort((a, b) => a.order - b.order)[0]?.url),
        }),
      ),
    };
  });

  const galleryOptions: DashboardCampaignGalleryOption[] = galleriesRaw.map((item) => ({
    id: item.id,
    title: item.title,
    createdAt: item.createdAt.toISOString(),
    imageCount: item.images.length,
    coverImage: item.images.sort((a, b) => a.order - b.order)[0]?.url ?? null,
  }));

  const campaignTotalItems = campaignCountRows[0]?.value ?? 0;

  return (
    <DashboardDonationManagement
      mode="campaigns"
      initialCampaigns={campaigns}
      initialDonations={[]}
      campaignFilter={{ q }}
      campaignPagination={{
        currentPage,
        totalItems: campaignTotalItems,
        totalPages: Math.max(1, Math.ceil(campaignTotalItems / CAMPAIGN_PAGE_SIZE)),
      }}
      galleryOptions={galleryOptions}
    />
  );
}
