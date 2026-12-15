import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { StartInquiryForm } from "@/features/messages/components/message-forms";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { getKitchenForInquiry } from "@/server/messages/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: t("askTitle"), robots: { index: false } };
}

/** /app/messages/new?kitchen=<slug> — a general question to a kitchen (one thread per kitchen). */
export default async function NewInquiryPage({ searchParams }: PageProps<"/app/messages/new">) {
  const sp = await searchParams;
  const slug = typeof sp.kitchen === "string" ? sp.kitchen : "";
  const session = await requireUser(`/app/messages/new?kitchen=${encodeURIComponent(slug)}`);
  const t = await getTranslations("messages");
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) notFound();
  if (!can(session.roles, "orders.view_own")) return <AccountShell title={t("askTitle")}><p role="status" className="text-lg text-foreground/75">{t("errors.forbidden")}</p></AccountShell>;
  const kitchen = await getKitchenForInquiry(slug);
  if (kitchen === null) notFound();
  if (!kitchen) return <AccountShell title={t("askTitle")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  return (
    <AccountShell title={t("askKitchen", { name: kitchen.name })} back={{ href: `/chefs/${slug}`, label: t("backToKitchen") }}>
      <div className="max-w-2xl rounded-3xl bg-card p-6 ring-1 ring-border">
        <StartInquiryForm businessId={kitchen.id} />
      </div>
    </AccountShell>
  );
}
