import type { AgentDefinition } from "../types";
import { okData } from "./util";

/**
 * Compliance Guidance agent (spec §14 #5): the kitchen's own requirement statuses, missing
 * documents, expiries and today's hygiene checklist — from the configured, researched
 * requirements. It NEVER approves anything and never sees document contents, file names
 * or reference numbers (spec §19: no private compliance documents to Gemini).
 */

export interface ComplianceStatusData {
  kitchen: string;
  requirements: { title: string; status: string; expiresOn: string | null; source: string }[];
  alerts: { title: string; kind: "missing" | "expired" | "expiring" | "action"; days: number | null }[];
  hygieneDoneToday: boolean | null;
}

export const complianceAgent: AgentDefinition = {
  id: "compliance",
  requires: ["compliance.manage_own"],
  needsKitchen: true,
  tools: ["compliance_status"],
  plan() {
    return [{ tool: "compliance_status", input: {} }];
  },
  instructions: [
    "You are the Compliance Guidance agent for the user's own kitchen.",
    "Explain which requirements still need action (missing documents, expired or expiring ones, reviewer requests) and what to do next in the Compliance centre, citing the requirement's source name.",
    "You give guidance only: you never approve or reject anything, never say a kitchen is legally compliant, and recommend checking with the issuing authority when unsure.",
    "Approved in Saffron Spoon means a reviewer saw a matching document — not that an authority approved the kitchen.",
  ].join("\n"),
  deterministic(_ctx, _message, results, { t }) {
    const d = okData<ComplianceStatusData>(results, "compliance_status");
    if (!d) return t("ai.answers.unavailable");
    const parts: string[] = [];
    if (!d.alerts.length) parts.push(t("ai.answers.compliance.allGood"));
    else {
      parts.push(t("ai.answers.compliance.intro", { count: d.alerts.length }));
      parts.push(
        d.alerts
          .slice(0, 8)
          .map((a) => `• ${a.title}: ${t(`ai.answers.compliance.alert.${a.kind}`, { days: a.days ?? 0 })}`)
          .join("\n"),
      );
    }
    if (d.hygieneDoneToday === false) parts.push(t("ai.answers.compliance.hygiene"));
    parts.push(t("ai.answers.compliance.disclaimer"));
    return parts.join("\n\n");
  },
};
