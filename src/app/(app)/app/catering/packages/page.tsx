import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { PackageControls, PackageForm } from "@/features/catering/components/catering-forms";
import { intlLocale } from "@/features/catering/components/catering-views";
import { formatPrice, localized } from "@/features/marketplace/format";
import { toMajorString } from "@/features/menu/form-data";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { getKitchenSettings, listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { listPackages } from "@/server/catering/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catering.packages");
  return { title: t("title"), robots: { index: false } };
}

/** /app/catering/packages — per-person catering sets: create, edit, publish, delete. */
export default async function CateringPackagesPage({ searchParams }: PageProps<"/app/catering/packages">) {
  const sp = await searchParams;
  const session = await requireUser("/app/catering/packages");
  const [t, tk, td, locale, intl] = await Promise.all([
    getTranslations("catering.packages"), getTranslations("catering.kitchen"), getTranslations("dashboard"), getLocale(), intlLocale(),
  ]);
  if (!can(session.roles, "catering.packages.manage_own")) {
    return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  }
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, sp.b) : null;
  if (!kitchens || !kitchen) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  }
  const [packages, settings] = await Promise.all([listPackages(kitchen.id), getKitchenSettings(kitchen.id)]);
  if (!packages || !settings) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{tk("unavailable")}</p></AccountShell>;
  }
  const back = { href: `/app/catering?b=${kitchen.id}`, label: tk("backToCatering") };
  return (
    <AccountShell title={t("title")} eyebrow={kitchen.name} back={back} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/catering/packages" />
      <p className="mb-8 max-w-2xl text-foreground/75">{t("intro")}</p>
      <div className="grid gap-10 lg:grid-cols-[1fr_26rem]">
        <section aria-labelledby="pk-h">
          <h2 id="pk-h" className="sr-only">{t("title")}</h2>
          {packages.length ? (
            <ul className="space-y-4">
              {packages.map((p) => {
                const name = localized(locale, p.name, p.nameBn);
                return (
                  <li key={p.id} className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-xl text-primary">{name}</h3>
                          <Badge variant={p.isPublished ? "default" : "secondary"}>{p.isPublished ? t("live") : t("draft")}</Badge>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-brand">
                          {t("perPerson", { price: formatPrice(p.pricePerPersonMinor, p.currency, intl) })} · {p.maxGuests ? t("guestRange", { min: p.minGuests, max: p.maxGuests }) : t("guestMin", { min: p.minGuests })}
                        </p>
                      </div>
                      <PackageControls packageId={p.id} published={p.isPublished} name={name} />
                    </div>
                    {p.description ? <p className="mt-3 text-sm text-foreground/80">{p.description}</p> : null}
                    {p.items.length ? (
                      <ul className="mt-3 flex flex-wrap gap-2">
                        {p.items.map((it) => <li key={it} className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{it}</li>)}
                      </ul>
                    ) : null}
                    <details className="mt-4 border-t border-border pt-4">
                      <summary className="cursor-pointer text-sm font-semibold text-primary">{t("edit")}<span className="sr-only"> {name}</span></summary>
                      <div className="mt-4">
                        <PackageForm
                          businessId={kitchen.id}
                          currency={settings.currency}
                          initial={{
                            id: p.id, name: p.name, nameBn: p.nameBn ?? "", description: p.description, items: p.items.join("\n"),
                            price: toMajorString(p.pricePerPersonMinor, p.currency), minGuests: p.minGuests, maxGuests: p.maxGuests ? String(p.maxGuests) : "",
                          }}
                        />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
          )}
        </section>
        <section aria-labelledby="new-h" className="h-fit rounded-3xl bg-card p-6 ring-1 ring-border">
          <h2 id="new-h" className="mb-4 font-display text-xl text-primary">{t("new")}</h2>
          <PackageForm businessId={kitchen.id} currency={settings.currency} onDoneLabel={t("created")} />
        </section>
      </div>
    </AccountShell>
  );
}
