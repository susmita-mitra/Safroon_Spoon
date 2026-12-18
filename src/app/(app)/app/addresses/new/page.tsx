import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { DEFAULT_REGION } from "@/config/regions";
import { AddressForm } from "@/features/customers/components/address-form";
import { districtOptions } from "@/features/customers/district-options";
import { ADDRESS_COUNTRIES, ADDRESS_LIMIT } from "@/features/customers/schemas";
import { listBdDistricts, listMyAddresses } from "@/server/customers/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("customers.addresses");
  return { title: t("newTitle"), robots: { index: false } };
}

export default async function NewAddressPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  // Only one place may ask to come back here after saving: checkout (fixed allowlist, no open redirect).
  const fromCheckout = (await searchParams).from === "checkout";
  const session = await requireUser(fromCheckout ? "/app/addresses/new?from=checkout" : "/app/addresses/new");
  const [t, ta, locale] = await Promise.all([getTranslations("customers.addresses"), getTranslations("customers"), getLocale()]);
  const back = fromCheckout ? { href: "/checkout", label: t("backToCheckout") } : { href: "/app/addresses", label: t("back") };
  if (!can(session.roles, "addresses.manage")) {
    return (
      <AccountShell title={t("newTitle")} back={back}>
        <p role="status" className="text-lg text-foreground/75">{ta("noPermission")}</p>
      </AccountShell>
    );
  }
  const [divisions, existing] = await Promise.all([listBdDistricts(), listMyAddresses()]);
  if (!divisions || !existing) {
    return (
      <AccountShell title={t("newTitle")} back={back}>
        <p role="status" className="text-lg text-foreground/75">{ta("unavailable")}</p>
      </AccountShell>
    );
  }
  if (existing.length >= ADDRESS_LIMIT) {
    return (
      <AccountShell title={t("newTitle")} back={back}>
        <p role="status" className="text-lg text-foreground/75">{t("limitReached", { limit: ADDRESS_LIMIT })}</p>
        <Link href="/app/addresses" className="mt-6 inline-block font-semibold text-primary underline underline-offset-4">{t("back")}</Link>
      </AccountShell>
    );
  }
  const profileCountry = session.profile?.countryCode ?? DEFAULT_REGION.country;
  const countryCode = ADDRESS_COUNTRIES.includes(profileCountry) ? profileCountry : DEFAULT_REGION.country;
  return (
    <AccountShell title={t("newTitle")} back={back}>
      <AddressForm
        id={null}
        returnTo={fromCheckout ? "/checkout" : "/app/addresses"}
        divisions={districtOptions(divisions, locale)}
        isCurrentDefault={false}
        initial={{
          label: existing.length ? "" : t("form.defaultLabel"),
          recipientName: session.profile?.displayName ?? "",
          phone: "",
          countryCode,
          districtKey: "",
          area: "",
          addressLine: "",
          landmark: "",
          city: "",
          postalCode: "",
          deliveryNotes: "",
          isDefault: existing.length === 0,
          latitude: null,
          longitude: null,
        }}
      />
    </AccountShell>
  );
}
