import type { Permission } from "@/lib/auth/roles";

export const siteConfig = {
  name: "Saffron Spoon",
  nameBn: "স্যাফরন স্পুন",
  tagline: "খেতে ভালোবাসি!",
  promise: "A Taste of Home, Everywhere.",
  description:
    "An AI-native marketplace for authentic home cooking and small-scale catering — connecting customers with home chefs and caterers in Bangladesh and worldwide.",
} as const;

/** Public navigation (labels are i18n keys under `nav.*`). */
export const PUBLIC_NAV = [
  { key: "home", href: "/" },
  { key: "discover", href: "/discover" },
  { key: "chefs", href: "/chefs" },
  { key: "catering", href: "/catering" },
  { key: "howItWorks", href: "/how-it-works" },
  { key: "becomeAChef", href: "/become-a-chef" },
  { key: "about", href: "/about" },
] as const;

/**
 * Authenticated navigation. `requires` filters what a role SEES; every route and
 * server operation re-checks permission independently (UI visibility ≠ security).
 */
export const APP_NAV: readonly { key: string; href: string; requires: Permission | null }[] = [
  { key: "overview", href: "/app", requires: null },
  { key: "orders", href: "/app/orders", requires: null },
  { key: "menu", href: "/app/menu", requires: "menu.manage_own" },
  { key: "availability", href: "/app/availability", requires: "availability.manage_own" },
  { key: "catering", href: "/app/catering", requires: null },
  { key: "customers", href: "/app/customers", requires: "customers.view_own" },
  { key: "pricing", href: "/app/pricing", requires: "pricing.use" },
  { key: "compliance", href: "/app/compliance", requires: "compliance.manage_own" },
  { key: "marketing", href: "/app/marketing", requires: "marketing.use" },
  { key: "analytics", href: "/app/analytics", requires: "analytics.view_own" },
  { key: "aiAssistant", href: "/app/ai-assistant", requires: null },
  { key: "settings", href: "/app/settings", requires: null },
];
