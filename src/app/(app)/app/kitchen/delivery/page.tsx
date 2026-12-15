import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { DeliverySettingsForm } from "@/features/delivery/components/delivery-forms";
import { intlLocale } from "@/features/catering/components/catering-views";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { getKitchenSettings, listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { getDeliverySettings, listActiveDeliveries } from "@/server/delivery/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("delivery");
  return { title: t("pageTitle"), robots: { index: false } };
}

/** /app/kitchen/delivery — open delivery orders at a glance + delivery window and private kitchen pin. */
export default async function KitchenDeliveryPage({ searchParams }: PageProps<"/app/kitchen/delivery">) {
  const sp = await searchParams;
  const session = await requireUser("/app/kitchen/delivery");
  const [t, td, intl] = await Promise.all([getTranslations("delivery"), getTranslations("dashboard"), intlLocale()]);
  if (!can(session.roles, "orders.fulfil_own")) return <AccountShell title={t("pageTitle")}><NotKitchen /></AccountShell>;
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, typeof sp.b === "string" ? sp.b : undefined) : null;
  if (!kitchens || !kitchen) {
    return <AccountShell title={t("pageTitle")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  }
  const [active, settings, kitchenSettings] = await Promise.all([listActiveDeliveries(kitchen.id), getDeliverySettings(kitchen.id), getKitchenSettings(kitchen.id)]);
  if (!active || !settings || !kitchenSettings) {
    return <AccountShell title={t("pageTitle")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  }
  const when = (iso: string) =>
    new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: kitchenSettings.timeZone }).format(new Date(iso));

  return (
    <AccountShell title={t("pageTitle")} eyebrow={kitchen.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/kitchen/delivery" />
      <p className="mb-8 max-w-3xl text-foreground/75">{t("intro")}</p>
      <section aria-labelledby="active-h" className="mb-12">
        <h2 id="active-h" className="mb-4 font-display text-2xl text-primary">{t("active", { count: active.length })}</h2>
        {active.length ? (
          <ul className="space-y-3">
            {active.map((a) => (
              <li key={a.orderId} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 ring-1 ring-border">
                <div>
                  <Link href={`/app/orders/${a.orderNumber}#delivery-h`} className="font-mono font-semibold text-primary underline-offset-4 hover:underline">{a.orderNumber}</Link>
                  <p className="text-sm text-muted-foreground">{when(a.scheduledFor)}</p>
                </div>
                <p className="text-sm font-medium">
                  {a.status ? `${t(`status.${a.status}`)} · ${t(`mode.${a.mode ?? "self"}`)}${a.courierName ? ` · ${a.courierName}` : ""}` : t("unassigned")}
                  {a.mode === "simulated_courier" ? <span className="ms-2 rounded-full border border-dashed border-primary/40 px-2 py-0.5 text-xs font-semibold text-primary">{t("simulated")}</span> : null}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("noActive")}</p>
        )}
      </section>
      {can(session.roles, "business.manage_own") ? (
        <section aria-labelledby="settings-h" className="max-w-3xl rounded-3xl bg-card p-6 ring-1 ring-border">
          <h2 id="settings-h" className="mb-4 font-display text-2xl text-primary">{t("settings.title")}</h2>
          <DeliverySettingsForm businessId={kitchen.id} windowMinutes={settings.windowMinutes} pin={settings.pin} countryCode={kitchenSettings.countryCode} />
        </section>
      ) : null}
    </AccountShell>
  );
}
