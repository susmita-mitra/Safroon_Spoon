#!/usr/bin/env node
/**
 * Concatenate supabase/migrations/*.sql into ONE transactional script for the
 * Supabase SQL Editor (for when only the dashboard is available).
 *
 *   node scripts/build-combined-migration.mjs [--from <version>]
 *   → supabase/combined/apply.sql   (gitignored; regenerate anytime)
 *
 * The script records each version in supabase_migrations.schema_migrations
 * (the Supabase CLI's history table) so a later `supabase db push` treats them
 * as already applied instead of re-running them.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(root, "supabase/migrations");
const fromIdx = process.argv.indexOf("--from");
const from = fromIdx > -1 ? process.argv[fromIdx + 1] : "";

const files = readdirSync(dir)
  .filter((f) => /^\d{14}_.+\.sql$/.test(f))
  .sort()
  .filter((f) => f.slice(0, 14) >= from);

if (!files.length) {
  console.error("No migrations matched.");
  process.exit(1);
}

const parts = [
  "-- =====================================================================",
  "-- KhaiKhai AI — combined migrations (generated; do not edit by hand)",
  `-- Generated: ${new Date().toISOString()}`,
  `-- Includes: ${files.join(", ")}`,
  "-- Paste into Supabase Dashboard → SQL Editor → Run. Runs in ONE transaction:",
  "-- if anything fails, nothing is applied.",
  "-- =====================================================================",
  "begin;",
  "",
  "create schema if not exists supabase_migrations;",
  "create table if not exists supabase_migrations.schema_migrations (",
  "  version text not null primary key,",
  "  statements text[],",
  "  name text",
  ");",
  "",
];

for (const f of files) {
  const version = f.slice(0, 14);
  const name = f.slice(15, -4);
  parts.push(`-- ---------------------------------------------------------------- ${f}`);
  parts.push(readFileSync(path.join(dir, f), "utf8").trim());
  parts.push(
    `insert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${name}') on conflict (version) do nothing;`,
    "",
  );
}
parts.push("commit;", "");

const outDir = path.join(root, "supabase/combined");
mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "apply.sql");
writeFileSync(out, parts.join("\n"));
console.log(`Wrote ${path.relative(root, out)} (${files.length} migrations)`);
