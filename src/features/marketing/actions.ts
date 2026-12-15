"use server";

import { refresh } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { can } from "@/lib/auth/roles";
import { getSession } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { askAssistant, buildAiContext } from "@/server/ai/assistant";

/**
 * Marketing Studio (spec §13), kept simple: generate a draft with the existing Marketing
 * agent (Gemini if the user opted in, otherwise the built-in template), then save / edit /
 * delete drafts. Nothing is published — the kitchen copies the text and posts it itself.
 */

export type MarketingErrorKey = "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "quota" | "quota_global" | "denied" | "not_found";
export interface MarketingState {
  error: MarketingErrorKey | null;
  done?: boolean;
  at?: number;
}

const CHANNELS = ["facebook", "instagram", "whatsapp", "other"] as const;
const LANGUAGES = ["en", "bn", "both"] as const;
const TONES = ["warm", "festive", "short", "premium"] as const;

const generateSchema = z.object({
  businessId: z.uuid(),
  channel: z.enum(CHANNELS),
  language: z.enum(LANGUAGES),
  tone: z.enum(TONES),
  notes: z.string().trim().max(300).default(""),
});

const LANGUAGE_TEXT = { en: "English", bn: "Bengali (বাংলা)", both: "both Bengali and English" } as const;

// The request handed to the Marketing agent. User notes are data inside the message; the agent rules still apply.
function buildMarketingRequest(d: { channel: string; language: keyof typeof LANGUAGE_TEXT; tone: string; notes: string }): string {
  return [
    `Write one ${d.tone} promotional post for ${d.channel} in ${LANGUAGE_TEXT[d.language]} about our kitchen's dishes.`,
    d.notes ? `Extra details from the kitchen: ${d.notes}` : "",
  ].filter(Boolean).join("\n");
}

async function guard(): Promise<{ error: MarketingErrorKey } | { session: NonNullable<Awaited<ReturnType<typeof getSession>>> }> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  if (!can(session.roles, "marketing.use")) return { error: "forbidden" };
  return { session };
}

export async function generateMarketingDraftAction(_prev: MarketingState, formData: FormData): Promise<MarketingState> {
  const g = await guard();
  if ("error" in g) return { error: g.error };
  const parsed = generateSchema.safeParse(Object.fromEntries(["businessId", "channel", "language", "tone", "notes"].map((k) => [k, formData.get(k) ?? ""])));
  if (!parsed.success) return { error: "invalid" };
  const d = parsed.data;
  const locale = (await getLocale()) === "bn" ? "bn" : "en";
  const ctx = await buildAiContext(g.session, locale, d.businessId);
  if (!ctx.kitchen) return { error: "forbidden" };
  let result;
  try {
    result = await askAssistant(ctx, { message: buildMarketingRequest(d), choice: "marketing", conversationId: null });
  } catch (e) {
    console.error(`[marketing] generate failed: ${e instanceof Error ? e.name : "error"}`);
    return { error: "generic" };
  }
  if (!result.ok) return { error: result.error === "not_found" ? "generic" : result.error };
  const supabase = (await createSupabaseServerClient())!;
  const { error } = await supabase.from("marketing_drafts").insert({ business_id: d.businessId, channel: d.channel, language: d.language, body: result.outcome.answer.slice(0, 4000) });
  if (error) {
    console.error(`[marketing] save failed: ${error.code ?? "?"}`);
    return { error: "generic" };
  }
  refresh();
  return { error: null, done: true, at: Date.now() };
}

export async function updateMarketingDraftAction(_prev: MarketingState, formData: FormData): Promise<MarketingState> {
  const g = await guard();
  if ("error" in g) return { error: g.error };
  const parsed = z.object({ id: z.uuid(), body: z.string().trim().min(1).max(4000) }).safeParse({ id: formData.get("id"), body: formData.get("body") ?? "" });
  if (!parsed.success) return { error: "invalid" };
  const supabase = (await createSupabaseServerClient())!;
  const { data, error } = await supabase.from("marketing_drafts").update({ body: parsed.data.body, updated_at: new Date().toISOString() }).eq("id", parsed.data.id).select("id");
  if (error) return { error: "generic" };
  if (!data?.length) return { error: "not_found" };
  refresh();
  return { error: null, done: true, at: Date.now() };
}

export async function deleteMarketingDraftAction(_prev: MarketingState, formData: FormData): Promise<MarketingState> {
  const g = await guard();
  if ("error" in g) return { error: g.error };
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid" };
  const supabase = (await createSupabaseServerClient())!;
  const { error } = await supabase.from("marketing_drafts").delete().eq("id", id.data);
  if (error) return { error: "generic" };
  refresh();
  return { error: null, done: true, at: Date.now() };
}
