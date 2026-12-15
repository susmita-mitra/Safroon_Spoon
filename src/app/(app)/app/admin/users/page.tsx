import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { OpForm } from "@/features/admin/components/op-form";
import { intlLocale } from "@/features/catering/components/catering-views";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listUsersForAdmin } from "@/server/admin/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.users");
  return { title: t("title"), robots: { index: false } };
}

const ROLES = ["customer", "home_chef", "caterer", "platform_admin", "super_admin"] as const;

/** /app/admin/users — people and their roles (admin.users.manage); role changes need admin.roles.manage (audited). */
export default async function AdminUsersPage({ searchParams }: PageProps<"/app/admin/users">) {
  const sp = await searchParams;
  const session = await requireUser("/app/admin/users");
  const [t, ta, intl] = await Promise.all([getTranslations("admin.users"), getTranslations("admin"), intlLocale()]);
  if (!can(session.roles, "admin.users.manage")) return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{ta("forbidden")}</p></AccountShell>;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const users = await listUsersForAdmin(q);
  const canRoles = can(session.roles, "admin.roles.manage");
  const date = new Intl.DateTimeFormat(intl, { dateStyle: "medium" });
  return (
    <AccountShell title={t("title")} wide>
      <p className="mb-4 max-w-3xl text-foreground/75">{t("intro")}</p>
      <form role="search" className="mb-6 flex max-w-xl gap-2">
        <label htmlFor="user-q" className="sr-only">{t("search")}</label>
        <Input id="user-q" name="q" defaultValue={q} placeholder={t("search")} className="h-11 rounded-xl" />
        <Button type="submit" className="rounded-full">{t("searchButton")}</Button>
      </form>
      {users === undefined ? (
        <p role="status" className="text-foreground/75">{ta("unavailable")}</p>
      ) : users.length ? (
        <ul className="max-w-3xl space-y-4">
          {users.map((u) => (
            <li key={u.id} className="rounded-3xl bg-card p-5 ring-1 ring-border">
              <p className="font-semibold">{u.name}{u.isDemo ? <span className="ms-2 rounded-full bg-secondary px-2 py-0.5 text-xs">{t("demo")}</span> : null}</p>
              <p className="text-sm text-foreground/75">{t("joined", { date: date.format(new Date(u.createdAt)) })}</p>
              <p className="mt-1 text-sm">{t("roles")}: {u.roles.map((r) => t(`role.${r}`)).join(", ") || "—"}</p>
              {canRoles ? (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-primary">{t("changeRoles")}</summary>
                  <div className="mt-3 flex flex-wrap gap-3">
                    {ROLES.filter((r) => r !== "customer").map((r) =>
                      u.roles.includes(r) ? (
                        <OpForm key={r} op="revokeRole" fields={{ id: u.id, role: r }} label={t("remove", { role: t(`role.${r}`) })} variant="outline" confirm={t("removeConfirm", { role: t(`role.${r}`), name: u.name })} doneText={t("done")} />
                      ) : (
                        <OpForm key={r} op="assignRole" fields={{ id: u.id, role: r }} label={t("add", { role: t(`role.${r}`) })} variant="outline" confirm={t("addConfirm", { role: t(`role.${r}`), name: u.name })} doneText={t("done")} />
                      ),
                    )}
                  </div>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
      )}
    </AccountShell>
  );
}
