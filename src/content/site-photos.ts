import { DISH_PHOTOS, type DishPhoto } from "./dish-photos";

/**
 * Homepage and kitchen-banner photographs (Unsplash / Pexels, free licences),
 * self-hosted under /public/images/site and credited on the homepage. Each one was
 * opened and checked by eye: content policy respected (CLAUDE.md rule 11), no identifiable faces, no logos.
 * Verified 2026-12-09.
 */
export type SitePhoto = Omit<DishPhoto, "match">;

export const SITE_PHOTOS = {
  catering: { src: "/images/site/catering.jpg", width: 1090, height: 800, source: "Unsplash", photoUrl: "https://unsplash.com/photos/a-buffet-table-topped-with-lots-of-food-utuV0XuLbuM", photographer: "Masood Aslami", photographerUrl: "https://unsplash.com/@masoodaslami" },
  "banner-chattogram-mezban-house": { src: "/images/site/banner-chattogram-mezban-house.jpg", width: 1600, height: 1067, source: "Pexels", photoUrl: "https://www.pexels.com/photo/large-outdoor-cookout-with-traditional-iron-pots-34256116/", photographer: "Magda Ehlers", photographerUrl: "https://www.pexels.com/@magda-ehlers-pexels/" },
  "banner-linas-levant-table": { src: "/images/site/banner-linas-levant-table.jpg", width: 1600, height: 1130, source: "Unsplash", photoUrl: "https://unsplash.com/photos/assortment-of-middle-eastern-dips-and-flatbread-zyeyksoJf78", photographer: "Chetanya Sharma", photographerUrl: "https://unsplash.com/@chetanya_designs" },
  "banner-mama-ades-pot": { src: "/images/site/banner-mama-ades-pot.jpg", width: 1600, height: 1200, source: "Unsplash", photoUrl: "https://unsplash.com/photos/assorted-dishes-with-yuca-and-rice-Z4u67tvjYEo", photographer: "Rejoice Denhere", photographerUrl: "https://unsplash.com/@triolette" },
  "banner-sylhet-saatkora-kitchen": { src: "/images/site/banner-sylhet-saatkora-kitchen.jpg", width: 1600, height: 1068, source: "Unsplash", photoUrl: "https://unsplash.com/photos/fish-curry-with-rice-lime-and-nuts-7v9U94719TE", photographer: "Diego Arenas de Rodrigo", photographerUrl: "https://unsplash.com/@diegoarenasderodrigo" },
  "chef-invite": { src: "/images/site/chef-invite.jpg", width: 1200, height: 800, source: "Pexels", photoUrl: "https://www.pexels.com/photo/a-person-adding-coriander-leaves-on-a-spicy-khichdi-6363498/", photographer: "Thomas Nahar", photographerUrl: "https://www.pexels.com/@thomas-nahar-15365650/" },
  "craving-festive": { src: "/images/site/craving-festive.jpg", width: 1200, height: 800, source: "Pexels", photoUrl: "https://www.pexels.com/photo/traditional-indian-sweet-rasgulla-on-a-clay-plate-40000010/", photographer: "Jahra Tasfia Reza", photographerUrl: "https://www.pexels.com/@jahratreza/" },
  "craving-quick": { src: "/images/site/craving-quick.jpg", width: 1200, height: 900, source: "Unsplash", photoUrl: "https://unsplash.com/photos/vegetarian-indian-thali-meal-3oqXwGDS_aY", photographer: "Zoshua Colah", photographerUrl: "https://unsplash.com/@zoshuacolah" },
  "craving-vegetarian": { src: "/images/site/craving-vegetarian.jpg", width: 1200, height: 900, source: "Unsplash", photoUrl: "https://unsplash.com/photos/a-variety-of-delicious-appetizing-curry-dishes-i0Dd1oxMz6c", photographer: "Zoshua Colah", photographerUrl: "https://unsplash.com/@zoshuacolah" },
  "cuisine-east-asian": { src: "/images/site/cuisine-east-asian.jpg", width: 1200, height: 1007, source: "Unsplash", photoUrl: "https://unsplash.com/photos/stir-fried-noodles-with-vegetables-wEBg_pYtynw", photographer: "Orijit Chatterjee", photographerUrl: "https://unsplash.com/@orijit57" },
  "cuisine-european": { src: "/images/site/cuisine-european.jpg", width: 1200, height: 800, source: "Unsplash", photoUrl: "https://unsplash.com/photos/roasted-chicken-on-white-ceramic-plate-hV4_DinnR_0", photographer: "Annie Spratt", photographerUrl: "https://unsplash.com/@anniespratt" },
  "cuisine-fusion": { src: "/images/site/cuisine-fusion.jpg", width: 1200, height: 800, source: "Pexels", photoUrl: "https://www.pexels.com/photo/sushirrito-cut-in-half-5337516/", photographer: "ROMAN ODINTSOV", photographerUrl: "https://www.pexels.com/@roman-odintsov/" },
  "cuisine-latin-american": { src: "/images/site/cuisine-latin-american.jpg", width: 1200, height: 800, source: "Unsplash", photoUrl: "https://unsplash.com/photos/a-plate-of-food-Zggo6DP_P88", photographer: "Federico Ramirez", photographerUrl: "https://unsplash.com/@peryco" },
  "cuisine-mediterranean": { src: "/images/site/cuisine-mediterranean.jpg", width: 1200, height: 674, source: "Unsplash", photoUrl: "https://unsplash.com/photos/a-white-plate-topped-with-a-salad-and-bread-_xBUXHIC8Z8", photographer: "Yevheniia", photographerUrl: "https://unsplash.com/@yevheniiaz" },
  "hero-a": { src: "/images/site/hero-a.jpg", width: 1200, height: 784, source: "Unsplash", photoUrl: "https://unsplash.com/photos/a-white-bowl-filled-with-rice-and-meat-ysmeQt1dzcw", photographer: "Mario Raj", photographerUrl: "https://unsplash.com/@chefmariii" },
  "hero-b": { src: "/images/site/hero-b.jpg", width: 1200, height: 800, source: "Unsplash", photoUrl: "https://unsplash.com/photos/various-colorful-spices-arranged-in-metal-bowls-on-a-tray-SvM3z6WcYO8", photographer: "Deepak Adhikari", photographerUrl: "https://unsplash.com/@deepsadhi" },
  "hero-c": { src: "/images/site/hero-c.jpg", width: 1200, height: 800, source: "Unsplash", photoUrl: "https://unsplash.com/photos/d2KrELzu9Qw", photographer: "Mugabi Owen", photographerUrl: "https://unsplash.com/@spenz_official" },
  "hero-main": { src: "/images/site/hero-main.jpg", width: 1600, height: 1067, source: "Pexels", photoUrl: "https://www.pexels.com/photo/traditional-bengali-meal-with-clay-dishes-40321417/", photographer: "SAIF SIDDIQUE", photographerUrl: "https://www.pexels.com/@saif-siddique-364776825/" },
  "story-cook": { src: "/images/site/story-cook.jpg", width: 1200, height: 800, source: "Pexels", photoUrl: "https://www.pexels.com/photo/a-woman-cooking-indian-food-3531700/", photographer: "Gagan Kaur", photographerUrl: "https://www.pexels.com/@gagankaur/" },
  "story-plan": { src: "/images/site/story-plan.jpg", width: 1200, height: 800, source: "Pexels", photoUrl: "https://www.pexels.com/photo/ready-made-indian-meals-12737920/", photographer: "dhiraj jain", photographerUrl: "https://www.pexels.com/@dhiraj-jain-207743066/" },
  "story-share": { src: "/images/site/story-share.jpg", width: 1090, height: 800, source: "Pexels", photoUrl: "https://www.pexels.com/photo/a-person-holding-a-spoon-8818657/", photographer: "Yan Krukau", photographerUrl: "https://www.pexels.com/@yankrukov/" },
} as const satisfies Record<string, SitePhoto>;

