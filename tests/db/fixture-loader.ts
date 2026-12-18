import { KITCHENS } from "../../supabase/seed/marketplace.fixture.mjs";
import type { TestDb } from "./harness";

/**
 * Loads the real synthetic marketplace fixture into a PGlite test DB (superuser),
 * mirroring scripts/seed-marketplace.mjs, so DB tests exercise the same data the
 * live project serves. Returns slug → id maps.
 */
export async function loadMarketplaceFixture(t: TestDb) {
  const businessIds: Record<string, string> = {};
  const itemIds: Record<string, string> = {};
  for (const k of KITCHENS) {
    const owner = await t.createUser(`seed+${k.slug}@khaikhai.test`);
    const [b] = await t.admin<{ id: string }>(
      `insert into businesses (kind, owner_id, slug, name, tagline, description, city, country_code, currency, time_zone, status, accepting_orders, is_demo, district_key, area)
       values ('home_chef', $1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', true, true, $10, $11) returning id`,
      [owner, k.slug, k.name, k.tagline, k.description, k.city, k.country, k.currency, k.timeZone, k.district, k.area],
    );
    businessIds[k.slug] = b.id;
    await t.admin(
      `insert into chef_businesses (business_id, cuisine_tags, offers_pickup, offers_delivery, daily_order_limit, default_lead_time_minutes, delivery_fee_minor)
       values ($1, $2, true, $3, $4, $5, $6)`,
      [b.id, k.cuisines, k.delivery, k.dailyOrderLimit, k.leadMinutes, k.deliveryFeeMinor],
    );
    await t.admin(`insert into business_members (business_id, user_id, member_role) values ($1, $2, 'owner')`, [b.id, owner]);
    // Like onboarding and scripts/seed-marketplace.mjs: kitchen owners hold the home_chef role.
    await t.admin(`insert into user_roles (user_id, role) values ($1, 'home_chef') on conflict do nothing`, [owner]);
    for (const [weekday, opens, closes] of k.hours) {
      await t.admin(`insert into chef_availability (business_id, weekday, opens_at, closes_at) values ($1, $2, $3, $4)`, [b.id, weekday, opens, closes]);
    }
    const catIds: Record<string, string> = {};
    for (const [i, name] of k.categories.entries()) {
      const [c] = await t.admin<{ id: string }>(
        `insert into menu_categories (business_id, name, sort_order) values ($1, $2, $3) returning id`,
        [b.id, name, (i + 1) * 10],
      );
      catIds[name] = c.id;
    }
    for (const it of k.items) {
      const [row] = await t.admin<{ id: string }>(
        `insert into menu_items (business_id, category_id, cuisine_key, slug, name, name_bn, description, description_bn,
           portion_size, serves, prep_time_minutes, min_quantity, offers_pickup, offers_delivery, is_published, published_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,$13,true,now()) returning id`,
        [b.id, catIds[it.category], it.cuisine, it.slug, it.name, it.name_bn, it.description, it.description_bn,
          it.portion, it.serves, it.prep, it.minQty ?? 1, k.delivery],
      );
      itemIds[it.slug] = row.id;
      for (const [vi, [name, price, isDefault]] of it.variants.entries()) {
        await t.admin(
          `insert into menu_variants (menu_item_id, name, price_minor, currency, is_default, sort_order) values ($1,$2,$3,$4,$5,$6)`,
          [row.id, name, price, k.currency, Boolean(isDefault), (vi + 1) * 10],
        );
      }
      for (const a of it.allergens) await t.admin(`insert into menu_item_allergens values ($1, $2)`, [row.id, a]);
      for (const tag of it.tags) await t.admin(`insert into menu_item_dietary_tags values ($1, $2)`, [row.id, tag]);
      if (it.preorder) {
        await t.admin(
          `insert into preorder_rules (menu_item_id, lead_time_minutes, cutoff_time, cutoff_days_before, max_per_day) values ($1,$2,$3,$4,$5)`,
          [row.id, it.preorder.lead, it.preorder.cutoff ?? null, it.preorder.daysBefore ?? 0, it.preorder.maxPerDay ?? null],
        );
      }
      if (it.stock !== undefined) {
        await t.admin(`insert into inventory_records (menu_item_id, on_date, quantity) values ($1, null, $2)`, [row.id, it.stock]);
      }
    }
  }
  return { businessIds, itemIds };
}
