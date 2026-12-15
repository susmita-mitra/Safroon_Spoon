/**
 * Synthetic demo accounts (Phase 6). Created by `npm run db:demo` on the owner's project;
 * signed into from /demo with the server-only DEMO_PASSWORD. They are flagged is_demo.
 * The demo chef manages the SAMPLE kitchen "ruma-kitchen" (from `npm run db:seed`).
 * No demo admin: an admin account would see real platform data (see docs/DEMO.md).
 */
export const DEMO_ACCOUNTS = {
  customer: { email: "demo.customer@khaikhai.test", name: "Demo customer" },
  chef: { email: "demo.chef@khaikhai.test", name: "Demo chef" },
} as const;
export type DemoRole = keyof typeof DEMO_ACCOUNTS;
export const DEMO_KITCHEN_SLUG = "ruma-kitchen";
