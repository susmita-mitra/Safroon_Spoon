import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { OpForm } from "@/features/admin/components/op-form";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listKitchensForAdmin } from "@/server/admin/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.kitchens");
  return { title: t("title"), robots: { index: false } };
}

/** /app/admin/kitchens — approve, send back, suspend or restore kitchens (admin.listings.moderate). */
export default async function AdminKitchensPage() {
  const session = await requireUser("/app/admin/kitchens");
  const [t, ta] = await Promise.all([getTranslations("admin.kitchens"), getTranslations("admin")]);
  if (!can(session.roles, "admin.listings.moderate")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{ta("forbidden")}</p></AccountShell>;
  const kitchens = await listKitchensForAdmin();
  return (
    <AccountShell title={t("title")} wide>
      <p className="mb-6 max-w-3xl text-foreground/75">{t("intro")}</p>
      {kitchens === undefined ? (
        <p role="status" className="text-foreground/75">{ta("unavailable")}</p>
      ) : kitchens.length ? (
        <ul className="max-w-3xl space-y-4">
          {kitchens.map((k) => (
            <li key={k.id} className="rounded-3xl bg-card p-5 ring-1 ring-border">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold">{k.name}</h2>
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold">{t(`status.${k.status}`)}</span>
              </div>
              <p className="text-sm text-foreground/75">{t(`kind.${k.kind}`)}{k.city ? ` · ${k.city}` : ""}</p>
              {k.status === "active" ? <Link href={`/chefs/${k.slug}`} className="text-sm font-semibold text-primary underline underline-offset-4">{t("viewPublic")}</Link> : null}
              <div className="mt-4 flex flex-wrap gap-4">
                {k.status === "pending_review" ? (
                  <>
                    <OpForm op="setKitchenStatus" fields={{ id: k.id, status: "active" }} label={t("approve")} confirm={t("approveConfirm", { name: k.name })} doneText={t("done")} />
                    <OpForm op="setKitchenStatus" fields={{ id: k.id, status: "draft" }} label={t("sendBack")} variant="outline" noteLabel={t("noteForKitchen")} noteRequired doneText={t("done")} />
                  </>
                ) : k.status === "active" ? (
                  <OpForm op="setKitchenStatus" fields={{ id: k.id, status: "suspended" }} label={t("suspend")} variant="destructive" noteLabel={t("noteForKitchen")} noteRequired confirm={t("suspendConfirm", { name: k.name })} doneText={t("done")} />
                ) : k.status === "suspended" ? (
                  <OpForm op="setKitchenStatus" fields={{ id: k.id, status: "active" }} label={t("restore")} confirm={t("restoreConfirm", { name: k.name })} doneText={t("done")} />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
      )}
    </AccountShell>
  );
}
