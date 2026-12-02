"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { DiscoverFilters } from "../search-params";
import { FilterPanel, type FilterFacets } from "./filter-panel";

/** Below lg the filter panel lives in an accessible drawer (Radix Dialog). */
export function MobileFilters({
  facets,
  filters,
  clearHref,
  activeCount,
}: {
  facets: FilterFacets;
  filters: DiscoverFilters;
  clearHref: string;
  activeCount: number;
}) {
  const t = useTranslations("market.discover");
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="lg" className="rounded-full lg:hidden">
          <SlidersHorizontal data-icon="inline-start" />
          {t("openFilters")}
          {activeCount ? (
            <span className="ml-1 rounded-full bg-primary px-2 text-xs text-primary-foreground">{activeCount}</span>
          ) : null}
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[min(92vw,24rem)] overflow-y-auto bg-background">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">{t("filtersHeading")}</SheetTitle>
          <SheetDescription className="sr-only">{t("filtersHeading")}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-8">
          <FilterPanel facets={facets} filters={filters} clearHref={clearHref} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
