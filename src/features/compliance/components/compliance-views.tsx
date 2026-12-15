import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import type { RecordStatus } from "../constants";

const VARIANT: Record<RecordStatus, "default" | "secondary" | "destructive" | "outline"> = {
  not_started: "outline",
  information_required: "destructive",
  submitted: "secondary",
  under_review: "secondary",
  approved: "default",
  needs_attention: "destructive",
  expired: "destructive",
};

export async function ComplianceStatusBadge({ status }: { status: RecordStatus }) {
  const t = await getTranslations("compliance.status");
  return <Badge variant={VARIANT[status]}>{t(status)}</Badge>;
}

/** Plain calendar dates (no time-zone shift). */
export function formatDay(iso: string, intl: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}
