/**
 * Role & permission model (single source of truth for app-layer checks).
 * The database mirrors this with `user_roles` + RLS helper functions; app checks
 * are defence-in-depth, NOT a substitute for RLS. Hidden navigation is never security.
 */

export const ROLES = ["customer", "home_chef", "caterer", "platform_admin", "super_admin"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  // Customer
  "marketplace.browse",
  "favorites.manage",
  "orders.place",
  "orders.view_own",
  "catering.request",
  "reviews.write_verified",
  "addresses.manage",
  "privacy.manage_own",
  // Vendor (chef + caterer)
  "business.manage_own",
  "menu.manage_own",
  "inventory.manage_own",
  "availability.manage_own",
  "orders.fulfil_own",
  "customers.view_own",
  "pricing.use",
  "marketing.use",
  "analytics.view_own",
  "compliance.manage_own",
  // Catering (every kitchen may opt in — migration 0016)
  "catering.packages.manage_own",
  "catering.quotes.manage_own",
  "catering.bookings.manage_own",
  // Platform admin
  "admin.users.manage",
  "admin.listings.moderate",
  "admin.documents.review",
  "admin.disputes.manage",
  "admin.reports.view",
  "admin.audit.view",
  "admin.content.manage",
  // Super admin
  "admin.settings.manage",
  "admin.roles.manage",
  "admin.security.review",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const CUSTOMER: readonly Permission[] = [
  "marketplace.browse",
  "favorites.manage",
  "orders.place",
  "orders.view_own",
  "catering.request",
  "reviews.write_verified",
  "addresses.manage",
  "privacy.manage_own",
];

const VENDOR_COMMON: readonly Permission[] = [
  "marketplace.browse",
  "privacy.manage_own",
  "business.manage_own",
  "menu.manage_own",
  "inventory.manage_own",
  "availability.manage_own",
  "orders.fulfil_own",
  "customers.view_own",
  "pricing.use",
  "marketing.use",
  "analytics.view_own",
  "compliance.manage_own",
];

const CATERING: readonly Permission[] = [
  "catering.packages.manage_own",
  "catering.quotes.manage_own",
  "catering.bookings.manage_own",
];

const PLATFORM_ADMIN: readonly Permission[] = [
  "marketplace.browse",
  "privacy.manage_own",
  "admin.users.manage",
  "admin.listings.moderate",
  "admin.documents.review",
  "admin.disputes.manage",
  "admin.reports.view",
  "admin.audit.view",
  "admin.content.manage",
];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  customer: new Set(CUSTOMER),
  // Owner decision 2026-12-10: any kitchen may take catering requests (opt-in per kitchen).
  home_chef: new Set<Permission>([...VENDOR_COMMON, ...CATERING]),
  caterer: new Set<Permission>([...VENDOR_COMMON, ...CATERING]),
  platform_admin: new Set(PLATFORM_ADMIN),
  super_admin: new Set<Permission>([
    ...PLATFORM_ADMIN,
    "admin.settings.manage",
    "admin.roles.manage",
    "admin.security.review",
  ]),
};

/** A user may hold several roles (e.g. a chef who also orders food). */
export function can(roles: readonly Role[], permission: Permission): boolean {
  return roles.some((r) => ROLE_PERMISSIONS[r].has(permission));
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export const isVendor = (roles: readonly Role[]) =>
  roles.includes("home_chef") || roles.includes("caterer");
export const isAdmin = (roles: readonly Role[]) =>
  roles.includes("platform_admin") || roles.includes("super_admin");
