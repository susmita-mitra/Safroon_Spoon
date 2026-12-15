import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, LogOut, ShoppingBag } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { DashboardNav } from "@/components/layout/dashboard-nav";
import { Button } from "@/components/ui/button";
import { DASHBOARD_NAV } from "@/config/dashboard-nav";
import { signOutAction } from "@/features/auth/actions";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { getCartCount } from "@/server/orders/queries";
import { getUnreadCounts } from "@/server/messages/queries";
import { getUnreadNotificationCount } from "@/server/admin/queries";

/**
 * Dashboard shell for /app/*: calm and fast — no smooth scrolling, no GSAP, no 3D
 * (rule 7). The sidebar lists only built modules the user's roles allow; signed-out
 * visitors get the plain entry page (no sidebar). Every page re-checks access itself.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const [t, tn, session, cartCount, unread, unreadNotifications] = await Promise.all([getTranslations("dashboard"), getTranslations("nav"), getSession(), getCartCount(), getUnreadCounts(), getUnreadNotificationCount()]);
  const badges = { messages: unread.customer, kitchenMessages: unread.kitchen, notifications: unreadNotifications };
  const groups = session
    ? DASHBOARD_NAV.map((g) => ({ group: g.group, items: g.items.filter((i) => i.requires === null || can(session.roles, i.requires)) })).filter((g) => g.items.length)
    : [];
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <a
        href="#main"
        className="fixed top-3 left-3 z-50 -translate-y-20 rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground transition-transform focus:translate-y-0"
      >
        {tn("skipToContent")}
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" className="rounded-lg">
              <Wordmark size="sm" />
              <span className="sr-only"> — {tn("home")}</span>
            </Link>
            <Link href="/discover" className="hidden items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground sm:inline-flex">
              <ArrowLeft aria-hidden className="size-4" /> {t("backToSite")}
            </Link>
          </div>
          <div className="flex items-center gap-2">
            {session ? (
              <Link href="/cart" className="relative inline-flex size-10 items-center justify-center rounded-full text-primary hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                <ShoppingBag aria-hidden className="size-5" />
                <span className="sr-only">{tn("cart", { count: cartCount })}</span>
                {cartCount > 0 ? (
                  <span aria-hidden className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-bold text-brand-foreground">{cartCount}</span>
                ) : null}
              </Link>
            ) : null}
            <LocaleSwitcher className="hidden sm:block" />
            {session ? (
              <form action={signOutAction}>
                <Button type="submit" variant="ghost" size="sm" className="rounded-full">
                  <LogOut data-icon="inline-start" />
                  <span className="hidden sm:inline">{tn("signOut")}</span>
                  <span className="sr-only sm:hidden">{tn("signOut")}</span>
                </Button>
              </form>
            ) : null}
          </div>
        </div>
        {groups.length ? <DashboardNav groups={groups} layout="bar" badges={badges} /> : null}
      </header>
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 sm:px-6 lg:px-8">
        {groups.length ? (
          <aside className="hidden w-60 shrink-0 py-8 lg:block">
            <div className="sticky top-24">
              <DashboardNav groups={groups} layout="sidebar" badges={badges} />
            </div>
          </aside>
        ) : null}
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none [--account-top:2.5rem] [--account-top-lg:3rem]">
          {children}
        </main>
      </div>
    </div>
  );
}
