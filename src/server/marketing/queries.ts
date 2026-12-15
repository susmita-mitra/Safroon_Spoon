import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface MarketingDraft {
  id: string;
  channel: "facebook" | "instagram" | "whatsapp" | "other";
  language: "en" | "bn" | "both";
  body: string;
  createdAt: string;
  updatedAt: string;
}

/** A kitchen's saved drafts, newest first (RLS: members with marketing.use). undefined = unavailable. */
export async function listMarketingDrafts(businessId: string): Promise<MarketingDraft[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("marketing_drafts")
    .select("id, channel, language, body, created_at, updated_at")
    .eq("business_id", businessId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return undefined;
  return (data ?? []).map((d) => ({
    id: d.id,
    channel: d.channel as MarketingDraft["channel"],
    language: d.language as MarketingDraft["language"],
    body: d.body,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  }));
}
