/**
 * Homepage editorial config. Cuisine keys map to `home.collections.items.*`.
 * Phase 2 replaces COLLECTIONS with the configurable `cuisines` table and
 * SAMPLE_CHEFS with real, published storefronts.
 */

export const COLLECTIONS = [
  { key: "bengali", query: "bengali", palette: ["#c9472f", "#ebb353", "#3f7a4a"] },
  { key: "southAsian", query: "south-asian", palette: ["#dd9c39", "#a94c2e", "#f2eadb"] },
  { key: "middleEastern", query: "middle-eastern", palette: ["#d77753", "#799673", "#f2eadb"] },
  { key: "mediterranean", query: "mediterranean", palette: ["#799673", "#c45e39", "#ebb353"] },
  { key: "eastAsian", query: "east-asian", palette: ["#a94c2e", "#b4cdae", "#fefcf7"] },
  { key: "african", query: "african", palette: ["#a94c2e", "#dd9c39", "#26523c"] },
  { key: "latinAmerican", query: "latin-american", palette: ["#ebb353", "#c9472f", "#3f7a4a"] },
  { key: "fusion", query: "fusion", palette: ["#26523c", "#ebb353", "#d77753"] },
] as const;

export type CollectionKey = (typeof COLLECTIONS)[number]["key"];

/**
 * Illustrative personas — NOT real people or businesses. Rendered with a visible
 * "Sample profile" badge. `synthetic: true` is required by the type.
 */
export interface SampleChef {
  synthetic: true;
  id: string;
  name: string;
  nameBn: string;
  city: string;
  cuisine: CollectionKey;
  specialty: string;
  specialtyBn: string;
  initials: string;
}

export const SAMPLE_CHEFS: readonly SampleChef[] = [
  { synthetic: true, id: "s1", name: "Ruma's Kitchen", nameBn: "রুমার রান্নাঘর", city: "Dhaka", cuisine: "bengali", specialty: "Shorshe ilish & bhorta platters", specialtyBn: "সর্ষে ইলিশ ও ভর্তার থালা", initials: "RK" },
  { synthetic: true, id: "s2", name: "Lina's Levant Table", nameBn: "লিনার লেভান্ট টেবিল", city: "London", cuisine: "middleEastern", specialty: "Mezze boxes for sharing", specialtyBn: "ভাগ করে খাওয়ার মেজে বক্স", initials: "LL" },
  { synthetic: true, id: "s3", name: "Mama Ade's Pot", nameBn: "মামা আদের হাঁড়ি", city: "Toronto", cuisine: "african", specialty: "Party jollof & suya", specialtyBn: "পার্টি জলোফ ও সুইয়া", initials: "MA" },
  { synthetic: true, id: "s4", name: "Chattogram Mezban House", nameBn: "চট্টগ্রাম মেজবান হাউস", city: "Chattogram", cuisine: "bengali", specialty: "Mezbani mutton for events", specialtyBn: "অনুষ্ঠানের মেজবানি খাসির মাংস", initials: "CM" },
];

export const CRAVINGS = ["comfort", "vegetarian", "festive", "quick"] as const;
export const STORY_CHAPTERS = ["cook", "plan", "share"] as const;
export const HOW_TABS = ["customers", "chefs", "caterers"] as const;
export const TRUST_PILLARS = ["reviews", "allergens", "compliance", "labels"] as const;
