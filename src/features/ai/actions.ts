"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { AGENT_IDS } from "@/ai/types";
import { getSession } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { askAssistant, buildAiContext } from "@/server/ai/assistant";

/**
 * Assistant actions: authenticate → Zod → verified context (membership from RLS) →
 * orchestrator (which checks every agent/tool permission again) → recorded through
 * the ownership-checked 0022 functions. The assistant reads and drafts only.
 */

export type AiErrorKey = "generic" | "notConfigured" | "signInRequired" | "invalid" | "quota" | "quota_global" | "denied" | "not_found";
export interface AiFormState {
  error: AiErrorKey | null;
  at?: number;
}

const askSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  agent: z.enum(["auto", ...AGENT_IDS]).default("auto"),
  conversationId: z.union([z.literal(""), z.uuid()]).transform((v) => v || null),
  kitchenId: z.union([z.literal(""), z.uuid()]).transform((v) => v || null),
});

export async function askAssistantAction(_prev: AiFormState, formData: FormData): Promise<AiFormState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  const parsed = askSchema.safeParse({
    message: formData.get("message") ?? "",
    agent: formData.get("agent") || "auto",
    conversationId: formData.get("conversationId") ?? "",
    kitchenId: formData.get("kitchenId") ?? "",
  });
  if (!parsed.success) return { error: "invalid" };
  const locale = (await getLocale()) === "bn" ? "bn" : "en";
  const ctx = await buildAiContext(session, locale, parsed.data.kitchenId);
  let result;
  try {
    result = await askAssistant(ctx, { message: parsed.data.message, choice: parsed.data.agent, conversationId: parsed.data.conversationId });
  } catch (e) {
    console.error(`[ai] ask failed: ${e instanceof Error ? e.name : "error"}`);
    return { error: "generic" };
  }
  if (!result.ok) return { error: result.error };
  if (!parsed.data.conversationId) redirect(`/app/ai-assistant/${result.conversationId}`);
  refresh();
  return { error: null, at: Date.now() };
}

export async function deleteAiConversationAction(_prev: AiFormState, formData: FormData): Promise<AiFormState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  const id = z.uuid().safeParse(formData.get("conversationId"));
  if (!id.success) return { error: "invalid" };
  const { error } = await supabase.from("ai_conversations").delete().eq("id", id.data).eq("user_id", session.userId);
  if (error) return { error: "generic" };
  redirect("/app/ai-assistant");
}
