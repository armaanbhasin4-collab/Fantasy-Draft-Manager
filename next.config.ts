import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  reactStrictMode: true,
  turbopack: {},
  webpack: (config, { dev }) => {
    if (dev) {
      config.watchOptions = {
        ...(config.watchOptions ?? {}),
        ignored: ["**/node_modules/**", "**/.next/**", "**/.git/**", "**/.npm-cache/**", "**/coverage/**"]
      };
    }
    return config;
  }
};

export default nextConfig;
