import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import bn from "../../messages/bn.json";

type Tree = { [k: string]: unknown };

function shape(obj: unknown, prefix = ""): string[] {
  if (Array.isArray(obj)) return [`${prefix}[${obj.length}]`];
  if (obj && typeof obj === "object") {
    return Object.entries(obj as Tree).flatMap(([k, v]) => shape(v, prefix ? `${prefix}.${k}` : k));
  }
  return [prefix];
}

function placeholders(obj: unknown, prefix = ""): string[] {
  if (typeof obj === "string") return (obj.match(/\{\w+\}/g) ?? []).sort().map((p) => `${prefix}:${p}`);
  if (obj && typeof obj === "object") {
    return Object.entries(obj as Tree).flatMap(([k, v]) => placeholders(v, prefix ? `${prefix}.${k}` : k));
  }
  return [];
}

describe("i18n messages", () => {
  it("English and Bengali have identical key structure (incl. array lengths)", () => {
    expect(shape(bn).sort()).toEqual(shape(en).sort());
  });

  it("interpolation placeholders match across locales", () => {
    expect(placeholders(bn).sort()).toEqual(placeholders(en).sort());
  });

  it("no empty translations", () => {
    const empty = (o: unknown, p = ""): string[] =>
      typeof o === "string"
        ? o.trim() ? [] : [p]
        : o && typeof o === "object"
          ? Object.entries(o as Tree).flatMap(([k, v]) => empty(v, `${p}.${k}`))
          : [];
    expect([...empty(en), ...empty(bn)]).toEqual([]);
  });
});
