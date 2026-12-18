"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { BookOpen, CalendarClock, ChefHat, Calculator, ClipboardCheck, ShieldCheck, HandPlatter, Heart, LayoutDashboard, MapPin, PartyPopper, Receipt, Store, Truck, MessagesSquare, Users, Wallet, ChartColumn, Bot, Lightbulb, Megaphone, Bell, Gauge, Scale, ScrollText, PenLine, ImageIcon, ChartLine } from "lucide-react";
import type { DashboardNavItem } from "@/config/dashboard-nav";
import { cn } from "@/lib/utils";

const ICONS = {
  overview: LayoutDashboard,
  orders: Receipt,
  saved: Heart,
  addresses: MapPin,
  kitchenOrders: ChefHat,
  kitchen: Store,
  availability: CalendarClock,
  menu: BookOpen,
  catering: HandPlatter,
  cateringRequests: PartyPopper,
  pricing: Calculator,
  compliance: ShieldCheck,
  review: ClipboardCheck,
  delivery: Truck,
  messages: MessagesSquare,
  customers: Users,
  earnings: Wallet,
  revenue: ChartColumn,
  ai: Bot,
  knowledge: Lightbulb,
  marketing: Megaphone,
  notifications: Bell,
  admin: Gauge,
  disputes: Scale,
  audit: ScrollText,
  content: PenLine,
  images: ImageIcon,
  analytics: ChartLine,
} as const;

/** Longest matching href wins, so /app/kitchen/orders doesn't also light up /app/kitchen. */
function activeHref(pathname: string, hrefs: string[]) {
  return hrefs.filter((h) => pathname === h || (h !== "/app" && pathname.startsWith(`${h}/`))).sort((a, b) => b.length - a.length)[0];
}

export function DashboardNav({ groups, layout, badges = {} }: { groups: { group: string; items: DashboardNavItem[] }[]; layout: "sidebar" | "bar"; badges?: Record<string, number> }) {
  const t = useTranslations("dashboard.nav");
  const pathname = usePathname();
  const current = activeHref(pathname, groups.flatMap((g) => g.items.map((i) => i.href)));
  const link = (item: DashboardNavItem) => {
    const Icon = ICONS[item.icon];
    const active = item.href === current;
    return (
      <li key={item.href} className={layout === "bar" ? "shrink-0" : undefined}>
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
            active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary",
            layout === "bar" && "whitespace-nowrap",
          )}
        >
          <Icon aria-hidden className="size-4 shrink-0" />
          {t(item.key)}
          {badges[item.key] ? (
            <span className="ms-auto rounded-full bg-brand px-2 text-xs font-bold text-brand-foreground tabular-nums">
              <span aria-hidden>{badges[item.key]}</span>
              <span className="sr-only">{t("unread", { count: badges[item.key] })}</span>
            </span>
          ) : null}
        </Link>
      </li>
    );
  };
  if (layout === "bar") {
    return (
      <nav aria-label={t("label")} className="overflow-x-auto border-b border-border bg-card px-4 py-2 lg:hidden">
        <ul className="flex gap-1">{groups.flatMap((g) => g.items.map(link))}</ul>
      </nav>
    );
  }
  return (
    <nav aria-label={t("label")} className="space-y-6">
      {groups.map((g) => (
        <div key={g.group}>
          <p className="px-3 text-xs font-bold tracking-widest text-muted-foreground uppercase">{t(`groups.${g.group}`)}</p>
          <ul className="mt-2 space-y-1">{g.items.map(link)}</ul>
        </div>
      ))}
    </nav>
  );
}
