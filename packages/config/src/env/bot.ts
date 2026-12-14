import { z } from "zod";
import { parseEnv } from "./parse";

export const botEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    TELEGRAM_BOT_TOKEN: z.string().min(1),
    TELEGRAM_BOT_MODE: z.enum(["polling", "webhook"]).default("polling"),
    TELEGRAM_WEBHOOK_URL: z.url().optional(),
    TELEGRAM_WEBHOOK_SECRET: z.string().min(1).optional(),
    TELEGRAM_MINI_APP_URL: z.url(),
    API_BASE_URL: z.url(),
  })
  .superRefine((env, ctx) => {
    if (env.TELEGRAM_BOT_MODE === "webhook" && !env.TELEGRAM_WEBHOOK_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["TELEGRAM_WEBHOOK_URL"],
        message: "TELEGRAM_WEBHOOK_URL is required when TELEGRAM_BOT_MODE is webhook",
      });
    }
  });

export type BotEnv = z.infer<typeof botEnvSchema>;

export function parseBotEnv(source: Record<string, string | undefined>): BotEnv {
  return parseEnv(botEnvSchema, source);
}
