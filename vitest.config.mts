import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws outside the Next bundler; neutralise it for unit tests.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "tests/unit/**/*.test.{ts,tsx}", "tests/db/**/*.test.ts"],
    testTimeout: 30_000,
    // Each tests/db file boots its own in-memory Postgres (PGlite) and replays every migration;
    // unbounded parallelism exhausted memory on the 7 GB dev machine (workers crashed, 2026-12-15).
    maxWorkers: 4,
    setupFiles: ["./tests/setup.ts"],
    coverage: { provider: "v8", include: ["src/lib/**", "src/server/**", "src/ai/**"] },
  },
});
