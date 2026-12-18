import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Wordmark } from "@/components/brand/wordmark";
import { LocaleSwitcher } from "./locale-switcher";

const GROUPS = [
  {
    key: "explore",
    links: [
      { key: "nav.discover", href: "/discover" },
      { key: "nav.chefs", href: "/chefs" },
      { key: "nav.catering", href: "/catering" },
      { key: "nav.howItWorks", href: "/how-it-works" },
      { key: "footer.demo", href: "/demo" },
    ],
  },
  {
    key: "business",
    links: [
      { key: "nav.becomeAChef", href: "/become-a-chef" },
      { key: "footer.cateringRequest", href: "/catering/request" },
      { key: "footer.pricing", href: "/pricing" },
    ],
  },
  {
    key: "company",
    links: [
      { key: "nav.about", href: "/about" },
      { key: "footer.contact", href: "/contact" },
      { key: "footer.designSystem", href: "/design-system" },
    ],
  },
] as const;

export async function SiteFooter() {
  const t = await getTranslations();
  return (
    <footer className="grain relative bg-surface-inverse text-surface-inverse-foreground">
      <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.4fr_2fr] lg:px-8">
        <div className="space-y-5">
          <Wordmark tone="inverse" showBengali />
          <p className="max-w-sm text-surface-inverse-foreground/75">{t("footer.blurb")}</p>
          <LocaleSwitcher tone="inverse" />
        </div>
        <nav aria-label={t("footer.label")} className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {GROUPS.map((g) => (
            <div key={g.key}>
              <h2 className="text-xs font-bold tracking-[0.18em] text-highlight uppercase">
                {t(`footer.groups.${g.key}`)}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="text-surface-inverse-foreground/80 transition-colors hover:text-surface-inverse-foreground"
                    >
                      {t(l.key)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-sm text-surface-inverse-foreground/65 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} Saffron Spoon · {t("brand.promise")}</p>
          <p>{t("footer.honesty")}</p>
        </div>
      </div>
    </footer>
  );
}
