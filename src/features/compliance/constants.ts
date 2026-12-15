/**
 * Compliance centre constants shared by server and client (migration 0018).
 * "expired" is never stored: it is derived from expires_on vs the kitchen's local date.
 */
export const RECORD_STATUSES = ["not_started", "information_required", "submitted", "under_review", "approved", "needs_attention", "expired"] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];
export type StoredStatus = Exclude<RecordStatus, "expired">;

export const REVIEW_DECISIONS = ["under_review", "approved", "needs_attention", "information_required"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

/** Fixed daily checklist keys (mirrored by a CHECK constraint in SQL). */
export const CHECKLIST_ITEMS = ["handwash", "surfaces", "fridge", "separate", "pests", "waste", "health"] as const;
export type ChecklistItem = (typeof CHECKLIST_ITEMS)[number];

export const EXPIRY_WARNING_DAYS = 30;

/** Today's ISO date (YYYY-MM-DD) in a time zone. */
export function isoDateIn(timeZone: string, at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

const dayNumber = (iso: string) => Math.round(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000);

/** Days from `today` until `date` (negative when past). Both ISO calendar dates. */
export function daysUntil(date: string, today: string): number {
  return dayNumber(date) - dayNumber(today);
}

/** Stored status + expiry → what the kitchen sees. */
export function effectiveStatus(status: StoredStatus, expiresOn: string | null, today: string): RecordStatus {
  if (status !== "not_started" && expiresOn && daysUntil(expiresOn, today) < 0) return "expired";
  return status;
}

export type AlertKind = "missing" | "expired" | "expiring" | "action";
export interface ComplianceAlert {
  requirementId: string;
  kind: AlertKind;
  days?: number;
}

/**
 * Missing-document / attention alerts for a kitchen. Only requirements that apply
 * ("all" — packaged/catering ones are opt-in for the kitchen to judge) and that are
 * document-backed raise a "missing" alert; every requirement can raise the others.
 */
export function complianceAlerts(
  requirements: { id: string; needsDocument: boolean; appliesTo: string }[],
  records: { requirementId: string; status: StoredStatus; expiresOn: string | null }[],
  today: string,
): ComplianceAlert[] {
  const byReq = new Map(records.map((r) => [r.requirementId, r]));
  const alerts: ComplianceAlert[] = [];
  for (const req of requirements) {
    const rec = byReq.get(req.id);
    if (!rec || rec.status === "not_started") {
      if (req.needsDocument && req.appliesTo === "all") alerts.push({ requirementId: req.id, kind: "missing" });
      continue;
    }
    const eff = effectiveStatus(rec.status, rec.expiresOn, today);
    if (eff === "expired") alerts.push({ requirementId: req.id, kind: "expired" });
    else if (eff === "needs_attention" || eff === "information_required") alerts.push({ requirementId: req.id, kind: "action" });
    else if (rec.expiresOn && daysUntil(rec.expiresOn, today) <= EXPIRY_WARNING_DAYS) {
      alerts.push({ requirementId: req.id, kind: "expiring", days: daysUntil(rec.expiresOn, today) });
    }
  }
  const order: Record<AlertKind, number> = { expired: 0, action: 1, missing: 2, expiring: 3 };
  return alerts.sort((a, b) => order[a.kind] - order[b.kind]);
}
