import Image from "next/image";
import Link from "next/link";
import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { DashboardArticleFilters } from "@/components/dashboard/content/dashboard-article-filters";
import { DeleteArticleButton } from "@/components/dashboard/content/delete-article-button";
import { Button } from "@/components/ui/button";
import { getAdminInternalPath } from "@/lib/routing/admin-routes";
import { article as articleTable } from "@/src/db/schema";
import { db } from "@/src";
import { formatDateTime, truncateText } from "@/lib/utils";
import { stripHtmlTags } from "@/lib/content/article-content";
import { resolveR2PublicUrl } from "@/lib/storage/public-url";

export const dynamic = "force-dynamic";

const ARTICLE_PAGE_SIZE = 25;

type DashboardArtikelPageProps = {
  searchParams: Promise<{
    type?: string;
    page?: string;
    q?: string;
  }>;
};

export default async function DashboardArtikelPage({ searchParams }: DashboardArtikelPageProps) {
  const params = await searchParams;
  const q = params.q?.trim() || "";
  const type = params.type?.trim() || "";
  const currentPage = Math.max(1, Number(params.page) || 1);
  const offset = (currentPage - 1) * ARTICLE_PAGE_SIZE;
  const articleWhere = and(
    type === "berita" || type === "artikel" ? eq(articleTable.type, type) : undefined,
    q ? or(ilike(articleTable.title, `%${q}%`), ilike(articleTable.excerpt, `%${q}%`), ilike(articleTable.content, `%${q}%`)) : undefined,
  );

  const [articles, articleCountRows] = await Promise.all([
    db.query.article.findMany({
    with: {
      author: { columns: { name: true } },
    },
    where: articleWhere,
    orderBy: [desc(articleTable.updatedAt)],
    limit: ARTICLE_PAGE_SIZE,
    offset,
  }),
    db.select({ value: count() }).from(articleTable).where(articleWhere),
  ]);
  const articleTotal = articleCountRows[0]?.value ?? 0;
  const totalPages = Math.max(1, Math.ceil(articleTotal / ARTICLE_PAGE_SIZE));
  const buildPageHref = (page: number) => {
    const nextParams = new URLSearchParams();
    if (type) nextParams.set("type", type);
    if (q) nextParams.set("q", q);
    if (page > 1) nextParams.set("page", String(page));
    const nextQuery = nextParams.toString();
    return nextQuery ? `/artikel?${nextQuery}` : "/artikel";
  };

  return (
    <div className="pt-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Berita dan Artikel</h1>
          <p className="text-sm text-muted-foreground">Kelola berita, artikel, kajian, dan konten website.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link href={`${getAdminInternalPath("/artikel/tulis")}?type=berita`}>+ Tulis Berita</Link>
          </Button>
          <Button asChild>
            <Link href={`${getAdminInternalPath("/artikel/tulis")}?type=artikel`}>+ Tulis Artikel</Link>
          </Button>
        </div>
      </div>

      <DashboardArticleFilters initialType={type} initialQuery={params.q ?? ""} />

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="p-4 text-left font-medium">Judul</th>
              <th className="p-4 text-left font-medium">Jenis</th>
              <th className="p-4 text-left font-medium">Penulis</th>
              <th className="p-4 text-left font-medium">Views</th>
              <th className="p-4 text-left font-medium">Updated</th>
              <th className="p-4 text-right font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {articles.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                  Belum ada konten. Klik tombol tulis di atas untuk membuat artikel atau berita baru.
                </td>
              </tr>
            ) : (
              articles.map((article) => (
                <tr key={article.id} className="border-b last:border-b-0">
                  <td className="p-4">
                    <div className="flex max-w-md items-start gap-3">
                      <div className="relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-md bg-muted">
                        {resolveR2PublicUrl(article.coverImage) ? (
                          <Image src={resolveR2PublicUrl(article.coverImage)} alt={article.title} fill className="object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] font-medium text-muted-foreground">No Cover</div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium">{article.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {truncateText(article.excerpt || stripHtmlTags(article.content), 120)}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="p-4"><span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-700">{article.type}</span></td>
                  <td className="p-4">{article.author.name}</td>
                  <td className="p-4">{article.viewCount}</td>
                  <td className="p-4">{formatDateTime(article.updatedAt)}</td>
                  <td className="p-4 text-right">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" asChild>
                        <Link href={getAdminInternalPath(`/artikel/${article.slug}/edit`)}>Edit</Link>
                      </Button>
                      <DeleteArticleButton slug={article.slug} title={article.title} />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {totalPages > 1 ? (
          <div className="flex flex-col gap-3 border-t px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground">
              Menampilkan {articles.length} dari {articleTotal} konten. Halaman {currentPage} dari {totalPages}.
            </p>
            <div className="flex gap-2">
              <Link
                href={buildPageHref(Math.max(1, currentPage - 1))}
                aria-disabled={currentPage === 1}
                className={currentPage === 1 ? "pointer-events-none rounded-xl border px-3 py-2 text-muted-foreground opacity-50" : "rounded-xl border px-3 py-2 transition hover:bg-emerald-50"}
              >
                Sebelumnya
              </Link>
              <Link
                href={buildPageHref(Math.min(totalPages, currentPage + 1))}
                aria-disabled={currentPage === totalPages}
                className={currentPage === totalPages ? "pointer-events-none rounded-xl border px-3 py-2 text-muted-foreground opacity-50" : "rounded-xl border px-3 py-2 transition hover:bg-emerald-50"}
              >
                Berikutnya
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
