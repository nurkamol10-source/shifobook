import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Bot, InputFile } from 'grammy';
import type { InlineKeyboardMarkup } from 'grammy/types';

const MIN_SEND_INTERVAL_MS = 40; // ~25 messages/second ceiling

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Thin, rate-limited wrapper around grammY. Bot API sends are disabled unless
 * `TELEGRAM_SEND_ENABLED=true`, so local development and tests never hit the
 * network. Phone numbers are never logged.
 */
@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);
  private readonly sendEnabled: boolean;
  private readonly maxPerSecond: number;
  private nextSendAt = 0;
  readonly bot: Bot;

  constructor(configService: ConfigService) {
    this.sendEnabled = configService.get<boolean>('TELEGRAM_SEND_ENABLED') ?? false;
    this.maxPerSecond = Number(configService.get<string>('TELEGRAM_MAX_MSG_PER_SEC') ?? 25);
    this.bot = new Bot(configService.getOrThrow<string>('BOT_TOKEN'), {
      client: { canUseWebhookReply: () => false },
    });
    this.bot.catch((error) => {
      this.logger.error(`Telegram handler failed: ${error.message}`);
    });
  }

  get enabled(): boolean {
    return this.sendEnabled;
  }

  private async throttle(): Promise<void> {
    const interval = Math.max(MIN_SEND_INTERVAL_MS, Math.ceil(1000 / this.maxPerSecond));
    const now = Date.now();
    const wait = Math.max(0, this.nextSendAt - now);
    this.nextSendAt = Math.max(now, this.nextSendAt) + interval;
    if (wait > 0) {
      await sleep(wait);
    }
  }

  private async withRetry<T>(label: string, action: () => Promise<T>): Promise<T | null> {
    if (!this.sendEnabled) {
      this.logger.debug(`Telegram mock: ${label}`);
      return null;
    }

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        await this.throttle();
        return await action();
      } catch {
        if (attempt === 5) {
          // Dead-letter alerting is wired to the logger in this phase.
          this.logger.error(`Telegram send failed after 5 attempts (${label})`);
          return null;
        }
        await sleep(250 * 2 ** (attempt - 1));
      }
    }
    return null;
  }

  async sendMessage(
    chatId: string | number,
    text: string,
    replyMarkup?: InlineKeyboardMarkup,
  ): Promise<boolean> {
    const result = await this.withRetry('message', () =>
      this.bot.api.sendMessage(chatId, text, {
        parse_mode: 'HTML',
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    );
    return result !== null || !this.sendEnabled;
  }

  async sendDocument(chatId: string | number, url: string, caption: string): Promise<boolean> {
    const result = await this.withRetry('document', () =>
      this.bot.api.sendDocument(chatId, new InputFile(url), {
        caption,
        parse_mode: 'HTML',
      }),
    );
    return result !== null || !this.sendEnabled;
  }

  async answerCallback(callbackQueryId: string, text: string): Promise<void> {
    await this.withRetry('callback', () =>
      this.bot.api.answerCallbackQuery(callbackQueryId, { text }),
    );
  }
}
