import Link from "next/link";
import { getTranslations } from "next-intl/server";

/**
 * TEMPORARY foundation page. Replaced by the cinematic homepage in Phase 1
 * (see TASKS.md › P1-HOME). Kept intentionally minimal: no fake controls.
 */
export default async function FoundationPage() {
  const t = await getTranslations();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-6 py-24">
      <p className="text-sm font-semibold tracking-[0.2em] text-brand uppercase">
        {t("foundation.status")}
      </p>
      <h1 className="font-display text-display-xl text-primary">
        {t("brand.name")}
        <span lang="bn" className="mt-2 block text-display-md text-brand">
          {t("brand.nameBn")} · {t("brand.tagline")}
        </span>
      </h1>
      <p className="font-display text-display-sm text-muted-foreground italic">
        {t("brand.promise")}
      </p>
      <p className="max-w-prose text-lg text-foreground/80">{t("foundation.body")}</p>
      <Link
        href="/design-system"
        className="inline-flex w-fit items-center rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground shadow-soft transition-transform duration-fast ease-brand-out hover:-translate-y-0.5"
      >
        {t("foundation.viewDesignSystem")} →
      </Link>
    </main>
  );
}
