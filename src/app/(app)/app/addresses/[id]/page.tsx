import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { AddressForm } from "@/features/customers/components/address-form";
import { districtOptions } from "@/features/customers/district-options";
import { addressIdSchema } from "@/features/customers/schemas";
import { getMyAddress, listBdDistricts } from "@/server/customers/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("customers.addresses");
  return { title: t("editTitle"), robots: { index: false } };
}

/** Edit one of the caller's addresses. Someone else's id is indistinguishable from a missing one (RLS → 404). */
export default async function EditAddressPage({ params }: PageProps<"/app/addresses/[id]">) {
  const { id } = await params;
  const session = await requireUser(`/app/addresses/${encodeURIComponent(id)}`);
  if (!addressIdSchema.safeParse(id).success) notFound();
  const [t, ta, locale] = await Promise.all([getTranslations("customers.addresses"), getTranslations("customers"), getLocale()]);
  const back = { href: "/app/addresses", label: t("back") };
  if (!can(session.roles, "addresses.manage")) {
    return (
      <AccountShell title={t("editTitle")} back={back}>
        <p role="status" className="text-lg text-foreground/75">{ta("noPermission")}</p>
      </AccountShell>
    );
  }
  const [address, divisions] = await Promise.all([getMyAddress(id), listBdDistricts()]);
  if (address === null) notFound();
  if (!address || !divisions) {
    return (
      <AccountShell title={t("editTitle")} back={back}>
        <p role="status" className="text-lg text-foreground/75">{ta("unavailable")}</p>
      </AccountShell>
    );
  }
  return (
    <AccountShell title={t("editTitle")} back={back}>
      <AddressForm
        id={address.id}
        divisions={districtOptions(divisions, locale)}
        isCurrentDefault={address.isDefault}
        initial={{
          label: address.label,
          recipientName: address.recipientName,
          phone: address.phone ?? "",
          countryCode: address.countryCode,
          districtKey: address.districtKey ?? "",
          area: address.area ?? "",
          addressLine: address.addressLine,
          landmark: address.landmark ?? "",
          city: address.city ?? "",
          postalCode: address.postalCode ?? "",
          deliveryNotes: address.deliveryNotes ?? "",
          isDefault: address.isDefault,
          latitude: address.latitude,
          longitude: address.longitude,
        }}
      />
    </AccountShell>
  );
}
