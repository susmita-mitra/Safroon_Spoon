import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";

let t: TestDb;
let alice: string; // home chef
let bob: string; // a different home chef
let carol: string; // customer only
let admin: string; // platform admin
let root: string; // super admin
let aliceBiz: string;

const U = (id: string) => ({ kind: "user" as const, id });
const anon = { kind: "anon" as const };
const service = { kind: "service" as const };

beforeAll(async () => {
  t = await createTestDb();
  alice = await t.createUser("alice@example.test", { full_name: "Alice Rahman" });
  bob = await t.createUser("bob@example.test", { full_name: "Bob Okafor" });
  carol = await t.createUser("carol@example.test", { full_name: "Carol Lee", locale: "bn" });
  admin = await t.createUser("admin@example.test");
  root = await t.createUser("root@example.test");
  // Bootstrap privileged roles the only way a real deployment can: superuser SQL.
  await t.admin(`insert into public.user_roles (user_id, role) values ($1, 'platform_admin'), ($2, 'super_admin')`, [admin, root]);
}, 60_000);

describe("signup trigger", () => {
  it("creates a profile and baseline customer role", async () => {
    const [p] = await t.as<{ display_name: string; locale: string }>(U(carol), `select display_name, locale from profiles where id = $1`, [carol]);
    expect(p).toEqual({ display_name: "Carol Lee", locale: "bn" });
    const [r] = await t.as<{ roles: string }>(U(carol), `select current_user_roles()::text as roles`);
    expect(r.roles).toBe("{customer}");
  });
});

describe("profiles RLS", () => {
  it("users see only their own profile; anon has no access at all", async () => {
    expect(await t.as(U(alice), `select id from profiles`)).toEqual([{ id: alice }]);
    // Stronger than RLS filtering: anon holds no SELECT grant on profiles.
    await expectDenied(t.as(anon, `select id from profiles`));
  });

  it("admins with admin.users.manage can read all profiles", async () => {
    const rows = await t.as(U(admin), `select id from profiles`);
    expect(rows.length).toBe(5);
  });

  it("allows editing presentational fields only", async () => {
    await t.as(U(alice), `update profiles set display_name = 'Alice R.' where id = $1`, [alice]);
    const [p] = await t.as<{ display_name: string }>(U(alice), `select display_name from profiles where id = $1`, [alice]);
    expect(p.display_name).toBe("Alice R.");
    await expectDenied(t.as(U(alice), `update profiles set is_demo = true where id = $1`, [alice]));
    await expectDenied(t.as(U(alice), `update profiles set onboarding_completed_at = now() where id = $1`, [alice]));
  });

  it("cannot modify another user's profile (silently filtered by RLS)", async () => {
    const res = await t.as(U(bob), `update profiles set display_name = 'hacked' where id = $1 returning id`, [alice]);
    expect(res).toEqual([]);
  });
});

describe("role escalation is impossible for end users", () => {
  it("cannot insert roles directly", async () => {
    await expectDenied(t.as(U(carol), `insert into user_roles (user_id, role) values ($1, 'super_admin')`, [carol]));
  });

  it("cannot self-assign admin roles through onboarding (denial is audited)", async () => {
    for (const role of ["platform_admin", "super_admin"]) {
      const [res] = await t.as<{ r: { ok: boolean; error: string } }>(
        U(carol),
        `select complete_onboarding($1::app_role, 'Carol', null, null, 'BD') as r`,
        [role],
      );
      expect(res.r).toEqual({ ok: false, error: "role_not_allowed" });
    }
    const [r] = await t.as<{ roles: string }>(U(carol), `select current_user_roles()::text as roles`);
    expect(r.roles).toBe("{customer}");
    const [a] = await t.admin<{ c: number }>(
      `select count(*)::int as c from audit_logs where action = 'onboarding.role_rejected' and actor_id = $1 and outcome = 'denied'`,
      [carol],
    );
    expect(a.c).toBe(2);
  });

  it("cannot call assign_role without admin.roles.manage (and the attempt is audited)", async () => {
    const [res] = await t.as<{ r: { ok: boolean } }>(U(admin), `select assign_role($1, 'super_admin') as r`, [admin]);
    expect(res.r).toEqual({ ok: false, error: "forbidden" });
    const [r] = await t.as<{ roles: string }>(U(admin), `select current_user_roles()::text as roles`);
    expect(r.roles).toBe("{customer,platform_admin}");
    const rows = await t.admin<{ c: number }>(`select count(*)::int as c from audit_logs where action = 'role.assign' and outcome = 'denied'`);
    expect(rows[0].c).toBe(1);
  });

  it("super admin can assign/revoke roles but not demote themselves", async () => {
    await t.as(U(root), `select assign_role($1, 'caterer')`, [carol]);
    let [r] = await t.as<{ roles: string }>(U(carol), `select current_user_roles()::text as roles`);
    expect(r.roles).toBe("{customer,caterer}");
    await t.as(U(root), `select revoke_role($1, 'caterer')`, [carol]);
    [r] = await t.as<{ roles: string }>(U(carol), `select current_user_roles()::text as roles`);
    expect(r.roles).toBe("{customer}");
    await expectDenied(t.as(U(root), `select revoke_role($1, 'super_admin')`, [root]), /cannot revoke their own/);
  });
});

