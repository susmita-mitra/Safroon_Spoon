import "server-only";
import { z } from "zod";
import type { DishDetailsData, MenuIssue, MenuReviewData } from "@/ai/agents/menu";
import type { PriceProposalData, PricingOverviewData } from "@/ai/agents/pricing";
import type { HelpData, OrderLookupData, RecentOrdersData } from "@/ai/agents/support";
import { searchHelp } from "@/ai/knowledge/help";
import type { AiEnv, ToolDefinition } from "@/ai/types";
import { formatMoney, money } from "@/lib/money";
import { computePricing, marginAt } from "@/lib/pricing";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getEditorItem, getMenuReference, listEditorMenu } from "@/server/menu/queries";
import { getOrder, listMyOrders } from "@/server/orders/queries";
import { KITCHEN_TOOLS } from "./kitchen-tools";
import { listCalculations, listPriceableVariants } from "@/server/pricing/queries";

/**
 * The assistant's tool registry (allowlisted per agent in src/ai/agents). Every tool
 * reads through the caller's RLS-scoped Supabase client — the same queries the pages
 * use — so the assistant can never see more than the user can. Kitchen tools use only
 * ctx.kitchen, which the server verified from membership (never from the request).
 * Outputs are minimal: no addresses, notes, phone numbers, e-mails or customer names.
 */

const fmtMoney = (minor: number, currency: string, env: AiEnv) => formatMoney(money(minor, currency), env.intl);
const fmtPct = (bp: number, env: AiEnv) => new Intl.NumberFormat(env.intl, { style: "percent", maximumFractionDigits: 1 }).format(bp / 10000);
const fmtWhen = (iso: string, timeZone: string, env: AiEnv) =>
  new Intl.DateTimeFormat(env.intl, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso));

const unavailable = () => {
  throw new Error("unavailable");
};

/** One kitchen's knowledge entries matching a question — RLS decides public vs member-only. */
export async function searchKitchenKnowledge(businessId: string, query: string, limit = 3) {
  const supabase = await createSupabaseServerClient();
  if (!supabase || !query.trim()) return [];
  const { data, error } = await supabase.rpc("search_business_knowledge", { p_business_id: businessId, p_query: query, p_limit: limit });
  if (error || !Array.isArray(data)) return [];
  return (data as { title: string; body: string; kind: string; is_public: boolean }[]).map((k) => ({ title: k.title, body: k.body, kind: k.kind, isPublic: k.is_public }));
}

const orderLookup: ToolDefinition<z.ZodObject<{ orderNumber: z.ZodString; question: z.ZodDefault<z.ZodString> }>> = {
  name: "order_lookup",
  requires: [],
  needsKitchen: false,
  input: z.object({ orderNumber: z.string().regex(/^KK-\d{6}-[A-Z0-9]{6}$/), question: z.string().max(300).default("") }),
  async run(ctx, { orderNumber, question }, env) {
    const order = await getOrder(orderNumber);
    if (order === undefined) return unavailable();
    if (order === null) return { data: { found: false, orderNumber } satisfies OrderLookupData, citations: [] };
    const supabase = await createSupabaseServerClient();
    let deliveryStatus: string | null = null;
    if (order.fulfilment === "delivery") {
      const { data } = (await supabase?.from("delivery_records").select("status").eq("order_id", order.id).maybeSingle()) ?? { data: null };
      deliveryStatus = (data?.status as string | undefined) ?? null;
    }
    const { data: o } = (await supabase?.from("orders").select("business_id").eq("id", order.id).maybeSingle()) ?? { data: null };
    // Only PUBLIC notes, even for a kitchen member asking — the answer is about the customer's order.
    const notes = o?.business_id ? (await searchKitchenKnowledge(String(o.business_id), question, 2)).filter((k) => k.isPublic) : [];
    const bn = env.intl.startsWith("bn");
    const data: OrderLookupData = {
      found: true,
      orderNumber: order.orderNumber,
      status: order.status,
      statusLabel: env.t(`orders.status.${order.status}`),
      kitchen: order.kitchen.name,
      fulfilment: order.fulfilment,
      scheduledFor: fmtWhen(order.scheduledFor, order.kitchen.timeZone, env),
      total: fmtMoney(order.totalMinor, order.currency, env),
      paymentStatus: order.paymentStatus,
      deliveryStatus,
      deliveryStatusLabel: deliveryStatus ? env.t(`delivery.status.${deliveryStatus}`) : null,
      refundStatus: order.refund?.status ?? null,
      items: order.items.slice(0, 10).map((i) => `${i.quantity} × ${(bn && i.itemNameBn) || i.itemName}`),
      asCustomer: order.customerId === ctx.userId,
      kitchenNotes: notes.map((k) => ({ title: k.title, body: k.body })),
    };
    return { data, citations: [{ label: order.orderNumber, href: `/app/orders/${order.orderNumber}` }] };
  },
};

