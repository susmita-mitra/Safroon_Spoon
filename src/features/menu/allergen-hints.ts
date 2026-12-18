/**
 * Allergen suggestions for the dish editor: reads the dish name, description and
 * ingredients (English, Banglish and Bengali) and proposes likely allergens.
 *
 * Deterministic on purpose (works with no AI key, same answer every time). It only
 * SUGGESTS: the kitchen reviews and adds them, and stays responsible for its labels.
 * Keys match the `allergens` reference table (EU/UK 14).
 */

export const ALLERGEN_KEYS = [
  "gluten", "crustaceans", "eggs", "fish", "peanuts", "soy", "milk",
  "tree_nuts", "celery", "mustard", "sesame", "sulphites", "lupin", "molluscs",
] as const;
export type AllergenKey = (typeof ALLERGEN_KEYS)[number];

/** Latin-script words (matched as whole words, plural "s"/"es" allowed). */
const LATIN: Record<AllergenKey, string[]> = {
  gluten: ["wheat", "atta", "maida", "flour", "roti", "paratha", "porota", "parota", "naan", "nan", "luchi", "puri", "bread", "semolina", "suji", "sooji", "semai", "shemai", "vermicelli", "noodle", "pasta", "barley", "rye", "couscous", "bulgur", "freekeh", "samosa", "singara", "shingara", "cake", "biscuit", "pita", "khubz", "bun", "breadcrumb", "batter", "haleem"],
  crustaceans: ["prawn", "shrimp", "chingri", "golda", "bagda", "crab", "kakra", "lobster"],
  eggs: ["egg", "anda", "mayonnaise", "mayo", "omelette", "omelet", "meringue", "custard", "dimer"],
  fish: ["fish", "ilish", "hilsa", "rui", "rohu", "katla", "pabda", "tilapia", "salmon", "tuna", "shutki", "loitta", "pomfret", "rupchanda", "bhetki", "bhetki", "chitol", "anchovy", "sardine", "koi", "magur", "shing", "boal", "mach", "maach", "machh"],
  peanuts: ["peanut", "chinabadam", "groundnut"],
  soy: ["soy", "soya", "tofu", "edamame", "miso", "tempeh"],
  milk: ["milk", "dudh", "doodh", "ghee", "butter", "cream", "malai", "yogurt", "yoghurt", "doi", "dahi", "curd", "paneer", "cheese", "khoa", "khoya", "mawa", "chhana", "rasmalai", "roshmalai", "rosogolla", "rasgulla", "firni", "phirni", "payesh", "kheer", "labneh", "laban", "sandesh", "raita", "lassi", "korma", "kulfi", "halwa"],
  tree_nuts: ["almond", "cashew", "kaju", "pistachio", "pesta", "walnut", "hazelnut", "pecan", "macadamia", "kathbadam", "pine nut"],
  celery: ["celery", "celeriac"],
  mustard: ["mustard", "shorshe", "shorshe", "sorshe", "shorisha", "sharisha", "kasundi", "kashundi"],
  sesame: ["sesame", "til", "tahini", "hummus", "houmous"],
  sulphites: ["wine", "raisin", "kishmish", "dried apricot", "dried fruit"],
  lupin: ["lupin", "lupine"],
  molluscs: ["squid", "calamari", "octopus", "mussel", "oyster", "clam", "scallop", "snail", "jhinuk", "shamuk"],
};

/** Bengali-script words (matched as substrings; Bengali has no reliable word boundary). */
const BENGALI: Partial<Record<AllergenKey, string[]>> = {
  gluten: ["আটা", "ময়দা", "রুটি", "পরোটা", "লুচি", "পুরি", "সুজি", "সেমাই", "নুডলস", "পাউরুটি", "সিঙ্গারা", "হালিম", "কেক", "বিস্কুট"],
  crustaceans: ["চিংড়ি", "চিংড়ি", "কাঁকড়া", "গলদা", "বাগদা"],
  eggs: ["ডিম"],
  fish: ["মাছ", "ইলিশ", "রুই", "কাতলা", "পাবদা", "শুটকি", "শুঁটকি", "ভেটকি", "রূপচাঁদা", "চিতল", "টুনা", "স্যামন", "লইট্টা", "মাগুর"],
  peanuts: ["চিনাবাদাম"],
  soy: ["সয়া", "সয়া", "টোফু"],
  milk: ["দুধ", "ঘি", "মাখন", "ক্রিম", "মালাই", "দই", "পনির", "ছানা", "ক্ষীর", "পায়েস", "পায়েস", "ফিরনি", "সন্দেশ", "রসমালাই", "রসগোল্লা", "খোয়া", "চিজ", "কোরমা", "লাচ্ছি", "হালুয়া"],
  tree_nuts: ["কাজু", "পেস্তা", "আখরোট", "কাঠবাদাম"],
  mustard: ["সরিষা", "সর্ষে", "সরষে", "শর্ষে", "কাসুন্দি"],
  sesame: ["তিল"],
  sulphites: ["কিসমিস"],
  molluscs: ["ঝিনুক", "শামুক", "স্কুইড"],
};

export interface AllergenHint {
  key: AllergenKey;
  /** The word in the dish text that triggered the suggestion (shown to the kitchen). */
  because: string;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const LATIN_RX = Object.entries(LATIN).map(([key, words]) => ({
  key: key as AllergenKey,
  rx: new RegExp(`(?<![\\p{L}])(${[...new Set(words)].map(escape).join("|")})(?:e?s)?(?![\\p{L}])`, "iu"),
}));

/**
 * Suggest allergens from free text. `known` limits the result to keys the reference
 * table actually has; `already` drops ones the kitchen has already ticked.
 */
export function suggestAllergens(text: string, known?: readonly string[], already: readonly string[] = []): AllergenHint[] {
  const src = text.normalize("NFC");
  const out: AllergenHint[] = [];
  for (const { key, rx } of LATIN_RX) {
    if ((known && !known.includes(key)) || already.includes(key)) continue;
    const m = rx.exec(src);
    const bn = m ? undefined : BENGALI[key]?.find((w) => src.includes(w.normalize("NFC")));
    if (m) out.push({ key, because: m[1] });
    else if (bn) out.push({ key, because: bn });
  }
  return out;
}
