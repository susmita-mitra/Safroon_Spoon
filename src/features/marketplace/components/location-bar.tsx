import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DivisionOption } from "@/features/customers/components/address-form";
import { toQueryString, type DiscoverFilters } from "../search-params";
import { FilterHiddenInputs } from "./filter-hidden-inputs";

const fieldCls =
  "h-11 w-full rounded-xl border border-input bg-background px-3 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/**
 * "Where are you?" for /discover. A plain GET form (works without JS): district
 * filters the kitchens, the optional area lists the same neighbourhood first.
 * Location is separate from cuisine: Sylheti food cooked in Dhaka shows under Dhaka.
 */
export async function LocationBar({
  filters,
  divisions,
  saved,
  auto,
}: {
  filters: DiscoverFilters;
  divisions: DivisionOption[];
  /** The signed-in customer's default address, when it has a district. */
  saved: { district: string; area?: string } | null;
  /** True when the location came from the saved address, not the URL. */
  auto: boolean;
}) {
  const t = await getTranslations("market.discover.location");
  const names = new Map(divisions.flatMap((d) => d.districts.map((x) => [x.key, x.name] as const)));
  const place = (district?: string, area?: string) => {
    const d = district ? names.get(district) : undefined;
    return d ? (area ? `${area}, ${d}` : d) : undefined;
  };
  const current = filters.district && filters.district !== "all" ? place(filters.district, filters.area) : undefined;
  const savedPlace = saved ? place(saved.district, saved.area) : undefined;
  const showSavedLink = savedPlace && !auto && (filters.district !== saved?.district || (filters.area ?? "") !== (saved?.area ?? ""));

  return (
    <form action="/discover" method="get" aria-labelledby="loc-h" className="rounded-3xl bg-card p-5 shadow-soft ring-1 ring-border">
      <FilterHiddenInputs filters={filters} omit={["location"]} />
      <h2 id="loc-h" className="flex items-center gap-2 font-display text-xl text-primary">
        <MapPin aria-hidden className="size-5" /> {t("title")}
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <label htmlFor="loc-district" className="text-sm font-semibold">{t("district")}</label>
          <select id="loc-district" name="district" defaultValue={filters.district ?? "all"} className={fieldCls}>
            <option value="all">{t("all")}</option>
            {divisions.map((d) => (
              <optgroup key={d.key} label={d.name}>
                {d.districts.map((x) => (
                  <option key={x.key} value={x.key}>{x.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="loc-area" className="text-sm font-semibold">
            {t("area")} <span className="font-normal text-muted-foreground">({t("optional")})</span>
          </label>
          <input id="loc-area" name="area" defaultValue={filters.area ?? ""} maxLength={60} placeholder={t("areaPlaceholder")} className={fieldCls} />
        </div>
        <Button type="submit" className="h-11 rounded-full">{t("apply")}</Button>
      </div>
      <p role="status" className="mt-3 text-sm text-foreground/80">
        {current ? (auto ? t("usingSaved", { place: current }) : t("showing", { place: current })) : t("showingAll")}
        {current ? (
          <>
            {" "}
            <Link href={`/discover${toQueryString({ ...filters, district: "all", area: undefined, page: 1 })}`} className="font-semibold text-primary underline underline-offset-4">
              {t("seeAll")}
            </Link>
          </>
        ) : null}
        {showSavedLink && saved ? (
          <>
            {" "}
            <Link href={`/discover${toQueryString({ ...filters, district: saved.district, area: saved.area, page: 1 })}`} className="font-semibold text-primary underline underline-offset-4">
              {t("useSaved", { place: savedPlace })}
            </Link>
          </>
        ) : null}
      </p>
    </form>
  );
}
