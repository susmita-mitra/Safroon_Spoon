import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./harness";
import { loadMarketplaceFixture } from "./fixture-loader";

/** Migration 0018: compliance centre — researched list, kitchen submit, reviewer-only approval, history, audit, logs. */
let t: TestDb;
let owner: string;
let otherOwner: string;
let customer: string;
let reviewer: string;
let biz: string;
let bfsa: string;
let hygiene: string;
const U = (id: string) => ({ kind: "user" as const, id });
type Res = { ok: boolean; error?: string; id?: string; old_document_path?: string | null; in_range?: boolean; path?: string };
const rpc = async (id: string, sql: string, params: unknown[] = []) => (await t.as<{ r: Res }>(U(id), `select ${sql} as r`, params))[0].r;
const j = (v: unknown) => JSON.stringify(v);
const docPath = (req: string) => `${biz}/${req}/${"0".repeat(8)}-0000-4000-8000-${"0".repeat(12)}.pdf`;

beforeAll(async () => {
  t = await createTestDb();
  const { businessIds } = await loadMarketplaceFixture(t);
  biz = businessIds["ruma-kitchen"];
  [{ owner_id: owner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where id = $1`, [biz]);
  [{ owner_id: otherOwner }] = await t.admin<{ owner_id: string }>(`select owner_id from businesses where slug = 'mama-ades-pot'`);
  customer = await t.createUser("customer@example.test");
  reviewer = await t.createUser("reviewer@example.test");
  await t.admin(`insert into user_roles (user_id, role) values ($1, 'platform_admin')`, [reviewer]);
  [{ id: bfsa }] = await t.admin<{ id: string }>(`select id from compliance_requirements where code = 'bfsa_registration'`);
  [{ id: hygiene }] = await t.admin<{ id: string }>(`select id from compliance_requirements where code = 'hygiene_records'`);
}, 120_000);

describe("researched requirement list", () => {
  it("ships cited, dated Bangladesh entries, readable by anyone", async () => {
    const rows = await t.as<{ code: string; source_url: string; source_checked_on: string }>({ kind: "anon" }, `select code, source_url, source_checked_on::text from compliance_requirements order by sort_order`);
    expect(rows.map((r) => r.code)).toEqual(["bfsa_registration", "trade_licence", "food_handler_health", "hygiene_records", "packaged_labelling", "tax_registration"]);
    for (const r of rows) {
      expect(r.source_url).toMatch(/^https:\/\//);
      expect(r.source_checked_on).toBe("2026-12-15");
    }
  });
  it("only reviewers edit the list", async () => {
    const body = { title: "Changed", description: "d", source_title: "s", source_url: "https://example.org", source_checked_on: "2026-12-15" };
    expect(await rpc(owner, `save_compliance_requirement($1, $2::jsonb)`, [bfsa, j(body)])).toMatchObject({ ok: false, error: "forbidden" });
    await expectDenied(t.as(U(owner), `update compliance_requirements set title = 'x' where id = $1`, [bfsa]));
    expect(await rpc(reviewer, `save_compliance_requirement(null, $1::jsonb)`, [j({ ...body, code: "test_req", source_url: "http://insecure" })])).toMatchObject({ ok: false, error: "invalid" });
    const r = await rpc(reviewer, `save_compliance_requirement(null, $1::jsonb)`, [j({ ...body, code: "test_req", is_active: false })]);
    expect(r.ok).toBe(true);
    expect(await t.as(U(owner), `select id from compliance_requirements where code = 'test_req'`)).toHaveLength(0); // inactive hidden
    expect(await rpc(reviewer, `save_compliance_requirement(null, $1::jsonb)`, [j({ ...body, code: "test_req" })])).toMatchObject({ ok: false, error: "duplicate" });
  });
});

describe("kitchen records and review", () => {
  let record: string;
  it("a document-backed requirement needs a document; paths must be the kitchen's own folder", async () => {
    expect(await rpc(owner, `submit_compliance_record($1, $2, $3::jsonb)`, [biz, bfsa, j({ reference_number: "R-1" })])).toMatchObject({ ok: false, error: "document_required" });
    const foreign = docPath(bfsa).replace(biz, "11111111-1111-4111-8111-111111111111");
    expect(await rpc(owner, `submit_compliance_record($1, $2, $3::jsonb)`, [biz, bfsa, j({ document_path: foreign, document_type: "application/pdf" })])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `submit_compliance_record($1, $2, $3::jsonb)`, [biz, bfsa, j({ document_path: docPath(bfsa), document_type: "application/pdf", expires_on: "2020-01-01" })])).toMatchObject({ ok: false, error: "already_expired" });
  });

  it("submits; strangers and customers are refused; nobody writes tables directly", async () => {
    const r = await rpc(owner, `submit_compliance_record($1, $2, $3::jsonb)`, [biz, bfsa, j({ reference_number: "BFSA-123", issued_on: "2026-11-20", expires_on: "2029-11-19", document_path: docPath(bfsa), document_name: "reg.pdf", document_type: "application/pdf" })]);
    expect(r.ok).toBe(true);
    record = r.id!;
    expect(await rpc(otherOwner, `submit_compliance_record($1, $2, $3::jsonb)`, [biz, bfsa, j({ kitchen_note: "x" })])).toMatchObject({ ok: false, error: "not_found" });
    expect(await rpc(customer, `submit_compliance_record($1, $2, $3::jsonb)`, [biz, bfsa, j({ kitchen_note: "x" })])).toMatchObject({ ok: false, error: "not_found" });
    expect(await t.as(U(otherOwner), `select id from compliance_records where id = $1`, [record])).toHaveLength(0);
    await expectDenied(t.as(U(owner), `update compliance_records set status = 'approved' where id = $1`, [record]));
  });

  it("only a reviewer can approve; notes are required for problems; history + audit recorded", async () => {
    expect(await rpc(owner, `review_compliance_record($1, 'approved', null)`, [record])).toMatchObject({ ok: false, error: "forbidden" });
    expect(await rpc(reviewer, `review_compliance_record($1, 'needs_attention', '')`, [record])).toMatchObject({ ok: false, error: "note_required" });
    expect(await rpc(reviewer, `review_compliance_record($1, 'under_review', null)`, [record])).toMatchObject({ ok: true });
    expect(await rpc(owner, `submit_compliance_record($1, $2, $3::jsonb)`, [biz, bfsa, j({ kitchen_note: "edit" })])).toMatchObject({ ok: false, error: "bad_state" });
    expect(await rpc(reviewer, `review_compliance_record($1, 'approved', 'Checked against the certificate')`, [record])).toMatchObject({ ok: true });
    expect(await rpc(reviewer, `review_compliance_record($1, 'approved', null)`, [record])).toMatchObject({ ok: false, error: "bad_state" });
    const hist = await t.as<{ to_status: string; side: string }>(U(owner), `select to_status, side from compliance_status_history where record_id = $1 order by id`, [record]);
    expect(hist).toEqual([{ to_status: "submitted", side: "kitchen" }, { to_status: "under_review", side: "reviewer" }, { to_status: "approved", side: "reviewer" }]);
    const audits = await t.admin<{ action: string; outcome: string }>(`select action, outcome from audit_logs where action like 'compliance.%' order by id`);
    expect(audits).toContainEqual({ action: "compliance.reviewed", outcome: "denied" });
    expect(audits.filter((a) => a.action === "compliance.reviewed" && a.outcome === "success")).toHaveLength(2);
  });

  it("resubmitting a new document returns the old path for clean-up and resets review", async () => {
    const newPath = docPath(bfsa).replace(/0{12}\.pdf$/, "000000000001.pdf");
    const r = await rpc(owner, `submit_compliance_record($1, $2, $3::jsonb)`, [biz, bfsa, j({ reference_number: "BFSA-123", document_path: newPath, document_type: "application/pdf" })]);
    expect(r).toMatchObject({ ok: true, old_document_path: docPath(bfsa) });
    const [row] = await t.admin<{ status: string; reviewed_by: string | null }>(`select status, reviewed_by from compliance_records where id = $1`, [record]);
    expect(row).toEqual({ status: "submitted", reviewed_by: null });
  });

  it("document path lookups are member/reviewer-only and audited", async () => {
    expect(await rpc(otherOwner, `compliance_document_path($1)`, [record])).toMatchObject({ ok: false, error: "not_found" });
    expect((await rpc(reviewer, `compliance_document_path($1)`, [record])).path).toMatch(new RegExp(`^${biz}/`));
    const [{ n }] = await t.admin<{ n: number }>(`select count(*)::int n from audit_logs where action = 'compliance.document_viewed'`);
    expect(n).toBe(1);
  });

  it("declaration-type requirements accept details without a document", async () => {
    expect(await rpc(owner, `submit_compliance_record($1, $2, '{}'::jsonb)`, [biz, hygiene])).toMatchObject({ ok: false, error: "details_required" });
    expect(await rpc(owner, `submit_compliance_record($1, $2, $3::jsonb)`, [biz, hygiene, j({ kitchen_note: "Supplier receipts kept in a folder; daily checklist below." })])).toMatchObject({ ok: true });
  });
});

describe("temperature log and hygiene checklist", () => {
  it("logs readings against the kitchen's own range", async () => {
    const u = await rpc(owner, `save_temperature_unit($1, null, 'Fridge', 0, 5, true)`, [biz]);
    expect(u.ok).toBe(true);
    expect(await rpc(owner, `save_temperature_unit($1, null, 'Bad', 5, 0, true)`, [biz])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(owner, `save_temperature_unit($1, null, 'Fridge', 0, 4, true)`, [biz])).toMatchObject({ ok: false, error: "duplicate" });
    expect(await rpc(owner, `log_temperature($1, 3.5, null)`, [u.id])).toMatchObject({ ok: true, in_range: true });
    expect(await rpc(owner, `log_temperature($1, 9, 'Door left open')`, [u.id])).toMatchObject({ ok: true, in_range: false });
    expect(await rpc(owner, `log_temperature($1, 3.55, null)`, [u.id])).toMatchObject({ ok: false, error: "invalid" });
    expect(await rpc(otherOwner, `log_temperature($1, 3, null)`, [u.id])).toMatchObject({ ok: false, error: "not_found" });
    expect(await t.as(U(otherOwner), `select id from temperature_logs where unit_id = $1`, [u.id])).toHaveLength(0);
  });

  it("saves one checklist per kitchen-local day with known items only", async () => {
    expect(await rpc(owner, `save_hygiene_check($1, array['handwash','surfaces'], null)`, [biz])).toMatchObject({ ok: true });
    expect(await rpc(owner, `save_hygiene_check($1, array['handwash','surfaces','fridge'], 'All good')`, [biz])).toMatchObject({ ok: true });
    expect(await rpc(owner, `save_hygiene_check($1, array['dance'], null)`, [biz])).toMatchObject({ ok: false, error: "invalid" });
    const rows = await t.as<{ items: string[] }>(U(owner), `select items from hygiene_checks where business_id = $1`, [biz]);
    expect(rows).toEqual([{ items: ["fridge", "handwash", "surfaces"] }]);
    expect(await rpc(customer, `save_hygiene_check($1, array['handwash'], null)`, [biz])).toMatchObject({ ok: false, error: "not_found" });
  });
});
