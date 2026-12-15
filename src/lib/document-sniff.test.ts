import { describe, expect, it } from "vitest";
import { sniffDocument } from "./document-sniff";

describe("sniffDocument", () => {
  it("recognises PDFs and images by content only", () => {
    expect(sniffDocument(new TextEncoder().encode("%PDF-1.7\n..."))?.type).toBe("application/pdf");
    expect(sniffDocument(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe("jpg");
    expect(sniffDocument(new TextEncoder().encode("<html>not a pdf"))).toBeNull();
  });
});
