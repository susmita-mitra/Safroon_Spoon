import { createCn } from "cn/config";

/**
 * Project `cn` (clsx + tailwind-merge semantics) taught about our custom
 * design tokens. Without this, merge logic can't tell `text-display-2xl`
 * (a font SIZE) from `text-primary` (a COLOUR) and silently drops one of them.
 * Every component — including shadcn/ui — must import `cn` from here.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [{ text: ["display-2xl", "display-xl", "display-lg", "display-md", "display-sm"] }],
      "font-family": [{ font: ["display", "bengali", "bengali-display", "heading"] }],
      shadow: [{ shadow: ["soft", "lift"] }],
    },
  },
});
