"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import { ArrowRight, Menu, LayoutDashboard, LogOut, ShoppingBag } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { PUBLIC_NAV } from "@/config/site";
import { signOutAction } from "@/features/auth/actions";
import { cn } from "@/lib/utils";
import { LocaleSwitcher } from "./locale-switcher";

export interface HeaderUser {
  displayName: string;
  /** Lines in the cart (0 hides the badge). */
  cartCount: number;
}

/** Marketing routes whose first section is light (cream), so the header stays dark-on-light. */
const LIGHT_TOP_ROUTES = ["/cart", "/checkout", "/design-system"] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader({ user }: { user: HeaderUser | null }) {
  const t = useTranslations();
  const pathname = usePathname();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 24));
  // Every marketing page except these opens on a dark (night / ink) hero, so at the top of
  // the page the header floats transparently over it with light text.
  const lightTop = LIGHT_TOP_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  const inverse = !lightTop && !scrolled;

  return (
    <header
      // CSS entrance (not Motion): server markup is always visible, so there is no
      // hydration mismatch and no invisible header without JS / with reduced motion.
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-[background-color,box-shadow,backdrop-filter] duration-300 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-4 motion-safe:duration-500",
        inverse
          ? // A soft ink scrim keeps the light nav legible over any hero.
            "bg-gradient-to-b from-ink/80 via-ink/35 to-transparent"
          : scrolled
            ? "bg-background/85 shadow-soft backdrop-blur-md supports-[backdrop-filter]:bg-background/70"
            : "bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:h-20 lg:px-8">
        <Link href="/" className="rounded-lg">
          <Wordmark size="sm" tone={inverse ? "inverse" : "default"} />
          <span className="sr-only"> — {t("nav.home")}</span>
        </Link>

        <nav aria-label={t("nav.primary")} className="hidden lg:block">
          <ul className="flex items-center gap-2">
            {PUBLIC_NAV.filter((i) => i.key !== "home").map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "kk-nav-link group/nav relative inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[15px] font-medium transition-colors duration-fast",
                      // Hover: the label rolls up into a lavender copy and a gradient underline
                      // grows from the centre (CSS in globals.css; static under reduced motion).
                      inverse && "kk-nav-inverse",
                      inverse
                        ? active
                          ? "text-night"
                          : "text-cream-muted hover:text-cream"
                        : active
                          ? "text-primary"
                          : "text-foreground/75 hover:text-foreground",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="nav-active"
                        className={cn("absolute inset-0 -z-10 rounded-full", inverse ? "bg-cream" : "bg-secondary")}
                        transition={{ type: "spring", stiffness: 400, damping: 34 }}
                      />
                    ) : null}
                    <span aria-hidden className="size-1 rounded-full bg-current" />
                    <span className="kk-nav-roll">
                      <span>{t(`nav.${item.key}`)}</span>
                      <span aria-hidden className="kk-nav-roll-copy">{t(`nav.${item.key}`)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
        {user ? (
          <Link
            href="/cart"
            aria-current={pathname === "/cart" ? "page" : undefined}
            className={cn(
              "relative inline-flex size-11 items-center justify-center rounded-full transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              inverse ? "text-cream hover:bg-white/10" : "text-primary hover:bg-muted",
            )}
          >
            <ShoppingBag aria-hidden className="size-5" />
            <span className="sr-only">{t("nav.cart", { count: user.cartCount })}</span>
            {user.cartCount > 0 ? (
              <span aria-hidden className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-bold text-brand-foreground">
                {user.cartCount}
              </span>
            ) : null}
          </Link>
        ) : null}
        <div className="hidden items-center gap-3 lg:flex">
          <LocaleSwitcher tone={inverse ? "inverse" : "default"} />
          {user ? (
            <>
              <Button asChild variant="secondary" size="lg" className="rounded-full px-4">
                <Link href="/app">
                  <LayoutDashboard data-icon="inline-start" />
                  {t("nav.dashboard")}
                </Link>
              </Button>
              <form action={signOutAction}>
                <Button type="submit" variant="ghost" size="lg" className={cn("rounded-full", inverse && "text-cream hover:bg-white/10 hover:text-cream")}>
                  <LogOut data-icon="inline-start" />
                  {t("nav.signOut")}
                </Button>
              </form>
            </>
          ) : (
            <Link
              href="/login"
              className={cn(
                "rounded-full px-2 py-2 text-[15px] font-semibold transition-colors hover:underline hover:underline-offset-4",
                inverse ? "text-saffron hover:text-gold-soft" : "text-primary",
              )}
            >
              {t("nav.signIn")}
            </Link>
          )}
          {/* Primary action: a pill with a round arrow badge that turns on hover. */}
          <Link
            href="/discover"
            className={cn(
              "group/order inline-flex items-center gap-3 rounded-full py-1.5 pr-5 pl-1.5 text-[15px] font-semibold transition-colors",
              inverse ? "bg-white/10 text-cream ring-1 ring-white/20 backdrop-blur-md hover:bg-white/15" : "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            <span aria-hidden className={cn("grid size-9 place-items-center rounded-full transition-transform duration-300 motion-safe:group-hover/order:-rotate-45", inverse ? "bg-saffron text-night" : "bg-primary-foreground text-primary")}>
              <ArrowRight className="size-4" />
            </span>
            {t("nav.orderFood")}
          </Link>
        </div>

        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon-lg" className={cn("lg:hidden", inverse && "text-cream hover:bg-white/10 hover:text-cream")} aria-label={t("nav.openMenu")}>
              <Menu className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-[min(88vw,22rem)] bg-background">
            <SheetHeader>
              <SheetTitle>
                <Wordmark size="sm" showBengali />
              </SheetTitle>
              <SheetDescription className="sr-only">{t("nav.primary")}</SheetDescription>
            </SheetHeader>
            <nav aria-label={t("nav.primary")} className="px-4">
              <ul className="space-y-1">
                {PUBLIC_NAV.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.key}>
                      <SheetClose asChild>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "block rounded-xl px-3 py-3 font-display text-xl",
                            active ? "bg-secondary text-primary" : "text-foreground hover:bg-muted",
                          )}
                        >
                          {t(`nav.${item.key}`)}
                        </Link>
                      </SheetClose>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="mt-auto space-y-4 p-4">
              <LocaleSwitcher />
              <Button asChild size="lg" variant="secondary" className="w-full rounded-full">
                <Link href="/discover" onClick={() => setOpen(false)}>
                  {t("nav.orderFood")}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              {user ? (
                <div className="flex flex-col gap-2">
                  <Button asChild size="lg" className="rounded-full">
                    <Link href="/app" onClick={() => setOpen(false)}>
                      {t("nav.dashboard")}
                    </Link>
                  </Button>
                  <form action={signOutAction}>
                    <Button type="submit" variant="outline" size="lg" className="w-full rounded-full">
                      {t("nav.signOut")}
                    </Button>
                  </form>
                </div>
              ) : (
                <Button asChild size="lg" className="w-full rounded-full">
                  <Link href="/login" onClick={() => setOpen(false)}>
                    {t("nav.signIn")}
                  </Link>
                </Button>
              )}
            </div>
          </SheetContent>
        </Sheet>
        </div>
      </div>
    </header>
  );
}
