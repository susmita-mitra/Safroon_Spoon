import { expect, test } from "@playwright/test";

test("foundation page renders brand and links to design system", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("KhaiKhai AI");
  await page.getByRole("link", { name: /design system/i }).click();
  await expect(page).toHaveURL(/\/design-system$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("KhaiKhai design system");
});

test("Bengali locale cookie switches UI language", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "KHAIKHAI_LOCALE", value: "bn", url: baseURL! }]);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await expect(page.getByText("ভিত্তি তৈরির কাজ চলছে")).toBeVisible();
});

test("no horizontal overflow at the current viewport", async ({ page }) => {
  for (const path of ["/", "/design-system"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
  }
});
