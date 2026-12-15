import type { AgentDefinition } from "../types";
import { okData } from "./util";

/**
 * Catering agent (spec §14 #3): open requests, guest-count fit against the kitchen's own
 * packages with DETERMINISTIC per-guest estimates (price × guests, in the tool), lead-time
 * warnings and quote-writing advice. It never sends or accepts a quote — the kitchen
 * builds and sends quotes itself on the catering request page.
 */

export interface CateringOverviewData {
  kitchen: string;
  acceptsCatering: boolean;
  guestRange: string | null;
  leadDays: number | null;
  packages: { name: string; pricePerPerson: string; guests: string }[];
  openRequests: {
    eventType: string;
    eventDate: string;
    daysAway: number;
    guestCount: number;
    status: string;
    tooSoon: boolean;
    outsideGuestRange: boolean;
    /** Packages that fit this guest count, with price × guests already computed. */
    estimates: { pkg: string; total: string }[];
  }[];
}

export const cateringAgent: AgentDefinition = {
  id: "catering",
  requires: ["catering.quotes.manage_own"],
  needsKitchen: true,
  tools: ["catering_overview", "kitchen_knowledge"],
  plan(_ctx, message) {
    return [
      { tool: "catering_overview", input: {} },
      { tool: "kitchen_knowledge", input: { query: message.slice(0, 300) } },
    ];
  },
  instructions: [
    "You are the Catering agent for the user's own kitchen.",
    "Summarise open catering requests (event, date, guests, status), point out requests that are too soon for the lead time or outside the guest range, and use the pre-computed package estimates when suggesting a quote.",
    "You may suggest menu ideas from the kitchen's own packages and a short professional reply the kitchen could send; say that the kitchen builds and sends the quote itself on the request page.",
    "Never confirm a booking or promise a price to a customer.",
  ].join("\n"),
  deterministic(_ctx, _message, results, { t }) {
    const d = okData<CateringOverviewData>(results, "catering_overview");
    if (!d) return t("ai.answers.unavailable");
    if (!d.acceptsCatering) return t("ai.answers.catering.off");
    const parts: string[] = [];
    if (!d.openRequests.length) parts.push(t("ai.answers.catering.noRequests"));
    else {
      parts.push(t("ai.answers.catering.intro", { count: d.openRequests.length }));
      parts.push(
        d.openRequests
          .slice(0, 6)
          .map((r) => {
            let line = `• ${t("ai.answers.catering.line", { event: r.eventType, date: r.eventDate, guests: r.guestCount, status: r.status })}`;
            if (r.tooSoon) line += ` ${t("ai.answers.catering.tooSoon")}`;
            if (r.outsideGuestRange) line += ` ${t("ai.answers.catering.outsideRange")}`;
            if (r.estimates.length) line += ` ${t("ai.answers.catering.estimate", { list: r.estimates.map((e) => `${e.pkg} ${e.total}`).join(" · ") })}`;
            return line;
          })
          .join("\n"),
      );
    }
    if (!d.packages.length) parts.push(t("ai.answers.catering.noPackages"));
    parts.push(t("ai.answers.catering.quoteNote"));
    return parts.join("\n\n");
  },
};
