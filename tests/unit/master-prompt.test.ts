import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { MASTER_PROMPT } from "@/content/master-prompt.generated";

describe("/prompt", () => {
  it("serves docs/MASTER_PROMPT.md verbatim (run `npm run gen:prompt` after editing it)", () => {
    expect(MASTER_PROMPT).toBe(fs.readFileSync("docs/MASTER_PROMPT.md", "utf8"));
  });
});
