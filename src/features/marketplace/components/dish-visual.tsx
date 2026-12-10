import Image from "next/image";
import { PlateArt } from "@/components/marketing/plate-art";
import { cn } from "@/lib/utils";

const FALLBACK: readonly [string, string, string] = ["#c45e39", "#ebb353", "#3f7a4a"];

/**
 * Dish image slot: a credited stock photo for sample dishes when one exists,
 * otherwise the deterministic illustrated plate in the cuisine's palette.
 * Decorative (alt=""): the dish name always appears as text next to it.
 */
export function DishVisual({
  slug,
  palette,
  photo,
  sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
  priority = false,
  className,
}: {
  slug: string;
  palette?: string[] | null;
  /** A verified stock photo (sample kitchens) or the kitchen's own upload. */
  photo?: { src: string } | null;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  if (photo) {
    return (
      <div className={cn("relative overflow-hidden bg-secondary", className)}>
        <Image
          src={photo.src}
          alt=""
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.04]"
        />
      </div>
    );
  }
  const p = palette && palette.length === 3 ? (palette as unknown as readonly [string, string, string]) : FALLBACK;
  return (
    <div className={cn("relative overflow-hidden bg-secondary", className)}>
      <PlateArt seed={slug} palette={p} className="absolute inset-[8%] size-[84%]" />
    </div>
  );
}
