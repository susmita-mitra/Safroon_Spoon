import type { AgentDefinition, ExecutedTool } from "../types";

/**
 * Pricing agent (spec §14 #2). Every number comes from src/lib/pricing.ts (exact integer
 * maths, the same rules as the SQL mirror) inside the tool — the model only explains
 * formatted results and never computes. It never changes a price (that stays the
 * kitchen's confirmed "apply" action on /app/pricing).
 */

export interface PricingOverviewData {
  kitchen: string;
  targetMargin: string | null;
  calculations: {
    name: string;
    costPerPortion: string;
    suggestedPrice: string;
    savedMargin: string;
    /** Price on the linked dish today, and the margin it earns (null = not linked). */
    currentPrice: string | null;
    currentMargin: string | null;
    belowCost: boolean;
    lowMargin: boolean;
    /** Price for the requested target margin, when one was asked for. */
    priceAtTarget: string | null;
  }[];
}

/** "30%", "30 %", "৩০%" → basis points (0–90 %). */
export function parseTargetMarginBp(message: string): number | null {
  const ascii = message.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
  const m = ascii.match(/(\d{1,2}(?:\.\d{1,2})?)\s*(?:%|percent|শতাংশ)/i);
  if (!m) return null;
  const bp = Math.round(Number(m[1]) * 100);
  return bp >= 0 && bp <= 9000 ? bp : null;
}

const okData = <T,>(results: ExecutedTool[], tool: string) => {
  const r = results.find((x) => x.tool === tool && x.ok);
  return r ? (r.result!.data as T) : null;
};

export const pricingAgent: AgentDefinition = {
  id: "pricing",
  requires: ["pricing.use"],
  needsKitchen: true,
  tools: ["pricing_overview"],
  plan(_ctx, message) {
    const target = parseTargetMarginBp(message);
    return [{ tool: "pricing_overview", input: target === null ? {} : { targetMarginBp: target } }];
  },
  instructions: [
    "You are the Pricing agent for the user's own kitchen.",
    "Explain the saved costings: cost per portion, suggested price, the margin the current dish price earns, and any dish priced below cost or with a thin margin (under 20%).",
    "All numbers are pre-computed and formatted: quote them exactly, never calculate new ones. If something is not in the data (for example a dish without a saved costing), say to create a costing on the Pricing page.",
    "Recommendations are suggestions; the kitchen changes a price itself with the Apply button on the Pricing page.",
  ].join("\n"),
  deterministic(_ctx, _message, results, { t }) {
    const data = okData<PricingOverviewData>(results, "pricing_overview");
    if (!data) return t("ai.answers.unavailable");
    if (!data.calculations.length) return t("ai.answers.pricing.none");
    const lines = data.calculations.slice(0, 8).map((c) => {
      let line = t("ai.answers.pricing.line", { name: c.name, cost: c.costPerPortion, price: c.suggestedPrice, margin: c.savedMargin });
      if (c.currentPrice && c.currentMargin) line += ` ${t("ai.answers.pricing.current", { price: c.currentPrice, margin: c.currentMargin })}`;
      if (c.belowCost) line += ` ${t("ai.answers.pricing.belowCost")}`;
      else if (c.lowMargin) line += ` ${t("ai.answers.pricing.lowMargin")}`;
      if (c.priceAtTarget && data.targetMargin) line += ` ${t("ai.answers.pricing.atTarget", { target: data.targetMargin, price: c.priceAtTarget })}`;
      return `• ${line}`;
    });
    return [t("ai.answers.pricing.intro", { count: data.calculations.length }), lines.join("\n"), t("ai.answers.pricing.applyNote")].join("\n\n");
  },
};
