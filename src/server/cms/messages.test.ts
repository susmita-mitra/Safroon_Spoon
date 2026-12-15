import { describe, expect, it } from "vitest";
import { applyOverrides, flattenMessages, placeholderNames, samePlaceholders } from "./messages";

const base = { a: { title: "Hello", greet: "Hi {name}" }, b: "Top" };

describe("CMS message helpers", () => {
  it("flattens to dotted keys", () => {
    expect(flattenMessages(base)).toEqual([["a.title", "Hello"], ["a.greet", "Hi {name}"], ["b", "Top"]]);
  });
  it("applies overrides per language without touching the original", () => {
    const out = applyOverrides(base, [{ key: "a.title", en: "Welcome", bn: null }, { key: "a.missing", en: "x", bn: "x" }, { key: "a", en: "not a string", bn: null }], "en");
    expect(out).toEqual({ a: { title: "Welcome", greet: "Hi {name}" }, b: "Top" });
    expect(base.a.title).toBe("Hello");
    expect(applyOverrides(base, [{ key: "a.title", en: "Welcome", bn: null }], "bn")).toEqual(base);
  });
  it("keeps placeholders intact", () => {
    expect(placeholderNames("Hi {name}, {count} new")).toEqual(["count", "name"]);
    expect(placeholderNames("broken {name")).toBeNull();
    expect(samePlaceholders("Hi {name}", "স্বাগতম {name}")).toBe(true);
    expect(samePlaceholders("Hi {name}", "Hi there")).toBe(false);
    expect(samePlaceholders("Hi {name}", "Hi {nam}")).toBe(false);
  });
});

describe("arrays in messages", () => {
  it("flattens and overrides array items by index", () => {
    const tree = { home: { events: ["Weddings", "Iftar"] } };
    expect(flattenMessages(tree)).toEqual([["home.events.0", "Weddings"], ["home.events.1", "Iftar"]]);
    expect(applyOverrides(tree, [{ key: "home.events.1", en: "Eid parties", bn: null }], "en")).toEqual({ home: { events: ["Weddings", "Eid parties"] } });
  });
});
