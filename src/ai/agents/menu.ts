import type { AgentDefinition, ExecutedTool } from "../types";

/**
 * Menu Intelligence agent (spec §14 #1): deterministic menu-quality review of the
 * caller's kitchen, and DRAFT dish descriptions. Drafts are shown, never saved — the
 * kitchen copies them into the dish editor itself (AI never edits listings alone).
 */

export const MENU_ISSUES = ["missing_description", "missing_bn_name", "missing_photo", "no_allergens_listed", "no_dietary_tags", "no_available_variant", "unpublished"] as const;
export type MenuIssue = (typeof MENU_ISSUES)[number];

export interface MenuReviewData {
  kitchen: string;
  itemCount: number;
  publishedCount: number;
  reviewed: number;
  items: { name: string; issues: MenuIssue[] }[];
}
export interface DishDetailsData {
  found: boolean;
  name?: string;
  nameBn?: string | null;
  portionSize?: string | null;
  serves?: number;
  prepTimeMinutes?: number;
  ingredients?: string[];
  allergens?: string[];
  dietary?: string[];
  description?: string | null;
}

const DRAFT_WORDS = /describ|description|write|caption|blurb|বর্ণনা|লিখে|লিখ/i;

const okData = <T,>(results: ExecutedTool[], tool: string) => {
  const r = results.find((x) => x.tool === tool && x.ok);
  return r ? (r.result!.data as T) : null;
};

export const menuAgent: AgentDefinition = {
  id: "menu",
  requires: ["menu.manage_own"],
  needsKitchen: true,
  tools: ["menu_review", "dish_details", "kitchen_knowledge"],
  plan(_ctx, message) {
    const calls = [{ tool: "menu_review", input: {} as unknown }];
    if (DRAFT_WORDS.test(message)) calls.unshift({ tool: "dish_details", input: { query: message.slice(0, 200) } });
    calls.push({ tool: "kitchen_knowledge", input: { query: message.slice(0, 300) } });
    return calls;
  },
  instructions: [
    "You are the Menu Intelligence agent for the user's own kitchen.",
    "Use the menu review to point out the most useful fixes first (photos, descriptions, allergen and dietary labels, Bengali names).",
    "When asked for a dish description, write one short, appetising, honest draft (2–3 sentences) from the dish details only: no health claims, no invented ingredients, and mention listed allergens. Say it is a draft to paste into the dish editor.",
    "Allergen and dietary labels are the kitchen's responsibility: suggest checking them, never declare a dish safe.",
  ].join("\n"),
  deterministic(_ctx, _message, results, { t }) {
    const parts: string[] = [];
    const dish = okData<DishDetailsData>(results, "dish_details");
    if (dish) {
      if (!dish.found) parts.push(t("ai.answers.menu.dishNotFound"));
      else {
        const ingredients = (dish.ingredients ?? []).slice(0, 6).join(", ");
        parts.push(
          t(ingredients ? "ai.answers.menu.draftWithIngredients" : "ai.answers.menu.draft", {
            name: dish.name ?? "",
            ingredients,
            serves: dish.serves ?? 1,
          }),
        );
        if (dish.allergens?.length) parts.push(t("ai.answers.menu.draftAllergens", { allergens: dish.allergens.join(", ") }));
        parts.push(t("ai.answers.menu.draftNote"));
      }
    }
    const review = okData<MenuReviewData>(results, "menu_review");
    if (review) {
      if (!review.itemCount) parts.push(t("ai.answers.menu.empty"));
      else if (!review.items.length) parts.push(t("ai.answers.menu.allGood", { count: review.itemCount }));
      else {
        parts.push(t("ai.answers.menu.reviewIntro", { count: review.itemCount, published: review.publishedCount, flagged: review.items.length }));
        parts.push(
          review.items
            .slice(0, 6)
            .map((i) => `• ${i.name}: ${i.issues.map((k) => t(`ai.answers.menu.issue.${k}`)).join(", ")}`)
            .join("\n"),
        );
      }
    }
    if (!parts.length) parts.push(t("ai.answers.unavailable"));
    return parts.join("\n\n");
  },
};
