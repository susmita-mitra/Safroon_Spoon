"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sniffDocument } from "@/lib/document-sniff";
import { CHECKLIST_ITEMS, REVIEW_DECISIONS } from "./constants";

/**
 * Compliance actions: authenticate → can() → Zod → RLS client calling the audited SQL
 * functions of migration 0018. Kitchens can only SUBMIT; approval is a human reviewer's
 * decision (admin.documents.review). Documents go to the private `compliance-docs` bucket
 * under the kitchen's own folder (Storage policy enforces membership) and are never sent to AI.
 */

export type ComplianceErrorKey =
  | "generic" | "notConfigured" | "signInRequired" | "forbidden" | "invalid" | "not_found" | "bad_state" | "document_required"
  | "details_required" | "already_expired" | "note_required" | "duplicate" | "fileType" | "fileSize" | "fileUpload";
export interface ComplianceFormState {
  error: ComplianceErrorKey | null;
  done?: boolean;
  at?: number;
  inRange?: boolean;
}

const KNOWN: readonly ComplianceErrorKey[] = [
  "forbidden", "invalid", "not_found", "bad_state", "document_required", "details_required", "already_expired", "note_required", "duplicate",
];
const toError = (e: unknown): ComplianceErrorKey => ((KNOWN as readonly string[]).includes(String(e)) ? (e as ComplianceErrorKey) : "generic");
type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
type RpcResult = { ok?: boolean; error?: string; id?: string; old_document_path?: string | null; in_range?: boolean } | null;

async function gate(permission: Permission): Promise<{ ok: true; supabase: Client } | { ok: false; error: ComplianceErrorKey }> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "notConfigured" };
  const session = await getSession();
  if (!session) return { ok: false, error: "signInRequired" };
  if (!can(session.roles, permission)) return { ok: false, error: "forbidden" };
  return { ok: true, supabase };
}

async function rpc(supabase: Client, fn: string, args: Record<string, unknown>): Promise<{ state: ComplianceFormState; data?: RpcResult }> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`[compliance] ${fn} failed: ${error.code ?? "?"} ${error.message}`);
    return { state: { error: "generic" } };
  }
  const r = data as RpcResult;
  if (!r?.ok) return { state: { error: toError(r?.error) }, data: r };
  return { state: { error: null, done: true, at: Date.now() }, data: r };
}

const id = z.uuid();
const isoDate = z.union([z.literal(""), z.iso.date()]);
const MAX_DOC = 5 * 1024 * 1024; // within next.config serverActions.bodySizeLimit (6mb)
const BUCKET = "compliance-docs";

// ---------------------------------------------------------------- kitchen: submit
const submitSchema = z.object({
  businessId: id,
  requirementId: id,
  referenceNumber: z.string().trim().max(80),
  issuedOn: isoDate,
  expiresOn: isoDate,
  kitchenNote: z.string().trim().max(1000),
});

export async function submitRecordAction(_prev: ComplianceFormState, fd: FormData): Promise<ComplianceFormState> {
  const g = await gate("compliance.manage_own");
  if (!g.ok) return { error: g.error };
  const parsed = submitSchema.safeParse({
    businessId: fd.get("businessId"), requirementId: fd.get("requirementId"), referenceNumber: fd.get("referenceNumber") ?? "",
    issuedOn: fd.get("issuedOn") ?? "", expiresOn: fd.get("expiresOn") ?? "", kitchenNote: fd.get("kitchenNote") ?? "",
  });
  if (!parsed.success) return { error: "invalid" };
  const v = parsed.data;

  let upload: { path: string; name: string; type: string } | null = null;
  const file = fd.get("document");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_DOC) return { error: "fileSize" };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = sniffDocument(bytes);
    if (!kind) return { error: "fileType" };
    const path = `${v.businessId}/${v.requirementId}/${randomUUID()}.${kind.ext}`;
    const { error } = await g.supabase.storage.from(BUCKET).upload(path, bytes, { contentType: kind.type, upsert: false });
    if (error) {
      console.error(`[compliance] upload failed: ${error.message}`);
      return { error: "fileUpload" };
    }
    upload = { path, name: file.name.slice(0, 200), type: kind.type };
  }

  const { state, data } = await rpc(g.supabase, "submit_compliance_record", {
    p_business_id: v.businessId,
    p_requirement_id: v.requirementId,
    p: {
      reference_number: v.referenceNumber, issued_on: v.issuedOn, expires_on: v.expiresOn, kitchen_note: v.kitchenNote,
      document_path: upload?.path ?? null, document_name: upload?.name ?? null, document_type: upload?.type ?? null,
    },
  });
  if (!state.done) {
    if (upload) await g.supabase.storage.from(BUCKET).remove([upload.path]); // never leave an orphan
    return state;
  }
  if (data?.old_document_path) await g.supabase.storage.from(BUCKET).remove([data.old_document_path]); // best effort
  refresh();
  return state;
}

// ---------------------------------------------------------------- kitchen: temperature + checklist
const celsius = z.string().trim().regex(/^-?\d{1,3}(\.\d)?$/).transform(Number);

