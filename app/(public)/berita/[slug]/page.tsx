import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, Clock, User } from "lucide-react";
import { ArticleDetailSidebar } from "@/components/content/article-detail-sidebar";
import { ArticleShareButton } from "@/components/content/article-share-button";
import { ArticleViewCount } from "@/components/content/article-view-count";
import dbQuery from "@/lib/data/db-query";
import {
  getPublicArticleType,
  publicArticleSelect,
  type PublicArticleRecord,
} from "@/lib/content/public-articles";
import { getMasjidProfileData } from "@/lib/masjid/masjid-profile.server";
import { formatDate, truncateText } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  isProbablyHtml,
  sanitizeArticleHtml,
  stripHtmlTags,
} from "@/lib/content/article-content";
import { absoluteUrl, createPageMetadata } from "@/lib/seo";
import { resolveR2PublicUrl } from "@/lib/storage/public-url";

type BeritaDetailPageProps = {
  params: Promise<{ slug: string }>;
};

function getReadingTime(content: string) {
  const words = stripHtmlTags(content).split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} menit baca`;
}

function getDescription(article: { excerpt: string | null; content: string }) {
  if (article.excerpt?.trim()) {
    return article.excerpt;
  }

  return truncateText(stripHtmlTags(article.content), 180);
}

async function getPublishedArticleBySlug(slug: string): Promise<PublicArticleRecord | null> {
  return dbQuery.article.findFirst({
    where: {
      slug,
      status: "PUBLISHED",
    },
    select: publicArticleSelect,
  });
}

export async function generateMetadata({ params }: BeritaDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublishedArticleBySlug(slug);

  if (!article) {
    return {
      title: "Berita Tidak Ditemukan",
      description: "Berita yang Anda cari tidak tersedia.",
    };
  }

  const publishedDate = article.publishedAt ?? article.createdAt;
  const description = getDescription(article);
  const articleUrl = `/berita/${article.slug}`;
  const coverImage = resolveR2PublicUrl(article.coverImage);

  return {
    ...createPageMetadata({
      title: `${article.title} | Berita`,
      description,
      path: articleUrl,
    }),
    openGraph: {
      title: article.title,
      description,
      type: "article",
      publishedTime: publishedDate.toISOString(),
      authors: [article.author.name],
      url: articleUrl,
      images: coverImage ? [coverImage] : [],
    },
  };
}

export default async function BeritaDetailPage({ params }: BeritaDetailPageProps) {
  const { slug } = await params;
  const article = await getPublishedArticleBySlug(slug);

  if (!article) {
    notFound();
  }

  const publishedDate = article.publishedAt ?? article.createdAt;
  const readingTime = getReadingTime(article.content);
  const isHtmlContent = isProbablyHtml(article.content);
  const safeHtml = sanitizeArticleHtml(article.content, resolveR2PublicUrl);
  const coverImage = resolveR2PublicUrl(article.coverImage);
  const shareUrl = absoluteUrl(`/berita/${article.slug}`);
  const [profile, relatedArticlesRaw, activeCampaigns] = await Promise.all([
    getMasjidProfileData(),
    dbQuery.article.findMany({
      where: {
        status: "PUBLISHED",
        NOT: {
          id: article.id,
        },
      },
      select: publicArticleSelect,
      orderBy: {
        publishedAt: "desc",
      },
      take: 12,
    }),
    dbQuery.donationCampaign.findMany({
      where: { isActive: true },
      include: { donations: { take: 1000 } },
    }),
  ]);
  const relatedArticles = relatedArticlesRaw
    .filter((item) => getPublicArticleType(item) === "berita")
    .slice(0, 3)
    .map((item) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      href: `/berita/${item.slug}`,
      coverImage: resolveR2PublicUrl(item.coverImage),
      publishedAt: (item.publishedAt ?? item.createdAt).toISOString(),
    }));
  const featuredCampaign =
    activeCampaigns.length > 0
      ? activeCampaigns[Math.floor(Math.random() * activeCampaigns.length)]
      : null;
  const collectedAmount =
    featuredCampaign?.donations.reduce((sum, donation) => sum + donation.amount, 0) ?? 0;
  const progress =
    featuredCampaign && featuredCampaign.targetAmount > 0
      ? Math.min(100, Math.round((collectedAmount / featuredCampaign.targetAmount) * 100))
      : undefined;
  const quickLinks = [
    {
      title: "Profil Masjid",
      href: "/profil",
      description: `Kenali visi, struktur, dan arah gerak ${profile.name}.`,
    },
    {
      title: "Halaman Berita",
      href: "/berita",
      description: "Lihat kabar terbaru, pengumuman, dan update kegiatan masjid.",
    },
    {
      title: "Halaman Artikel",
      href: "/artikel",
      description: "Buka artikel kajian, materi pembinaan, dan tulisan pilihan.",
    },
  ];

  return (
    <article className="mx-auto w-full max-w-7xl px-4 pb-12 pt-[calc(var(--home-nav-height)+1rem)] sm:px-6 lg:px-8">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
        <div>
          <header className="mb-8">
            <Button variant="ghost" asChild className="mb-6 -ml-3">
              <Link href="/berita">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Kembali ke Berita
              </Link>
            </Button>

            <h1 className="text-3xl font-bold tracking-tight capitalize text-emerald-950 md:text-4xl">
              {article.title}
            </h1>

            <div className="mt-5 mb-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium">
                Berita
              </span>
              <span className="flex items-center gap-1 text-sm text-muted-foreground">
                <Clock className="h-3 w-3" />
                {readingTime}
              </span>
              <ArticleShareButton
                title={article.title}
                url={shareUrl}
                contentType="Berita"
                className="ml-auto"
              />
            </div>

            {coverImage && (
              <div className="relative mb-8 aspect-[4/3] w-full overflow-hidden rounded-lg">
                <Image
                  src={coverImage}
                  alt={article.title}
                  fill
                  className="object-cover"
                  priority
                />
              </div>
            )}

            <div className="mb-6 flex flex-wrap items-center justify-end gap-4 text-sm text-muted-foreground md:gap-6">
              <span className="flex items-center gap-2">
                <User className="h-4 w-4" />
                {article.author.name}
              </span>
              <ArticleViewCount slug={article.slug} initialCount={article.viewCount} />
              <span className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                {formatDate(publishedDate)}
              </span>
            </div>

            <hr className="border-border" />
          </header>

          <div className="prose prose-slate max-w-none [&_img]:aspect-[4/3] [&_img]:w-full [&_img]:rounded-lg [&_img]:object-cover dark:prose-invert">
            {isHtmlContent ? (
              <div dangerouslySetInnerHTML={{ __html: safeHtml }} />
            ) : (
              article.content
                .split(/\n\n+/)
                .filter((paragraph) => paragraph.trim().length > 0)
                .map((paragraph, index) => (
                  <p key={`${index}-${paragraph.slice(0, 24)}`} className="leading-7">
                    {paragraph}
                  </p>
                ))
            )}
          </div>
        </div>

        <ArticleDetailSidebar
          masjidTitle={profile.movementName.trim() || "Masjid Semilyar Tangan"}
          masjidSubtitle={profile.name}
          quickLinks={quickLinks}
          relatedTitle="Berita Lainnya"
          relatedHref="/berita"
          relatedHrefLabel="Lihat berita terkini"
          donationCta={{
            title: featuredCampaign?.title ?? "Dukung Campaign Masjid",
            description: featuredCampaign?.description ?? "Dukung program masjid melalui halaman donasi.",
            href: featuredCampaign ? `/donasi/${featuredCampaign.slug}` : "/donasi",
            hrefLabel: featuredCampaign ? "Lihat campaign terkait" : "Buka halaman donasi",
            progress,
            collectedAmount,
            targetAmount: featuredCampaign?.targetAmount,
          }}
          items={relatedArticles}
        />
      </div>
    </article>
  );
}
