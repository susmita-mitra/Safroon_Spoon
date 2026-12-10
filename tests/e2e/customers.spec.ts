import { expect, test } from "@playwright/test";

/**
 * Milestone 3 — signed-out behaviour only. Saving and the address book need a
 * signed-in test user on the live project (and migration 0010 applied there),
 * which requires owner approval; those flows are covered by tests/db/customers.test.ts.
 */
test.describe("account pages require sign-in", () => {
  for (const path of ["/app/saved", "/app/addresses", "/app/addresses/new", "/cart", "/checkout", "/app/orders", "/app/kitchen/orders", "/app/kitchen", "/app/availability", "/app/menu", "/app/menu/new"]) {
    test(`${path} redirects to login and comes back`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });
  }
});

test.describe("save buttons when signed out", () => {
  test("dish page offers sign-in to save, returning to the dish", async ({ page }) => {
    await page.goto("/food/mutton-kacchi-biryani");
    const link = page.getByRole("link", { name: "Sign in to save" });
    await expect(link).toHaveAttribute("href", `/login?next=${encodeURIComponent("/food/mutton-kacchi-biryani")}`);
    await link.click();
    await expect(page).toHaveURL(/\/login\?next=%2Ffood%2Fmutton-kacchi-biryani$/);
  });

  test("kitchen page offers sign-in to save", async ({ page }) => {
    await page.goto("/chefs/ruma-kitchen");
    await expect(page.getByRole("link", { name: "Sign in to save" })).toHaveAttribute(
      "href",
      `/login?next=${encodeURIComponent("/chefs/ruma-kitchen")}`,
    );
  });

  test("cards show no save toggles to signed-out visitors", async ({ page }) => {
    await page.goto("/discover?q=biryani");
    await expect(page.getByRole("article").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^Save / })).toHaveCount(0);
  });
});

test.describe("ordering when signed out (Milestone 4)", () => {
  test("dish page offers sign-in to order, returning to the dish", async ({ page }) => {
    await page.goto("/food/chicken-bhuna-ruma");
    await expect(page.getByRole("link", { name: "Sign in to order" })).toHaveAttribute(
      "href",
      `/login?next=${encodeURIComponent("/food/chicken-bhuna-ruma")}`,
    );
    await expect(page.getByRole("button", { name: "Add to cart" })).toHaveCount(0);
  });

  test("order pages require sign-in, even for a made-up order number", async ({ page }) => {
    await page.goto("/app/orders/KK-261209-ABC123");
    await expect(page).toHaveURL(/\/login\?next=/);
  });
});
