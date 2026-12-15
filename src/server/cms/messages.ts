/**
 * CMS text overrides (0028). Pure helpers — no I/O — so they can be unit-tested.
 * Every UI string has a dotted key in messages/{en,bn}.json; an override replaces the value
 * for that key in one language. Overrides only apply to keys that exist as strings.
 */

type MessageNode = string | MessageNode[] | { [k: string]: MessageNode };
export type Messages = { [k: string]: MessageNode };
export interface OverrideRow {
  key: string;
  en: string | null;
  bn: string | null;
}

/** Every string in a messages tree as [dotted key, value]. */
export function flattenMessages(tree: Messages | MessageNode[], prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]: [string, MessageNode]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === "string" ? [[key, v] as [string, string]] : flattenMessages(v as Messages, key);
  });
}

/** A copy of `base` with the overrides for `locale` applied (unknown / non-string keys ignored). */
export function applyOverrides(base: Messages, rows: readonly OverrideRow[], locale: "en" | "bn"): Messages {
  if (!rows.length) return base;
  const out = structuredClone(base);
  for (const row of rows) {
    const value = row[locale];
    if (!value) continue;
    const parts = row.key.split(".");
    let node: unknown = out;
    for (const p of parts.slice(0, -1)) node = node && typeof node === "object" ? (node as Record<string, unknown>)[p] : undefined;
    const last = parts.at(-1)!;
    if (node && typeof node === "object" && typeof (node as Record<string, unknown>)[last] === "string") (node as Record<string, unknown>)[last] = value;
  }
  return out;
}

/** Names inside {braces}, e.g. "Hi {name}" → ["name"]. null when braces are unbalanced. */
export function placeholderNames(text: string): string[] | null {
  let depth = 0;
  for (const ch of text) {
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    if (depth < 0 || depth > 1) return null;
  }
  if (depth !== 0) return null;
  return [...text.matchAll(/\{\s*([A-Za-z0-9_]+)\s*\}/g)].map((m) => m[1]).sort();
}

/** An edited text must use exactly the same {placeholders} as the default (or formatting breaks). */
export function samePlaceholders(original: string, edited: string): boolean {
  const a = placeholderNames(original);
  const b = placeholderNames(edited);
  return a !== null && b !== null && a.join(",") === b.join(",");
}
