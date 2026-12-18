/**
 * SYNTHETIC marketplace fixture — fictional kitchens and dishes for development,
 * testing and demos. Every business is created with is_demo = true and the UI
 * labels it "Sample". Not real people, businesses, prices or reviews.
 *
 * Prices are integer minor units (poisha / pence / cents).
 * Hours: [isoWeekday 1=Mon..7=Sun, "HH:MM", "HH:MM"].
 */

/**
 * @typedef {[name: string, priceMinor: number, isDefault?: boolean]} Variant
 * @typedef {{ lead: number, cutoff?: string, daysBefore?: number, maxPerDay?: number }} PreorderRule
 * @typedef {{
 *   slug: string, category: string, cuisine: string, name: string, name_bn: string,
 *   description: string, description_bn: string, portion: string, serves: number, prep: number,
 *   minQty?: number, variants: Variant[], allergens: string[], tags: string[],
 *   preorder?: PreorderRule, stock?: number
 * }} FixtureItem
 * @typedef {[weekday: number, opens: string, closes: string]} Hours
 * @typedef {{
 *   slug: string, name: string, tagline: string, description: string, city: string, district: string, area: string, country: string,
 *   currency: string, timeZone: string, cuisines: string[], delivery: boolean, deliveryFeeMinor: number, dailyOrderLimit: number,
 *   leadMinutes: number, hours: Hours[], categories: string[], items: FixtureItem[]
 * }} Kitchen
 */

/** @param {string} open @param {string} close @returns {Hours[]} */
const everyDay = (open, close) => [1, 2, 3, 4, 5, 6, 7].map((d) => [d, open, close]);

export const SEED_TAG = "seed-marketplace-v1";

