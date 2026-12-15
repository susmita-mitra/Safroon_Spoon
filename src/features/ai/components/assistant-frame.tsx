import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Bot, ShieldCheck } from "lucide-react";
import { AGENTS } from "@/ai/agents";
import { allowedAgents } from "@/ai/orchestrator";
import type { Session } from "@/lib/auth/session";
import { serverEnv } from "@/lib/env.server";
import { cn } from "@/lib/utils";
import { buildAiContext, isGeminiConfigured } from "@/server/ai/assistant";
import { can } from "@/lib/auth/roles";
import { getAiConsent, getAiUsageToday, listAiConversations, listApprovalRequests } from "@/server/ai/queries";
import { listMyKitchens } from "@/server/kitchens/queries";
import { intlLocale } from "@/features/catering/components/catering-views";
import { AskForm } from "./assistant-forms";
import { ConsentChoice } from "./settings-forms";

/** Everything around a chat: what the assistant may do for THIS user, usage, past chats. */
export async function loadAssistantFrame(session: Session) {
  const locale = (await getLocale()) === "bn" ? "bn" : "en";
  const [ctx, kitchens, used, conversations, consent, approvals] = await Promise.all([
    buildAiContext(session, locale, null),
    listMyKitchens(session.userId),
    getAiUsageToday(session.userId),
    listAiConversations(),
    getAiConsent(session.userId),
    can(session.roles, "pricing.use") ? listApprovalRequests() : Promise.resolve(null),
  ]);
  return {
    agents: allowedAgents(ctx, AGENTS),
    kitchens: (kitchens ?? []).map((k) => ({ id: k.id, name: k.name })),
    defaultKitchenId: ctx.kitchen?.id ?? null,
    used,
    limit: serverEnv.AI_DAILY_REQUEST_LIMIT,
    gemini: isGeminiConfigured(),
    /** Gemini answers only after the user opted in (owner decision 2026-12-15). */
    consent,
    /** null = not a pricing user; number = AI-prepared changes waiting for a human. */
    pendingApprovals: approvals ? approvals.filter((a) => a.status === "pending").length : null,
    conversations,
  };
}
export type AssistantFrame = Awaited<ReturnType<typeof loadAssistantFrame>>;

export async function AssistantNotice({ frame }: { frame: AssistantFrame }) {
  const t = await getTranslations("ai");
  return (
    <section aria-labelledby="ai-notice-h" className="mb-6 rounded-3xl bg-card p-4 ring-1 ring-border">
      <h2 id="ai-notice-h" className="flex items-center gap-2 text-sm font-bold">
        <ShieldCheck aria-hidden className="size-4 text-primary" />{t("notice.title")}
      </h2>
      <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-foreground/80">
        <li>{t("notice.readOnly")}</li>
        <li>{!frame.gemini ? t("notice.offline") : frame.consent?.useGemini ? t("notice.gemini") : t("notice.geminiOff")}</li>
        <li>{t("notice.private")}</li>
        <li>{t("notice.mistakes")}</li>
      </ul>
      <p className="mt-3 text-sm font-semibold" role="status">
        {frame.used === null ? t("usageUnknown") : t("usage", { used: frame.used, limit: frame.limit })}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <Link href="/app/ai-assistant/settings" className="text-sm font-semibold text-primary underline underline-offset-4">{t("settingsLink")}</Link>
        {frame.pendingApprovals !== null ? (
          <Link href="/app/ai-assistant/approvals" className="text-sm font-semibold text-primary underline underline-offset-4">{t("approvalsLink", { count: frame.pendingApprovals })}</Link>
        ) : null}
        <Link href="/app/ai-assistant/connect" className="text-sm font-semibold text-primary underline underline-offset-4">{t("connectLink")}</Link>
      </div>
      {frame.gemini && frame.consent && frame.consent.useGemini === null ? (
        <div className="mt-4 rounded-2xl bg-secondary/60 p-4">
          <h3 className="font-bold">{t("consent.title")}</h3>
          <p className="mt-1 text-sm text-foreground/80">{t("consent.body")}</p>
          <div className="mt-3"><ConsentChoice /></div>
        </div>
      ) : null}
    </section>
  );
}

export async function ConversationNav({ frame, current }: { frame: AssistantFrame; current: string | null }) {
  const [t, intl] = await Promise.all([getTranslations("ai"), intlLocale()]);
  const list = frame.conversations ?? [];
  return (
    <nav aria-labelledby="ai-chats-h" className="space-y-2">
      <h2 id="ai-chats-h" className="text-sm font-bold">{t("pastChats")}</h2>
      <Link href="/app/ai-assistant" aria-current={current === null ? "page" : undefined} className={cn("block rounded-xl px-3 py-2 text-sm font-semibold ring-1 ring-border", current === null ? "bg-primary text-primary-foreground" : "bg-card hover:bg-secondary")}>
        {t("newChat")}
      </Link>
      {frame.conversations === null ? (
        <p className="text-sm text-foreground/75">{t("unavailable")}</p>
      ) : list.length ? (
        <ul className="space-y-1">
          {list.map((c) => (
            <li key={c.id}>
              <Link href={`/app/ai-assistant/${c.id}`} aria-current={current === c.id ? "page" : undefined} className={cn("block rounded-xl px-3 py-2 text-sm", current === c.id ? "bg-secondary font-semibold" : "hover:bg-secondary")}>
                <span className="line-clamp-1">{c.title}</span>
                <span className="block text-xs text-muted-foreground">{new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(c.updatedAt))}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-foreground/75">{t("noChats")}</p>
      )}
    </nav>
  );
}

export function AssistantAsk({ frame, conversationId }: { frame: AssistantFrame; conversationId: string | null }) {
  return <AskForm conversationId={conversationId} agents={frame.agents} kitchens={frame.kitchens} defaultKitchenId={frame.defaultKitchenId} />;
}

export function AssistantIcon() {
  return <Bot aria-hidden className="size-5 text-primary" />;
}
