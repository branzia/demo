import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // enables forbidden() / unauthorized() for permission checks
    authInterrupts: true,
    serverActions: {
      bodySizeLimit: "10mb", // product photos and design uploads
    },
  },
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
