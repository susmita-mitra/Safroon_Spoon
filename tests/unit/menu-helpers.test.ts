import { describe, expect, it } from "vitest";
import { sniffImage } from "@/lib/image-sniff";
import { toMajorString } from "@/features/menu/form-data";

describe("sniffImage", () => {
  it("recognises JPEG, PNG and WebP by their bytes", () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe("jpg");
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext).toBe("png");
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    expect(sniffImage(webp)?.ext).toBe("webp");
  });
  it("rejects everything else, including renamed files", () => {
    expect(sniffImage(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(sniffImage(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBeNull(); // %PDF
    expect(sniffImage(new Uint8Array([]))).toBeNull();
  });
});

describe("toMajorString", () => {
  it("renders integer minor units with the currency's decimals", () => {
    expect(toMajorString(18000, "BDT")).toBe("180.00");
    expect(toMajorString(399, "GBP")).toBe("3.99");
    expect(toMajorString(1500, "JPY")).toBe("1500");
  });
});
