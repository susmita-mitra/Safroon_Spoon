import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ChecklistItem, StoredStatus } from "@/features/compliance/constants";

/**
 * Compliance centre reads (migration 0018). RLS scopes every query: kitchens see
 * their own records/logs; reviewers (admin.documents.review) see all records.
 * Document paths are NEVER returned here — files open via the audited document route.
 * Fail soft: undefined = unavailable.
 */

export interface Requirement {
  id: string;
  code: string;
  title: string;
  titleBn: string | null;
  description: string;
  descriptionBn: string | null;
  appliesTo: "all" | "packaged" | "catering";
  needsDocument: boolean;
  sourceTitle: string;
  sourceUrl: string;
  sourceCheckedOn: string;
  confidence: "high" | "medium";
  isActive: boolean;
  sortOrder: number;
}

export interface ComplianceRecord {
  id: string;
  businessId: string;
  requirementId: string;
  status: StoredStatus;
  referenceNumber: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  hasDocument: boolean;
  documentName: string | null;
  kitchenNote: string | null;
  reviewNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export interface HistoryEntry { id: number; recordId: string; fromStatus: string | null; toStatus: string; side: "kitchen" | "reviewer"; note: string | null; createdAt: string }
export interface TemperatureUnit { id: string; name: string; minC: number; maxC: number; isActive: boolean }
export interface TemperatureLog { id: string; unitId: string; readingC: number; minC: number; maxC: number; inRange: boolean; note: string | null; loggedAt: string }

const RECORD_COLUMNS =
  "id, business_id, requirement_id, status, reference_number, issued_on, expires_on, document_path, document_name, kitchen_note, review_note, submitted_at, reviewed_at";

type RecordRow = {
  id: string; business_id: string; requirement_id: string; status: string; reference_number: string | null; issued_on: string | null;
  expires_on: string | null; document_path: string | null; document_name: string | null; kitchen_note: string | null; review_note: string | null;
  submitted_at: string | null; reviewed_at: string | null;
};
const toRecord = (r: RecordRow): ComplianceRecord => ({
  id: r.id,
  businessId: r.business_id,
  requirementId: r.requirement_id,
  status: r.status as StoredStatus,
  referenceNumber: r.reference_number,
  issuedOn: r.issued_on,
  expiresOn: r.expires_on,
  hasDocument: Boolean(r.document_path),
  documentName: r.document_name,
  kitchenNote: r.kitchen_note,
  reviewNote: r.review_note,
  submittedAt: r.submitted_at,
  reviewedAt: r.reviewed_at,
});

/** Active requirements for everyone; reviewers also get inactive ones (RLS). */
export async function listRequirements(): Promise<Requirement[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("compliance_requirements")
    .select("id, code, title, title_bn, description, description_bn, applies_to, needs_document, source_title, source_url, source_checked_on, confidence, is_active, sort_order")
    .order("sort_order")
    .order("title");
  if (error) {
    console.error(`[compliance] requirements failed: ${error.code ?? "?"} ${error.message}`);
    return undefined;
  }
  return (data ?? []).map((r) => ({
    id: r.id, code: r.code, title: r.title, titleBn: r.title_bn, description: r.description, descriptionBn: r.description_bn,
    appliesTo: r.applies_to, needsDocument: r.needs_document, sourceTitle: r.source_title, sourceUrl: r.source_url,
    sourceCheckedOn: r.source_checked_on, confidence: r.confidence, isActive: r.is_active, sortOrder: r.sort_order,
  }));
}

export async function listKitchenRecords(businessId: string): Promise<ComplianceRecord[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.from("compliance_records").select(RECORD_COLUMNS).eq("business_id", businessId);
  if (error) return undefined;
  return ((data ?? []) as RecordRow[]).map(toRecord);
}

export async function listHistory(recordIds: string[]): Promise<HistoryEntry[] | undefined> {
  if (!recordIds.length) return [];
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("compliance_status_history")
    .select("id, record_id, from_status, to_status, side, note, created_at")
    .in("record_id", recordIds)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return undefined;
  return (data ?? []).map((h) => ({ id: h.id, recordId: h.record_id, fromStatus: h.from_status, toStatus: h.to_status, side: h.side, note: h.note, createdAt: h.created_at }));
}

export interface ReviewItem extends ComplianceRecord { kitchenName: string; kitchenSlug: string; timeZone: string }

/** Reviewer queue: everything awaiting a decision first, then recently decided. */
export async function listReviewQueue(): Promise<ReviewItem[] | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("compliance_records")
    .select(`${RECORD_COLUMNS}, businesses(name, slug, time_zone)`)
    .neq("status", "not_started")
    .order("submitted_at", { ascending: true })
    .limit(200);
  if (error) {
    console.error(`[compliance] queue failed: ${error.code ?? "?"} ${error.message}`);
    return undefined;
  }
  return ((data ?? []) as unknown as (RecordRow & { businesses: { name: string; slug: string; time_zone: string } | null })[]).map((r) => ({
    ...toRecord(r),
    kitchenName: r.businesses?.name ?? "—",
    kitchenSlug: r.businesses?.slug ?? "",
    timeZone: r.businesses?.time_zone ?? "UTC",
  }));
}

export async function listTemperature(businessId: string): Promise<{ units: TemperatureUnit[]; logs: TemperatureLog[] } | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const [units, logs] = await Promise.all([
    supabase.from("temperature_units").select("id, name, min_c, max_c, is_active").eq("business_id", businessId).order("name"),
    supabase.from("temperature_logs").select("id, unit_id, reading_c, min_c, max_c, in_range, note, logged_at").eq("business_id", businessId).order("logged_at", { ascending: false }).limit(20),
  ]);
  if (units.error || logs.error) return undefined;
  return {
    units: (units.data ?? []).map((u) => ({ id: u.id, name: u.name, minC: Number(u.min_c), maxC: Number(u.max_c), isActive: u.is_active })),
    logs: (logs.data ?? []).map((l) => ({
      id: l.id, unitId: l.unit_id, readingC: Number(l.reading_c), minC: Number(l.min_c), maxC: Number(l.max_c), inRange: l.in_range, note: l.note, loggedAt: l.logged_at,
    })),
  };
}

export async function getHygieneCheck(businessId: string, date: string): Promise<{ items: ChecklistItem[]; note: string | null } | null | undefined> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase.from("hygiene_checks").select("items, note").eq("business_id", businessId).eq("check_date", date).maybeSingle();
  if (error) return undefined;
  return data ? { items: data.items as ChecklistItem[], note: data.note } : null;
}
