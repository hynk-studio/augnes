import type { NextConfig } from "next";

const recoveryResponseHeaders = [
  { key: "Cache-Control", value: "no-store, max-age=0" },
  { key: "Pragma", value: "no-cache" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  // Supervised development must leave repository instructions intact.
  agentRules: false,
  // The supervised source UI also runs in development mode. Keep its bottom
  // navigation and GuideBrief button clear. Direct Next development keeps the badge.
  ...(process.env.AUGNES_RUNTIME_CHILD_ROLE === "ui" ? { devIndicators: false as const } : {}),
  // Runtime database and host paths can make Turbopack trace the checkout.
  // Exclude compiled source inputs and development material from file copies.
  // Keep runtime scripts, schemas and file-backed Codex fixtures traceable.
  outputFileTracingExcludes: {
    "/*": [
      "./app/**/*.ts",
      "./app/**/*.tsx",
      "./components/**/*.ts",
      "./components/**/*.tsx",
      "./lib/**/*.ts",
      "./types/**/*.ts",
      "./scripts/**/*.ts",
      "./scripts/test-*.mjs",
      "./docs/**/*.md",
      "./fixtures/release-*.sample.v0.1.json",
    ],
  },
  // Packaged runtime bytes are immutable. Next 16.4 promotes route seeds into
  // server/route-cache at runtime unless disk flushing is disabled. Keep its
  // bounded memory cache while preserving ordinary source-build behavior.
  experimental: {
    // Next 16.4 otherwise fetches advisory data during development startup.
    // Dependency changes and agent invocation require separate user authority.
    agentUpgrade: false,
    ...(process.env.AUGNES_PACKAGE_BUILD === "1" ? { isrFlushToDisk: false } : {}),
  },
  async headers() {
    return [
      {
        source: "/recovery",
        headers: recoveryResponseHeaders,
      },
    ];
  },
};

export default nextConfig;