const recentOrders: ToolDefinition<z.ZodObject<Record<string, never>>> = {
  name: "recent_orders",
  requires: ["orders.view_own"],
  needsKitchen: false,
  input: z.object({}),
  async run(ctx, _input, env) {
    const orders = await listMyOrders(ctx.userId);
    if (!orders) return unavailable();
    const top = orders.slice(0, 5);
    const data: RecentOrdersData = {
      orders: top.map((o) => ({
        orderNumber: o.orderNumber,
        statusLabel: env.t(`orders.status.${o.status}`),
        kitchen: o.kitchen.name,
        scheduledFor: fmtWhen(o.scheduledFor, o.kitchen.timeZone, env),
        total: fmtMoney(o.totalMinor, o.currency, env),
      })),
    };
    return { data, citations: top.slice(0, 3).map((o) => ({ label: o.orderNumber, href: `/app/orders/${o.orderNumber}` })) };
  },
};

const helpSearch: ToolDefinition<z.ZodObject<{ query: z.ZodString }>> = {
  name: "help_search",
  requires: [],
  needsKitchen: false,
  input: z.object({ query: z.string().max(300) }),
  async run(ctx, { query }) {
    const data: HelpData = { articles: searchHelp(query, ctx.locale) };
    return { data, citations: [] };
  },
};

const MAX_REVIEWED = 25;

const menuReview: ToolDefinition<z.ZodObject<Record<string, never>>> = {
  name: "menu_review",
  requires: ["menu.manage_own"],
  needsKitchen: true,
  input: z.object({}),
  async run(ctx, _input, env) {
    const kitchen = ctx.kitchen!;
    const menu = await listEditorMenu(kitchen.id);
    if (!menu) return unavailable();
    const sample = menu.items.slice(0, MAX_REVIEWED);
    const details = await Promise.all(sample.map((i) => getEditorItem(i.id)));
    const bn = env.intl.startsWith("bn");
    const items: (MenuReviewData["items"][number] & { id: string })[] = [];
    sample.forEach((item, idx) => {
      const d = details[idx];
      const issues: MenuIssue[] = [];
      if (!item.isPublished) issues.push("unpublished");
      if (!item.minPriceMinor && item.minPriceMinor !== 0) issues.push("no_available_variant");
      if (d) {
        if (!d.description?.trim()) issues.push("missing_description");
        if (!d.nameBn?.trim()) issues.push("missing_bn_name");
        if (!d.photoPath) issues.push("missing_photo");
        if (!d.allergens.length) issues.push("no_allergens_listed");
        if (!d.dietary.length) issues.push("no_dietary_tags");
      }
      if (issues.length) items.push({ id: item.id, name: (bn && item.nameBn) || item.name, issues });
    });
    const data: MenuReviewData = {
      kitchen: kitchen.name,
      itemCount: menu.items.length,
      publishedCount: menu.items.filter((i) => i.isPublished).length,
      reviewed: sample.length,
      items: items.slice(0, 15).map(({ name, issues }) => ({ name, issues })),
    };
    return { data, citations: items.slice(0, 5).map((i) => ({ label: i.name, href: `/app/menu/${i.id}` })) };
  },
};

