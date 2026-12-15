import { z } from "zod";
import { parseEnv } from "./parse";

function emptyToUndefined(value: string | undefined): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export const adminEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.preprocess(
    (val) => emptyToUndefined(typeof val === "string" ? val : undefined),
    z.url().default("http://localhost:3001"),
  ),
  NEXT_PUBLIC_API_URL: z.preprocess(
    (val) => emptyToUndefined(typeof val === "string" ? val : undefined),
    z.url().default("http://localhost:4000"),
  ),
  NEXT_PUBLIC_MEDIA_BASE_URL: z.preprocess(
    (val) => emptyToUndefined(typeof val === "string" ? val : undefined),
    z.url().optional(),
  ),
});

export type AdminEnv = z.infer<typeof adminEnvSchema>;

export function parseAdminEnv(source: Record<string, string | undefined>): AdminEnv {
  return parseEnv(adminEnvSchema, source);
}
