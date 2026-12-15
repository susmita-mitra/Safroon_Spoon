import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated output — never lint (playwright-report alone holds MBs of bundled JS)
    // Locally installed third-party Claude skills/agents (gitignored, not project code)
    ".claude/**",
    ".open-next/**",
    ".wrangler/**",
    "playwright-report/**",
    "test-results/**",
    "blob-report/**",
    "coverage/**",
    "supabase/.temp/**",
  ]),
]);

export default eslintConfig;
