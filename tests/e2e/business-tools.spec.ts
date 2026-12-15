import { expect, test } from "@playwright/test";

/**
 * Phase 3 · M4 — pricing + compliance gates. Behaviour is covered below the UI:
 * maths in src/lib/pricing.test.ts; save/apply/review/tenancy in tests/db/{pricing,compliance}.test.ts.
 */
for (const path of ["/app/pricing", "/app/compliance", "/app/admin/compliance", "/app/kitchen/delivery", "/app/messages", "/app/kitchen/messages", "/app/kitchen/customers", "/app/kitchen/earnings", "/app/admin/revenue", "/app/ai-assistant", "/app/ai-assistant/00000000-0000-4000-8000-000000000000", "/app/ai-assistant/settings", "/app/ai-assistant/approvals", "/app/kitchen/knowledge", "/app/marketing", "/app/ai-assistant/connect", "/app/admin", "/app/admin/kitchens", "/app/admin/disputes", "/app/admin/users", "/app/admin/audit", "/app/notifications"]) {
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

test("asking a kitchen a question requires sign-in and comes back", async ({ page }) => {
  await page.goto("/app/messages/new?kitchen=ruma-kitchen");
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fmessages%2Fnew%3Fkitchen%3Druma-kitchen$/);
});

test("the MCP endpoint refuses requests without a personal access token", async ({ request }) => {
  const res = await request.post("/api/mcp", { data: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
  expect(res.status()).toBe(401);
  expect((await res.json()).error.code).toBe(-32001);
  expect((await request.get("/api/mcp")).status()).toBe(405);
});

test("the personal data export needs a session", async ({ request }) => {
  const res = await request.get("/app/data-export", { maxRedirects: 0 });
  expect(res.status()).toBe(401);
  expect(res.headers()["cache-control"]).toContain("no-store");
});
