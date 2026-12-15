import type { NextConfig } from "next";

type RemotePattern = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>[number];

function buildMediaRemotePatterns(): RemotePattern[] {
  const patterns: RemotePattern[] = [];
  const seen = new Set<string>();

  const addUrl = (rawUrl: string | undefined, pathname: string) => {
    if (!rawUrl?.trim()) return;
    try {
      const parsed = new URL(rawUrl.trim());
      const protocol =
        parsed.protocol === "http:" ? "http" : parsed.protocol === "https:" ? "https" : null;
      if (!protocol) return;
      const key = `${protocol}:${parsed.hostname}:${parsed.port}:${pathname}`;
      if (seen.has(key)) return;
      seen.add(key);
      patterns.push({
        protocol,
        hostname: parsed.hostname,
        ...(parsed.port ? { port: parsed.port } : {}),
        pathname,
      });
    } catch {
      // Ignore malformed optional URL during config evaluation
    }
  };

  addUrl(process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000", "/media/**");
  addUrl(process.env.NEXT_PUBLIC_MEDIA_BASE_URL, "/**");

  if (process.env.NODE_ENV !== "production") {
    addUrl("http://localhost:4000", "/media/**");
    addUrl("http://127.0.0.1:4000", "/media/**");
  }

  return patterns;
}

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  images: {
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
    remotePatterns: buildMediaRemotePatterns(),
  },
  transpilePackages: ["@orinth/ui", "@orinth/auth", "@orinth/config", "@orinth/types"],
};

export default nextConfig;
