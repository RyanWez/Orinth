import { Bot, InlineKeyboard } from "grammy";
import { APP_NAME } from "@orinth/config";

export interface CreateBotOptions {
  token: string;
  miniAppUrl: string;
}

export function createBot(options: CreateBotOptions) {
  const bot = new Bot(options.token);

  bot.command("start", async (ctx) => {
    const keyboard = new InlineKeyboard().webApp(`Open ${APP_NAME} Store`, options.miniAppUrl);
    await ctx.reply(
      `Welcome to ${APP_NAME}! Browse gaming top-ups and premium subscriptions directly in our Mini App.`,
      { reply_markup: keyboard },
    );
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(
      `${APP_NAME} Bot Commands:\n/start - Launch storefront Mini App\n/help - Show available commands`,
    );
  });

  bot.catch((error) => {
    console.error("Unhandled Telegram bot error:", error.error);
  });

  return bot;
}