const norm = (s: string) => s.toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim();

const dishDetails: ToolDefinition<z.ZodObject<{ query: z.ZodString }>> = {
  name: "dish_details",
  requires: ["menu.manage_own"],
  needsKitchen: true,
  input: z.object({ query: z.string().min(1).max(200) }),
  async run(ctx, { query }, env) {
    const menu = await listEditorMenu(ctx.kitchen!.id);
    if (!menu) return unavailable();
    const q = norm(query);
    // Longest dish name contained in the question wins ("chicken bhuna" over "chicken").
    const match = menu.items
      .filter((i) => [i.name, i.nameBn].some((n) => n && q.includes(norm(n))))
      .sort((a, b) => b.name.length - a.name.length)[0];
    if (!match) return { data: { found: false } satisfies DishDetailsData, citations: [{ label: env.t("ai.citations.menu"), href: "/app/menu" }] };
    const [d, ref] = await Promise.all([getEditorItem(match.id), getMenuReference()]);
    if (!d) return unavailable();
    const bn = env.intl.startsWith("bn");
    const label = (list: { key: string; nameEn: string; nameBn: string }[] | undefined, key: string) => {
      const o = list?.find((x) => x.key === key);
      return o ? (bn ? o.nameBn : o.nameEn) : key;
    };
    const data: DishDetailsData = {
      found: true,
      name: (bn && d.nameBn) || d.name,
      nameBn: d.nameBn,
      portionSize: d.portionSize,
      serves: d.serves,
      prepTimeMinutes: d.prepTimeMinutes,
      ingredients: d.ingredients.slice(0, 20),
      allergens: d.allergens.map((k) => label(ref?.allergens, k)),
      dietary: d.dietary.map((k) => label(ref?.dietary, k)),
      description: (bn ? d.descriptionBn : d.description) ?? null,
    };
    return { data, citations: [{ label: data.name!, href: `/app/menu/${d.id}` }] };
  },
};

/**
 * Prepares (never applies) a price change for human approval (0024). Matches the costing
 * named in the question; it must already be linked to a dish size. The request then waits
 * on /app/ai-assistant/approvals for a member with pricing.use + menu.manage_own.
 */
const proposePriceChange: ToolDefinition<z.ZodObject<{ query: z.ZodString }>> = {
  name: "propose_price_change",
  requires: ["pricing.use", "menu.manage_own"],
  needsKitchen: true,
  input: z.object({ query: z.string().min(1).max(300) }),
  async run(ctx, { query }, env) {
    const calcs = await listCalculations(ctx.kitchen!.id);
    if (!calcs) return unavailable();
    const q = norm(query);
    const calc = calcs.filter((c) => q.includes(norm(c.name))).sort((a, b) => b.name.length - a.name.length)[0];
    const approvals = { label: env.t("ai.citations.approvals"), href: "/app/ai-assistant/approvals" };
    if (!calc) return { data: { status: "no_match" } satisfies PriceProposalData, citations: [{ label: env.t("ai.citations.pricing"), href: "/app/pricing" }] };
    if (!calc.variantId) return { data: { status: "no_target", costing: calc.name } satisfies PriceProposalData, citations: [{ label: env.t("ai.citations.pricing"), href: "/app/pricing" }] };
    const supabase = await createSupabaseServerClient();
    if (!supabase) return unavailable();
    const { data, error } = await supabase.rpc("create_ai_price_approval", { p_calc_id: calc.id, p_variant_id: calc.variantId });
    if (error) return unavailable();
    const r = data as { ok: boolean; error?: string; duplicate?: boolean; from_price_minor?: number; to_price_minor?: number; currency?: string };
    if (!r.ok) {
      const status: PriceProposalData["status"] = r.error === "no_change" ? "no_change" : "not_found";
      return { data: { status, costing: calc.name } satisfies PriceProposalData, citations: [] };
    }
    const out: PriceProposalData = {
      status: r.duplicate ? "duplicate" : "created",
      costing: calc.name,
      from: r.from_price_minor === undefined ? undefined : fmtMoney(Number(r.from_price_minor), String(r.currency).trim(), env),
      to: r.to_price_minor === undefined ? undefined : fmtMoney(Number(r.to_price_minor), String(r.currency).trim(), env),
    };
    return { data: out, citations: [approvals] };
  },
};

