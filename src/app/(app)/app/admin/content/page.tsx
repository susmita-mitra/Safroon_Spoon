import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import enMessages from "../../../../../../messages/en.json";
import bnMessages from "../../../../../../messages/bn.json";
import { AccountShell } from "@/components/layout/account-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ContentEditor } from "@/features/admin/components/content-editor";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { flattenMessages, type Messages } from "@/server/cms/messages";
import { loadContentOverrides } from "@/server/cms/overrides";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.content");
  return { title: t("title"), robots: { index: false } };
}

const EN = flattenMessages(enMessages as unknown as Messages);
const BN = new Map(flattenMessages(bnMessages as unknown as Messages));
const SECTIONS = [...new Set(EN.map(([k]) => k.split(".")[0]))].sort();
const PAGE_SIZE = 30;

/** /app/admin/content — edit any site text in English and Bengali without code (admin.content.manage). */
export default async function AdminContentPage({ searchParams }: PageProps<"/app/admin/content">) {
  const sp = await searchParams;
  const session = await requireUser("/app/admin/content");
  const [t, ta] = await Promise.all([getTranslations("admin.content"), getTranslations("admin")]);
  if (!can(session.roles, "admin.content.manage")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{ta("forbidden")}</p></AccountShell>;

  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const section = typeof sp.s === "string" && SECTIONS.includes(sp.s) ? sp.s : "";
  const onlyEdited = sp.edited === "1";
  const page = Math.max(1, Number(sp.p) || 1);
  const overrides = new Map((await loadContentOverrides()).map((o) => [o.key, o]));

  const needle = q.toLowerCase();
  const rows = EN.filter(([key, en]) => {
    if (section && !key.startsWith(`${section}.`)) return false;
    if (onlyEdited && !overrides.has(key)) return false;
    if (!needle) return true;
    const o = overrides.get(key);
    return [key, en, BN.get(key) ?? "", o?.en ?? "", o?.bn ?? ""].some((s) => s.toLowerCase().includes(needle));
  });
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const link = (p: number) => `/app/admin/content?${new URLSearchParams({ ...(q && { q }), ...(section && { s: section }), ...(onlyEdited && { edited: "1" }), p: String(p) })}`;

  return (
    <AccountShell title={t("title")} wide>
      <p className="mb-6 max-w-3xl text-foreground/75">{t("intro")}</p>
      <form role="search" className="mb-6 grid max-w-4xl gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
        <div className="space-y-1">
          <label htmlFor="cms-q" className="text-sm font-semibold">{t("search")}</label>
          <Input id="cms-q" name="q" defaultValue={q} placeholder={t("searchHint")} className="h-11 rounded-xl" />
        </div>
        <div className="space-y-1">
          <label htmlFor="cms-s" className="text-sm font-semibold">{t("section")}</label>
          <select id="cms-s" name="s" defaultValue={section} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base">
            <option value="">{t("allSections")}</option>
            {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <label className="flex h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="edited" value="1" defaultChecked={onlyEdited} className="size-4" />{t("onlyEdited")}
        </label>
        <Button type="submit" className="h-11 rounded-full px-6">{t("go")}</Button>
      </form>
      <p role="status" className="mb-4 text-sm font-semibold text-foreground/75">{t("count", { count: rows.length, edited: overrides.size })}</p>
      <p className="mb-6 max-w-3xl rounded-2xl bg-secondary/60 p-3 text-sm">{t("placeholderNote")}</p>
      <ul className="max-w-5xl space-y-4">
        {shown.map(([key, en]) => {
          const o = overrides.get(key);
          return (
            <li key={key} className="rounded-3xl bg-card p-5 ring-1 ring-border">
              <p className="mb-3 flex flex-wrap items-center gap-2 font-mono text-xs break-all text-foreground/75">
                {key}
                {o ? <span className="rounded-full bg-primary px-2 py-0.5 font-sans font-semibold text-primary-foreground">{t("edited")}</span> : null}
              </p>
              <ContentEditor k={key} en={o?.en ?? en} bn={o?.bn ?? BN.get(key) ?? ""} edited={Boolean(o)} />
            </li>
          );
        })}
      </ul>
      {pages > 1 ? (
        <nav aria-label={t("pagination")} className="mt-8 flex items-center gap-4">
          {page > 1 ? <Link href={link(page - 1)} className="font-semibold text-primary underline underline-offset-4">{t("prev")}</Link> : null}
          <span className="text-sm">{t("pageOf", { page, pages })}</span>
          {page < pages ? <Link href={link(page + 1)} className="font-semibold text-primary underline underline-offset-4">{t("next")}</Link> : null}
        </nav>
      ) : null}
    </AccountShell>
  );
}
