#!/usr/bin/env node
/**
 * LIVE verification against the hosted Supabase project (reads .env.local).
 * Exercises the real stack end to end: Auth → JWT → PostgREST → RLS → SQL functions.
 *
 *   node --env-file=.env.local scripts/verify-live-db.mjs
 *
 * Creates two throwaway, pre-confirmed users (admin API; no emails sent), runs
 * the checks as those users with the PUBLISHABLE key (RLS applies), then removes
 * their businesses and accounts. Audit rows they generated are intentionally kept
 * (the audit log is append-only by design) and are tagged by actor id.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !pub || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY");
  process.exit(2);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const anon = createClient(url, pub, { auth: { persistSession: false } });
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

const tag = randomBytes(4).toString("hex");
const password = `Qa-${randomBytes(9).toString("base64url")}1`;
const created = [];

async function makeUser(label) {
  const email = `qa-${label}-${tag}@khaikhai.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `QA ${label}` },
  });
  if (error) throw new Error(`createUser ${label}: ${error.message}`);
  created.push(data.user.id);
  const client = createClient(url, pub, { auth: { persistSession: false } });
  const { error: signErr } = await client.auth.signInWithPassword({ email, password });
  if (signErr) throw new Error(`signIn ${label}: ${signErr.message}`);
  return { id: data.user.id, client };
}

try {
  // Schema present?
  const { error: schemaErr } = await anon.from("platform_settings").select("key").limit(1);
  check("schema applied (platform_settings reachable)", !schemaErr, schemaErr?.message);
  if (schemaErr) throw new Error("Schema not applied — run supabase/combined/apply.sql first.");

  const a = await makeUser("chef");
  const b = await makeUser("other");

  const { data: prof } = await a.client.from("profiles").select("id, display_name").single();
  check("signup trigger created profile", prof?.id === a.id && prof?.display_name === "QA chef");

  const { data: roles } = await a.client.rpc("current_user_roles");
  check("baseline role is customer", JSON.stringify(roles) === JSON.stringify(["customer"]), JSON.stringify(roles));

  const { data: allProfiles } = await a.client.from("profiles").select("id");
  check("RLS: user sees only own profile", allProfiles?.length === 1 && allProfiles[0].id === a.id, `saw ${allProfiles?.length}`);

  const { error: escErr } = await a.client.from("user_roles").insert({ user_id: a.id, role: "super_admin" });
  check("RLS: cannot self-insert super_admin role", Boolean(escErr), escErr?.code);

  const { data: adminTry } = await a.client.rpc("complete_onboarding", {
    p_role: "platform_admin", p_display_name: "QA", p_business_name: null, p_city: null, p_country_code: "BD",
  });
  check("onboarding refuses admin role", adminTry?.ok === false && adminTry?.error === "role_not_allowed", JSON.stringify(adminTry));

  const { data: onb, error: onbErr } = await a.client.rpc("complete_onboarding", {
    p_role: "home_chef", p_display_name: "QA Chef", p_business_name: "QA Test Kitchen", p_city: "Dhaka", p_country_code: "BD",
  });
  check("onboarding creates home_chef business", onb?.ok === true && Boolean(onb?.business_id), onbErr?.message ?? JSON.stringify(onb));
  const bizId = onb?.business_id;

  const { data: own } = await a.client.from("businesses").select("id, status, currency").eq("id", bizId).maybeSingle();
  check("owner sees draft business (BDT default)", own?.status === "draft" && own?.currency === "BDT");

  const { data: otherView } = await b.client.from("businesses").select("id").eq("id", bizId);
  check("tenant isolation: other user cannot see draft business", otherView?.length === 0);

  const { data: anonView } = await anon.from("businesses").select("id").eq("id", bizId);
  check("public cannot see draft business", anonView?.length === 0);

  const { data: hijack } = await b.client.from("businesses").update({ name: "pwned" }).eq("id", bizId).select("id");
  check("tenant isolation: other user cannot update business", (hijack ?? []).length === 0);

  const { error: statusErr } = await a.client.from("businesses").update({ status: "active" }).eq("id", bizId);
  check("owner cannot self-approve status", Boolean(statusErr), statusErr?.code);

  const { data: auditSelf } = await a.client.from("audit_logs").select("id");
  check("audit log hidden from non-admins", (auditSelf ?? []).length === 0);

  const { error: logOk } = await a.client.rpc("log_auth_event", { p_action: "auth.sign_in" });
  const { error: logBad } = await a.client.rpc("log_auth_event", { p_action: "role.assign" });
  check("log_auth_event allowlist enforced", !logOk && Boolean(logBad), `${logOk?.message ?? "ok"} / ${logBad?.code}`);

  const { data: chain, error: chainErr } = await admin.rpc("verify_audit_chain");
  check("audit hash chain verifies (service role)", !chainErr && chain === null, chainErr?.message ?? `first bad id: ${chain}`);

  const { count } = await admin.from("audit_logs").select("id", { count: "exact", head: true }).eq("actor_id", a.id);
  check("audit rows recorded for onboarding & sign-in", (count ?? 0) >= 3, `count=${count}`);

  const { error: tamperErr } = await admin.from("audit_logs").delete().eq("actor_id", a.id);
  check("audit log is append-only even for service role", Boolean(tamperErr), tamperErr?.message);

  const { data: pubSettings } = await anon.from("platform_settings").select("key");
  const keys = (pubSettings ?? []).map((r) => r.key);
  check("public settings visible, private hidden", keys.includes("regions.catalog") && !keys.includes("commerce.commission_bps"));

  // ---- Phase 2 · catalogue & availability (migrations 0006–0007)
  const { data: cuisines, error: cuisineErr } = await anon.from("cuisines").select("key");
  check("catalogue reference data is public", !cuisineErr && (cuisines ?? []).length >= 9, cuisineErr?.message);
  const { error: stockErr } = await anon.from("inventory_records").select("id").limit(1);
  check("stock levels are private (anon denied)", Boolean(stockErr), stockErr?.code);
  const { error: writeErr } = await a.client.from("menu_items").insert({ business_id: bizId, slug: "qa-x", name: "QA dish" });
  check("menus are read-only via the API in Phase 2", Boolean(writeErr), writeErr?.code);
  const { data: draftItems } = await anon.from("menu_items").select("id").eq("business_id", bizId);
  check("draft business has no public menu", (draftItems ?? []).length === 0);
  const { data: published } = await anon.from("menu_items").select("id, slug").limit(50);
  if ((published ?? []).length) {
    const { data: avail, error: availErr } = await anon.rpc("item_availability", { p_item_id: published[0].id });
    check("public availability works and hides stock counts", !availErr && avail && !("quantity" in avail), availErr?.message ?? JSON.stringify(avail));
  } else {
    console.log("SKIP  public availability (no published items yet — run npm run db:seed)");
  }

  // ---- Phase 2 · M2 discover (migration 0009): column privacy + public search
  for (const [table, col] of [["businesses", "owner_id"], ["chef_businesses", "daily_order_limit"], ["preorder_rules", "max_per_day"]]) {
    const { error: colErr } = await anon.from(table).select(col).limit(1);
    check(`private column hidden from anon: ${table}.${col}`, Boolean(colErr), colErr?.code);
  }
  const { error: capErr } = await b.client.from("chef_businesses").select("daily_order_limit").limit(1);
  check("capacity hidden from signed-in non-members", Boolean(capErr), capErr?.code);
  // Security review finding A: owner ids hidden from signed-in users too (members included).
  const { error: ownerErrB } = await b.client.from("businesses").select("owner_id").limit(1);
  const { error: ownerErrA } = await a.client.from("businesses").select("owner_id").eq("id", bizId);
  check("owner_id hidden from signed-in users (non-member and member)", Boolean(ownerErrB) && Boolean(ownerErrA), `${ownerErrB?.code}/${ownerErrA?.code}`);
  // Finding C: closure reasons private; dates public.
  const { error: reasonErr } = await anon.from("business_closures").select("reason").limit(1);
  const { error: reasonErrAuth } = await b.client.from("business_closures").select("reason").limit(1);
  const { error: datesErr } = await anon.from("business_closures").select("starts_on, ends_on").limit(1);
  check("closure reasons private, dates public", Boolean(reasonErr) && Boolean(reasonErrAuth) && !datesErr, `${reasonErr?.code}/${reasonErrAuth?.code}/${datesErr?.message ?? "dates ok"}`);
  const { data: pubCols, error: pubErr } = await anon.from("businesses").select("slug, name, city, time_zone, is_demo").limit(1);
  check("public business columns still readable", !pubErr && Array.isArray(pubCols), pubErr?.message);
  const { data: hits, error: searchErr } = await anon.rpc("search_dishes", { p_query: "biryani" });
  check("search_dishes works for anon (RLS-scoped)", !searchErr && Array.isArray(hits), searchErr?.message);
  const { data: draftHits } = await anon.rpc("search_dishes", { p_kitchen: (await a.client.from("businesses").select("slug").eq("id", bizId).single()).data?.slug });
  check("search never returns draft kitchens", (draftHits ?? []).length === 0);
  const { data: facets, error: facetErr } = await anon.rpc("discover_facets");
  check("discover_facets works for anon", !facetErr && typeof facets?.dish_count === "number", facetErr?.message);
  const { data: kitchens, error: kErr } = await anon.rpc("list_kitchens", {});
  check("list_kitchens exposes no private fields", !kErr && (kitchens ?? []).every((k) => !("owner_id" in k) && !("daily_order_limit" in k)), kErr?.message);
} catch (e) {
  check("run completed", false, e.message);
} finally {
  // Cleanup: businesses (owner FK is RESTRICT) then auth users (cascades profiles/roles).
  for (const id of created) {
    await admin.from("businesses").delete().eq("owner_id", id);
    await admin.auth.admin.deleteUser(id);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} live checks passed`);
  process.exit(failed ? 1 : 0);
}
