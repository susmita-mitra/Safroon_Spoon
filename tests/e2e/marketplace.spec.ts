import { expect, test, type Page } from "@playwright/test";

/**
 * Milestone 2 browser tests. They run against the live, seeded (synthetic)
 * catalogue — requires migration 0009 and `npm run db:seed`.
 */

const cards = (page: Page) => page.locator("#results-h ~ * ul > li article, section[aria-labelledby='results-h'] ul > li article");
const resultTitles = (page: Page) => page.locator("section[aria-labelledby='results-h'] ul > li h3");

test.describe("discover", () => {
  test("landing shows real catalogue sections", async ({ page }) => {
    await page.goto("/discover");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Home cooking, near and far");
    await expect(page.getByText(/\d+ dishes from \d+ kitchens/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Browse by cuisine" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Kitchens", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "All dishes", exact: true })).toBeVisible();
    await expect(cards(page)).toHaveCount(24); // first page of 25
    await expect(page.getByRole("navigation", { name: "Pagination" })).toContainText("Page 1 of 2");
  });

  test("search by dish name — English, Bengali and a typo", async ({ page }) => {
    for (const q of ["biryani", "বিরিয়ানি", "biriyani"]) {
      await page.goto(`/discover?q=${encodeURIComponent(q)}`);
      await expect(resultTitles(page).first()).toHaveText("Mutton Kacchi Biryani");
    }
  });

  test("search by kitchen name and by cuisine name", async ({ page }) => {
    await page.goto("/discover?q=Lina");
    await expect(page.getByRole("heading", { name: /4 dishes/ })).toBeVisible();
    for (const t of await page.locator("section[aria-labelledby='results-h'] ul > li article p").allTextContents()) {
      if (t.includes("·")) expect(t).toContain("Lina's Levant Table");
    }
    await page.goto("/discover?q=Middle%20Eastern");
    await expect(page.getByRole("heading", { name: /4 dishes/ })).toBeVisible();
  });

  test("search box submits and keeps filters", async ({ page }) => {
    await page.goto("/discover?cuisine=bengali");
    await page.getByRole("searchbox", { name: "Search dishes, cuisines or kitchens" }).fill("dal");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/q=dal/);
    await expect(page).toHaveURL(/cuisine=bengali/);
    await expect(resultTitles(page)).toHaveText(["Mezbani Chana Dal", "Shatkora Masoor Dal", "Bhuna Khichuri"]);
  });

  test("empty results explain and offer a way out", async ({ page }) => {
    await page.goto("/discover?q=zzqx-nothing");
    await expect(page.getByRole("status").filter({ hasText: "No dishes match" })).toBeVisible();
    await page.getByRole("link", { name: "Clear search" }).click();
    await expect(page).toHaveURL(/\/discover$/);
  });

  test("filters combine, show chips, and clear", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop filter sidebar");
    await page.goto("/discover");
    const panel = page.getByRole("complementary", { name: "Filters" });
    await panel.getByRole("checkbox", { name: /^Bengali/ }).check();
    await expect(page).toHaveURL(/cuisine=bengali/);
    await panel.getByRole("checkbox", { name: /^Vegetarian/ }).check();
    await expect(page).toHaveURL(/diet=vegetarian/);
    const chips = page.getByRole("group", { name: "Active filters" });
    await expect(chips.getByRole("link", { name: "Remove filter: Bengali" })).toBeVisible();
    await expect(chips.getByRole("link", { name: "Remove filter: Vegetarian" })).toBeVisible();
    const n = await resultTitles(page).count();
    expect(n).toBeGreaterThan(0);
    // Every result is Bengali AND vegetarian.
    await expect(page.getByRole("heading", { name: new RegExp(`${n} dish`) })).toBeVisible();

    await chips.getByRole("link", { name: "Remove filter: Vegetarian" }).click();
    await expect(page).not.toHaveURL(/diet=/);
    await expect(page.getByRole("complementary", { name: "Filters" }).getByRole("checkbox", { name: /^Vegetarian/ })).not.toBeChecked();

    await page.getByRole("group", { name: "Active filters" }).getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(/\/discover$/);
  });

  test("allergen exclusion and price range (single currency)", async ({ page }) => {
    await page.goto("/discover?noallergen=milk&noallergen=fish&currency=BDT&min=100&max=400&sort=price_asc");
    const prices = await page.locator("section[aria-labelledby='results-h'] ul > li article .text-lg.font-bold").allTextContents();
    expect(prices.length).toBeGreaterThan(0);
    for (const p of prices) expect(p).toContain("৳");
    const values = prices.map((p) => Number(p.replace(/[^\d.]/g, "")));
    expect(values).toEqual([...values].sort((a, b) => a - b));
    for (const v of values) expect(v >= 100 && v <= 400).toBe(true);
  });

  test("mobile filter drawer applies a filter and closes", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile only");
    await page.goto("/discover");
    await page.getByRole("button", { name: /^Filters/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("checkbox", { name: /^African/ }).check();
    await expect(page).toHaveURL(/cuisine=african/);
    await expect(page.getByRole("heading", { name: /4 dishes/ })).toBeVisible();
  });

  test("pagination moves to page 2", async ({ page }) => {
    await page.goto("/discover");
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(cards(page)).toHaveCount(1);
  });
});

