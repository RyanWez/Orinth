import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  transpilePackages: ["@orinth/ui", "@orinth/auth", "@orinth/config", "@orinth/types"],
};

export default nextConfig;
