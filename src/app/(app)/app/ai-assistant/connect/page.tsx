import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { CreateTokenForm, RevokeTokenButton } from "@/features/mcp/components/token-forms";
import { INTL_LOCALE } from "@/i18n/config";
import { publicEnv } from "@/lib/env";
import { requireUser } from "@/lib/auth/session";
import { MCP_TOOLS } from "@/server/mcp/protocol";
import { listMcpCalls, listMcpTokens } from "@/server/mcp/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("mcp");
  return { title: t("title"), robots: { index: false } };
}

/** /app/ai-assistant/connect — personal access tokens for the read-only MCP server (/api/mcp). */
export default async function McpConnectPage() {
  await requireUser("/app/ai-assistant/connect");
  const [t, locale, tokens, calls] = await Promise.all([getTranslations("mcp"), getLocale(), listMcpTokens(), listMcpCalls()]);
  const date = new Intl.DateTimeFormat(INTL_LOCALE[locale === "bn" ? "bn" : "en"], { dateStyle: "medium", timeStyle: "short" });
  const endpoint = new URL("/api/mcp", publicEnv.NEXT_PUBLIC_SITE_URL).toString();
  return (
    <AccountShell title={t("title")} wide>
      <div className="max-w-3xl space-y-8">
        <p className="text-foreground/75">{t("intro")}</p>
        <section aria-labelledby="mcp-how-h" className="rounded-3xl bg-card p-5 ring-1 ring-border">
          <h2 id="mcp-how-h" className="mb-3 text-lg font-bold">{t("howTitle")}</h2>
          <p className="text-sm">{t("endpoint")}</p>
          <code className="mt-1 block break-all rounded-xl bg-secondary/60 p-3 text-sm">{endpoint}</code>
          <p className="mt-3 text-sm">{t("header")}</p>
          <code className="mt-1 block break-all rounded-xl bg-secondary/60 p-3 text-sm">Authorization: Bearer kk_mcp_…</code>
          <p className="mt-3 text-sm text-foreground/75">{t("readOnly")}</p>
          <h3 className="mt-4 text-sm font-bold">{t("toolsTitle")}</h3>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm">
            {MCP_TOOLS.map((tool) => <li key={tool.name}><code>{tool.name}</code> — {t(`tools.${tool.name}`)}</li>)}
          </ul>
        </section>
        <section aria-labelledby="mcp-new-h" className="rounded-3xl bg-card p-5 ring-1 ring-border">
          <h2 id="mcp-new-h" className="mb-3 text-lg font-bold">{t("newToken")}</h2>
          <CreateTokenForm />
        </section>
        <section aria-labelledby="mcp-list-h">
          <h2 id="mcp-list-h" className="mb-3 font-display text-2xl text-primary">{t("tokens")}</h2>
          {tokens === undefined ? (
            <p role="status" className="text-foreground/75">{t("unavailable")}</p>
          ) : tokens.length ? (
            <ul className="space-y-3">
              {tokens.map((tk) => (
                <li key={tk.id} className="rounded-3xl bg-card p-5 ring-1 ring-border">
                  <p className="font-semibold">{tk.name} <span className="font-normal text-muted-foreground">· …{tk.hint}</span></p>
                  <p className="mt-1 text-sm text-foreground/75">
                    {t("createdAt", { date: date.format(new Date(tk.createdAt)) })} · {tk.lastUsedAt ? t("lastUsed", { date: date.format(new Date(tk.lastUsedAt)) }) : t("neverUsed")}
                  </p>
                  {tk.revokedAt ? (
                    <p className="mt-2 text-sm font-semibold text-destructive">{t("revokedAt", { date: date.format(new Date(tk.revokedAt)) })}</p>
                  ) : (
                    <div className="mt-3"><RevokeTokenButton id={tk.id} name={tk.name} /></div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("empty")}</p>
          )}
        </section>
        {calls?.length ? (
          <section aria-labelledby="mcp-calls-h">
            <h2 id="mcp-calls-h" className="mb-3 text-lg font-bold">{t("recentCalls")}</h2>
            <ul className="divide-y divide-border rounded-3xl bg-card text-sm ring-1 ring-border">
              {calls.map((c, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2 px-5 py-3">
                  <code>{c.tool}</code>
                  <span className={c.ok ? "text-success" : "text-destructive"}>{c.ok ? t("callOk") : t("callFailed")}</span>
                  <time dateTime={c.createdAt} className="text-foreground/75">{date.format(new Date(c.createdAt))}</time>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </AccountShell>
  );
}
