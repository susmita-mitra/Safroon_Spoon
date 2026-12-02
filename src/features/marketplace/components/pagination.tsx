import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pageHref, type DiscoverFilters } from "../search-params";

export async function Pagination({ filters, total, pageSize }: { filters: DiscoverFilters; total: number; pageSize: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const t = await getTranslations("market.discover.pagination");
  const page = Math.min(filters.page, pages);
  const cls = "inline-flex items-center gap-1 rounded-full border border-border px-4 py-2 text-sm font-semibold";
  return (
    <nav aria-label={t("label")} className="flex items-center justify-center gap-3 pt-8">
      {page > 1 ? (
        <Link href={pageHref(filters, page - 1)} rel="prev" className={`${cls} hover:bg-muted`}>
          <ChevronLeft aria-hidden className="size-4" /> {t("prev")}
        </Link>
      ) : (
        <span aria-disabled="true" className={`${cls} text-muted-foreground`}>
          <ChevronLeft aria-hidden className="size-4" /> {t("prev")}
        </span>
      )}
      <span className="text-sm text-muted-foreground" aria-current="page">
        {t("status", { page, pages })}
      </span>
      {page < pages ? (
        <Link href={pageHref(filters, page + 1)} rel="next" className={`${cls} hover:bg-muted`}>
          {t("next")} <ChevronRight aria-hidden className="size-4" />
        </Link>
      ) : (
        <span aria-disabled="true" className={`${cls} text-muted-foreground`}>
          {t("next")} <ChevronRight aria-hidden className="size-4" />
        </span>
      )}
    </nav>
  );
}
