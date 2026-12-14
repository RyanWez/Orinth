import { z } from "zod";
import { parseEnv } from "./parse";

export const dbEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
});

export type DbEnv = z.infer<typeof dbEnvSchema>;

export function parseDbEnv(source: Record<string, string | undefined>): DbEnv {
  return parseEnv(dbEnvSchema, source);
}
