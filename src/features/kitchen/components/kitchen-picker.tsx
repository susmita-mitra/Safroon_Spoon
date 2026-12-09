import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { MyKitchen } from "@/server/kitchens/queries";
import { cn } from "@/lib/utils";

/** Switch between kitchens (only shown when the user belongs to more than one). */
export async function KitchenPicker({ kitchens, current, basePath }: { kitchens: MyKitchen[]; current: string; basePath: string }) {
  if (kitchens.length < 2) return null;
  const t = await getTranslations("dashboard");
  return (
    <nav aria-label={t("pickKitchen")} className="mb-6 flex flex-wrap gap-2">
      {kitchens.map((k) => (
        <Link
          key={k.id}
          href={`${basePath}?b=${k.id}`}
          aria-current={k.id === current ? "page" : undefined}
          className={cn("rounded-full px-4 py-1.5 text-sm font-semibold ring-1 ring-border", k.id === current ? "bg-primary text-primary-foreground" : "bg-card hover:bg-secondary")}
        >
          {k.name}
        </Link>
      ))}
    </nav>
  );
}

/** Live / draft / in-review banner for a kitchen. */
export async function KitchenStatusBanner({ status, slug, children }: { status: MyKitchen["status"]; slug: string; children?: React.ReactNode }) {
  const t = await getTranslations("dashboard.status");
  const tone = status === "active" ? "bg-success text-success-foreground" : status === "pending_review" ? "bg-warning text-warning-foreground" : "bg-secondary text-secondary-foreground";
  return (
    <div className={cn("mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4", tone)}>
      <p className="text-sm font-semibold">{t(status)}</p>
      {status === "active" ? (
        <Link href={`/chefs/${slug}`} className="text-sm font-semibold underline underline-offset-4">{t("viewPublic")}</Link>
      ) : (
        children
      )}
    </div>
  );
}