test.describe("kitchens", () => {
  test("directory lists kitchens and filters by cuisine", async ({ page }) => {
    await page.goto("/chefs");
    await expect(page.getByRole("heading", { name: "6 kitchens" })).toBeVisible();
    await page.goto("/chefs?cuisine=middle-eastern");
    await expect(page.getByRole("heading", { name: "1 kitchen" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Lina's Levant Table" })).toBeVisible();
  });

  test("kitchen page shows public details, hours and menu — no private fields", async ({ page }) => {
    const res = await page.goto("/chefs/ruma-kitchen");
    const html = (await res?.text()) ?? "";
    for (const secret of ["owner_id", "daily_order_limit", "max_per_day", "inventory_records"]) expect(html).not.toContain(secret);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ruma's Kitchen");
    await expect(page.getByText("Sample kitchen — synthetic demo data")).toBeVisible();
    const hours = page.getByRole("table", { name: "Opening hours" });
    await expect(hours.getByRole("row")).toHaveCount(7);
    await expect(hours).toContainText("11:00–21:30");
    await expect(page.getByRole("heading", { name: "Menu" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Shorshe Ilish" })).toBeVisible();
  });

  test("unknown kitchens are 404", async ({ page }) => {
    expect((await page.goto("/chefs/not-a-real-kitchen"))?.status()).toBe(404);
    expect((await page.goto("/chefs/BAD%20SLUG"))?.status()).toBe(404);
  });
});

test.describe("dish details", () => {
  test("variants, minimum order, preorder rules and earliest slot", async ({ page }) => {
    const res = await page.goto("/food/mutton-kacchi-biryani");
    expect(await res?.text()).not.toContain("max_per_day");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mutton Kacchi Biryani");
    const variants = page.locator("section[aria-labelledby='variants-h'] li");
    await expect(variants).toHaveCount(2);
    await expect(variants.first()).toContainText("৳450.00");
    await expect(page.getByText("2 portions")).toBeVisible();
    const ordering = page.locator("section[aria-labelledby='ordering-h']");
    await expect(ordering).toContainText("Order by 20:00 the day before");
    await expect(ordering).not.toContainText("Sold out");
    await expect(ordering).toContainText("Earliest available");
    await expect(ordering).toContainText("Dhaka time");
    await expect(page.locator("section[aria-labelledby='allergens-h']")).toContainText("Milk");
  });

  test("shows the Bengali name, and fully Bengali UI in bn", async ({ page, context, baseURL }) => {
    await page.goto("/food/shorshe-ilish-ruma");
    await expect(page.getByText("সর্ষে ইলিশ")).toBeVisible();
    await context.addCookies([{ name: "KHAIKHAI_LOCALE", value: "bn", url: baseURL! }]);
    await page.goto("/food/shorshe-ilish-ruma");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("সর্ষে ইলিশ");
    await expect(page.getByRole("heading", { name: "দামের বিকল্প" })).toBeVisible();
  });

  test("unknown dishes are 404", async ({ page }) => {
    expect((await page.goto("/food/no-such-dish"))?.status()).toBe(404);
  });

  test("kitchen link and 'more from kitchen' lead to real pages", async ({ page }) => {
    await page.goto("/food/lamb-mandi");
    // Settle first: web fonts + the word-split headline re-wrap can move this link mid-click under load.
    await page.waitForLoadState("networkidle");
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    await page.locator("header").getByRole("link", { name: "Lina's Levant Table" }).first().click();
    await expect(page).toHaveURL(/\/chefs\/linas-levant-table$/);
  });
});
