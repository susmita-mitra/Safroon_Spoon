import { z } from "zod";

/**
 * Environment contract. Every variable is OPTIONAL so the app builds and the
 * public marketplace shell renders with zero configuration (free-first policy).
 * Feature flags below report which integrations are actually available — the
 * UI must use them to show honest "not configured" states instead of faking.
 */

const optionalString = z
  .string()
  .trim()
  .transform((v) => (v === "" ? undefined : v))
  .optional();

const publicSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional().or(z.literal("").transform(() => undefined)),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optionalString,
  NEXT_PUBLIC_DEMO_MODE: z.enum(["true", "false"]).default("true"),
});

const serverSchema = z.object({
  SUPABASE_SECRET_KEY: optionalString,
  GEMINI_API_KEY: optionalString,
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
  AI_DAILY_REQUEST_LIMIT: z.coerce.number().int().positive().default(200),
  AI_GLOBAL_DAILY_LIMIT: z.coerce.number().int().positive().default(1000),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().max(60000).default(20000),
  DEMO_PASSWORD: optionalString.refine((v) => v === undefined || v.length >= 12, "DEMO_PASSWORD must be at least 12 characters"),
});

/** Must reference each NEXT_PUBLIC_ var literally so Next can inline it client-side. */
export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE,
});

export const isSupabaseConfigured = Boolean(
  publicEnv.NEXT_PUBLIC_SUPABASE_URL && publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

export const isDemoModeEnabled = publicEnv.NEXT_PUBLIC_DEMO_MODE === "true";

/** Server-only env. Importing this from a client component is a bug; see src/lib/env.server.ts. */
export function parseServerEnv(source: Record<string, string | undefined> = process.env) {
  return serverSchema.parse(source);
}
