import type { DiscoverFilters } from "../search-params";

type Field = "q" | "cuisine" | "category" | "diet" | "noAllergen" | "avail" | "fulfil" | "prep" | "currency" | "min" | "max" | "sort" | "location";

/**
 * Re-emits the current filters as hidden inputs so a sub-form (search box,
 * sort select) changes one thing while preserving everything else.
 * `omit` lists the fields the enclosing form renders itself.
 */
export function FilterHiddenInputs({ filters, omit = [] }: { filters: DiscoverFilters; omit?: Field[] }) {
  const skip = new Set(omit);
  const inputs: [string, string][] = [];
  if (!skip.has("q") && filters.q) inputs.push(["q", filters.q]);
  if (!skip.has("cuisine")) for (const v of filters.cuisine) inputs.push(["cuisine", v]);
  if (!skip.has("category")) for (const v of filters.category) inputs.push(["category", v]);
  if (!skip.has("diet")) for (const v of filters.diet) inputs.push(["diet", v]);
  if (!skip.has("noAllergen")) for (const v of filters.noAllergen) inputs.push(["noallergen", v]);
  if (!skip.has("avail") && filters.avail) inputs.push(["avail", filters.avail]);
  if (!skip.has("fulfil") && filters.fulfil) inputs.push(["fulfil", filters.fulfil]);
  if (!skip.has("prep") && filters.prep) inputs.push(["prep", String(filters.prep)]);
  if (!skip.has("currency") && filters.currency) inputs.push(["currency", filters.currency]);
  if (!skip.has("min") && filters.min) inputs.push(["min", filters.min]);
  if (!skip.has("max") && filters.max) inputs.push(["max", filters.max]);
  if (!skip.has("sort") && filters.sort !== "relevance") inputs.push(["sort", filters.sort]);
  if (!skip.has("location") && filters.district) {
    inputs.push(["district", filters.district]);
    if (filters.district !== "all" && filters.area) inputs.push(["area", filters.area]);
  }
  return (
    <>
      {inputs.map(([name, value], i) => (
        <input key={`${name}-${value}-${i}`} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}
