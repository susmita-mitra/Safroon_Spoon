import { expect, test } from "@playwright/test";

/** Phase 3 · M3 catering — public surface and sign-in gates (the lifecycle itself is covered by tests/db/catering.test.ts). */
test.describe("catering", () => {
  test("public page explains the flow, labels simulated deposits and lists catering kitchens (or an honest empty state)", async ({ page }) => {
    await page.goto("/catering");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Feasts from home kitchens");
    await expect(page.getByRole("heading", { name: "How catering works" })).toBeVisible();
    await expect(page.getByText("Online deposits on Saffron Spoon are simulated")).toBeVisible();
    const kitchens = page.getByRole("region", { name: "Kitchens taking catering" }).or(page.locator("#kitchens"));
    await expect(kitchens.getByRole("heading", { name: "Kitchens taking catering" })).toBeVisible();
    // Either real opted-in kitchens with a working request link, or the empty state — never a dead button.
    const request = page.getByRole("link", { name: /^Request a quote/ });
    if (await request.count()) {
      await expect(request.first()).toHaveAttribute("href", /^\/catering\/request\?kitchen=[a-z0-9-]+$/);
    } else {
      await expect(page.getByText("No kitchens are taking catering yet")).toBeVisible();
    }
  });

  for (const path of ["/catering/request?kitchen=ruma-kitchen", "/app/catering-requests", "/app/catering"]) {
    test(`${path} requires sign-in and comes back`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path).replace(/[?]/g, "\\?")}$`));
    });
  }

  test("is fully translated in Bengali", async ({ page, context }) => {
    await context.addCookies([{ name: "KHAIKHAI_LOCALE", value: "bn", url: test.info().project.use.baseURL ?? "http://localhost:3000" }]);
    await page.goto("/catering");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("ঘরোয়া কিচেনের ভোজ");
    await expect(page.getByRole("heading", { name: "ক্যাটারিং যেভাবে কাজ করে" })).toBeVisible();
  });
});
