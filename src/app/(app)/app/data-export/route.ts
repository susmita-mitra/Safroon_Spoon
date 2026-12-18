import { getSession } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * GET /app/data-export — a JSON copy of the signed-in user's OWN data (spec: user data rights).
 * Every read goes through the user's RLS client and is filtered to their own id, so kitchen
 * members never export their customers' data here. Token hashes are never included.
 */

const OWN: { table: string; select: string; column: string }[] = [
  { table: "profiles", select: "display_name, full_name, locale, country_code, default_currency, time_zone, city, created_at", column: "id" },
  { table: "user_roles", select: "role, granted_at", column: "user_id" },
  { table: "customer_addresses", select: "*", column: "user_id" },
  { table: "favorites", select: "menu_item_id, business_id, created_at", column: "user_id" },
  { table: "orders", select: "order_number, status, fulfilment, scheduled_for, currency, subtotal_minor, delivery_fee_minor, total_minor, payment_method, payment_status, created_at, order_items(*)", column: "customer_id" },
  { table: "reviews", select: "rating, body, created_at", column: "customer_id" },
  { table: "refund_requests", select: "reason, status, decision_note, escalation_reason, created_at", column: "customer_id" },
  { table: "conversations", select: "id, business_id, created_at, conversation_messages(body, created_at, sender_id)", column: "customer_id" },
  { table: "ai_conversations", select: "title, created_at, ai_messages(role, content, agent, created_at)", column: "user_id" },
  { table: "ai_consents", select: "use_gemini, use_memory, updated_at", column: "user_id" },
  { table: "ai_memory_items", select: "content, created_at", column: "user_id" },
  { table: "notifications", select: "kind, params, read_at, created_at", column: "user_id" },
  { table: "mcp_tokens", select: "name, token_hint, created_at, last_used_at, revoked_at", column: "user_id" },
];

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const session = supabase ? await getSession() : null;
  if (!supabase || !session) return new Response("Sign in required", { status: 401, headers: { "Cache-Control": "no-store" } });
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), user_id: session.userId };
  const unavailable: string[] = [];
  for (const { table, select, column } of OWN) {
    const { data, error } = await supabase.from(table).select(select).eq(column, session.userId).limit(5000);
    if (error) unavailable.push(table);
    else out[table] = data;
  }
  if (unavailable.length) out.unavailable = unavailable;
  return new Response(JSON.stringify(out, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="saffron-spoon-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
