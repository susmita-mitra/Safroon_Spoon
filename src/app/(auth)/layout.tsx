import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Wordmark } from "@/components/brand/wordmark";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { HeroPoster } from "@/components/three/hero-poster";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations();
  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-surface-inverse p-12 text-surface-inverse-foreground lg:flex lg:flex-col lg:justify-between">
        <Link href="/" className="w-fit rounded-lg">
          <Wordmark tone="inverse" showBengali />
        </Link>
        <HeroPoster className="absolute top-1/2 left-1/2 size-[34rem] -translate-x-1/2 -translate-y-1/2 opacity-90" />
        <p className="relative font-display text-display-md">{t("brand.promise")}</p>
      </aside>
      <div className="flex flex-col">
        <header className="flex items-center justify-between p-4 sm:p-6">
          <Link href="/" className="rounded-lg lg:invisible">
            <Wordmark size="sm" />
            <span className="sr-only"> — {t("nav.home")}</span>
          </Link>
          <LocaleSwitcher />
        </header>
        <main id="main" className="flex flex-1 items-center justify-center px-4 pb-16 sm:px-6">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
}