export async function saveUnitAction(_prev: ComplianceFormState, fd: FormData): Promise<ComplianceFormState> {
  const g = await gate("compliance.manage_own");
  if (!g.ok) return { error: g.error };
  const parsed = z
    .object({ businessId: id, unitId: z.union([z.literal(""), id]), name: z.string().trim().min(1).max(60), min: celsius, max: celsius, active: z.boolean() })
    .refine((x) => x.min < x.max && x.min >= -40 && x.max <= 120)
    .safeParse({ businessId: fd.get("businessId"), unitId: fd.get("unitId") ?? "", name: fd.get("name"), min: fd.get("min"), max: fd.get("max"), active: fd.get("active") !== "0" });
  if (!parsed.success) return { error: "invalid" };
  const v = parsed.data;
  const { state } = await rpc(g.supabase, "save_temperature_unit", {
    p_business_id: v.businessId, p_unit_id: v.unitId || null, p_name: v.name, p_min: v.min, p_max: v.max, p_active: v.active,
  });
  if (state.done) refresh();
  return state;
}

export async function logTemperatureAction(_prev: ComplianceFormState, fd: FormData): Promise<ComplianceFormState> {
  const g = await gate("compliance.manage_own");
  if (!g.ok) return { error: g.error };
  const parsed = z
    .object({ unitId: id, reading: celsius, note: z.string().trim().max(300) })
    .safeParse({ unitId: fd.get("unitId"), reading: fd.get("reading"), note: fd.get("note") ?? "" });
  if (!parsed.success) return { error: "invalid" };
  const { state, data } = await rpc(g.supabase, "log_temperature", { p_unit_id: parsed.data.unitId, p_reading: parsed.data.reading, p_note: parsed.data.note });
  if (!state.done) return state;
  refresh();
  return { ...state, inRange: Boolean(data?.in_range) };
}

export async function saveChecklistAction(_prev: ComplianceFormState, fd: FormData): Promise<ComplianceFormState> {
  const g = await gate("compliance.manage_own");
  if (!g.ok) return { error: g.error };
  const parsed = z
    .object({ businessId: id, items: z.array(z.enum(CHECKLIST_ITEMS)).max(CHECKLIST_ITEMS.length), note: z.string().trim().max(500) })
    .safeParse({ businessId: fd.get("businessId"), items: fd.getAll("items"), note: fd.get("note") ?? "" });
  if (!parsed.success) return { error: "invalid" };
  const { state } = await rpc(g.supabase, "save_hygiene_check", { p_business_id: parsed.data.businessId, p_items: parsed.data.items, p_note: parsed.data.note });
  if (state.done) refresh();
  return state;
}

// ---------------------------------------------------------------- reviewer
export async function reviewRecordAction(_prev: ComplianceFormState, fd: FormData): Promise<ComplianceFormState> {
  const g = await gate("admin.documents.review");
  if (!g.ok) return { error: g.error };
  const parsed = z
    .object({ recordId: id, decision: z.enum(REVIEW_DECISIONS), note: z.string().trim().max(1000) })
    .safeParse({ recordId: fd.get("recordId"), decision: fd.get("decision"), note: fd.get("note") ?? "" });
  if (!parsed.success) return { error: "invalid" };
  if ((parsed.data.decision === "needs_attention" || parsed.data.decision === "information_required") && !parsed.data.note) return { error: "note_required" };
  const { state } = await rpc(g.supabase, "review_compliance_record", { p_record_id: parsed.data.recordId, p_status: parsed.data.decision, p_note: parsed.data.note });
  if (state.done) refresh();
  return state;
}

const requirementSchema = z.object({
  id: z.union([z.literal(""), id]),
  code: z.string().trim().regex(/^[a-z0-9_]{2,40}$/),
  title: z.string().trim().min(1).max(120),
  titleBn: z.string().trim().max(120),
  description: z.string().trim().min(1).max(1000),
  descriptionBn: z.string().trim().max(1000),
  appliesTo: z.enum(["all", "packaged", "catering"]),
  needsDocument: z.boolean(),
  sourceTitle: z.string().trim().min(1).max(200),
  sourceUrl: z.url({ protocol: /^https$/ }).max(500),
  sourceCheckedOn: z.iso.date(),
  confidence: z.enum(["high", "medium"]),
  isActive: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(32000),
});

export async function saveRequirementAction(_prev: ComplianceFormState, fd: FormData): Promise<ComplianceFormState> {
  const g = await gate("admin.documents.review");
  if (!g.ok) return { error: g.error };
  const s = (k: string) => String(fd.get(k) ?? "");
  const parsed = requirementSchema.safeParse({
    id: s("id"), code: s("code"), title: s("title"), titleBn: s("titleBn"), description: s("description"), descriptionBn: s("descriptionBn"),
    appliesTo: s("appliesTo"), needsDocument: fd.get("needsDocument") === "on", sourceTitle: s("sourceTitle"), sourceUrl: s("sourceUrl"),
    sourceCheckedOn: s("sourceCheckedOn"), confidence: s("confidence"), isActive: fd.get("isActive") === "on", sortOrder: s("sortOrder") || "100",
  });
  if (!parsed.success) return { error: "invalid" };
  const v = parsed.data;
  const { state } = await rpc(g.supabase, "save_compliance_requirement", {
    p_id: v.id || null,
    p: {
      code: v.code, title: v.title, title_bn: v.titleBn, description: v.description, description_bn: v.descriptionBn, applies_to: v.appliesTo,
      needs_document: v.needsDocument, source_title: v.sourceTitle, source_url: v.sourceUrl, source_checked_on: v.sourceCheckedOn,
      confidence: v.confidence, is_active: v.isActive, sort_order: v.sortOrder,
    },
  });
  if (state.done) refresh();
  return state;
}