describe("onboarding & tenant isolation", () => {
  it("creates a draft business with owner membership and chef details", async () => {
    const [res] = await t.as<{ r: { role: string; business_id: string } }>(
      U(alice),
      `select complete_onboarding('home_chef', 'Alice', 'Alice''s Kitchen', 'Dhaka', 'BD') as r`,
    );
    aliceBiz = res.r.business_id;
    expect(res.r.role).toBe("home_chef");
    const [b] = await t.as<{ slug: string; status: string; currency: string; time_zone: string }>(
      U(alice),
      `select slug, status, currency, time_zone from businesses where id = $1`,
      [aliceBiz],
    );
    expect(b.status).toBe("draft");
    expect(b.currency).toBe("BDT");
    expect(b.time_zone).toBe("Asia/Dhaka");
    expect(b.slug).toMatch(/^alice-s-kitchen-[0-9a-f]{6}$/);
    expect(await t.as(U(alice), `select business_id from chef_businesses`)).toEqual([{ business_id: aliceBiz }]);
    const [r] = await t.as<{ roles: string }>(U(alice), `select current_user_roles()::text as roles`);
    expect(r.roles).toBe("{customer,home_chef}");
  });

  it("is idempotent: re-submitting does not create a second business", async () => {
    await t.as(U(alice), `select complete_onboarding('home_chef', 'Alice', 'Other name', 'Dhaka', 'BD')`);
    const rows = await t.admin(`select id from businesses where owner_id = $1`, [alice]);
    expect(rows.length).toBe(1);
  });

  it("uses configured region defaults and rejects unsupported countries", async () => {
    // Taka only (0030): countries outside Bangladesh are no longer enabled.
    await expectDenied(t.as(U(bob), `select complete_onboarding('home_chef', 'Bob', 'Bob Pot', 'London', 'GB')`), /not enabled/);
    const [res] = await t.as<{ r: { business_id: string } }>(U(bob), `select complete_onboarding('home_chef', 'Bob', 'Bob Pot', 'Sylhet', 'BD') as r`);
    const [b] = await t.as<{ currency: string; time_zone: string }>(U(bob), `select currency, time_zone from businesses where id = $1`, [res.r.business_id]);
    expect(b).toEqual({ currency: "BDT", time_zone: "Asia/Dhaka" });
    await expectDenied(t.as(U(carol), `select complete_onboarding('caterer', 'Carol', 'Feast', 'X', 'ZZ')`), /not enabled/);
  });

  it("draft businesses are invisible to the public and to other tenants", async () => {
    expect(await t.as(anon, `select id from businesses where id = $1`, [aliceBiz])).toEqual([]);
    expect(await t.as(U(bob), `select id from businesses where id = $1`, [aliceBiz])).toEqual([]);
    expect(await t.as(U(bob), `select * from business_members where business_id = $1`, [aliceBiz])).toEqual([]);
  });

  it("another chef cannot update a business they don't own", async () => {
    const res = await t.as(U(bob), `update businesses set name = 'pwned' where id = $1 returning id`, [aliceBiz]);
    expect(res).toEqual([]);
    const res2 = await t.as(U(bob), `update chef_businesses set daily_order_limit = 1 where business_id = $1 returning business_id`, [aliceBiz]);
    expect(res2).toEqual([]);
  });

  it("owners cannot change moderation fields (status, owner, is_demo)", async () => {
    await expectDenied(t.as(U(alice), `update businesses set status = 'active' where id = $1`, [aliceBiz]));
    await expectDenied(t.as(U(alice), `update businesses set owner_id = $2 where id = $1`, [aliceBiz, bob]));
    await expectDenied(t.as(U(alice), `insert into businesses (kind, owner_id, slug, name) values ('home_chef', $1, 'x-1', 'X')`, [alice]));
  });

  it("active businesses become publicly readable", async () => {
    await t.admin(`update businesses set status = 'active' where id = $1`, [aliceBiz]);
    expect(await t.as(anon, `select id from businesses where id = $1`, [aliceBiz])).toEqual([{ id: aliceBiz }]);
    expect(await t.as(anon, `select business_id from chef_businesses where business_id = $1`, [aliceBiz])).toEqual([{ business_id: aliceBiz }]);
  });
});

