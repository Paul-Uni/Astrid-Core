import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { STATIC_HEADERS } from "./src/core/server/securityHeaders";

const nextConfig: NextConfig = {
  // Standalone server: `next build` writes a self-contained Node server to
  // .next/standalone (only the node_modules it needs). That's what runs in the
  // Docker image on the Pi. A server is required for the login: the session
  // check has to happen before any /core page leaves the machine (docs/CORE.md).
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  // Native SQLite driver: load it from node_modules at runtime instead of bundling it.
  serverExternalPackages: ["better-sqlite3"],
  // Dev only: lets a phone on the home Wi-Fi load the dev server at this PC's LAN address.
  allowedDevOrigins: ["192.168.178.20"],
  images: {
    // Kept from the static-export days: images are served as-is, so the
    // container needs no image optimizer (sharp) on the Pi.
    unoptimized: true,
  },
  // The design kit folder has no page of its own: its address opens the demo.
  async redirects() {
    return [
      { source: "/materials/design-kit", destination: "/materials/design-kit/demo.html", permanent: false },
    ];
  },
  // Security headers on every response (the CSP is added per request in src/proxy.ts).
  async headers() {
    return [
      { source: "/:path*", headers: STATIC_HEADERS },
      // The file name carries a hash of its content (scripts/intro.mjs): keep it forever.
      { source: "/intro/:file", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default async function config(phase: string): Promise<NextConfig> {
  // Dev only: the front page intro has its own bundle, rebuild it whenever its sources change.
  // @ts-expect-error plain JavaScript, no types
  if (phase === PHASE_DEVELOPMENT_SERVER) (await import("./scripts/intro.mjs")).watch();
  return nextConfig;
}
