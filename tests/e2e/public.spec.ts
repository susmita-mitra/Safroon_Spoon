import { expect, test, type Page } from "@playwright/test";

/**
 * Load the homepage and let late layout settle before interacting: web fonts
 * finishing → SplitText re-split → ScrollTrigger refresh of the pinned story
 * section shifts everything below it. Automation jump-scrolls instantly, so it
 * must wait; a human never clicks a far-down control within the first second.
 */
async function gotoSettled(page: Page, path = "/") {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  // Wait for React to hydrate the LAST section (the page hydrates in pieces): clicks before
  // that hit server markup, and the pinned story section only gets its scroll spacer once
  // hydrated — a late spacer shifts the page mid-click.
  await page.waitForFunction(() => {
    const all = document.querySelectorAll("main section");
    const el = all[all.length - 1];
    return !!el && Object.keys(el).some((k) => k.startsWith("__reactFiber"));
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

const PUBLIC_ROUTES = [
  "/",
  "/discover",
  "/chefs",
  "/catering",
  "/catering/request",
  "/how-it-works",
  "/become-a-chef",
  "/about",
  "/contact",
  "/pricing",
  "/app",
  "/design-system",
  "/login",
  "/register",
  "/forgot-password",
];

test.describe("public routes", () => {
  for (const path of PUBLIC_ROUTES) {
    test(`${path} responds 200 with an h1 and no horizontal overflow`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1").first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test("unknown routes render the branded 404", async ({ page }) => {
    const res = await page.goto("/definitely-not-a-page");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This plate is empty");
  });

  test("brand assets are served", async ({ request }) => {
    for (const path of ["/icon.svg", "/apple-icon", "/manifest.webmanifest", "/opengraph-image", "/brand/logo-full.svg"]) {
      expect((await request.get(path)).status(), path).toBe(200);
    }
  });
});

test.describe("homepage", () => {
  test("hero headline, Bengali tagline and both CTAs lead to real routes", async ({ page }) => {
    // Loads the photo-heavy homepage twice and waits for network idle each time; under 4 parallel
    // workers that can exceed the 30 s default (it passes reliably on its own).
    test.setTimeout(60_000);
    await gotoSettled(page);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("A taste of home, everywhere.");
    await expect(page.getByText("খেতে ভালোবাসি!").first()).toBeVisible();
    const hero = page.locator("section").first();
    await hero.getByRole("link", { name: "Discover food" }).click();
    await expect(page).toHaveURL(/\/discover$/);
    // Fresh load (not goBack): back-navigation scroll restoration + smooth scroll
    // can move the page mid-click in automation.
    await gotoSettled(page);
    await page.locator("section").first().getByRole("link", { name: "Become a chef" }).click();
    await expect(page).toHaveURL(/\/become-a-chef$/);
  });

  test("all homepage sections are present in order", async ({ page }) => {
    await page.goto("/");
    const ids = ["hero-title", "story-title", "collections-title", "discovery-title", "catering-title", "how-title", "delivery-title", "trust-title", "chef-title", "final-title"];
    for (const id of ids) await expect(page.locator(`#${id}`)).toHaveCount(1);
  });

  test("sample chef profiles are labelled and no fake reviews are shown", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Sample profile", { exact: true })).toHaveCount(4);
    await expect(page.getByText(/We don't publish testimonials we can't verify/)).toBeVisible();
  });

  test("craving chips are a working radiogroup that updates the panel and deep link", async ({ page }) => {
    await gotoSettled(page);
    const group = page.getByRole("radiogroup", { name: "Pick a craving" });
    await group.getByRole("radio", { name: "Festive" }).click();
    await expect(group.getByRole("radio", { name: "Festive" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("link", { name: "Browse matching dishes" })).toHaveAttribute("href", "/discover?craving=festive");
  });

  test("how-it-works tabs switch content", async ({ page }) => {
    await gotoSettled(page);
    await page.getByRole("tab", { name: "For caterers" }).click();
    await expect(page.getByText("Send itemised, per-guest quotations")).toBeVisible();
  });
});

test.describe("locale", () => {
  test("switching to Bengali persists and translates the UI", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop header switcher; mobile covered by drawer test");
    await page.goto("/");
    await page.getByRole("banner").getByRole("radio", { name: "বাংলা" }).click();
    // Server-action round trip; generous timeout for parallel CI load.
    await expect(page.locator("html")).toHaveAttribute("lang", "bn", { timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("ঘরের স্বাদ, সবখানে।");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "bn");
    await page.getByRole("banner").getByRole("radio", { name: "EN" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en", { timeout: 15_000 });
  });
});

test.describe("navigation", () => {
  test("mobile drawer opens, traps focus, navigates and closes", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile only");
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Chefs" }).click();
    await expect(page).toHaveURL(/\/chefs$/);
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("desktop nav marks the current page", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop only");
    await page.goto("/catering");
    await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Catering" })).toHaveAttribute("aria-current", "page");
  });

  test("skip link moves focus to main content", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard flow");
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);
  });
});

test.describe("motion", () => {
  test("reduced motion serves the static poster instead of WebGL", async ({ page }, info) => {
    test.skip(info.project.name !== "reduced-motion", "reduced-motion project only");
    await page.goto("/");
    await expect(page.locator("[data-quality]")).toHaveAttribute("data-quality", "static");
    await expect(page.locator("canvas")).toHaveCount(0);
    // Content is visible immediately — nothing waits on an animation.
    await expect(page.getByText("Weddings, birthdays, iftar for fifty")).toBeVisible();
  });
});
