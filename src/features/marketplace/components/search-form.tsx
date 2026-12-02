import Form from "next/form";
import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DiscoverFilters } from "../search-params";
import { FilterHiddenInputs } from "./filter-hidden-inputs";

/** GET search form: works without JS; next/form adds client-side navigation. */
export async function SearchForm({ filters }: { filters: DiscoverFilters }) {
  const t = await getTranslations("market.discover");
  return (
    <Form action="/discover" role="search" className="flex w-full gap-2">
      <label htmlFor="discover-q" className="sr-only">
        {t("searchLabel")}
      </label>
      <div className="relative flex-1">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
        <input
          id="discover-q"
          name="q"
          type="search"
          defaultValue={filters.q ?? ""}
          maxLength={100}
          autoComplete="off"
          placeholder={t("searchPlaceholder")}
          className="h-12 w-full rounded-full border border-input bg-card pr-4 pl-12 text-base shadow-soft placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        />
      </div>
      {/* New searches keep the active filters (but restart at page 1). */}
      <FilterHiddenInputs filters={filters} omit={["q"]} />
      <Button type="submit" size="lg" className="h-12 rounded-full px-6 text-base">
        {t("searchButton")}
      </Button>
    </Form>
  );
}
