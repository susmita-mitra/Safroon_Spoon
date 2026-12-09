import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { MapPin, Phone, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AccountShell } from "@/components/layout/account-shell";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { localized } from "@/features/marketplace/format";
import { AddressActions } from "@/features/customers/components/address-actions";
import { ADDRESS_LIMIT } from "@/features/customers/schemas";
import { listBdDistricts, listMyAddresses, type CustomerAddress } from "@/server/customers/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("customers.addresses");
  return { title: t("title"), robots: { index: false } };
}

/** /app/addresses — the signed-in customer's address book (owner-only rows, RLS). */
export default async function AddressesPage() {
  const session = await requireUser("/app/addresses");
  const [t, ta, locale] = await Promise.all([getTranslations("customers.addresses"), getTranslations("customers"), getLocale()]);
  const back = { href: "/app", label: ta("backToAccount") };

  if (!can(session.roles, "addresses.manage")) {
    return (
      <AccountShell title={t("title")} back={back}>
        <p role="status" className="text-lg text-foreground/75">{ta("noPermission")}</p>
      </AccountShell>
    );
  }

  const [addresses, divisions] = await Promise.all([listMyAddresses(), listBdDistricts()]);
  if (!addresses) {
    return (
      <AccountShell title={t("title")} back={back}>
        <p role="status" className="text-lg text-foreground/75">{ta("unavailable")}</p>
      </AccountShell>
    );
  }

  const districtName = new Map(
    (divisions ?? []).flatMap((d) => d.districts.map((x) => [x.key, `${localized(locale, x.nameEn, x.nameBn)}, ${localized(locale, d.nameEn, d.nameBn)}`] as const)),
  );
  const regionName = new Intl.DisplayNames([locale === "bn" ? "bn-BD" : "en-GB"], { type: "region" });
  const lines = (a: CustomerAddress) =>
    a.countryCode === "BD"
      ? [a.addressLine, a.area, a.districtKey ? (districtName.get(a.districtKey) ?? a.districtKey) : null, regionName.of("BD")]
      : [a.addressLine, [a.city, a.postalCode].filter(Boolean).join(" "), regionName.of(a.countryCode) ?? a.countryCode];
  const atLimit = addresses.length >= ADDRESS_LIMIT;

  return (
    <AccountShell title={t("title")} back={back}>
      <p className="-mt-2 mb-8 text-foreground/75">{t("intro")}</p>

      {atLimit ? (
        <p role="status" className="mb-8 rounded-2xl bg-secondary p-4 text-sm text-secondary-foreground">
          {t("limitReached", { limit: ADDRESS_LIMIT })}
        </p>
      ) : (
        <Button asChild size="lg" className="mb-8 rounded-full px-6">
          <Link href="/app/addresses/new">
            <Plus data-icon="inline-start" />
            {t("add")}
          </Link>
        </Button>
      )}

      {addresses.length ? (
        <ul className="space-y-4">
          {addresses.map((a) => (
            <li key={a.id} className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl text-primary">{a.label}</h2>
                {a.isDefault ? <Badge>{t("default")}</Badge> : null}
              </div>
              <p className="mt-2 font-semibold">{a.recipientName}</p>
              <address className="mt-1 flex items-start gap-2 text-foreground/80 not-italic">
                <MapPin aria-hidden className="mt-1 size-4 shrink-0 text-muted-foreground" />
                <span>{lines(a).filter(Boolean).join(", ")}</span>
              </address>
              {a.landmark ? <p className="mt-1 pl-6 text-sm text-muted-foreground">{t("landmark", { landmark: a.landmark })}</p> : null}
              {a.latitude !== null && a.longitude !== null ? (
                <p className="mt-1 pl-6 text-sm">
                  <a href={`https://www.openstreetmap.org/?mlat=${a.latitude}&mlon=${a.longitude}#map=18/${a.latitude}/${a.longitude}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-4">
                    {t("map.openInMap")}
                  </a>
                </p>
              ) : null}
              {a.phone ? (
                <p className="mt-1 flex items-center gap-2 text-foreground/80">
                  <Phone aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <span dir="ltr" className="tabular-nums">{a.phone}</span>
                </p>
              ) : null}
              {a.deliveryNotes ? <p className="mt-2 text-sm text-muted-foreground">{t("notes", { notes: a.deliveryNotes })}</p> : null}
              <AddressActions id={a.id} label={a.label} isDefault={a.isDefault} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-3xl border border-dashed border-border p-10 text-center">
          <MapPin aria-hidden className="mx-auto size-8 text-brand" />
          <p className="mt-4 font-display text-xl text-primary">{t("emptyTitle")}</p>
          <p className="mx-auto mt-2 max-w-md text-foreground/75">{t("emptyBody")}</p>
        </div>
      )}

      <p className="mt-10 text-sm text-muted-foreground">{t("privacy")}</p>
    </AccountShell>
  );
}
