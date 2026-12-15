"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Ledger actions (migration 0021). Payouts are SIMULATED — no money moves. The SQL
 * re-checks ownership, recomputes the balance and refuses a stale amount.
 */
export type LedgerErrorKey = "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "stale" | "nothing_to_pay";
export interface LedgerFormState { error: LedgerErrorKey | null; done?: boolean; at?: number }

const KNOWN: readonly LedgerErrorKey[] = ["forbidden", "invalid", "not_found", "stale", "nothing_to_pay"];
const toError = (e: unknown): LedgerErrorKey => ((KNOWN as readonly string[]).includes(String(e)) ? (e as LedgerErrorKey) : "generic");

async function run(permission: Permission, fn: string, args: Record<string, unknown>): Promise<LedgerFormState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  if (!can(session.roles, permission)) return { error: "forbidden" };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[ledger] ${fn} failed: ${error.code ?? "?"} ${error.message}`);
    return { error: "generic" };
  }
  const r = data as { ok?: boolean; error?: string } | null;
  if (!r?.ok) return { error: toError(r?.error) };
  refresh();
  return { error: null, done: true, at: Date.now() };
}

export async function requestPayoutAction(_prev: LedgerFormState, fd: FormData): Promise<LedgerFormState> {
  const p = z
    .object({ businessId: z.uuid(), currency: z.string().regex(/^[A-Z]{3}$/), expected: z.coerce.number().int().positive() })
    .safeParse({ businessId: fd.get("businessId"), currency: fd.get("currency"), expected: fd.get("expected") });
  if (!p.success) return { error: "invalid" };
  return run("business.manage_own", "request_simulated_payout", { p_business_id: p.data.businessId, p_currency: p.data.currency, p_expected_minor: p.data.expected });
}

export async function setCommissionRateAction(_prev: LedgerFormState, fd: FormData): Promise<LedgerFormState> {
  const p = z
    .object({ percent: z.string().trim().regex(/^\d{1,2}(\.\d{1,2})?$/), note: z.string().trim().max(300) })
    .safeParse({ percent: fd.get("percent"), note: fd.get("note") ?? "" });
  if (!p.success) return { error: "invalid" };
  const [int, frac = ""] = p.data.percent.split(".");
  const bp = Number(int) * 100 + Number(frac.padEnd(2, "0"));
  if (bp > 5000) return { error: "invalid" };
  return run("admin.settings.manage", "set_commission_rate", { p_rate_bp: bp, p_effective_from: new Date().toISOString(), p_note: p.data.note });
}
