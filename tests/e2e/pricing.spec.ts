import { expect, test } from "@playwright/test";

/** Phase 3 · M4 pricing — sign-in gate (maths: src/lib/pricing.test.ts; save/apply/tenancy: tests/db/pricing.test.ts). */
test("/app/pricing requires sign-in and comes back", async ({ page }) => {
  await page.goto("/app/pricing");
  await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent("/app/pricing")}$`));
});