const kitchenKnowledge: ToolDefinition<z.ZodObject<{ query: z.ZodString }>> = {
  name: "kitchen_knowledge",
  requires: [],
  needsKitchen: true,
  input: z.object({ query: z.string().max(300) }),
  async run(ctx, { query }, env) {
    const entries = await searchKitchenKnowledge(ctx.kitchen!.id, query, 3);
    return {
      data: { kitchen: ctx.kitchen!.name, entries: entries.map((k) => ({ kind: k.kind, title: k.title, body: k.body, public: k.isPublic })) },
      citations: entries.length ? [{ label: env.t("ai.citations.knowledge"), href: "/app/kitchen/knowledge" }] : [],
    };
  },
};

const LOW_MARGIN_BP = 2000;

const pricingOverview: ToolDefinition<z.ZodObject<{ targetMarginBp: z.ZodOptional<z.ZodNumber> }>> = {
  name: "pricing_overview",
  requires: ["pricing.use"],
  needsKitchen: true,
  input: z.object({ targetMarginBp: z.number().int().min(0).max(9000).optional() }),
  async run(ctx, { targetMarginBp }, env) {
    const kitchen = ctx.kitchen!;
    const [calcs, variants] = await Promise.all([listCalculations(kitchen.id), listPriceableVariants(kitchen.id)]);
    if (!calcs || !variants) return unavailable();
    const priceOf = new Map(variants.map((v) => [v.variantId, v]));
    const data: PricingOverviewData = {
      kitchen: kitchen.name,
      targetMargin: targetMarginBp === undefined ? null : fmtPct(targetMarginBp, env),
      calculations: calcs.slice(0, 12).map((c) => {
        const linked = c.variantId ? priceOf.get(c.variantId) : undefined;
        // Compare like with like: a price in another currency is not a margin.
        const current = linked && linked.currency === c.currency ? marginAt(linked.priceMinor, c.costPerPortionMinor) : null;
        const atTarget = targetMarginBp === undefined ? null : computePricing({ ...c.input, marginBp: targetMarginBp }).suggestedPriceMinor;
        return {
          name: c.name,
          costPerPortion: fmtMoney(c.costPerPortionMinor, c.currency, env),
          suggestedPrice: fmtMoney(c.suggestedPriceMinor, c.currency, env),
          savedMargin: fmtPct(c.grossMarginBp, env),
          currentPrice: linked && current ? fmtMoney(linked.priceMinor, linked.currency, env) : null,
          currentMargin: current && current.marginBp !== null ? fmtPct(current.marginBp, env) : null,
          belowCost: Boolean(current && current.profitMinor < 0),
          lowMargin: Boolean(current && current.marginBp !== null && current.marginBp < LOW_MARGIN_BP),
          priceAtTarget: atTarget === null ? null : fmtMoney(atTarget, c.currency, env),
        };
      }),
    };
    return { data, citations: [{ label: env.t("ai.citations.pricing"), href: "/app/pricing" }] };
  },
};

export const TOOLS: Record<string, ToolDefinition> = Object.fromEntries(
  [...([orderLookup, recentOrders, helpSearch, menuReview, dishDetails, pricingOverview, proposePriceChange, kitchenKnowledge] as unknown as ToolDefinition[]), ...KITCHEN_TOOLS].map((t) => [t.name, t]),
);
