import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { IMAGE_SLOTS } from "@/content/image-slots";
import { ImageSlotForm } from "@/features/admin/components/image-slot-form";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { loadImageOverrides, publicImageUrl } from "@/server/cms/images";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.images");
  return { title: t("title"), robots: { index: false } };
}

const GROUPS = ["heroDishes", "sitePhotos"] as const;

/** /app/admin/images — swap site photos without code (admin.content.manage; migration 0029). */
export default async function AdminImagesPage() {
  const session = await requireUser("/app/admin/images");
  const [t, ta] = await Promise.all([getTranslations("admin.images"), getTranslations("admin")]);
  if (!can(session.roles, "admin.content.manage")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{ta("forbidden")}</p></AccountShell>;
  const overrides = await loadImageOverrides();
  return (
    <AccountShell title={t("title")} wide>
      <p className="mb-2 max-w-3xl text-foreground/75">{t("intro")}</p>
      <p className="mb-8 max-w-3xl text-sm text-muted-foreground">{t("rules")}</p>
      {GROUPS.map((g) => (
        <section key={g} aria-labelledby={`img-${g}`} className="mb-10">
          <h2 id={`img-${g}`} className="mb-4 font-display text-2xl text-primary">{t(`groups.${g}`)}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {IMAGE_SLOTS.filter((s) => s.group === g).map((s) => {
              const path = overrides.get(s.slot);
              return (
                <li key={s.slot} className="overflow-hidden rounded-3xl bg-card ring-1 ring-border">
                  <div className="relative aspect-[16/10] bg-secondary">
                    <Image src={path ? publicImageUrl(path) : s.src} alt="" fill sizes="(min-width: 1280px) 30vw, (min-width: 640px) 45vw, 90vw" className="object-cover" />
                  </div>
                  <div className="space-y-3 p-4">
                    <p className="flex flex-wrap items-center gap-2 font-mono text-xs text-foreground/75">
                      {s.slot}
                      {path ? <span className="rounded-full bg-primary px-2 py-0.5 font-sans font-semibold text-primary-foreground">{t("edited")}</span> : null}
                    </p>
                    <ImageSlotForm slot={s.slot} edited={!!path} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </AccountShell>
  );
}
