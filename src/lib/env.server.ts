import "server-only";
import { parseServerEnv } from "./env";

/** Server-only secrets. The `server-only` import makes client bundling fail loudly. */
export const serverEnv = parseServerEnv();

export const isAiConfigured = Boolean(serverEnv.GEMINI_API_KEY);
export const isServiceRoleConfigured = Boolean(serverEnv.SUPABASE_SECRET_KEY);
