import { DISH_PHOTOS } from "./dish-photos";

/**
 * Dishes the homepage hero scrolls through (names/words/lines live in messages under
 * home.hero.dishes.<key>). `accent` is decorative only (glow, giant outline word, counter)
 * — body text always uses cream on night. `video` is for later: when a scroll-scrubbed
 * clip exists for a dish, set its path here and the hero plays it instead of the photo.
 */
export interface HeroDish {
  key: "kacchi" | "bhuna" | "ilish" | "mandi" | "firni";
  photo: string;
  /** CSS object-position so the food sits in the round frame. */
  focus: string;
  accent: string;
  video?: string;
}

export const HERO_DISHES: readonly HeroDish[] = [
  { key: "kacchi", photo: DISH_PHOTOS["mutton-kacchi-biryani"].src, focus: "55% 62%", accent: "#f5b23d" },
  { key: "bhuna", photo: DISH_PHOTOS["chicken-bhuna-ruma"].src, focus: "45% 38%", accent: "#f0643c" },
  { key: "ilish", photo: DISH_PHOTOS["shorshe-ilish-ruma"].src, focus: "25% 55%", accent: "#e3c94a" },
  { key: "mandi", photo: DISH_PHOTOS["lamb-mandi"].src, focus: "50% 50%", accent: "#c4a8ff" },
  { key: "firni", photo: DISH_PHOTOS["shahi-firni"].src, focus: "40% 78%", accent: "#f0abfc" },
];
