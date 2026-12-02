import { expect, it } from "vitest";
import { cn } from "@/lib/utils";
it("keeps custom size + colour", () => {
  expect(cn("font-display text-display-2xl text-primary")).toBe("font-display text-display-2xl text-primary");
  expect(cn("text-display-lg", "text-display-sm")).toBe("text-display-sm");
  expect(cn("font-display font-semibold")).toBe("font-display font-semibold");
  expect(cn("shadow-soft", "shadow-lift")).toBe("shadow-lift");
  expect(cn("px-2", false && "x", "px-4")).toBe("px-4");
});
