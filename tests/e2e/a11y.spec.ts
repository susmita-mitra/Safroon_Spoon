import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Automated WCAG 2.2 A/AA scan (axe-core). Automated tools catch roughly a third
 * of issues; manual keyboard/screen-reader review is still required.
 */
const PAGES = [
  "/", "/login", "/register", "/forgot-password", "/app", "/discover", "/design-system",
  // Milestone 2 (live catalogue required)
  "/discover?q=biryani&cuisine=south-asian&diet=halal", "/chefs", "/chefs/ruma-kitchen", "/food/mutton-kacchi-biryani",
  // Phase 3 · M3
  "/catering",
  // Phase 6 public pages
  "/how-it-works", "/become-a-chef", "/pricing", "/about", "/contact", "/demo",
];

for (const path of PAGES) {
  test(`axe: ${path} has no serious or critical violations`, async ({ page }) => {
    await page.goto(path);
    // Let reveals/fonts settle; scan the final visual state.
    await page.waitForTimeout(800);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(1500);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .exclude("canvas")
      .analyze();
    const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(
      blocking.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`),
    ).toEqual([]);
  });
}
