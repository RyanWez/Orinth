import type { NextConfig } from "next";

type RemotePattern = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>[number];

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "::1";
}

function buildMediaImageConfig(): {
  remotePatterns: RemotePattern[];
  allowLocalIp: boolean;
} {
  const patterns: RemotePattern[] = [];
  const seen = new Set<string>();
  let allowLocalIp = process.env.NODE_ENV !== "production";

  const addUrl = (rawUrl: string | undefined, pathname: string) => {
    if (!rawUrl?.trim()) return;
    try {
      const parsed = new URL(rawUrl.trim());
      const protocol =
        parsed.protocol === "http:" ? "http" : parsed.protocol === "https:" ? "https" : null;
      if (!protocol) return;
      if (isLoopbackHost(parsed.hostname)) {
        allowLocalIp = true;
      }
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

  return { remotePatterns: patterns, allowLocalIp };
}

const mediaImages = buildMediaImageConfig();

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  images: {
    dangerouslyAllowLocalIP: mediaImages.allowLocalIp,
    minimumCacheTTL: 3600,
    remotePatterns: mediaImages.remotePatterns,
  },
  transpilePackages: ["@orinth/ui", "@orinth/auth", "@orinth/config", "@orinth/types"],
};

export default nextConfig;
