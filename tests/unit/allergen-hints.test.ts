import { describe, expect, it } from "vitest";
import { suggestAllergens } from "@/features/menu/allergen-hints";

const keys = (text: string, known?: string[], already?: string[]) => suggestAllergens(text, known, already).map((h) => h.key).sort();

describe("suggestAllergens", () => {
  it("reads Banglish dish names", () => {
    expect(keys("Shorshe ilish")).toEqual(["fish", "mustard"]);
    expect(keys("Chingri malai curry")).toEqual(["crustaceans", "milk"]);
    expect(keys("Shahi firni with pistachio")).toEqual(["milk", "tree_nuts"]);
  });

  it("reads Bengali script", () => {
    expect(keys("সর্ষে ইলিশ")).toEqual(["fish", "mustard"]);
    expect(keys("ডিম পরোটা")).toEqual(["eggs", "gluten"]);
  });

  it("reads ingredient lists, plurals and case", () => {
    expect(keys("Ingredients: Eggs, wheat flour, ghee, sesame seeds")).toEqual(["eggs", "gluten", "milk", "sesame"]);
  });

  it("does not match inside other words", () => {
    expect(keys("Eggplant bhorta")).toEqual([]);
    expect(keys("Grilled tilapia")).toEqual(["fish"]); // not sesame ("til")
    expect(keys("বানানো একই রকম")).toEqual([]);
  });

  it("keeps peanut and tree nut apart", () => {
    expect(keys("চিনাবাদাম ভর্তা")).toEqual(["peanuts"]);
    expect(keys("Peanut chutney")).toEqual(["peanuts"]);
  });

  it("says which word triggered it", () => {
    expect(suggestAllergens("Chicken korma")).toEqual([{ key: "milk", because: "korma" }]);
  });

  it("respects the known list and skips ones already ticked", () => {
    expect(keys("Shorshe ilish", ["fish"])).toEqual(["fish"]);
    expect(keys("Shorshe ilish", undefined, ["fish"])).toEqual(["mustard"]);
  });

  it("finds nothing in a plain dish", () => {
    expect(keys("Chicken bhuna with rice")).toEqual([]);
  });
});
