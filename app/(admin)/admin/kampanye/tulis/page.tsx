import { DashboardCampaignCreateForm } from "@/components/dashboard/donations/dashboard-campaign-create-form";

export const dynamic = "force-dynamic";

export default async function DashboardKampanyeTulisPage() {
  return <DashboardCampaignCreateForm variant="page" />;
}
