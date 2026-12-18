#!/usr/bin/env node
/**
 * Seed (or remove) the SYNTHETIC marketplace fixture on the configured Supabase
 * project. Audited server path using the service-role key (CLAUDE.md rule 2).
 *
 *   node --env-file=.env.local scripts/seed-marketplace.mjs           # create/update (idempotent)
 *   node --env-file=.env.local scripts/seed-marketplace.mjs --remove  # delete seeded kitchens + owners
 *
 * Everything created is flagged is_demo = true and labelled "Sample" in the UI.
 * Owner accounts are confirmed, password-less-in-practice (random password, not
 * stored) and exist only to satisfy ownership foreign keys.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { FEATURED_DISHES, KITCHENS, SEED_TAG } from "../supabase/seed/marketplace.fixture.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY");
  process.exit(2);
}
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const remove = process.argv.includes("--remove");

const must = (res, what) => {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
};
const ownerEmail = (slug) => `seed+${slug}@khaikhai.test`;

async function findUserByEmail(email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureOwner(k) {
  const email = ownerEmail(k.slug);
  let user = await findUserByEmail(email);
  if (!user) {
    const res = await db.auth.admin.createUser({
      email,
      password: `${randomBytes(18).toString("base64url")}9a`,
      email_confirm: true,
      user_metadata: { full_name: `${k.name} (sample)`, seed: SEED_TAG },
    });
    user = must(res, `create owner ${email}`).user;
  }
  must(await db.from("profiles").update({ display_name: k.name, city: k.city, country_code: k.country,
    default_currency: k.currency, time_zone: k.timeZone, onboarding_completed_at: new Date().toISOString(), is_demo: true }).eq("id", user.id), "profile");
  must(await db.from("user_roles").upsert({ user_id: user.id, role: "home_chef" }, { onConflict: "user_id,role" }), "role");
  return user.id;
}

async function seedKitchen(k) {
  const ownerId = await ensureOwner(k);
  // businesses.slug is unique via an expression index (lower(slug)), which ON CONFLICT
  // can't target — so look up, then update or insert.
  const row = { kind: "home_chef", owner_id: ownerId, slug: k.slug, name: k.name, tagline: k.tagline, description: k.description,
    city: k.city, district_key: k.district, area: k.area, country_code: k.country, currency: k.currency, time_zone: k.timeZone,
    status: "active", accepting_orders: true, temporarily_closed: false, is_demo: true };
  const existing = must(await db.from("businesses").select("id").eq("slug", k.slug).maybeSingle(), `lookup ${k.slug}`);
  const biz = existing
    ? must(await db.from("businesses").update(row).eq("id", existing.id).select("id").single(), `update ${k.slug}`)
    : must(await db.from("businesses").insert(row).select("id").single(), `insert ${k.slug}`);
  const businessId = biz.id;
  must(await db.from("chef_businesses").upsert({ business_id: businessId, cuisine_tags: k.cuisines, offers_pickup: true,
    offers_delivery: k.delivery, delivery_fee_minor: k.deliveryFeeMinor, daily_order_limit: k.dailyOrderLimit, default_lead_time_minutes: k.leadMinutes }, { onConflict: "business_id" }), "chef details");
  must(await db.from("business_members").upsert({ business_id: businessId, user_id: ownerId, member_role: "owner" }, { onConflict: "business_id,user_id" }), "membership");

  // Hours are fully owned by the fixture: replace.
  must(await db.from("chef_availability").delete().eq("business_id", businessId), "clear hours");
  must(await db.from("chef_availability").insert(k.hours.map(([weekday, opens_at, closes_at]) => ({ business_id: businessId, weekday, opens_at, closes_at }))), "hours");

  const cats = must(await db.from("menu_categories").upsert(
    k.categories.map((name, i) => ({ business_id: businessId, name, sort_order: (i + 1) * 10 })),
    { onConflict: "business_id,name" },
  ).select("id, name"), "categories");
  const catId = Object.fromEntries(cats.map((c) => [c.name, c.id]));

  // Prune: the fixture is the source of truth for SEEDED (is_demo) kitchens.
  // Dishes / categories removed from the fixture are deleted here, so a re-seed
  // converges exactly (e.g. dishes withdrawn by project policy disappear).
  const keepSlugs = k.items.map((it) => it.slug);
  const stale = must(await db.from("menu_items").select("id, slug").eq("business_id", businessId), "list items")
    .filter((r) => !keepSlugs.includes(r.slug));
  if (stale.length) {
    must(await db.from("menu_items").delete().in("id", stale.map((r) => r.id)), "prune items");
    process.stdout.write(` pruned ${stale.map((r) => r.slug).join(", ")} …`);
  }
  must(await db.from("menu_categories").delete().eq("business_id", businessId).not("name", "in", `(${k.categories.map((c) => `"${c}"`).join(",")})`), "prune categories");

  for (const [i, it] of k.items.entries()) {
    const item = must(await db.from("menu_items").upsert({
      business_id: businessId, category_id: catId[it.category], cuisine_key: it.cuisine, slug: it.slug,
      name: it.name, name_bn: it.name_bn, description: it.description, description_bn: it.description_bn,
      portion_size: it.portion, serves: it.serves, prep_time_minutes: it.prep, min_quantity: it.minQty ?? 1,
      offers_pickup: true, offers_delivery: k.delivery, is_published: true, published_at: new Date().toISOString(),
    }, { onConflict: "slug" }).select("id").single(), `item ${it.slug}`);

    must(await db.from("menu_variants").upsert(
      it.variants.map(([name, price, isDefault], vi) => ({ menu_item_id: item.id, name, price_minor: price, currency: k.currency,
        is_default: Boolean(isDefault), sort_order: (vi + 1) * 10 })),
      { onConflict: "menu_item_id,name" },
    ), `variants ${it.slug}`);
    const keepVariants = it.variants.map(([name]) => name);
    const staleVariants = must(await db.from("menu_variants").select("id, name").eq("menu_item_id", item.id), "list variants")
      .filter((v) => !keepVariants.includes(v.name));
    if (staleVariants.length) must(await db.from("menu_variants").delete().in("id", staleVariants.map((v) => v.id)), "prune variants");

    must(await db.from("menu_item_allergens").delete().eq("menu_item_id", item.id), "clear allergens");
    if (it.allergens.length) must(await db.from("menu_item_allergens").insert(it.allergens.map((a) => ({ menu_item_id: item.id, allergen_key: a }))), "allergens");
    must(await db.from("menu_item_dietary_tags").delete().eq("menu_item_id", item.id), "clear tags");
    if (it.tags.length) must(await db.from("menu_item_dietary_tags").insert(it.tags.map((tag) => ({ menu_item_id: item.id, tag_key: tag }))), "tags");

    must(await db.from("preorder_rules").delete().eq("menu_item_id", item.id), "clear rule");
    if (it.preorder) {
      must(await db.from("preorder_rules").insert({ menu_item_id: item.id, lead_time_minutes: it.preorder.lead,
        cutoff_time: it.preorder.cutoff ?? null, cutoff_days_before: it.preorder.daysBefore ?? 0,
        max_per_day: it.preorder.maxPerDay ?? null }), "preorder rule");
    }
    if (it.stock !== undefined) {
      must(await db.from("inventory_records").upsert({ menu_item_id: item.id, on_date: null, quantity: it.stock },
        { onConflict: "menu_item_id,on_date" }), "stock");
    }
    process.stdout.write(i === k.items.length - 1 ? ` ${k.items.length} dishes\n` : "");
  }
  return businessId;
}

async function removeAll() {
  for (const k of KITCHENS) {
    const user = await findUserByEmail(ownerEmail(k.slug));
    const del = await db.from("businesses").delete().eq("slug", k.slug).eq("is_demo", true);
    if (del.error) console.error(`  ! ${k.slug}: ${del.error.message} (orders may reference it)`);
    if (user) await db.auth.admin.deleteUser(user.id);
    console.log(`removed ${k.slug}`);
  }
}

try {
  if (remove) {
    await removeAll();
    await db.from("platform_settings").update({ value: [] }).eq("key", "discover.featured_dishes");
  } else {
    for (const k of KITCHENS) {
      process.stdout.write(`seeding ${k.slug} (${k.currency}, ${k.timeZone}) …`);
      await seedKitchen(k);
    }
    // Featured row (setting created by migration 0009; audited by its trigger).
    const feat = await db.from("platform_settings").update({ value: FEATURED_DISHES }).eq("key", "discover.featured_dishes").select("key");
    if (feat.error) throw new Error(`featured: ${feat.error.message}`);
    console.log(
      feat.data.length
        ? `featured dishes set: ${FEATURED_DISHES.join(", ")}`
        : "featured setting not found (apply migration 0009 first) — skipped",
    );
  }
  await db.rpc("log_system_event", {
    p_action: remove ? "seed.marketplace_removed" : "seed.marketplace_applied",
    p_outcome: "success",
    p_metadata: { tag: SEED_TAG, kitchens: KITCHENS.length, synthetic: true },
  });
  console.log(remove ? "Synthetic marketplace removed." : `Synthetic marketplace ready: ${KITCHENS.length} kitchens.`);
} catch (e) {
  console.error(`Seed failed: ${e.message}`);
  process.exit(1);
}
