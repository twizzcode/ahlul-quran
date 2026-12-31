import { notFound } from "next/navigation";
import { ArticleEditorForm } from "@/components/content/article-editor-form";
import { sanitizeArticleHtml } from "@/lib/content/article-content";
import { resolveR2PublicUrl } from "@/lib/storage/public-url";
import { db } from "@/src";

export const dynamic = "force-dynamic";

export default async function DashboardArtikelEditPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const [campaigns, article] = await Promise.all([
    db.query.donationCampaign.findMany({
      columns: { id: true, title: true },
      orderBy: (table, { desc }) => [desc(table.createdAt)],
    }),
    db.query.article.findFirst({
      where: (table, { eq }) => eq(table.slug, slug),
      columns: {
        slug: true,
        title: true,
        excerpt: true,
        content: true,
        coverImage: true,
        type: true,
        donationCampaignId: true,
      },
    }),
  ]);

  if (!article) {
    notFound();
  }

  const resolvedArticle = {
    ...article,
    coverImage: resolveR2PublicUrl(article.coverImage) || null,
    content: sanitizeArticleHtml(article.content, resolveR2PublicUrl),
  };

  return (
    <ArticleEditorForm
      mode="edit"
      campaigns={campaigns}
      initialArticle={resolvedArticle}
      initialType={article.type}
    />
  );
}