export type SitePhotoKey = keyof typeof SITE_PHOTOS;

/**
 * Banner shown behind a SAMPLE kitchen's name. Ruma's and Old Dhaka's reuse their own
 * verified dish photos (the kacchi banner candidate was rejected: its meat could not be
 * confirmed). Real kitchens get no stock banner — they upload their own in Phase 3.
 */
export const KITCHEN_BANNERS: Readonly<Record<string, SitePhoto>> = {
  "ruma-kitchen": DISH_PHOTOS["bhorta-trio-ruma"],
  "old-dhaka-kacchi-collective": DISH_PHOTOS["mutton-kacchi-biryani"],
  "sylhet-saatkora-kitchen": SITE_PHOTOS["banner-sylhet-saatkora-kitchen"],
  "chattogram-mezban-house": SITE_PHOTOS["banner-chattogram-mezban-house"],
  "linas-levant-table": SITE_PHOTOS["banner-linas-levant-table"],
  "mama-ades-pot": SITE_PHOTOS["banner-mama-ades-pot"],
};

/** Banner for a kitchen page — sample kitchens only. */
export function kitchenBannerFor(slug: string, isSample: boolean): SitePhoto | null {
  return isSample ? (KITCHEN_BANNERS[slug] ?? null) : null;
}

/** Cuisine collection cards (DB keys and the static fallback keys). */
export const CUISINE_PHOTOS: Readonly<Record<string, SitePhoto>> = {
  bengali: DISH_PHOTOS["shorshe-ilish-ruma"],
  "south-asian": SITE_PHOTOS["hero-a"],
  southAsian: SITE_PHOTOS["hero-a"],
  "middle-eastern": DISH_PHOTOS["lamb-mandi"],
  middleEastern: DISH_PHOTOS["lamb-mandi"],
  mediterranean: SITE_PHOTOS["cuisine-mediterranean"],
  "east-asian": SITE_PHOTOS["cuisine-east-asian"],
  eastAsian: SITE_PHOTOS["cuisine-east-asian"],
  african: DISH_PHOTOS["party-jollof"],
  european: SITE_PHOTOS["cuisine-european"],
  "latin-american": SITE_PHOTOS["cuisine-latin-american"],
  latinAmerican: SITE_PHOTOS["cuisine-latin-american"],
  fusion: SITE_PHOTOS["cuisine-fusion"],
};