/** @type {Kitchen[]} */
export const KITCHENS = [
  {
    slug: "ruma-kitchen",
    name: "Ruma's Kitchen",
    tagline: "Everyday Bengali home cooking from Mirpur",
    description: "Sample kitchen (synthetic demo data). Mustard, mashed bhortas and slow bhunas the way a Dhaka family cooks them.",
    city: "Dhaka",
    district: "dhaka",
    area: "Mirpur",
    country: "BD",
    currency: "BDT",
    timeZone: "Asia/Dhaka",
    cuisines: ["bengali"],
    delivery: true,
    deliveryFeeMinor: 6000,
    dailyOrderLimit: 25,
    leadMinutes: 120,
    hours: everyDay("11:00", "21:30"),
    categories: ["Mains", "Bhorta", "Sweets"],
    items: [
      { slug: "shorshe-ilish-ruma", category: "Mains", cuisine: "bengali", name: "Shorshe Ilish", name_bn: "সর্ষে ইলিশ", description: "Hilsa steamed in a sharp mustard and green-chilli paste.", description_bn: "সর্ষে আর কাঁচামরিচ বাটায় ভাপানো ইলিশ।", portion: "2 pieces", serves: 1, prep: 45, variants: [["Two pieces", 52000, true], ["Family (6 pieces)", 148000]], allergens: ["fish", "mustard"], tags: ["halal", "spicy", "gluten_free"] },
      { slug: "chicken-bhuna-ruma", category: "Mains", cuisine: "bengali", name: "Chicken Bhuna", name_bn: "মুরগির মাংস ভুনা", description: "Dry-fried chicken, slow-cooked with onions and whole spices until dark and glossy.", description_bn: "পেঁয়াজ আর গোটা মশলায় ধীরে ভুনা করা মুরগির মাংস।", portion: "350 g", serves: 2, prep: 50, variants: [["Half kg", 32000, true], ["One kg", 60000]], allergens: [], tags: ["halal", "spicy", "gluten_free", "dairy_free"] },
      { slug: "bhorta-trio-ruma", category: "Bhorta", cuisine: "bengali", name: "Bhorta Trio", name_bn: "তিন রকম ভর্তা", description: "Aloo, begun and shutki bhorta with mustard oil — the comfort plate.", description_bn: "আলু, বেগুন আর শুঁটকি ভর্তা, সর্ষের তেলে মাখা।", portion: "3 × 100 g", serves: 2, prep: 30, variants: [["Trio", 22000, true]], allergens: ["fish", "mustard"], tags: ["spicy", "gluten_free", "dairy_free"] },
      { slug: "vegetable-khichuri-ruma", category: "Mains", cuisine: "bengali", name: "Bhuna Khichuri", name_bn: "ভুনা খিচুড়ি", description: "Rainy-day rice and moong dal with ghee and seasonal vegetables.", description_bn: "ঘি আর মৌসুমি সবজিতে চাল-মুগ ডালের ভুনা খিচুড়ি।", portion: "500 g", serves: 2, prep: 40, variants: [["Plain", 18000, true], ["With egg bhuna", 26000]], allergens: ["milk"], tags: ["vegetarian", "halal", "kid_friendly"] },
      { slug: "nakshi-pitha-box-ruma", category: "Sweets", cuisine: "bengali", name: "Winter Pitha Box", name_bn: "শীতের পিঠার বাক্স", description: "Bhapa and patishapta pitha with date-palm jaggery. Preorder by 8 pm the day before.", description_bn: "খেজুর গুড়ের ভাপা ও পাটিসাপটা পিঠা। আগের দিন রাত ৮টার মধ্যে অর্ডার করুন।", portion: "12 pieces", serves: 4, prep: 90, variants: [["Box of 12", 36000, true]], allergens: ["gluten", "milk"], tags: ["vegetarian", "kid_friendly"], preorder: { lead: 0, cutoff: "20:00", daysBefore: 1 }, stock: 15 },
    ],
  },
  {
    slug: "old-dhaka-kacchi-collective",
    name: "Old Dhaka Kacchi Collective",
    tagline: "Kacchi biryani the Puran Dhaka way, by preorder",
    description: "Sample kitchen (synthetic demo data). Small-batch kacchi cooked in a sealed degh — order ahead.",
    city: "Dhaka",
    district: "dhaka",
    area: "Lalbagh",
    country: "BD",
    currency: "BDT",
    timeZone: "Asia/Dhaka",
    cuisines: ["south-asian", "bengali"],
    delivery: true,
    deliveryFeeMinor: 8000,
    dailyOrderLimit: 12,
    leadMinutes: 240,
    hours: [[3, "12:00", "22:00"], [4, "12:00", "22:00"], [5, "12:00", "22:30"], [6, "12:00", "22:30"], [7, "12:00", "22:00"]],
    categories: ["Biryani", "Sides", "Desserts"],
    items: [
      { slug: "mutton-kacchi-biryani", category: "Biryani", cuisine: "south-asian", name: "Mutton Kacchi Biryani", name_bn: "খাসির কাচ্চি বিরিয়ানি", description: "Marinated mutton layered with aromatic chinigura rice and potatoes, dum-cooked.", description_bn: "চিনিগুড়া চাল, আলু আর মশলায় মেরিনেট করা খাসির দম কাচ্চি।", portion: "1 plate (450 g)", serves: 1, prep: 180, minQty: 2, variants: [["Full plate", 45000, true], ["Half plate", 26000]], allergens: ["milk", "tree_nuts"], tags: ["halal", "spicy"], preorder: { lead: 0, cutoff: "20:00", daysBefore: 1 } },
      { slug: "chicken-roast-dhakai", category: "Sides", cuisine: "south-asian", name: "Biye Barir Chicken Roast", name_bn: "বিয়েবাড়ির চিকেন রোস্ট", description: "Wedding-style chicken roast in a rich, mildly sweet yogurt and fried-onion gravy.", description_bn: "দই আর বেরেস্তায় বিয়েবাড়ির স্বাদের চিকেন রোস্ট।", portion: "1 quarter", serves: 1, prep: 60, variants: [["Quarter", 22000, true]], allergens: ["milk", "tree_nuts"], tags: ["halal"] },
      { slug: "borhani-dhakai", category: "Sides", cuisine: "south-asian", name: "Borhani", name_bn: "বোরহানি", description: "Spiced yogurt drink with mint and black salt.", description_bn: "পুদিনা আর বিট লবণে মশলাদার দইয়ের পানীয়।", portion: "500 ml", serves: 2, prep: 15, variants: [["Half litre", 12000, true]], allergens: ["milk"], tags: ["vegetarian", "halal", "gluten_free"] },
      { slug: "shahi-firni", category: "Desserts", cuisine: "south-asian", name: "Shahi Firni", name_bn: "শাহী ফিরনি", description: "Ground-rice pudding with cardamom, pistachio and rose water, served in clay bowls.", description_bn: "এলাচ, পেস্তা আর গোলাপজলের ফিরনি, মাটির বাটিতে।", portion: "1 bowl", serves: 1, prep: 30, variants: [["Bowl", 9000, true], ["Box of 6", 50000]], allergens: ["milk", "tree_nuts"], tags: ["vegetarian", "halal", "gluten_free"], stock: 30 },
    ],
  },
  {
    slug: "sylhet-saatkora-kitchen",
    name: "Sylhet Saatkora Kitchen",
    tagline: "Citrus-bright Sylheti cooking with shatkora",
    description: "Sample kitchen (synthetic demo data). Sylheti family recipes built around the shatkora citrus.",
    city: "Sylhet",
    district: "sylhet",
    area: "Zindabazar",
    country: "BD",
    currency: "BDT",
    timeZone: "Asia/Dhaka",
    cuisines: ["bengali"],
    delivery: false,
    deliveryFeeMinor: 0,
    dailyOrderLimit: 15,
    leadMinutes: 90,
    hours: everyDay("12:00", "21:00"),
    categories: ["Mains", "Rice"],
    items: [
      { slug: "mutton-shatkora", category: "Mains", cuisine: "bengali", name: "Mutton Shatkora", name_bn: "সাতকরা দিয়ে খাসির মাংস", description: "Slow-braised mutton with the tangy, fragrant rind of shatkora citrus.", description_bn: "সাতকরার টক-সুগন্ধি খোসায় ধীরে রাঁধা খাসির মাংস।", portion: "400 g", serves: 2, prep: 75, variants: [["Regular", 48000, true]], allergens: [], tags: ["halal", "gluten_free", "dairy_free"] },
      { slug: "akhni-pulao", category: "Rice", cuisine: "bengali", name: "Sylheti Akhni Pulao", name_bn: "সিলেটি আখনি পোলাও", description: "One-pot spiced rice with chicken and potatoes, a Sylheti celebration staple.", description_bn: "মুরগি আর আলুর এক হাঁড়ির মশলাদার আখনি।", portion: "500 g", serves: 2, prep: 60, variants: [["Chicken", 30000, true], ["Mutton", 38000]], allergens: ["milk"], tags: ["halal"] },
      { slug: "shatkora-dal", category: "Mains", cuisine: "bengali", name: "Shatkora Masoor Dal", name_bn: "সাতকরা মসুর ডাল", description: "Red lentils tempered with garlic and a squeeze of shatkora.", description_bn: "রসুনের ফোড়ন আর সাতকরার রসে মসুর ডাল।", portion: "400 ml", serves: 2, prep: 25, variants: [["Bowl", 12000, true]], allergens: [], tags: ["vegan", "vegetarian", "gluten_free", "dairy_free", "halal"] },
      { slug: "chunga-pitha", category: "Mains", cuisine: "bengali", name: "Chunga Pitha", name_bn: "চুঙ্গা পিঠা", description: "Sticky rice slow-roasted inside bamboo, a winter speciality. Preorder 2 days ahead.", description_bn: "বাঁশের চোঙায় পোড়ানো বিন্নি চালের পিঠা। দুই দিন আগে অর্ডার করুন।", portion: "4 rolls", serves: 2, prep: 120, variants: [["Four rolls", 20000, true]], allergens: ["milk"], tags: ["vegetarian", "gluten_free"], preorder: { lead: 0, cutoff: "18:00", daysBefore: 2 }, stock: 10 },
    ],
  },
  {
    slug: "chattogram-mezban-house",
    name: "Chattogram Mezban House",
    tagline: "Mezbani-style mutton for gatherings, cooked in big pots",
    description: "Sample kitchen (synthetic demo data). Port-city mezbani cooking, best ordered for groups.",
    city: "Chattogram",
    district: "chattogram",
    area: "Agrabad",
    country: "BD",
    currency: "BDT",
    timeZone: "Asia/Dhaka",
    cuisines: ["bengali"],
    delivery: true,
    deliveryFeeMinor: 7000,
    dailyOrderLimit: 8,
    leadMinutes: 360,
    hours: [[5, "10:00", "20:00"], [6, "10:00", "20:00"], [7, "10:00", "18:00"]],
    categories: ["Mezbani", "Sides"],
    items: [
      { slug: "mezbani-mutton", category: "Mezbani", cuisine: "bengali", name: "Mezbani Mutton", name_bn: "মেজবানি খাসির মাংস", description: "Chattogram feast-style mutton cooked with a deep, peppery mezbani masala. Minimum 5 servings.", description_bn: "চট্টগ্রামের মেজবানি মশলায় রাঁধা খাসির মাংস। কমপক্ষে ৫ জনের।", portion: "1 serving (300 g)", serves: 1, prep: 240, minQty: 5, variants: [["Per serving", 38000, true]], allergens: [], tags: ["halal", "spicy", "gluten_free", "dairy_free"], preorder: { lead: 0, cutoff: "17:00", daysBefore: 2, maxPerDay: 60 } },
      { slug: "mutton-kala-bhuna", category: "Mezbani", cuisine: "bengali", name: "Mutton Kala Bhuna", name_bn: "খাসির কালা ভুনা", description: "Mutton fried down until nearly black, intense and aromatic.", description_bn: "প্রায় কালো হওয়া পর্যন্ত ভুনা করা ঘন স্বাদের খাসির মাংস।", portion: "400 g", serves: 2, prep: 120, variants: [["Regular", 56000, true]], allergens: [], tags: ["halal", "spicy", "gluten_free", "dairy_free"] },
      { slug: "mezbani-chana-dal", category: "Sides", cuisine: "bengali", name: "Mezbani Chana Dal", name_bn: "মেজবানি বুটের ডাল", description: "Split chickpea dal cooked mezbani-style with ghee and whole spices.", description_bn: "ঘি আর গোটা মশলায় মেজবানি ধাঁচে রাঁধা বুটের ডাল।", portion: "600 ml", serves: 3, prep: 60, variants: [["Pot", 18000, true]], allergens: ["milk"], tags: ["vegetarian", "halal", "gluten_free"] },
      { slug: "chattogram-duroos", category: "Sides", cuisine: "bengali", name: "Duroos Kura", name_bn: "দুরুস কুরা", description: "Whole chicken roasted in a thick spiced gravy.", description_bn: "ঘন মশলায় রাঁধা আস্ত মুরগি।", portion: "1 whole chicken", serves: 4, prep: 150, variants: [["Whole", 95000, true]], allergens: ["milk"], tags: ["halal", "spicy"], stock: 6 },
    ],
  },
  {
    slug: "linas-levant-table",
    name: "Lina's Levant Table",
    tagline: "Mezze boxes and slow-roast lamb from a Gulshan kitchen",
    description: "Sample kitchen (synthetic demo data). Levantine home cooking for sharing.",
    city: "Dhaka",
    district: "dhaka",
    area: "Gulshan",
    country: "BD",
    currency: "BDT",
    timeZone: "Asia/Dhaka",
    cuisines: ["middle-eastern", "mediterranean"],
    delivery: true,
    deliveryFeeMinor: 6000,
    dailyOrderLimit: 20,
    leadMinutes: 120,
    hours: [[2, "11:00", "20:00"], [3, "11:00", "20:00"], [4, "11:00", "20:00"], [5, "11:00", "21:00"], [6, "10:00", "21:00"]],
    categories: ["Mezze", "Mains", "Sweets"],
    items: [
      { slug: "mezze-sharing-box", category: "Mezze", cuisine: "middle-eastern", name: "Mezze Sharing Box", name_bn: "মেজে শেয়ারিং বক্স", description: "Hummus, baba ghanoush, tabbouleh, falafel and warm flatbread.", description_bn: "হুমাস, বাবা গানুশ, তাবুলে, ফালাফেল আর গরম রুটি।", portion: "Box for 2", serves: 2, prep: 40, variants: [["For two", 95000, true], ["For four", 175000]], allergens: ["gluten", "sesame"], tags: ["vegetarian", "vegan"] },
      { slug: "lamb-mandi", category: "Mains", cuisine: "middle-eastern", name: "Slow-Roast Lamb Mandi", name_bn: "ল্যাম্ব মান্দি", description: "Lamb shoulder roasted for six hours over smoky spiced rice. Preorder by 6 pm the day before.", description_bn: "ছয় ঘণ্টা রোস্ট করা ল্যাম্ব, ধোঁয়াটে মশলাদার ভাতের ওপর।", portion: "Platter", serves: 3, prep: 360, variants: [["Platter", 180000, true]], allergens: ["tree_nuts"], tags: ["halal", "gluten_free"], preorder: { lead: 0, cutoff: "18:00", daysBefore: 1, maxPerDay: 6 } },
      { slug: "falafel-wrap-lina", category: "Mains", cuisine: "middle-eastern", name: "Falafel Wrap", name_bn: "ফালাফেল র‍্যাপ", description: "Crisp falafel, pickles, tahini and herbs in saj bread.", description_bn: "মুচমুচে ফালাফেল, আচার, তাহিনি আর ভেষজ সাজ রুটিতে।", portion: "1 wrap", serves: 1, prep: 20, variants: [["Wrap", 32000, true]], allergens: ["gluten", "sesame"], tags: ["vegan", "vegetarian"] },
      { slug: "pistachio-baklava", category: "Sweets", cuisine: "middle-eastern", name: "Pistachio Baklava", name_bn: "পেস্তা বাকলাভা", description: "Layered filo with pistachio and orange-blossom syrup.", description_bn: "পেস্তা আর কমলা-ফুলের সিরাপে স্তরে স্তরে ফিলো।", portion: "6 pieces", serves: 3, prep: 15, variants: [["Six pieces", 48000, true]], allergens: ["gluten", "tree_nuts", "milk"], tags: ["vegetarian"], stock: 24 },
    ],
  },
  {
    slug: "mama-ades-pot",
    name: "Mama Ade's Pot",
    tagline: "Party jollof and suya from an Uttara home kitchen",
    description: "Sample kitchen (synthetic demo data). West African celebration food for weeknights and parties.",
    city: "Dhaka",
    district: "dhaka",
    area: "Uttara",
    country: "BD",
    currency: "BDT",
    timeZone: "Asia/Dhaka",
    cuisines: ["african"],
    delivery: false,
    deliveryFeeMinor: 0,
    dailyOrderLimit: 18,
    leadMinutes: 150,
    hours: [[4, "12:00", "20:00"], [5, "12:00", "21:00"], [6, "11:00", "21:00"], [7, "11:00", "18:00"]],
    categories: ["Rice", "Grills", "Sides"],
    items: [
      { slug: "party-jollof", category: "Rice", cuisine: "african", name: "Party Jollof Rice", name_bn: "পার্টি জলোফ রাইস", description: "Smoky tomato-pepper jollof with the prized bottom-of-the-pot crust.", description_bn: "ধোঁয়াটে টমেটো-মরিচের জলোফ, হাঁড়ির তলার মচমচে অংশসহ।", portion: "Tray for 4", serves: 4, prep: 90, variants: [["Tray for 4", 160000, true], ["With chicken", 220000]], allergens: [], tags: ["halal", "spicy", "gluten_free", "dairy_free"] },
      { slug: "chicken-suya", category: "Grills", cuisine: "african", name: "Chicken Suya Skewers", name_bn: "চিকেন সুইয়া স্কিউয়ার", description: "Thin-sliced chicken with peanut yaji spice, grilled and served with onions.", description_bn: "চিনাবাদামের ইয়াজি মশলায় গ্রিল করা পাতলা মুরগির মাংস।", portion: "6 skewers", serves: 2, prep: 45, variants: [["Six skewers", 65000, true]], allergens: ["peanuts"], tags: ["halal", "spicy", "gluten_free", "dairy_free"] },
      { slug: "plantain-dodo", category: "Sides", cuisine: "african", name: "Fried Plantain (Dodo)", name_bn: "ভাজা কলা (ডোডো)", description: "Ripe plantain fried until caramelised.", description_bn: "পাকা কাঁচকলা ক্যারামেল হওয়া পর্যন্ত ভাজা।", portion: "350 g", serves: 2, prep: 20, variants: [["Side", 25000, true]], allergens: [], tags: ["vegan", "vegetarian", "gluten_free", "kid_friendly"] },
      { slug: "egusi-soup", category: "Sides", cuisine: "african", name: "Egusi Soup", name_bn: "এগুসি স্যুপ", description: "Melon-seed and leafy-greens stew with smoked fish.", description_bn: "তরমুজ বীজ আর শাকের ঘন স্টু, ধোঁয়ায় শুকানো মাছসহ।", portion: "750 ml", serves: 3, prep: 75, variants: [["Pot", 85000, true]], allergens: ["fish", "crustaceans"], tags: ["spicy", "gluten_free", "dairy_free"], stock: 8 },
    ],
  },
  {
    slug: "sylheti-ranna-ghor",
    name: "Sylheti Ranna Ghor",
    tagline: "Sylheti family cooking from a Dhanmondi kitchen",
    description: "Sample kitchen (synthetic demo data). A Sylheti family in Dhaka cooking the food of home: shatkora, naga chilli and seven-layer tea.",
    city: "Dhaka",
    district: "dhaka",
    area: "Dhanmondi",
    country: "BD",
    currency: "BDT",
    timeZone: "Asia/Dhaka",
    cuisines: ["bengali"],
    delivery: true,
    deliveryFeeMinor: 6000,
    dailyOrderLimit: 20,
    leadMinutes: 120,
    hours: everyDay("12:00", "21:30"),
    categories: ["Mains", "Drinks"],
    items: [
      { slug: "chicken-shatkora-dhaka", category: "Mains", cuisine: "bengali", name: "Chicken Shatkora", name_bn: "সাতকরা দিয়ে মুরগি", description: "Chicken simmered with shatkora rind, the Sylheti citrus, cooked the way it is at home in Sylhet.", description_bn: "সিলেটের সাতকরার খোসা দিয়ে রাঁধা মুরগি, সিলেটের ঘরের মতো।", portion: "400 g", serves: 2, prep: 50, variants: [["Regular", 38000, true]], allergens: [], tags: ["halal", "gluten_free", "dairy_free"] },
      { slug: "naga-chicken-bhuna", category: "Mains", cuisine: "bengali", name: "Naga Chicken Bhuna", name_bn: "নাগা মরিচে মুরগি ভুনা", description: "Dry chicken bhuna fired up with Sylhet's naga chilli. Very hot.", description_bn: "সিলেটের নাগা মরিচে ঝাল মুরগি ভুনা। খুব ঝাল।", portion: "400 g", serves: 2, prep: 45, variants: [["Regular", 42000, true]], allergens: [], tags: ["halal", "spicy", "gluten_free", "dairy_free"] },
      { slug: "shutki-shira", category: "Mains", cuisine: "bengali", name: "Shutki Shira", name_bn: "শুঁটকি শিরা", description: "Sylheti dried-fish curry with potato and plenty of garlic.", description_bn: "আলু আর রসুনে রাঁধা সিলেটি শুঁটকির ঝোল।", portion: "350 g", serves: 2, prep: 40, variants: [["Bowl", 26000, true]], allergens: ["fish"], tags: ["halal", "spicy", "gluten_free", "dairy_free"] },
      { slug: "seven-layer-tea", category: "Drinks", cuisine: "bengali", name: "Seven-Layer Tea", name_bn: "সাত রঙের চা", description: "Srimangal-style layered tea, poured slowly so each layer holds.", description_bn: "শ্রীমঙ্গলের ধাঁচে স্তরে স্তরে ঢালা সাত রঙের চা।", portion: "1 glass", serves: 1, prep: 15, variants: [["Glass", 12000, true]], allergens: ["milk"], tags: ["vegetarian", "gluten_free"] },
    ],
  },
];

/** Editorial featured row on /discover (written to platform_settings by the seed). */
export const FEATURED_DISHES = ["mutton-kacchi-biryani", "shorshe-ilish-ruma", "mezze-sharing-box", "party-jollof"];
