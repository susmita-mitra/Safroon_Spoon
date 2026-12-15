import type { AgentDefinition, ExecutedTool } from "../types";

/**
 * Customer Support agent (spec §14 #4): the caller's OWN orders (RLS-scoped), help
 * articles, and escalation to a human — the kitchen, via the order's message thread.
 * Read-only: it never cancels, refunds or changes anything.
 */

export const ORDER_NUMBER = /\bKK-\d{6}-[A-Z0-9]{6}\b/i;
const ORDER_WORDS = /order|deliver|refund|track|pickup|payment|cancel|অর্ডার|ডেলিভারি|রিফান্ড|পেমেন্ট|পিকআপ|বাতিল|কোথায়/i;

export interface OrderLookupData {
  found: boolean;
  orderNumber: string;
  status?: string;
  statusLabel?: string;
  kitchen?: string;
  fulfilment?: "pickup" | "delivery";
  scheduledFor?: string;
  total?: string;
  paymentStatus?: string;
  deliveryStatus?: string | null;
  deliveryStatusLabel?: string | null;
  refundStatus?: string | null;
  items?: string[];
  /** The caller is the customer (true) or a member of the kitchen (false). */
  asCustomer?: boolean;
  /** The kitchen's own public notes matching the question (business_knowledge). */
  kitchenNotes?: { title: string; body: string }[];
}
export interface RecentOrdersData {
  orders: { orderNumber: string; statusLabel: string; kitchen: string; scheduledFor: string; total: string }[];
}
export interface HelpData {
  articles: { id: string; title: string; answer: string }[];
}

const okData = <T,>(results: ExecutedTool[], tool: string) => {
  const r = results.find((x) => x.tool === tool && x.ok);
  return r ? (r.result!.data as T) : null;
};

export const supportAgent: AgentDefinition = {
  id: "support",
  requires: [],
  needsKitchen: false,
  tools: ["order_lookup", "recent_orders", "help_search"],
  plan(_ctx, message) {
    const number = message.match(ORDER_NUMBER)?.[0];
    const calls = [];
    if (number) calls.push({ tool: "order_lookup", input: { orderNumber: number.toUpperCase(), question: message.slice(0, 300) } });
    else if (ORDER_WORDS.test(message)) calls.push({ tool: "recent_orders", input: {} });
    calls.push({ tool: "help_search", input: { query: message.slice(0, 300) } });
    return calls;
  },
  instructions: [
    "You are the Customer Support agent.",
    "Answer about the user's own orders using order data, and about how the app works using help articles.",
    "If something needs a person (a problem with food, a late delivery, a refund decision), say that the kitchen decides and suggest messaging the kitchen from the order page.",
    "Refunds can only be requested by the customer on the order page within the window the help article states; never promise an outcome.",
  ].join("\n"),
  deterministic(_ctx, _message, results, { t }) {
    const parts: string[] = [];
    const order = okData<OrderLookupData>(results, "order_lookup");
    if (order) {
      if (!order.found) parts.push(t("ai.answers.support.orderNotFound", { order: order.orderNumber }));
      else {
        parts.push(t("ai.answers.support.orderStatus", { order: order.orderNumber, status: order.statusLabel ?? "", kitchen: order.kitchen ?? "", when: order.scheduledFor ?? "" }));
        if (order.deliveryStatusLabel) parts.push(t("ai.answers.support.deliveryStatus", { status: order.deliveryStatusLabel }));
        if (order.refundStatus) parts.push(t(`ai.answers.support.refund.${order.refundStatus}`));
        const note = order.kitchenNotes?.[0];
        if (note) parts.push(t("ai.answers.support.kitchenNote", { kitchen: order.kitchen ?? "", title: note.title, body: note.body }));
      }
    }
    const recent = okData<RecentOrdersData>(results, "recent_orders");
    if (recent) {
      if (!recent.orders.length) parts.push(t("ai.answers.support.noOrders"));
      else {
        parts.push(t("ai.answers.support.recentIntro"));
        parts.push(recent.orders.slice(0, 3).map((o) => `• ${o.orderNumber} — ${o.statusLabel} — ${o.kitchen} — ${o.scheduledFor}`).join("\n"));
      }
    }
    const help = okData<HelpData>(results, "help_search");
    if (help?.articles?.[0]?.answer) parts.push(help.articles[0].answer);
    if (!parts.length) parts.push(t("ai.answers.support.fallback"));
    parts.push(t("ai.answers.support.escalate"));
    return parts.join("\n\n");
  },
};
