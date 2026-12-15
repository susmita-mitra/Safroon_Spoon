import { expect, test } from "@playwright/test";

/**
 * Public routes answer without a session, and no response leaks secrets or server-only
 * configuration (spec Phase 6: "verify public access and ensure private data is not exposed").
 */
const PUBLIC = ["/", "/discover", "/chefs", "/catering", "/how-it-works", "/become-a-chef", "/pricing", "/about", "/contact", "/demo", "/prompt", "/login"];
const SECRET_PATTERNS = [/sb_secret_/i, /SUPABASE_SECRET_KEY/, /GEMINI_API_KEY/, /DEMO_PASSWORD/, /service_role"?\s*:/i, /AIza[0-9A-Za-z_-]{20,}/, /AQ\.[A-Za-z0-9_-]{20,}/];

for (const path of PUBLIC) {
  test(`${path} is public and leaks no secrets`, async ({ request }) => {
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    const body = await res.text();
    for (const p of SECRET_PATTERNS) expect(body, `${path} matches ${p}`).not.toMatch(p);
  });
}
