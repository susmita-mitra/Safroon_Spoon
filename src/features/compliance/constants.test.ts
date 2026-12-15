import { describe, expect, it } from "vitest";
import { complianceAlerts, daysUntil, effectiveStatus, isoDateIn } from "./constants";

describe("compliance helpers", () => {
  it("counts calendar days across month and year ends", () => {
    expect(daysUntil("2027-01-01", "2026-12-31")).toBe(1);
    expect(daysUntil("2026-12-01", "2026-12-15")).toBe(-14);
  });
  it("derives expired only for started records with a past expiry", () => {
    expect(effectiveStatus("approved", "2026-12-14", "2026-12-15")).toBe("expired");
    expect(effectiveStatus("approved", "2026-12-15", "2026-12-15")).toBe("approved");
    expect(effectiveStatus("not_started", "2020-01-01", "2026-12-15")).toBe("not_started");
  });
  it("uses the kitchen's own date", () => {
    const at = new Date("2026-12-15T19:30:00Z");
    expect(isoDateIn("Asia/Dhaka", at)).toBe("2026-12-16");
    expect(isoDateIn("America/New_York", at)).toBe("2026-12-15");
  });
  it("raises ordered alerts", () => {
    const reqs = [
      { id: "a", needsDocument: true, appliesTo: "all" },
      { id: "b", needsDocument: true, appliesTo: "all" },
      { id: "c", needsDocument: false, appliesTo: "all" },
      { id: "d", needsDocument: true, appliesTo: "packaged" },
      { id: "e", needsDocument: true, appliesTo: "all" },
      { id: "f", needsDocument: true, appliesTo: "all" },
    ];
    const recs = [
      { requirementId: "b", status: "approved" as const, expiresOn: "2027-01-05" },
      { requirementId: "e", status: "approved" as const, expiresOn: "2026-12-01" },
      { requirementId: "f", status: "needs_attention" as const, expiresOn: null },
    ];
    expect(complianceAlerts(reqs, recs, "2026-12-15")).toEqual([
      { requirementId: "e", kind: "expired" },
      { requirementId: "f", kind: "action" },
      { requirementId: "a", kind: "missing" },
      { requirementId: "b", kind: "expiring", days: 21 },
    ]);
  });
});