describe("audit log", () => {
  it("records onboarding and business creation", async () => {
    const rows = await t.admin<{ action: string }>(`select action from audit_logs where actor_id = $1 order by id`, [alice]);
    expect(rows.map((r) => r.action)).toEqual(expect.arrayContaining(["business.created", "onboarding.completed"]));
  });

  it("is hidden from non-admins and readable by admins", async () => {
    expect(await t.as(U(alice), `select id from audit_logs`)).toEqual([]);
    expect((await t.as(U(admin), `select id from audit_logs`)).length).toBeGreaterThan(0);
  });

  it("cannot be written, updated or deleted directly — even by service_role", async () => {
    await expectDenied(t.as(U(alice), `insert into audit_logs (actor_type, action, outcome, row_hash) values ('user','auth.sign_in','success','x')`));
    await expectDenied(t.as(service, `update audit_logs set outcome = 'failure'`));
    await expectDenied(t.as(service, `delete from audit_logs`));
  });

  it("only allowlisted self-reported auth events are accepted, attributed to the caller", async () => {
    await t.as(U(carol), `select log_auth_event('auth.sign_in')`);
    const [row] = await t.admin<{ actor_id: string }>(`select actor_id from audit_logs where action = 'auth.sign_in' order by id desc limit 1`);
    expect(row.actor_id).toBe(carol);
    await expectDenied(t.as(U(carol), `select log_auth_event('role.assign')`));
    await expectDenied(t.as(anon, `select log_auth_event('auth.sign_in')`));
    await expectDenied(t.as(U(carol), `select log_system_event('settings.update', 'success')`));
  });

  it("hash chain verifies, and detects tampering", async () => {
    const [ok] = await t.as<{ v: string | null }>(U(admin), `select verify_audit_chain() as v`);
    expect(ok.v).toBeNull();
    await expectDenied(t.as(U(carol), `select verify_audit_chain()`));
    // Simulate an attacker with superuser access bypassing the trigger.
    await t.admin(`alter table audit_logs disable trigger audit_logs_no_update`);
    const [{ id }] = await t.admin<{ id: string }>(`select id from audit_logs order by id limit 1 offset 1`);
    await t.admin(`update audit_logs set outcome = 'failure' where id = $1`, [id]);
    await t.admin(`alter table audit_logs enable trigger audit_logs_no_update`);
    const [bad] = await t.as<{ v: string | null }>(U(admin), `select verify_audit_chain() as v`);
    expect(String(bad.v)).toBe(String(id));
  });
});

describe("platform settings", () => {
  it("anon sees only public settings", async () => {
    const keys = (await t.as<{ key: string }>(anon, `select key from platform_settings order by key`)).map((r) => r.key);
    expect(keys).toContain("regions.catalog");
    expect(keys).not.toContain("commerce.commission_bps");
  });

  it("only super admins can change settings, and changes are audited", async () => {
    const none = await t.as(U(admin), `update platform_settings set value = '500' where key = 'commerce.commission_bps' returning key`);
    expect(none).toEqual([]);
    await t.as(U(root), `update platform_settings set value = '500' where key = 'commerce.commission_bps'`);
    const [row] = await t.admin<{ actor_id: string; resource_id: string }>(
      `select actor_id, resource_id from audit_logs where action = 'settings.update' order by id desc limit 1`,
    );
    expect(row).toEqual({ actor_id: root, resource_id: "commerce.commission_bps" });
    await expectDenied(t.as(U(root), `delete from platform_settings where key = 'demo.enabled'`));
  });
});
