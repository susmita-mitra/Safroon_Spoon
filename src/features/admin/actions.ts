"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { can, type Permission } from "@/lib/auth/roles";
import { getSession } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Phase 5 operations behind one small, allowlisted action (kept simple, owner 2026-12-15).
 * Each op: permission (checked here AND again inside the SQL function) → Zod → RPC with the
 * signed-in user's RLS client. Unknown ops are refused.
 */

export type OpErrorKey = "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "invalid_transition" | "note_required";
export interface OpState {
  error: OpErrorKey | null;
  done?: boolean;
  at?: number;
}

const note = z.string().trim().max(500).default("");
const ROLES = ["customer", "home_chef", "caterer", "platform_admin", "super_admin"] as const;

const OPS = {
  setKitchenStatus: {
    perm: "admin.listings.moderate",
    schema: z.object({ id: z.uuid(), status: z.enum(["active", "draft", "suspended"]), note }),
    call: (d: { id: string; status: string; note: string }) => ["admin_set_business_status", { p_business_id: d.id, p_status: d.status, p_note: d.note || null }],
  },
  resolveDispute: {
    perm: "admin.disputes.manage",
    schema: z.object({ id: z.uuid(), decision: z.enum(["approve", "decline"]), note: z.string().trim().min(1).max(500) }),
    call: (d: { id: string; decision: string; note: string }) => ["admin_resolve_refund", { p_order_id: d.id, p_approve: d.decision === "approve", p_note: d.note }],
  },
  runAutomation: {
    perm: "admin.settings.manage",
    schema: z.object({}),
    call: () => ["run_automation", {}],
  },
  assignRole: {
    perm: "admin.roles.manage",
    schema: z.object({ id: z.uuid(), role: z.enum(ROLES) }),
    call: (d: { id: string; role: string }) => ["assign_role", { p_user_id: d.id, p_role: d.role }],
  },
  revokeRole: {
    perm: "admin.roles.manage",
    schema: z.object({ id: z.uuid(), role: z.enum(ROLES) }),
    call: (d: { id: string; role: string }) => ["revoke_role", { p_user_id: d.id, p_role: d.role }],
  },
  escalateRefund: {
    perm: "orders.view_own",
    schema: z.object({ id: z.uuid(), note: z.string().trim().min(5).max(1000) }),
    call: (d: { id: string; note: string }) => ["escalate_refund", { p_order_id: d.id, p_reason: d.note }],
  },
} as const satisfies Record<string, { perm: Permission; schema: z.ZodType; call: (d: never) => [string, Record<string, unknown>] }>;

export type OpName = keyof typeof OPS;

export async function runOpAction(_prev: OpState, formData: FormData): Promise<OpState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  const name = String(formData.get("op") ?? "");
  if (!Object.hasOwn(OPS, name)) return { error: "invalid" };
  const op = OPS[name as OpName];
  if (!can(session.roles, op.perm)) return { error: "forbidden" };
  const fields = Object.fromEntries([...formData.entries()].filter(([k]) => k !== "op" && !k.startsWith("$")));
  const parsed = op.schema.safeParse(fields);
  if (!parsed.success) return { error: "invalid", at: Date.now() };
  const [fn, args] = (op.call as (d: unknown) => [string, Record<string, unknown>])(parsed.data);
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[ops] ${fn} failed: ${error.code ?? "?"}`);
    return { error: "generic", at: Date.now() };
  }
  const r = data as { ok: boolean; error?: string } & Record<string, unknown>;
  if (!r.ok) {
    const known: OpErrorKey[] = ["forbidden", "invalid", "not_found", "invalid_transition", "note_required"];
    return { error: known.includes(r.error as OpErrorKey) ? (r.error as OpErrorKey) : "generic", at: Date.now() };
  }
  refresh();
  return { error: null, done: true, at: Date.now() };
}

/** Mark all of the caller's notifications read (RLS: own rows; only read_at is updatable). */
export async function markNotificationsReadAction(): Promise<OpState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "notConfigured" };
  const session = await getSession();
  if (!session) return { error: "signInRequired" };
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", session.userId).is("read_at", null);
  if (error) return { error: "generic" };
  refresh();
  return { error: null, done: true, at: Date.now() };
}
