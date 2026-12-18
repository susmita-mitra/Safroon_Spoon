import { HERO_DISHES } from "./hero-dishes";
import { SITE_PHOTOS } from "./site-photos";

/**
 * Photos an admin can swap from /app/admin/images (migration 0029). Each slot has the
 * bundled default; an uploaded override replaces it everywhere that slot is shown.
 * Kitchen banners and sample-dish photos are not slots (real kitchens upload their own).
 */
export interface ImageSlot {
  slot: string;
  group: "heroDishes" | "sitePhotos";
  src: string;
}

export const IMAGE_SLOTS: readonly ImageSlot[] = [
  ...HERO_DISHES.map((d) => ({ slot: `hero-dish-${d.key}`, group: "heroDishes" as const, src: d.photo })),
  ...Object.entries(SITE_PHOTOS)
    .filter(([key]) => !key.startsWith("banner-"))
    .map(([key, p]) => ({ slot: key, group: "sitePhotos" as const, src: p.src })),
];

export const IMAGE_SLOT_IDS: ReadonlySet<string> = new Set(IMAGE_SLOTS.map((s) => s.slot));

/** Site photos are looked up by their default path (unique among SITE_PHOTOS). */
export const SLOT_BY_SITE_SRC: ReadonlyMap<string, string> = new Map(
  IMAGE_SLOTS.filter((s) => s.group === "sitePhotos").map((s) => [s.src, s.slot]),
);
