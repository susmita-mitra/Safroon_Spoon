/**
 * In-process Postgres (PGlite/WASM) with a minimal Supabase-compatible shim, so
 * migrations, RLS policies and SQL functions can be tested without Docker.
 *
 * The shim reproduces exactly what our migrations depend on:
 *   - roles anon / authenticated / service_role (service_role BYPASSRLS)
 *   - auth.users + auth.uid() reading PostgREST-style `request.jwt.claims`
 *   - the hosted project's STRICT privileges (no default grants on public)
 * It is NOT a full Supabase; tests here verify our SQL, not Supabase itself.
 * The same migrations are applied to the hosted project (see docs/DATABASE.md).
 */
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../supabase/migrations");

const SUPABASE_SHIM = `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
grant anon, authenticated, service_role to postgres;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Mirrors the hosted project (verified 2026-12-02): NO default table grants to the
-- API roles, and no implicit EXECUTE for PUBLIC on new functions. Every grant
-- must be explicit in our migrations, exactly as in production.
alter default privileges revoke execute on functions from public;
`;

export type Actor = { kind: "anon" } | { kind: "service" } | { kind: "user"; id: string };

export interface TestDb {
  db: PGlite;
  /** Run SQL as an API principal inside a rolled-back-on-error transaction. */
  as<T = Record<string, unknown>>(actor: Actor, sql: string, params?: unknown[]): Promise<T[]>;
  /** Create an auth user (fires the signup trigger, like Supabase Auth does). */
  createUser(email: string, meta?: Record<string, unknown>): Promise<string>;
  /** Superuser SQL (test setup only — e.g. granting an admin role). */
  admin<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(SUPABASE_SHIM);
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    try {
      await db.exec(readFileSync(path.join(MIGRATIONS_DIR, f), "utf8"));
    } catch (e) {
      throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
    }
  }

  async function as<T>(actor: Actor, sql: string, params: unknown[] = []): Promise<T[]> {
    const role = actor.kind === "anon" ? "anon" : actor.kind === "service" ? "service_role" : "authenticated";
    const claims =
      actor.kind === "user" ? { sub: actor.id, role } : { role };
    return db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      await tx.exec(`set local role ${role}`);
      const res = await tx.query<T>(sql, params);
      return res.rows;
    });
  }

  async function createUser(email: string, meta: Record<string, unknown> = {}) {
    const res = await db.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
      [email, JSON.stringify(meta)],
    );
    return res.rows[0].id;
  }

  async function admin<T>(sql: string, params: unknown[] = []) {
    return (await db.query<T>(sql, params)).rows;
  }

  return { db, as, createUser, admin };
}

/** Assert that a promise rejects with a Postgres permission/RLS style error. */
export async function expectDenied(p: Promise<unknown>, pattern: RegExp = /permission denied|row-level security|forbidden|not allowed|cannot be self-assigned|append-only/i) {
  try {
    await p;
  } catch (e) {
    const msg = (e as Error).message;
    if (!pattern.test(msg)) throw new Error(`Rejected, but with unexpected error: ${msg}`);
    return;
  }
  throw new Error("Expected the operation to be denied, but it succeeded");
}
