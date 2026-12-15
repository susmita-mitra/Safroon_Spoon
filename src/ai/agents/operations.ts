import type { AgentDefinition } from "../types";
import { okData } from "./util";

/**
 * Operations agent (spec §14 #7): the next 7 days of open orders against daily capacity,
 * orders waiting for a decision, and a prep list (dish totals) for today and tomorrow.
 * All counting is done in the tool; the agent only explains and recommends.
 */

export interface OperationsData {
  kitchen: string;
  acceptingOrders: boolean;
  temporarilyClosed: boolean;
  days: { date: string; orders: number; limit: number | null; overLimit: boolean; atLimit: boolean; closed: boolean }[];
  awaitingDecision: { orderNumber: string; scheduledFor: string }[];
  prep: { day: "today" | "tomorrow"; date: string; items: { name: string; quantity: number }[] }[];
}

export const operationsAgent: AgentDefinition = {
  id: "operations",
  requires: ["orders.fulfil_own"],
  needsKitchen: true,
  tools: ["operations_overview"],
  plan() {
    return [{ tool: "operations_overview", input: {} }];
  },
  instructions: [
    "You are the Operations agent for the user's own kitchen.",
    "Using the data, say what needs attention first: orders waiting for acceptance, days at or over capacity, orders on closed days, then the prep list for today and tomorrow.",
    "Recommend concrete next steps (accept or decline pending orders, adjust capacity on the Availability page, prepare in batches) but never claim to have changed anything.",
  ].join("\n"),
  deterministic(_ctx, _message, results, { t }) {
    const d = okData<OperationsData>(results, "operations_overview");
    if (!d) return t("ai.answers.unavailable");
    const parts: string[] = [];
    if (d.temporarilyClosed || !d.acceptingOrders) parts.push(t("ai.answers.operations.paused"));
    if (d.awaitingDecision.length) {
      parts.push(t("ai.answers.operations.awaiting", { count: d.awaitingDecision.length }));
      parts.push(d.awaitingDecision.slice(0, 5).map((o) => `• ${o.orderNumber} — ${o.scheduledFor}`).join("\n"));
    }
    const busy = d.days.filter((x) => x.overLimit || x.atLimit || (x.closed && x.orders > 0));
    for (const x of busy) {
      parts.push(
        x.closed
          ? t("ai.answers.operations.closedDay", { date: x.date, count: x.orders })
          : t(x.overLimit ? "ai.answers.operations.overLimit" : "ai.answers.operations.atLimit", { date: x.date, count: x.orders, limit: x.limit ?? 0 }),
      );
    }
    for (const p of d.prep) {
      if (!p.items.length) continue;
      parts.push(`${t(`ai.answers.operations.prep.${p.day}`, { date: p.date })}\n${p.items.slice(0, 10).map((i) => `• ${i.quantity} × ${i.name}`).join("\n")}`);
    }
    const total = d.days.reduce((n, x) => n + x.orders, 0);
    if (!parts.length) parts.push(total ? t("ai.answers.operations.calm", { count: total }) : t("ai.answers.operations.empty"));
    return parts.join("\n\n");
  },
};
