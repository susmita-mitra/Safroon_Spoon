import { expect, test } from "@playwright/test";

/** Client-side validation & routing guards — no database writes. */
test.describe("auth forms", () => {
  test("register validates fields with localised messages", async ({ page }) => {
    await page.goto("/register");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter at least 2 characters.")).toBeVisible();
    await page.getByLabel("Full name").fill("Rumana Akter");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password").fill("lettersonly");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Include at least one letter and one number.")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  });

  test("login shows a link-error banner from the email callback", async ({ page }) => {
    await page.goto("/login?error=link");
    // Next.js also renders a route announcer with role=alert; target ours by text.
    await expect(page.getByRole("alert").filter({ hasText: "invalid or has expired" })).toBeVisible();
  });

  test("protected pages redirect signed-out users to login with a safe next", async ({ page }) => {
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/login\?next=%2Fonboarding$/);
  });

  test("callback without a code redirects to login with an error", async ({ page }) => {
    await page.goto("/auth/callback?next=https://evil.example");
    await expect(page).toHaveURL(/\/login\?error=link$/);
  });

  test("/app is publicly reachable and offers sign-in", async ({ page }) => {
    await page.goto("/app");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your Saffron Spoon workspace");
    await expect(page.getByRole("main").getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=/app");
  });
});
