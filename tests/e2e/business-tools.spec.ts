import { expect, test } from "@playwright/test";

/**
 * Phase 3 · M4 — pricing + compliance gates. Behaviour is covered below the UI:
 * maths in src/lib/pricing.test.ts; save/apply/review/tenancy in tests/db/{pricing,compliance}.test.ts.
 */
for (const path of ["/app/pricing", "/app/compliance", "/app/admin/compliance", "/app/kitchen/delivery"]) {
  test(`${path} requires sign-in and comes back`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
  });
}

test("compliance documents are never served without a session", async ({ request }) => {
  const res = await request.get("/app/compliance/document/00000000-0000-4000-8000-000000000000", { maxRedirects: 0 });
  expect(res.status()).toBe(404);
  expect(res.headers()["cache-control"]).toContain("no-store");
});
