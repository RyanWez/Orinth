import "dotenv/config";
import { parseBotEnv } from "@orinth/config";
import { createBot } from "./bot";

async function main() {
  const env = parseBotEnv(process.env);
  const bot = createBot({
    token: env.TELEGRAM_BOT_TOKEN,
    miniAppUrl: env.TELEGRAM_MINI_APP_URL,
  });

  if (env.TELEGRAM_BOT_MODE === "polling") {
    console.log("Starting Orinth Telegram bot in polling mode...");
    void bot.start({
      onStart: (botInfo) => {
        console.log(`Telegram bot @${botInfo.username} is running.`);
      },
    });
  } else {
    console.log(
      `Orinth Telegram bot initialized in webhook mode (${env.TELEGRAM_WEBHOOK_URL ?? "unconfigured"}).`,
    );
  }

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, stopping Telegram bot...`);
    await bot.stop();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error) => {
  console.error("Failed to start Telegram bot:", error);
  process.exit(1);
});
