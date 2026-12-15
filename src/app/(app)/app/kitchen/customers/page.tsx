import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { intlLocale } from "@/features/catering/components/catering-views";
import { formatPrice } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { listKitchenCustomers } from "@/server/messages/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages.crm");
  return { title: t("title"), robots: { index: false } };
}

/** /app/kitchen/customers — own customers only (anyone who ordered), display names only. */
export default async function KitchenCustomersPage({ searchParams }: PageProps<"/app/kitchen/customers">) {
  const sp = await searchParams;
  const session = await requireUser("/app/kitchen/customers");
  const [t, td, intl] = await Promise.all([getTranslations("messages.crm"), getTranslations("dashboard"), intlLocale()]);
  if (!can(session.roles, "customers.view_own")) return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, typeof sp.b === "string" ? sp.b : undefined) : null;
  if (!kitchens || !kitchen) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  const rows = await listKitchenCustomers(kitchen.id);
  const day = (iso: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
  return (
    <AccountShell title={t("title")} eyebrow={kitchen.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/kitchen/customers" />
      <p className="mb-6 max-w-3xl text-foreground/75">{t("intro")}</p>
      {!rows ? (
        <p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p>
      ) : rows.length ? (
        <div className="overflow-x-auto rounded-3xl bg-card ring-1 ring-border">
          <table className="w-full text-sm">
            <caption className="sr-only">{t("title")}</caption>
            <thead>
              <tr className="text-muted-foreground">
                {["customer", "orders", "completed", "spent", "first", "last", "messages"].map((k) => (
                  <th key={k} scope="col" className="px-4 py-3 text-start font-semibold">{t(`col.${k}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.customerId} className="border-t border-border">
                  <th scope="row" className="px-4 py-3 text-start font-semibold">{c.displayName}{c.completedCount >= 2 ? <span className="ms-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">{t("repeat")}</span> : null}</th>
                  <td className="px-4 py-3 tabular-nums">{c.ordersCount}</td>
                  <td className="px-4 py-3 tabular-nums">{c.completedCount}</td>
                  <td className="px-4 py-3 tabular-nums">{formatPrice(c.completedTotalMinor, c.currency, intl)}</td>
                  <td className="px-4 py-3">{day(c.firstOrderAt)}</td>
                  <td className="px-4 py-3">{day(c.lastOrderAt)}</td>
                  <td className="px-4 py-3">
                    {c.conversationId ? (
                      <Link href={`/app/messages/${c.conversationId}`} className="font-semibold text-primary underline underline-offset-4">{t("open")}<span className="sr-only"> — {c.displayName}</span></Link>
                    ) : <span className="text-muted-foreground">{t("none")}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
      )}
    </AccountShell>
  );
}
