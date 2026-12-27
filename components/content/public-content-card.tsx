import Image from "next/image";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { formatDate, truncateText } from "@/lib/utils";

export type PublicContentCardProps = {
  href: string;
  title: string;
  excerpt: string;
  coverImage?: string | null;
  publishedAt: Date | string;
  readingTime: string;
  badge?: string;
};

export function PublicContentCard({
  href,
  title,
  excerpt,
  coverImage,
  publishedAt,
  readingTime,
  badge,
}: PublicContentCardProps) {
  return (
    <Link
      href={href}
      className="group flex min-h-[172px] flex-col overflow-hidden rounded-[22px] border border-emerald-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-[0_18px_44px_rgba(15,23,42,0.06)] sm:flex-row sm:items-stretch"
    >
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-emerald-50 sm:aspect-auto sm:w-44 xl:w-52">
        {badge ? (
          <div className="absolute left-3 top-3 z-10 inline-flex rounded-full bg-white/92 px-2 py-0.5 text-[9px] font-medium text-emerald-950 shadow-sm backdrop-blur">
            {badge}
          </div>
        ) : null}
        {coverImage ? (
          <Image
            src={coverImage}
            alt={title}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-emerald-100 to-emerald-50 text-emerald-500">
            <BookOpen className="h-10 w-10" />
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch p-4">
        <div>
          <h2 className="line-clamp-2 text-base font-bold leading-tight text-slate-900 capitalize">
            {title}
          </h2>
          <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted-foreground">
            {truncateText(excerpt, 120)}
          </p>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{formatDate(publishedAt)}</span>
          <span className="hidden sm:inline">•</span>
          <span className="hidden sm:inline">{readingTime}</span>
        </div>
      </div>
    </Link>
  );
}
