import type { Permission } from "@/lib/auth/roles";

/**
 * Dashboard sidebar. Only BUILT pages are listed (no dead links); each entry shows
 * only to users holding its permission (UI convenience — every page and action
 * re-checks on the server). Spec §21 modules arrive here as they are built.
 */
export interface DashboardNavItem {
  key: string;
  href: string;
  requires: Permission | null;
  icon: "overview" | "orders" | "saved" | "addresses" | "kitchenOrders" | "kitchen" | "availability" | "menu" | "catering" | "cateringRequests" | "pricing" | "compliance" | "review" | "delivery" | "messages" | "customers" | "earnings" | "revenue" | "ai" | "knowledge" | "marketing" | "notifications" | "admin" | "disputes" | "audit" | "content" | "images" | "analytics";
}

export const DASHBOARD_NAV: readonly { group: "account" | "kitchen" | "admin"; items: readonly DashboardNavItem[] }[] = [
  {
    group: "account",
    items: [
      { key: "overview", href: "/app", requires: null, icon: "overview" },
      { key: "orders", href: "/app/orders", requires: "orders.view_own", icon: "orders" },
      { key: "saved", href: "/app/saved", requires: "favorites.manage", icon: "saved" },
      { key: "addresses", href: "/app/addresses", requires: "addresses.manage", icon: "addresses" },
      { key: "cateringRequests", href: "/app/catering-requests", requires: "catering.request", icon: "cateringRequests" },
      { key: "messages", href: "/app/messages", requires: "orders.view_own", icon: "messages" },
      { key: "notifications", href: "/app/notifications", requires: null, icon: "notifications" },
      { key: "aiAssistant", href: "/app/ai-assistant", requires: null, icon: "ai" },
    ],
  },
  {
    group: "kitchen",
    items: [
      { key: "kitchenOrders", href: "/app/kitchen/orders", requires: "orders.fulfil_own", icon: "kitchenOrders" },
      { key: "delivery", href: "/app/kitchen/delivery", requires: "orders.fulfil_own", icon: "delivery" },
      { key: "kitchenMessages", href: "/app/kitchen/messages", requires: "customers.view_own", icon: "messages" },
      { key: "customers", href: "/app/kitchen/customers", requires: "customers.view_own", icon: "customers" },
      { key: "earnings", href: "/app/kitchen/earnings", requires: "analytics.view_own", icon: "earnings" },
      { key: "menu", href: "/app/menu", requires: "menu.manage_own", icon: "menu" },
      { key: "catering", href: "/app/catering", requires: "catering.quotes.manage_own", icon: "catering" },
      { key: "pricing", href: "/app/pricing", requires: "pricing.use", icon: "pricing" },
      { key: "compliance", href: "/app/compliance", requires: "compliance.manage_own", icon: "compliance" },
      { key: "marketing", href: "/app/marketing", requires: "marketing.use", icon: "marketing" },
      { key: "knowledge", href: "/app/kitchen/knowledge", requires: "business.manage_own", icon: "knowledge" },
      { key: "kitchen", href: "/app/kitchen", requires: "business.manage_own", icon: "kitchen" },
      { key: "availability", href: "/app/availability", requires: "availability.manage_own", icon: "availability" },
    ],
  },
  {
    group: "admin",
    items: [
      { key: "adminHome", href: "/app/admin", requires: "admin.reports.view", icon: "admin" },
      { key: "adminKitchens", href: "/app/admin/kitchens", requires: "admin.listings.moderate", icon: "kitchen" },
      { key: "adminDisputes", href: "/app/admin/disputes", requires: "admin.disputes.manage", icon: "disputes" },
      { key: "adminUsers", href: "/app/admin/users", requires: "admin.users.manage", icon: "customers" },
      { key: "adminContent", href: "/app/admin/content", requires: "admin.content.manage", icon: "content" },
      { key: "adminImages", href: "/app/admin/images", requires: "admin.content.manage", icon: "images" },
      { key: "adminAnalytics", href: "/app/admin/analytics", requires: "admin.reports.view", icon: "analytics" },
      { key: "adminAudit", href: "/app/admin/audit", requires: "admin.audit.view", icon: "audit" },
      { key: "complianceReview", href: "/app/admin/compliance", requires: "admin.documents.review", icon: "review" },
      { key: "revenue", href: "/app/admin/revenue", requires: "admin.reports.view", icon: "revenue" },
    ],
  },
];
