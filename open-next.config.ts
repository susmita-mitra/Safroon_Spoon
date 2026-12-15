import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Minimal OpenNext Cloudflare config (no incremental cache binding: pages are dynamic or static).
export default defineCloudflareConfig();