export const CRAVING_PHOTOS: Readonly<Record<string, SitePhoto>> = {
  comfort: DISH_PHOTOS["vegetable-khichuri-ruma"],
  vegetarian: SITE_PHOTOS["craving-vegetarian"],
  festive: SITE_PHOTOS["craving-festive"],
  quick: SITE_PHOTOS["craving-quick"],
};

export const STORY_PHOTOS: Readonly<Record<string, SitePhoto>> = {
  cook: SITE_PHOTOS["story-cook"],
  plan: SITE_PHOTOS["story-plan"],
  share: SITE_PHOTOS["story-share"],
};

/** Homepage sample-chef cards → their sample kitchen pages. */
export const SAMPLE_CHEF_KITCHEN: Readonly<Record<string, string>> = {
  s1: "ruma-kitchen",
  s2: "linas-levant-table",
  s3: "mama-ades-pot",
  s4: "chattogram-mezban-house",
};

/** Optional photo lookup (e.g. catering, added once a verified photo exists). */
export const sitePhoto = (key: string): SitePhoto | null => (SITE_PHOTOS as Record<string, SitePhoto>)[key] ?? null;

/** Every photo used on the homepage, de-duplicated, for the credits list. */
export function homepagePhotoCredits(): SitePhoto[] {
  const all = [
    ...Object.values(SITE_PHOTOS).filter((p) => !p.src.includes("/banner-")),
    ...Object.values(CUISINE_PHOTOS),
    ...Object.values(CRAVING_PHOTOS),
    ...Object.values(SAMPLE_CHEF_KITCHEN).map((slug) => KITCHEN_BANNERS[slug]).filter(Boolean),
  ];
  return [...new Map(all.map((p) => [p.src, p])).values()];
}
