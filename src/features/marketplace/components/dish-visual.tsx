import { PlateArt } from "@/components/marketing/plate-art";
import { cn } from "@/lib/utils";

const FALLBACK: readonly [string, string, string] = ["#c45e39", "#ebb353", "#3f7a4a"];

/**
 * Dish image slot. No photo storage exists yet (Phase 3 adds uploads), so this
 * renders the deterministic illustrated plate in the cuisine's palette.
 * Decorative: the dish name always appears as text next to it.
 */
export function DishVisual({ slug, palette, className }: { slug: string; palette?: string[] | null; className?: string }) {
  const p = palette && palette.length === 3 ? (palette as unknown as readonly [string, string, string]) : FALLBACK;
  return (
    <div className={cn("relative overflow-hidden bg-secondary", className)}>
      <PlateArt seed={slug} palette={p} className="absolute inset-[8%] size-[84%]" />
    </div>
  );
}
