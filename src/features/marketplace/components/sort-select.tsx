"use client";

import Form from "next/form";
import { useId } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { SORTS, type DiscoverFilters } from "../search-params";

/** Sort control: auto-submits with JS; "Apply" fallback is visible only without JS. */
export function SortSelect({ filters, hidden }: { filters: DiscoverFilters; hidden: React.ReactNode }) {
  const t = useTranslations("market.discover");
  const id = useId();
  return (
    <Form action="/discover" scroll={false} className="flex items-center gap-2">
      {hidden}
      <label htmlFor={id} className="text-sm text-muted-foreground">
        {t("sortLabel")}
      </label>
      <select
        id={id}
        name="sort"
        defaultValue={filters.sort}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="h-10 rounded-full border border-input bg-card px-3 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {SORTS.map((s) => (
          <option key={s} value={s}>
            {t(`sorts.${s}`)}
          </option>
        ))}
      </select>
      <noscript>
        <Button type="submit" size="sm" variant="outline">
          {t("applyFilters")}
        </Button>
      </noscript>
    </Form>
  );
}
