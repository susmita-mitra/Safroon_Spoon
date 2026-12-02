/**
 * Open-redirect guard for `?next=` parameters: only same-origin relative paths.
 * Rejects absolute URLs, protocol-relative (`//evil`), backslash tricks (`/\evil`)
 * and control characters.
 */
export function safeNextPath(next: unknown, fallback = "/app"): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 512) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(next)) return fallback;
  try {
    const u = new URL(next, "https://khaikhai.invalid");
    if (u.origin !== "https://khaikhai.invalid") return fallback;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return fallback;
  }
}
