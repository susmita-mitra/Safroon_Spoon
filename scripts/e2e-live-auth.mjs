#!/usr/bin/env node
/**
 * LIVE end-to-end auth journey against the hosted Supabase project, driven in a
 * real browser against the running app (default http://localhost:3000).
 *
 *   npm run build && npm start   # in another terminal (or --start below)
 *   node --env-file=.env.local scripts/e2e-live-auth.mjs
 *
 * Email step: no inbox is read and NO email is sent. The admin API's
 * generateLink returns the same one-time token a confirmation/recovery email
 * carries; we open it through our own /auth/callback (token_hash flow), exactly
 * as the email link would. Everything after that is the real UI.
 *
 * Covers: confirm → callback → session cookie → onboarding (home chef) →
 * /app shows real roles & business → sign out → sign in via form →
 * password recovery link → reset form → sign in with new password →
 * audit trail assertions → cleanup.
 */
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
  if (!ok) throw new Error(`Failed: ${name}`);
};

const tag = randomBytes(4).toString("hex");
const email = `qa-journey-${tag}@khaikhai.test`;
const password1 = `Journey-${randomBytes(6).toString("hex")}1`;
const password2 = `Reset-${randomBytes(6).toString("hex")}2`;
let userId = null;

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" })).newPage();
const consoleErrors = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text().slice(0, 200)));

