import { getTranslations } from "next-intl/server";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { FoodCursor } from "@/components/motion/food-cursor";
import { getSession } from "@/lib/auth/session";
import { getCartCount } from "@/server/orders/queries";

export default async function MarketingLayout({ children }: LayoutProps<"/">) {
  const [session, t, cartCount] = await Promise.all([getSession(), getTranslations("nav"), getCartCount()]);
  const user = session ? { displayName: session.profile?.displayName ?? session.email ?? "", cartCount } : null;
  return (
    <>
      <a
        href="#main"
        className="fixed top-3 left-3 z-50 -translate-y-20 rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground transition-transform focus:translate-y-0"
      >
        {t("skipToContent")}
      </a>
      <SmoothScroll />
      <FoodCursor />
      <SiteHeader user={user} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
