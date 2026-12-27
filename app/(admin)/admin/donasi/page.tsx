import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { DashboardDonationManagement, type DashboardCampaignItem, type DashboardDonationItem } from "@/components/dashboard/donations/dashboard-donation-management";
import { db } from "@/src";
import { donation, donationCampaign } from "@/src/db/schema";

export const dynamic = "force-dynamic";

const DONATION_PAGE_SIZE = 50;
const DONATION_STATUSES = ["PENDING", "SUCCESS", "FAILED", "EXPIRED", "CHALLENGE", "CANCELED"] as const;

function getDateRange() {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weekStart = new Date(todayStart);
  weekStart.setDate(todayStart.getDate() - todayStart.getDay());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  return { todayStart, weekStart, monthStart };
}

async function getSuccessDonationAmountSince(date?: Date) {
  const rows = await db
    .select({ value: sql<number>`coalesce(sum(${donation.amount}), 0)` })
    .from(donation)
    .where(date ? sql`${donation.status} = 'SUCCESS' and ${donation.createdAt} >= ${date}` : eq(donation.status, "SUCCESS"));

  return Number(rows[0]?.value ?? 0);
}

export default async function DashboardDonasiPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string; status?: string }> }) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const status = params.status?.trim() ?? "__all__";
  const currentPage = Math.max(1, Number(params.page) || 1);
  const offset = (currentPage - 1) * DONATION_PAGE_SIZE;
  const { todayStart, weekStart, monthStart } = getDateRange();
  const normalizedStatus = DONATION_STATUSES.includes(status as (typeof DONATION_STATUSES)[number]) ? status : "__all__";
  const donationWhere = and(
    normalizedStatus !== "__all__" ? eq(donation.status, normalizedStatus as (typeof DONATION_STATUSES)[number]) : undefined,
    q
      ? or(
          ilike(donation.orderId, `%${q}%`),
          ilike(donation.donorName, `%${q}%`),
          ilike(donation.donorEmail, `%${q}%`),
        )
      : undefined,
  );
  const [donationsRaw, donationCountRows, donationToday, donationWeek, donationMonth, donationTotal, campaignsRaw] = await Promise.all([
    db.query.donation.findMany({
      with: {
        campaign: { columns: { id: true, title: true } },
      },
      where: donationWhere,
      orderBy: [desc(donation.createdAt)],
      limit: DONATION_PAGE_SIZE,
      offset,
    }),
    db.select({ value: count() }).from(donation).where(donationWhere),
    getSuccessDonationAmountSince(todayStart),
    getSuccessDonationAmountSince(weekStart),
    getSuccessDonationAmountSince(monthStart),
    getSuccessDonationAmountSince(),
    db.query.donationCampaign.findMany({
      with: {
        donations: {
          where: eq(donation.status, "SUCCESS"),
          columns: { amount: true },
        },
      },
      orderBy: [desc(donationCampaign.createdAt)],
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
      coverImage: campaign.coverImage,
      targetAmount: campaign.targetAmount,
      collectedAmount,
      progress,
      donationCount: campaign.donations.length,
      isActive: campaign.isActive,
      endDate: campaign.endDate ? campaign.endDate.toISOString() : null,
      createdAt: campaign.createdAt.toISOString(),
      linkedArticles: [],
      linkedGalleries: [],
    };
  });

  const donations: DashboardDonationItem[] = donationsRaw.map((item) => ({
    id: item.id,
    orderId: item.orderId,
    donorName: item.isAnonymous ? "Hamba Allah" : item.donorName,
    donorEmail: item.donorEmail,
    donorPhone: item.donorPhone,
    amount: item.amount,
    message: item.message,
    isAnonymous: item.isAnonymous,
    paymentType: item.paymentType,
    bankName: item.bankName,
    bankAccount: item.bankAccount,
    bankHolder: item.bankHolder,
    status: item.status,
    createdAt: item.createdAt.toISOString(),
    campaignId: item.campaign?.id ?? null,
    campaignTitle: item.campaign?.title ?? null,
  }));

  const donationTotalItems = donationCountRows[0]?.value ?? 0;

  return (
    <DashboardDonationManagement
      mode="donations"
      initialCampaigns={campaigns}
      initialDonations={donations}
      donationFilter={{ q, status: normalizedStatus }}
      donationPagination={{
        currentPage,
        totalItems: donationTotalItems,
        totalPages: Math.max(1, Math.ceil(donationTotalItems / DONATION_PAGE_SIZE)),
      }}
      donationStats={{
        today: donationToday,
        week: donationWeek,
        month: donationMonth,
        total: donationTotal,
      }}
    />
  );
}
