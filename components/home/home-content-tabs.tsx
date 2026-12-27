import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicContentCard } from "@/components/content/public-content-card";

export type HomeContentTabItem = {
  id: string;
  slug: string;
  title: string;
  coverImage: string | null;
  excerpt: string;
  publishedAt: string;
  readingTime: string;
  type: "berita" | "artikel";
};

type HomeContentTabsProps = {
  items: HomeContentTabItem[];
};

const MAX_ITEMS = 4;

export function HomeContentTabs({ items }: HomeContentTabsProps) {
  const activeItems = items.slice(0, MAX_ITEMS);

  return (
    <section className="py-28 sm:py-32">
      <div className="mx-auto w-full max-w-7xl px-6">
        <div className="mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-bold text-emerald-950">
              Berita & Artikel Terbaru
            </h2>
            <p className="mt-2 max-w-2xl text-emerald-900/70">
              Ikuti update gerakan, kabar terbaru, dan artikel kajian yang baru
              dipublikasikan.
            </p>
          </div>

          <Link
            href="/berita"
            className="hidden items-center gap-1 text-sm font-semibold text-emerald-800 hover:text-emerald-900 sm:flex"
          >
            Lihat Semua <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:gap-6">
          {activeItems.length === 0 ? (
            <div className="col-span-full py-8 text-center text-emerald-900/65">
              Belum ada berita atau artikel yang dipublikasikan.
            </div>
          ) : (
            activeItems.map((item) => (
              <PublicContentCard
                key={item.id}
                href={item.type === "berita" ? `/berita/${item.slug}` : `/artikel/${item.slug}`}
                title={item.title}
                excerpt={item.excerpt}
                coverImage={item.coverImage}
                publishedAt={item.publishedAt}
                readingTime={item.readingTime}
                badge={item.type === "berita" ? "Berita" : "Artikel"}
              />
            ))
          )}
        </div>

        <div className="mt-8 text-center sm:hidden">
          <Link href="/berita" className="text-sm font-medium text-primary hover:underline">
            Lihat Semua →
          </Link>
        </div>
      </div>
    </section>
  );
}
