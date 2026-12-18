/**
 * Help articles for the Customer Support agent (platform FAQ retrieval, spec §14 #4).
 * Platform knowledge — not tenant data — so it is safe to quote to anyone. Every fact
 * here mirrors behaviour that is built and enforced in the database (see the comments);
 * keep them in step when the rules change. Keywords: lowercase English + Bengali.
 */

export interface HelpArticle {
  id: string;
  keywords: readonly string[];
  en: { title: string; answer: string };
  bn: { title: string; answer: string };
}

export const HELP_ARTICLES: readonly HelpArticle[] = [
  {
    // place_order + checkout_slots (0010)
    id: "ordering",
    keywords: ["order", "place", "checkout", "cart", "buy", "অর্ডার", "কার্ট", "চেকআউট", "কিনব"],
    en: {
      title: "How ordering works",
      answer: "Add dishes from one kitchen to your cart, then choose pickup or delivery, a time the kitchen can actually make, and how to pay at checkout. The kitchen then accepts or declines your order; you can follow it under Orders.",
    },
    bn: {
      title: "অর্ডার যেভাবে কাজ করে",
      answer: "একটি কিচেন থেকে খাবার কার্টে যোগ করুন, তারপর চেকআউটে পিকআপ বা ডেলিভারি, কিচেন যে সময়ে বানাতে পারবে এমন একটি সময়, আর পেমেন্টের পদ্ধতি বেছে নিন। এরপর কিচেন অর্ডারটি গ্রহণ বা বাতিল করবে; “অর্ডার” পাতায় সব দেখতে পাবেন।",
    },
  },
  {
    // public.cancel_my_order: only while pending_confirmation (0011)
    id: "cancel",
    keywords: ["cancel", "cancellation", "বাতিল", "ক্যানসেল"],
    en: {
      title: "Cancelling an order",
      answer: "You can cancel an order yourself only while it is waiting for the kitchen to accept it — use Cancel on the order page. After the kitchen accepts, please message the kitchen from the order page.",
    },
    bn: {
      title: "অর্ডার বাতিল করা",
      answer: "কিচেন অর্ডার গ্রহণ করার আগ পর্যন্তই আপনি নিজে অর্ডার বাতিল করতে পারবেন — অর্ডারের পাতায় “বাতিল” বোতাম ব্যবহার করুন। কিচেন গ্রহণ করার পরে অর্ডারের পাতা থেকে কিচেনকে মেসেজ করুন।",
    },
  },
  {
    // request_refund: 48 h after completion; kitchen decides (0012)
    id: "refunds",
    keywords: ["refund", "money back", "wrong", "bad", "complaint", "রিফান্ড", "টাকা ফেরত", "অভিযোগ", "খারাপ"],
    en: {
      title: "Refunds",
      answer: "If something went wrong, open the order and use Request a refund within 48 hours after it was completed, saying what happened. The kitchen reviews it and decides; you will see the decision on the order page.",
    },
    bn: {
      title: "রিফান্ড",
      answer: "কোনো সমস্যা হলে অর্ডার সম্পন্ন হওয়ার ৪৮ ঘণ্টার মধ্যে অর্ডারের পাতা থেকে “রিফান্ডের অনুরোধ” করুন এবং কী হয়েছে লিখুন। কিচেন বিষয়টি দেখে সিদ্ধান্ত নেবে; সিদ্ধান্ত অর্ডারের পাতায় দেখা যাবে।",
    },
  },
  {
    // isSimulatedMethod: only cash is real (src/features/orders/status.ts)
    id: "payments",
    keywords: ["pay", "payment", "bkash", "nagad", "card", "cash", "পেমেন্ট", "বিকাশ", "নগদ", "কার্ড", "ক্যাশ", "টাকা"],
    en: {
      title: "Payments",
      answer: "Cash is paid to the kitchen on pickup or delivery. bKash, Nagad and card payments are simulated in this version of Saffron Spoon — no real money moves, and the app labels them as simulated.",
    },
    bn: {
      title: "পেমেন্ট",
      answer: "ক্যাশ পেমেন্ট পিকআপ বা ডেলিভারির সময় কিচেনকে দিতে হয়। এই সংস্করণে বিকাশ, নগদ ও কার্ড পেমেন্ট সিমুলেটেড — আসল টাকা লেনদেন হয় না, অ্যাপেও সেভাবেই লেখা থাকে।",
    },
  },
  {
    // delivery_records / delivery_tracking (0019)
    id: "delivery",
    keywords: ["delivery", "deliver", "track", "where is", "late", "courier", "rider", "ডেলিভারি", "কোথায়", "দেরি", "ট্র্যাক", "রাইডার"],
    en: {
      title: "Delivery and tracking",
      answer: "For delivery orders the order page shows the delivery steps (assigned, picked up, on the way, delivered) and a map with the kitchen and your drop-off pin. There is no live GPS. Couriers marked Simulated are updated by the kitchen. If it is late, message the kitchen from the order page.",
    },
    bn: {
      title: "ডেলিভারি ও ট্র্যাকিং",
      answer: "ডেলিভারি অর্ডারের পাতায় ধাপগুলো (দায়িত্ব দেওয়া, তোলা হয়েছে, পথে, পৌঁছে গেছে) আর কিচেন ও আপনার ঠিকানার পিনসহ একটি ম্যাপ দেখা যায়। লাইভ জিপিএস নেই। “সিমুলেটেড” কুরিয়ারের অবস্থা কিচেন নিজে আপডেট করে। দেরি হলে অর্ডারের পাতা থেকে কিচেনকে মেসেজ করুন।",
    },
  },
  {
    // conversations (0020)
    id: "contact-kitchen",
    keywords: ["message", "contact", "talk", "ask the kitchen", "chat", "human", "person", "মেসেজ", "যোগাযোগ", "কথা", "মানুষ"],
    en: {
      title: "Talking to the kitchen",
      answer: "Each order has its own message thread — open the order and choose Message the kitchen. To ask a kitchen something before ordering, use Ask the kitchen on its page. Your e-mail and phone number are never shown to the kitchen in messages.",
    },
    bn: {
      title: "কিচেনের সঙ্গে কথা বলা",
      answer: "প্রতিটি অর্ডারের নিজস্ব মেসেজ থ্রেড আছে — অর্ডারটি খুলে “কিচেনকে মেসেজ” বেছে নিন। অর্ডারের আগে কিছু জানতে চাইলে কিচেনের পাতায় “কিচেনকে জিজ্ঞেস করুন” ব্যবহার করুন। মেসেজে আপনার ইমেইল বা ফোন নম্বর কিচেন দেখতে পায় না।",
    },
  },
  {
    // catering_requests / quotes (0016)
    id: "catering",
    keywords: ["catering", "event", "party", "wedding", "guests", "quote", "ক্যাটারিং", "অনুষ্ঠান", "বিয়ে", "দাওয়াত", "অতিথি", "কোটেশন"],
    en: {
      title: "Catering for events",
      answer: "Send a catering request from a kitchen's catering page with the date, guest count and what you need. The kitchen replies with a quote, which you can accept or decline under Catering requests. Nothing is booked until you accept a quote.",
    },
    bn: {
      title: "অনুষ্ঠানের ক্যাটারিং",
      answer: "কিচেনের ক্যাটারিং পাতা থেকে তারিখ, অতিথির সংখ্যা আর কী লাগবে লিখে অনুরোধ পাঠান। কিচেন একটি কোটেশন পাঠাবে, যা “ক্যাটারিং অনুরোধ” পাতায় গ্রহণ বা বাতিল করতে পারবেন। কোটেশন গ্রহণ না করা পর্যন্ত কিছুই বুক হয় না।",
    },
  },
  {
    // allergens are declared by kitchens (menu_item_allergens, 0006)
    id: "allergens",
    keywords: ["allergy", "allergen", "allergic", "nuts", "gluten", "halal", "vegetarian", "এলার্জি", "অ্যালার্জি", "অ্যালার্জেন", "বাদাম", "হালাল", "নিরামিষ"],
    en: {
      title: "Allergens and dietary needs",
      answer: "Allergen and dietary labels on each dish are declared by the kitchen that cooks it. If you have an allergy, check the dish page and confirm with the kitchen by message before ordering — home kitchens may handle many ingredients.",
    },
    bn: {
      title: "অ্যালার্জেন ও খাদ্যাভ্যাস",
      answer: "প্রতিটি খাবারের অ্যালার্জেন ও খাদ্যাভ্যাসের লেবেল সেই কিচেন নিজে দেয়। অ্যালার্জি থাকলে অর্ডারের আগে খাবারের পাতা দেখে নিন এবং মেসেজে কিচেনের সঙ্গে নিশ্চিত হয়ে নিন — ঘরোয়া কিচেনে অনেক উপকরণ একসঙ্গে ব্যবহার হতে পারে।",
    },
  },
  {
    id: "become-chef",
    keywords: ["become a chef", "sell", "open a kitchen", "home chef", "join", "বিক্রি", "কিচেন খুল", "হোম শেফ", "যোগ দি"],
    en: {
      title: "Selling on Saffron Spoon",
      answer: "Home chefs can create a kitchen during onboarding, add dishes, set availability, complete the Compliance centre and then submit the kitchen for review from the kitchen dashboard. Kitchens pay a 10% commission on the food subtotal of completed orders.",
    },
    bn: {
      title: "স্যাফরন স্পুনে বিক্রি করা",
      answer: "হোম শেফরা অনবোর্ডিংয়ের সময় একটি কিচেন তৈরি করে খাবার যোগ করতে, সময়সূচি ঠিক করতে ও কমপ্লায়েন্স সেন্টার পূরণ করে কিচেন ড্যাশবোর্ড থেকে রিভিউয়ের জন্য জমা দিতে পারেন। সম্পন্ন অর্ডারের খাবারের দামের ওপর কিচেন ১০% কমিশন দেয়।",
    },
  },
  {
    id: "assistant",
    keywords: ["assistant", "ai", "what can you do", "privacy", "data", "gemini", "এআই", "সহকারী", "তুমি কি", "গোপনীয়তা", "তথ্য"],
    en: {
      title: "About this assistant",
      answer: "Saffron Spoon AI can explain your orders, how the app works and — for kitchens — menu and pricing insights. It only reads and drafts: it never places, cancels, refunds or changes anything. When Gemini is used, e-mail addresses and phone numbers are removed first; your chats are visible only to you and you can delete them.",
    },
    bn: {
      title: "এই সহকারী সম্পর্কে",
      answer: "স্যাফরন স্পুন এআই আপনার অর্ডার, অ্যাপ কীভাবে চলে, আর কিচেনের জন্য মেনু ও দামের বিশ্লেষণ বুঝিয়ে দিতে পারে। এটি শুধু পড়ে ও খসড়া লেখে: কখনো কিছু অর্ডার, বাতিল, রিফান্ড বা পরিবর্তন করে না। জেমিনি ব্যবহার হলে আগে ইমেইল ও ফোন নম্বর সরিয়ে ফেলা হয়; আপনার চ্যাট শুধু আপনিই দেখতে পান এবং মুছে ফেলতে পারেন।",
    },
  },
];

/** Keyword search (PostgreSQL FTS arrives with tenant knowledge in M2). Best first, at most `limit`. */
export function searchHelp(query: string, locale: "en" | "bn", limit = 2) {
  const q = query.toLowerCase();
  return HELP_ARTICLES.map((a) => ({ a, s: a.keywords.reduce((n, k) => (q.includes(k) ? n + (k.includes(" ") ? 2 : 1) : n), 0) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)
    .slice(0, limit)
    .map(({ a }) => ({ id: a.id, ...a[locale] }));
}
