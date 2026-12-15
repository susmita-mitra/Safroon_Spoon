import "server-only";
import { z } from "zod";
import type { CateringOverviewData } from "@/ai/agents/catering";
import type { ComplianceStatusData } from "@/ai/agents/compliance";
import type { MarketingContextData } from "@/ai/agents/marketing";
import type { OperationsData } from "@/ai/agents/operations";
import type { AiEnv, ToolDefinition } from "@/ai/types";
import { OPEN_STATUSES } from "@/features/catering/constants";
import { complianceAlerts, daysUntil, isoDateIn } from "@/features/compliance/constants";
import { formatMoney, money } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCateringProfile, listKitchenInquiries, listPackages } from "@/server/catering/queries";
import { getHygieneCheck, listKitchenRecords, listRequirements } from "@/server/compliance/queries";
import { getKitchenSettings } from "@/server/kitchens/queries";
import { getEditorItem, getMenuReference, listEditorMenu } from "@/server/menu/queries";

/**
 * Tools of the M2 kitchen agents. Same rules as tools.ts: RLS client only, the verified
 * ctx.kitchen only, minimal output (no customer names, no compliance document names,
 * reference numbers or notes), and every number computed here in code.
 */

const empty = z.object({});
type EmptyTool = ToolDefinition<typeof empty>;
const unavailable = (): never => {
  throw new Error("unavailable");
};
const fmtMoney = (minor: number, currency: string, env: AiEnv) => formatMoney(money(minor, currency), env.intl);
/** A calendar date (YYYY-MM-DD) as "Tue 16 Dec" in the answer language, without a time-zone shift. */
const fmtDay = (iso: string, env: AiEnv) =>
  new Intl.DateTimeFormat(env.intl, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const cateringOverview: EmptyTool = {
  name: "catering_overview",
  requires: ["catering.quotes.manage_own"],
  needsKitchen: true,
  input: empty,
  async run(ctx, _input, env) {
    const kitchen = ctx.kitchen!;
    const [profile, packages, inquiries, settings] = await Promise.all([
      getCateringProfile(kitchen.id),
      listPackages(kitchen.id),
      listKitchenInquiries(kitchen.id),
      getKitchenSettings(kitchen.id),
    ]);
    if (profile === undefined || !packages || !inquiries || !settings) return unavailable();
    const today = isoDateIn(settings.timeZone, env.now);
    const bn = env.intl.startsWith("bn");
    const live = packages.filter((p) => p.isPublished);
    const open = inquiries.filter((i) => OPEN_STATUSES.includes(i.status) && daysUntil(i.eventDate, today) >= 0);
    const data: CateringOverviewData = {
      kitchen: kitchen.name,
      acceptsCatering: Boolean(profile?.acceptsCatering),
      guestRange: profile ? `${profile.minGuests}–${profile.maxGuests}` : null,
      leadDays: profile?.leadDays ?? null,
      packages: live.slice(0, 8).map((p) => ({
        name: (bn && p.nameBn) || p.name,
        pricePerPerson: fmtMoney(p.pricePerPersonMinor, p.currency, env),
        guests: p.maxGuests ? `${p.minGuests}–${p.maxGuests}` : `${p.minGuests}+`,
      })),
      openRequests: open.slice(0, 10).map((r) => {
        const days = daysUntil(r.eventDate, today);
        return {
          eventType: env.t(`catering.eventTypes.${r.eventType}`),
          eventDate: fmtDay(r.eventDate, env),
          daysAway: days,
          guestCount: r.guestCount,
          status: env.t(`catering.status.${r.status}`),
          tooSoon: profile ? days < profile.leadDays : false,
          outsideGuestRange: profile ? r.guestCount < profile.minGuests || r.guestCount > profile.maxGuests : false,
          // Exact integer maths: price per person × guests, same currency only.
          estimates: live
            .filter((p) => p.currency === r.currency && r.guestCount >= p.minGuests && (p.maxGuests === null || r.guestCount <= p.maxGuests))
            .slice(0, 3)
            .map((p) => ({ pkg: (bn && p.nameBn) || p.name, total: fmtMoney(p.pricePerPersonMinor * r.guestCount, p.currency, env) })),
        };
      }),
    };
    return {
      data,
      citations: [
        ...open.slice(0, 3).map((r) => ({ label: `${env.t(`catering.eventTypes.${r.eventType}`)} · ${fmtDay(r.eventDate, env)}`, href: `/app/catering/${r.id}` })),
        { label: env.t("ai.citations.catering"), href: "/app/catering" },
      ],
    };
  },
};

const complianceStatus: EmptyTool = {
  name: "compliance_status",
  requires: ["compliance.manage_own"],
  needsKitchen: true,
  input: empty,
  async run(ctx, _input, env) {
    const kitchen = ctx.kitchen!;
    const [requirements, records, settings] = await Promise.all([listRequirements(), listKitchenRecords(kitchen.id), getKitchenSettings(kitchen.id)]);
    if (!requirements || !records || !settings) return unavailable();
    const today = isoDateIn(settings.timeZone, env.now);
    const hygiene = await getHygieneCheck(kitchen.id, today);
    const bn = env.intl.startsWith("bn");
    const active = requirements.filter((r) => r.isActive);
    const title = (id: string) => {
      const r = active.find((x) => x.id === id);
      return r ? (bn && r.titleBn) || r.title : "";
    };
    const byReq = new Map(records.map((r) => [r.requirementId, r]));
    const data: ComplianceStatusData = {
      kitchen: kitchen.name,
      // Status + expiry only. Never document names, reference numbers or notes (spec §19).
      requirements: active.map((r) => ({
        title: (bn && r.titleBn) || r.title,
        status: byReq.get(r.id)?.status ?? "not_started",
        expiresOn: byReq.get(r.id)?.expiresOn ?? null,
        source: r.sourceTitle,
      })),
      alerts: complianceAlerts(active, records, today).map((a) => ({ title: title(a.requirementId), kind: a.kind, days: a.days ?? null })),
      hygieneDoneToday: hygiene === undefined ? null : hygiene !== null,
    };
    return { data, citations: [{ label: env.t("ai.citations.compliance"), href: "/app/compliance" }] };
  },
};

const marketingContext: EmptyTool = {
  name: "marketing_context",
  requires: ["marketing.use"],
  needsKitchen: true,
  input: empty,
  async run(ctx, _input, env) {
    const kitchen = ctx.kitchen!;
    const [settings, menu, ref] = await Promise.all([getKitchenSettings(kitchen.id), listEditorMenu(kitchen.id), getMenuReference()]);
    if (!settings || !menu) return unavailable();
    const bn = env.intl.startsWith("bn");
    const published = menu.items.filter((i) => i.isPublished).slice(0, 8);
    const details = await Promise.all(published.slice(0, 5).map((i) => getEditorItem(i.id)));
    const dietaryLabel = (k: string) => {
      const o = ref?.dietary.find((x) => x.key === k);
      return o ? (bn ? o.nameBn : o.nameEn) : k;
    };
    const data: MarketingContextData = {
      kitchen: settings.name,
      tagline: settings.tagline,
      city: settings.city,
      cuisines: settings.cuisineTags.slice(0, 5),
      dishes: published.map((i, idx) => ({
        name: (bn && i.nameBn) || i.name,
        price: i.minPriceMinor === null ? null : fmtMoney(i.minPriceMinor, settings.currency, env),
        dietary: (details[idx]?.dietary ?? []).map(dietaryLabel),
      })),
    };
    return { data, citations: [{ label: env.t("ai.citations.menu"), href: "/app/menu" }] };
  },
};

const OPEN_ORDER_STATUSES = ["pending_confirmation", "accepted", "preparing", "ready_for_pickup", "out_for_delivery"];

const operationsOverview: EmptyTool = {
  name: "operations_overview",
  requires: ["orders.fulfil_own"],
  needsKitchen: true,
  input: empty,
  async run(ctx, _input, env) {
    const kitchen = ctx.kitchen!;
    const supabase = await createSupabaseServerClient();
    const settings = await getKitchenSettings(kitchen.id);
    if (!supabase || !settings) return unavailable();
    const today = isoDateIn(settings.timeZone, env.now);
    const last = addDays(today, 6);
    const [orders, overrides] = await Promise.all([
      supabase
        .from("orders")
        .select("order_number, status, scheduled_for, order_items(item_name, item_name_bn, quantity)")
        .eq("business_id", kitchen.id)
        .not("status", "in", "(cancelled,rejected)")
        .gte("scheduled_for", new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString())
        .lt("scheduled_for", new Date(Date.parse(`${last}T00:00:00Z`) + 2 * 86_400_000).toISOString())
        .order("scheduled_for")
        .limit(500),
      supabase.from("daily_capacity").select("on_date, max_orders").eq("business_id", kitchen.id).gte("on_date", today).lte("on_date", last),
    ]);
    if (orders.error) return unavailable();
    const bn = env.intl.startsWith("bn");
    type Row = { order_number: string; status: string; scheduled_for: string; order_items: { item_name: string; item_name_bn: string | null; quantity: number }[] };
    const rows = (orders.data ?? []) as Row[];
    const localDay = (iso: string) => isoDateIn(settings.timeZone, new Date(iso));
    const limitOn = new Map((overrides.data ?? []).map((o) => [String(o.on_date), Number(o.max_orders)]));
    const closedOn = (d: string) => settings.closures.some((c) => c.startsOn <= d && d <= c.endsOn);
    const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i));
    const fmtTime = (iso: string) =>
      new Intl.DateTimeFormat(env.intl, { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: settings.timeZone }).format(new Date(iso));
    const prepFor = (d: string) => {
      const totals = new Map<string, number>();
      for (const r of rows) {
        if (localDay(r.scheduled_for) !== d || !OPEN_ORDER_STATUSES.includes(r.status)) continue;
        for (const i of r.order_items ?? []) {
          const name = (bn && i.item_name_bn) || i.item_name;
          totals.set(name, (totals.get(name) ?? 0) + Number(i.quantity));
        }
      }
      return [...totals].map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity);
    };
    const data: OperationsData = {
      kitchen: kitchen.name,
      acceptingOrders: settings.acceptingOrders,
      temporarilyClosed: settings.temporarilyClosed,
      days: dates.map((d) => {
        const count = rows.filter((r) => localDay(r.scheduled_for) === d).length;
        const limit = limitOn.get(d) ?? settings.dailyOrderLimit;
        return { date: fmtDay(d, env), orders: count, limit, overLimit: limit !== null && count > limit, atLimit: limit !== null && count === limit && count > 0, closed: closedOn(d) };
      }),
      awaitingDecision: rows
        .filter((r) => r.status === "pending_confirmation")
        .slice(0, 10)
        .map((r) => ({ orderNumber: r.order_number, scheduledFor: fmtTime(r.scheduled_for) })),
      prep: [
        { day: "today", date: fmtDay(today, env), items: prepFor(today) },
        { day: "tomorrow", date: fmtDay(addDays(today, 1), env), items: prepFor(addDays(today, 1)) },
      ],
    };
    return {
      data,
      citations: [
        ...data.awaitingDecision.slice(0, 3).map((o) => ({ label: o.orderNumber, href: `/app/orders/${o.orderNumber}` })),
        { label: env.t("ai.citations.kitchenOrders"), href: "/app/kitchen/orders" },
      ],
    };
  },
};

export const KITCHEN_TOOLS: ToolDefinition[] = [cateringOverview, complianceStatus, marketingContext, operationsOverview] as unknown as ToolDefinition[];
