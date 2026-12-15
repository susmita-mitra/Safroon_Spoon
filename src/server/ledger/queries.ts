import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Ledger reads (migration 0021). Integer minor units throughout. Fail soft: undefined = unavailable. */

export type LedgerKind = "sale" | "cash_collected" | "commission" | "refund" | "commission_reversal" | "payout";
export interface LedgerSummary {
  currency: string; balanceMinor: number; salesMinor: number; commissionMinor: number; refundsMinor: number; cashCollectedMinor: number; payoutsMinor: number;
}
export interface LedgerEntry {
  id: number; kind: LedgerKind; amountMinor: number; currency: string; rateBp: number | null; isSimulated: boolean; memo: string | null; createdAt: string; orderNumber: string | null;
}
export interface CommissionRule { id: number; rateBp: number; effectiveFrom: string; note: string | null }
export interface RevenueRow { month: string; currency: string; orders: number; grossSalesMinor: number; commissionMinor: number; simulatedPayoutsMinor: number }

const n = (v: unknown) => Number(v ?? 0);

export async function getLedgerSummary(businessId: string): Promise<LedgerSummary[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("kitchen_ledger_summary", { p_business_id: businessId });
  if (error) return undefined;
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    currency: String(r.currency).trim(), balanceMinor: n(r.balance_minor), salesMinor: n(r.sales_minor), commissionMinor: n(r.commission_minor),
    refundsMinor: n(r.refunds_minor), cashCollectedMinor: n(r.cash_collected_minor), payoutsMinor: n(r.payouts_minor),
  }));
}

export async function listLedgerEntries(businessId: string): Promise<LedgerEntry[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("vendor_ledger_entries")
    .select("id, kind, amount_minor, currency, commission_rate_bp, is_simulated, memo, created_at, orders(order_number)")
    .eq("business_id", businessId)
    .order("id", { ascending: false })
    .limit(100);
  if (error) return undefined;
  return (data ?? []).map((e) => {
    const o = (Array.isArray(e.orders) ? e.orders[0] : e.orders) as { order_number: string } | null;
    return {
      id: Number(e.id), kind: e.kind as LedgerKind, amountMinor: n(e.amount_minor), currency: String(e.currency).trim(), rateBp: e.commission_rate_bp,
      isSimulated: e.is_simulated, memo: e.memo, createdAt: e.created_at, orderNumber: o?.order_number ?? null,
    };
  });
}

export async function listCommissionRules(): Promise<CommissionRule[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.from("commission_rules").select("id, rate_bp, effective_from, note").order("effective_from", { ascending: false }).limit(50);
  if (error) return undefined;
  return (data ?? []).map((r) => ({ id: Number(r.id), rateBp: r.rate_bp, effectiveFrom: r.effective_from, note: r.note }));
}

/** The rule in force now (rules are sorted newest first). */
export const currentRule = (rules: CommissionRule[], now = Date.now()) => rules.find((r) => Date.parse(r.effectiveFrom) <= now) ?? null;

export async function getPlatformRevenue(): Promise<RevenueRow[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.rpc("platform_revenue");
  if (error) return undefined;
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    month: String(r.month), currency: String(r.currency).trim(), orders: n(r.orders), grossSalesMinor: n(r.gross_sales_minor),
    commissionMinor: n(r.commission_minor), simulatedPayoutsMinor: n(r.simulated_payouts_minor),
  }));
}
