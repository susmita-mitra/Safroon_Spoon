import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

/**
 * KhaiKhai AI — Next.js configuration.
 *
 * ADR-001 (see ARCHITECTURE.md): `cacheComponents` / `partialPrefetching` are
 * intentionally DISABLED. @opennextjs/cloudflare 1.20.x warns that Cache
 * Components are not fully supported on Cloudflare Workers, which is our
 * required free-tier deployment target. Re-evaluate when OpenNext ships support.
 *
 * ADR-002: no `proxy.ts` (formerly middleware). In Next 16 proxy always runs on
 * Node.js, which OpenNext Cloudflare marks experimental. Auth is enforced in
 * server layouts, route handlers, server actions and Supabase RLS instead.
 */
const nextConfig: NextConfig = {
  reactCompiler: true,
  experimental: {
    // Menu photo uploads (Phase 3 M2) post a file to a Server Action: 5 MB file limit + form overhead.
    serverActions: { bodySizeLimit: "6mb" },
  },
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "*.supabase.co" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
