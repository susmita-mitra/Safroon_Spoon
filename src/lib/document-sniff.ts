import { sniffImage } from "./image-sniff";

/** Compliance document types, recognised by content (magic bytes) — never by the browser-supplied name or type. */
export function sniffDocument(b: Uint8Array): { ext: "pdf" | "jpg" | "png" | "webp"; type: "application/pdf" | "image/jpeg" | "image/png" | "image/webp" } | null {
  if (b.length >= 5 && String.fromCharCode(...b.slice(0, 5)) === "%PDF-") return { ext: "pdf", type: "application/pdf" };
  return sniffImage(b);
}
