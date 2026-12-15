#!/usr/bin/env node
/**
 * Create (or reset) the two SYNTHETIC demo accounts used by /demo. Owner-run, audited,
 * service-role path (CLAUDE.md rule 2). Requires the sample marketplace (`npm run db:seed`).
 *
 *   npm run db:demo              # create/update demo customer + demo chef (password = DEMO_PASSWORD)
 *   npm run db:demo -- --reset   # delete the demo accounts' own activity (orders, carts, chats …)
 *
 * The demo chef becomes a member (owner role) of the sample kitchen "ruma-kitchen".
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const password = process.env.DEMO_PASSWORD ?? "";
if (!url || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY");
  process.exit(2);
}
const reset = process.argv.includes("--reset");
if (!reset && password.length < 12) {
  console.error("Set DEMO_PASSWORD (at least 12 characters) in .env.local first.");
  process.exit(2);
}
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const ACCOUNTS = {
  customer: { email: "demo.customer@khaikhai.test", name: "Demo customer", role: "customer" },
  chef: { email: "demo.chef@khaikhai.test", name: "Demo chef", role: "home_chef" },
};
const must = (res, what) => {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
};

async function findUser(email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensure(a) {
  let user = await findUser(a.email);
  if (user) {
    must(await db.auth.admin.updateUserById(user.id, { password }), `password ${a.email}`);
  } else {
    user = must(await db.auth.admin.createUser({ email: a.email, password, email_confirm: true, user_metadata: { full_name: a.name, seed: "demo-v1" } }), `create ${a.email}`).user;
  }
  must(await db.from("profiles").update({ display_name: a.name, onboarding_completed_at: new Date().toISOString(), is_demo: true }).eq("id", user.id), "profile");
  must(await db.from("user_roles").upsert({ user_id: user.id, role: a.role }, { onConflict: "user_id,role" }), "role");
  return user.id;
}

async function resetActivity(userId) {
  // Child rows cascade from these. Each step reports instead of stopping the whole reset.
  const steps = [
    ["orders", "customer_id"], ["carts", "user_id"], ["conversations", "customer_id"], ["ai_conversations", "user_id"],
    ["ai_memory_items", "user_id"], ["notifications", "user_id"], ["mcp_tokens", "user_id"], ["favorites", "user_id"],
    ["marketing_drafts", "created_by"],
  ];
  for (const [table, column] of steps) {
    const { error } = await db.from(table).delete().eq(column, userId);
    console.log(`  ${table}: ${error ? `skipped (${error.message})` : "cleared"}`);
  }
}

try {
  if (reset) {
    for (const a of Object.values(ACCOUNTS)) {
      const user = await findUser(a.email);
      if (!user) { console.log(`${a.email}: not found`); continue; }
      console.log(`${a.email}:`);
      await resetActivity(user.id);
    }
  } else {
    const kitchen = must(await db.from("businesses").select("id").eq("slug", "ruma-kitchen").maybeSingle(), "kitchen");
    if (!kitchen) throw new Error("Sample kitchen ruma-kitchen not found — run `npm run db:seed` first.");
    await ensure(ACCOUNTS.customer);
    const chef = await ensure(ACCOUNTS.chef);
    must(await db.from("business_members").upsert({ business_id: kitchen.id, user_id: chef, member_role: "owner" }, { onConflict: "business_id,user_id" }), "membership");
  }
  await db.rpc("log_system_event", { p_action: reset ? "seed.demo_reset" : "seed.demo_accounts", p_outcome: "success", p_metadata: { synthetic: true } });
  console.log(reset ? "Demo activity reset." : "Demo accounts ready (demo customer + demo chef).");
} catch (e) {
  console.error(`Demo seed failed: ${e.message}`);
  process.exit(1);
}
