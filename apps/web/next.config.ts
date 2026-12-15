import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "resell.codes",
        pathname: "/api/media/**",
      },
    ],
  },
  transpilePackages: ["@orinth/ui", "@orinth/auth", "@orinth/config", "@orinth/types"],
};

export default nextConfig;
