import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Allow the sandbox preview origin to load dev resources (HMR, chunks).
  // Production deployments do not use this — set NEXT_PUBLIC_SITE_URL instead.
  allowedDevOrigins: ["3000-i47mke7jeh535bb8h0t9n.e2b.app"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