try {
  // 1. "Email confirmation" — same token the confirmation email carries (no email sent).
  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({
    type: "signup",
    email,
    password: password1,
    options: { data: { full_name: "Journey Tester" } },
  });
  check("generate signup confirmation token (no email sent)", !linkErr && Boolean(link?.properties?.hashed_token), linkErr?.message);
  userId = link.user.id;
  check("user starts unconfirmed", !link.user.email_confirmed_at);

  // 2. Open the confirmation through OUR callback route.
  await page.goto(`${BASE}/auth/callback?token_hash=${link.properties.hashed_token}&type=signup&next=/onboarding`);
  await page.waitForURL(/\/onboarding$/, { timeout: 20_000 });
  check("callback verified token and redirected to /onboarding", page.url().endsWith("/onboarding"));
  const cookies = await page.context().cookies();
  check("session cookie set (httpOnly not required by @supabase/ssr)", cookies.some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token")));
  const { data: confirmed } = await admin.auth.admin.getUserById(userId);
  check("email marked confirmed by Supabase", Boolean(confirmed.user?.email_confirmed_at));

  // 3. Onboarding as a home chef through the real form.
  await page.getByRole("heading", { level: 1, name: "Tell us how you'll use KhaiKhai" }).waitFor();
  await page.getByText("Cook and sell meals").click();
  await page.getByLabel("Display name").fill("Journey Chef");
  await page.getByLabel("Business name").fill("Journey Test Kitchen");
  await page.getByLabel("City").fill("Dhaka");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("You're all set.").waitFor({ timeout: 20_000 });
  check("onboarding form completed", true);

  // 4. /app shows real data from the DB (through RLS).
  await page.getByRole("link", { name: "Go to your dashboard" }).click();
  await page.waitForURL(/\/app$/);
  await page.getByRole("heading", { level: 1, name: "Welcome, Journey Chef" }).waitFor();
  const roleText = await page.locator("#roles-h + ul").innerText();
  check("/app lists Customer + Home chef roles", roleText.includes("Customer") && roleText.includes("Home chef"), roleText.replace(/\n/g, ", "));
  const biz = await page.locator("#biz-h ~ ul").innerText();
  check("/app shows the draft business", biz.includes("Journey Test Kitchen") && biz.includes("Draft"), biz.replace(/\n/g, " "));
  check("header shows Dashboard + Sign out", (await page.getByRole("button", { name: "Sign out" }).count()) > 0);

  // 5. Onboarding page now redirects (already completed).
  await page.goto(`${BASE}/onboarding`);
  await page.waitForURL(/\/app$/);
  check("completed onboarding redirects to /app", page.url().endsWith("/app"));

  // 6. Sign out.
  await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(`${BASE}/`);
  await page.goto(`${BASE}/app`);
  await page.getByRole("heading", { level: 1, name: "Your KhaiKhai workspace" }).waitFor();
  check("signed out: /app shows public entry", true);

  // 7. Wrong password → localised error; right password → /app.
  await page.goto(`${BASE}/login?next=/app`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Wrong-password-9");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("alert").filter({ hasText: "don't match an account" }).waitFor({ timeout: 15_000 });
  check("wrong password shows invalid-credentials message", true);
  await page.getByLabel("Password").fill(password1);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/app$/, { timeout: 15_000 });
  check("sign in via form lands on /app", true);

  // 8. Password recovery: token from a recovery link (no email sent) → reset form.
  await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(`${BASE}/`);
  const { data: rec, error: recErr } = await admin.auth.admin.generateLink({ type: "recovery", email });
  check("generate recovery token (no email sent)", !recErr && Boolean(rec?.properties?.hashed_token), recErr?.message);
  await page.goto(`${BASE}/auth/callback?token_hash=${rec.properties.hashed_token}&type=recovery&next=/reset-password`);
  await page.waitForURL(/\/reset-password$/, { timeout: 20_000 });
  await page.getByLabel("New password").fill(password2);
  await page.getByRole("button", { name: "Update password" }).click();
  await page.waitForURL(/\/app$/, { timeout: 20_000 });
  check("recovery link → reset form → signed in", true);

  // 9. Reused token must be rejected (one-time use).
  await page.context().clearCookies();
  await page.goto(`${BASE}/auth/callback?token_hash=${rec.properties.hashed_token}&type=recovery&next=/reset-password`);
  await page.waitForURL(/\/login\?error=link$/, { timeout: 15_000 });
  check("reused recovery token is rejected", true);

  // 10. Old password no longer works; new one does.
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password1);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("alert").filter({ hasText: "don't match an account" }).waitFor({ timeout: 15_000 });
  await page.getByLabel("Password").fill(password2);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/app$/, { timeout: 15_000 });
  check("old password rejected, new password accepted", true);

  // 11. Audit trail for this journey.
  const { data: audit } = await admin.from("audit_logs").select("action, outcome").eq("actor_id", userId).order("id");
  const actions = (audit ?? []).map((a) => a.action);
  const expected = ["auth.email_confirmed", "onboarding.completed", "business.created", "auth.sign_out", "auth.sign_in", "auth.password_reset_completed"];
  const missing = expected.filter((a) => !actions.includes(a));
  check("audit trail recorded the journey", missing.length === 0, missing.length ? `missing: ${missing.join(", ")}` : actions.join(" → "));
  const { count: failedSignIns } = await admin
    .from("audit_logs")
    .select("id", { count: "exact", head: true })
    .eq("action", "auth.sign_in")
    .eq("outcome", "failure")
    .gte("occurred_at", new Date(Date.now() - 10 * 60_000).toISOString());
  check("failed sign-ins audited (pseudonymous, no raw email)", (failedSignIns ?? 0) >= 2, `count=${failedSignIns}`);
  const { data: leak } = await admin.from("audit_logs").select("id").ilike("metadata::text", `%${email}%`);
  check("no raw email address stored in audit metadata", (leak ?? []).length === 0);
  const { data: chain } = await admin.rpc("verify_audit_chain");
  check("audit hash chain still intact", chain === null);
  check("no browser console errors", consoleErrors.length === 0, consoleErrors.join(" | "));
} catch (e) {
  console.error(`\nStopped: ${e.message}`);
  await page.screenshot({ path: "test-results/e2e-live-auth-failure.png" }).catch(() => {});
} finally {
  await browser.close();
  if (userId) {
    await admin.from("businesses").delete().eq("owner_id", userId);
    await admin.auth.admin.deleteUser(userId);
  }
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} journey checks passed (cleanup done)`);
  process.exit(results.includes(false) || results.length < 22 ? 1 : 0);
}
