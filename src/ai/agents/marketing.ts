import type { AgentDefinition } from "../types";
import { okData } from "./util";

/**
 * Marketing agent (spec §14 #6): Bengali / English captions and promotional copy from the
 * kitchen's own published dishes. Drafts only — nothing is posted anywhere (no social
 * integration exists). Saved drafts live in the Marketing Studio (/app/marketing).
 */

export interface MarketingContextData {
  kitchen: string;
  tagline: string | null;
  city: string | null;
  cuisines: string[];
  dishes: { name: string; price: string | null; dietary: string[] }[];
}

export const marketingAgent: AgentDefinition = {
  id: "marketing",
  requires: ["marketing.use"],
  needsKitchen: true,
  tools: ["marketing_context", "kitchen_knowledge"],
  plan(_ctx, message) {
    return [
      { tool: "marketing_context", input: {} },
      { tool: "kitchen_knowledge", input: { query: message.slice(0, 300) } },
    ];
  },
  instructions: [
    "You are the Marketing agent for the user's own kitchen.",
    "Write short, warm, honest promotional copy (for example a social caption with up to 3 hashtags) using only the kitchen's real dishes, prices and details from the data.",
    "No invented discounts, awards, health claims or reviews; no claims about other businesses. If the user asks for both languages, give Bengali and English versions.",
    "Say that it is a draft for the kitchen to post itself — Saffron Spoon does not publish anything.",
  ].join("\n"),
  deterministic(_ctx, _message, results, { t }) {
    const d = okData<MarketingContextData>(results, "marketing_context");
    if (!d) return t("ai.answers.unavailable");
    if (!d.dishes.length) return t("ai.answers.marketing.noDishes");
    const top = d.dishes.slice(0, 3);
    const dishes = top.map((x) => (x.price ? `${x.name} (${x.price})` : x.name)).join(", ");
    return [
      t("ai.answers.marketing.caption", { kitchen: d.kitchen, dishes, city: d.city ?? "" }).replace(/\s+([,.।])/g, "$1"),
      t("ai.answers.marketing.note"),
    ].join("\n\n");
  },
};
