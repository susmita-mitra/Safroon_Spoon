import "server-only";
import { getTranslations } from "next-intl/server";
import { AGENTS } from "@/ai/agents";
import { runAssistant, type AssistantOutcome } from "@/ai/orchestrator";
import { createGeminiProvider } from "@/ai/providers/gemini";
import type { AgentChoice, AiContext, AiEnv, HistoryTurn, Translate } from "@/ai/types";
import type { Session } from "@/lib/auth/session";
import { serverEnv } from "@/lib/env.server";
import { INTL_LOCALE } from "@/i18n/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listMyKitchens } from "@/server/kitchens/queries";
import { getAiConsent, listAiMemory } from "./queries";
import { TOOLS } from "./tools";

/**
 * Server wiring for the orchestrator: verified context, Gemini (when a key exists),
 * quota + recording through the 0022 SQL functions (RLS client, caller's own rows).
 */

export const isGeminiConfigured = () => Boolean(serverEnv.GEMINI_API_KEY);

/** The kitchen the user acts for: only one they belong to (membership read through RLS). */
export async function buildAiContext(session: Session, locale: "en" | "bn", requestedKitchenId: string | null): Promise<AiContext> {
  const kitchens = (await listMyKitchens(session.userId)) ?? [];
  const kitchen = (requestedKitchenId && kitchens.find((k) => k.id === requestedKitchenId)) || kitchens[0] || null;
  return {
    userId: session.userId,
    roles: session.roles,
    locale,
    kitchen: kitchen ? { id: kitchen.id, name: kitchen.name, memberRole: kitchen.memberRole } : null,
  };
}

async function envFor(locale: "en" | "bn"): Promise<AiEnv> {
  const t = await getTranslations({ locale });
  return { t: t as unknown as Translate, intl: INTL_LOCALE[locale], now: new Date() };
}

export type AskResult =
  | { ok: true; conversationId: string; outcome: Extract<AssistantOutcome, { kind: "answer" }> }
  | { ok: false; error: "quota" | "quota_global" | "denied" | "not_found" | "generic" };

export async function askAssistant(ctx: AiContext, input: { message: string; choice: AgentChoice; conversationId: string | null }): Promise<AskResult> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "generic" };

  let history: HistoryTurn[] = [];
  if (input.conversationId) {
    const { data, error } = await supabase
      .from("ai_messages")
      .select("role, content")
      .eq("conversation_id", input.conversationId)
      .order("id", { ascending: false })
      .limit(6);
    if (error) return { ok: false, error: "generic" };
    if (!data?.length) {
      const { data: conv } = await supabase.from("ai_conversations").select("id").eq("id", input.conversationId).maybeSingle();
      if (!conv) return { ok: false, error: "not_found" };
    }
    history = (data ?? []).reverse().map((m) => ({ role: m.role as HistoryTurn["role"], content: m.content as string }));
  }

  // Owner decision 2026-12-15: Gemini is opt-in per user; memory is used only with its own consent.
  const key = serverEnv.GEMINI_API_KEY;
  const consent = await getAiConsent(ctx.userId);
  const useGemini = Boolean(key) && consent?.useGemini === true;
  const memory = useGemini && consent?.useMemory ? ((await listAiMemory()) ?? []).map((m) => m.content) : [];
  const outcome = await runAssistant(ctx, { message: input.message, choice: input.choice, history }, {
    provider: useGemini ? createGeminiProvider(key!, serverEnv.GEMINI_MODEL) : null,
    noProviderReason: key ? "no_consent" : "no_key",
    memory,
    agents: AGENTS,
    tools: TOOLS,
    timeoutMs: serverEnv.AI_REQUEST_TIMEOUT_MS,
    env: envFor,
    async takeQuota() {
      const { data, error } = await supabase.rpc("ai_take_quota", {
        p_user_limit: serverEnv.AI_DAILY_REQUEST_LIMIT,
        p_global_limit: serverEnv.AI_GLOBAL_DAILY_LIMIT,
      });
      if (error) return { ok: false, reason: "error" };
      const r = data as { ok: boolean; error?: string };
      if (r.ok) return { ok: true };
      return { ok: false, reason: r.error === "quota_global" ? "quota_global" : r.error === "quota" ? "quota" : "error" };
    },
  });

  if (outcome.kind !== "answer") {
    await supabase.rpc("ai_log_run", { p_run: outcome.run });
    if (outcome.kind === "quota") return { ok: false, error: outcome.reason };
    return { ok: false, error: outcome.kind === "denied" ? "denied" : "generic" };
  }

  const { data, error } = await supabase.rpc("ai_record_exchange", {
    p_conversation_id: input.conversationId,
    p_question: input.message.trim(),
    p_answer: outcome.answer,
    p_agent: outcome.agent,
    p_provider: outcome.provider,
    p_citations: outcome.citations,
    p_run: outcome.run,
  });
  if (error) {
    console.error(`[ai] record failed: ${error.code ?? "?"} ${error.message}`);
    return { ok: false, error: "generic" };
  }
  const r = data as { ok: boolean; error?: string; conversation_id?: string };
  if (!r.ok || !r.conversation_id) return { ok: false, error: r.error === "not_found" ? "not_found" : "generic" };
  return { ok: true, conversationId: r.conversation_id, outcome };
}
