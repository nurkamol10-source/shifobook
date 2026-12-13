import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Language, UserRole } from '@prisma/client';
import { formatTashkentTime, tashkentDateToUtcBounds, tashkentDateKey } from '@shifobook/shared';
import { Bot, type Context } from 'grammy';
import type { InlineKeyboardMarkup, Update } from 'grammy/types';
import { AppointmentsService } from '../appointments/appointments.service';
import { PrismaService } from '../../prisma/prisma.service';
import { botMessages, escapeHtml } from './bot-messages';
import { TelegramService } from './telegram.service';

const STAFF_ROLES: readonly UserRole[] = ['CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'SUPER_ADMIN'];

@Injectable()
export class TelegramBotService implements OnModuleInit {
  private readonly logger = new Logger(TelegramBotService.name);
  private readonly bot: Bot;
  private readonly miniAppUrl: string;

  constructor(
    private readonly telegramService: TelegramService,
    private readonly appointmentsService: AppointmentsService,
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    this.bot = telegramService.bot;
    this.miniAppUrl = configService.getOrThrow<string>('TELEGRAM_MINI_APP_URL');
  }

  onModuleInit(): void {
    this.registerHandlers();
  }

  async handleUpdate(update: Update): Promise<void> {
    await this.bot.handleUpdate(update);
  }

  private async languageForTelegramUser(telegramId: string): Promise<Language> {
    const user = await this.prisma.user.findUnique({
      where: { telegramId },
      select: { language: true },
    });
    return user?.language ?? 'UZ';
  }

  private webAppKeyboard(url: string, label: string): InlineKeyboardMarkup {
    return { inline_keyboard: [[{ text: label, web_app: { url } }]] };
  }

  private registerHandlers(): void {
    this.bot.command('start', async (ctx) => {
      const language = await this.languageForTelegramUser(String(ctx.from?.id ?? ''));
      const messages = botMessages(language);
      await ctx.reply(messages.start, {
        reply_markup: this.webAppKeyboard(this.miniAppUrl, messages.findDoctor),
      });
    });

    this.bot.command('staff', async (ctx) => {
      const staff = await this.findStaff(ctx);
      const messages = botMessages(staff?.language);
      if (!staff) {
        await ctx.reply(messages.notStaff);
        return;
      }
      await ctx.reply(
        "Buyruqlar: /today — bugungi navbat.\nКоманды: /today — очередь на сегодня.\nCommands: /today — today's queue.",
      );
    });

    this.bot.command('today', async (ctx) => {
      const staff = await this.findStaff(ctx);
      const messages = botMessages(staff?.language);
      if (!staff || !staff.clinicId) {
        await ctx.reply(messages.notStaff);
        return;
      }

      const { start, end } = tashkentDateToUtcBounds(tashkentDateKey(new Date()));
      const appointments = await this.prisma.appointment.findMany({
        where: {
          clinicId: staff.clinicId,
          slotStartAt: { gte: start, lt: end },
          status: { in: ['CONFIRMED', 'CHECKED_IN'] },
        },
        orderBy: { slotStartAt: 'asc' },
        select: {
          id: true,
          bookingCode: true,
          patientName: true,
          slotStartAt: true,
          doctor: { select: { fullName: true } },
        },
        take: 50,
      });

      if (appointments.length === 0) {
        await ctx.reply(messages.todayEmpty);
        return;
      }

      const lines = appointments.map(
        (appointment) =>
          `• ${formatTashkentTime(appointment.slotStartAt)} — ${escapeHtml(
            appointment.patientName,
          )} (${appointment.bookingCode}, ${escapeHtml(appointment.doctor.fullName)})`,
      );
      await ctx.reply(`${messages.todayHeader}\n${lines.join('\n')}`, { parse_mode: 'HTML' });
    });

    this.bot.on('callback_query:data', async (ctx) => {
      const data = ctx.callbackQuery.data;
      const [prefix, action, id, extra] = data.split(':');

      if (prefix === 'wl' && action && extra) {
        const url = `${this.miniAppUrl}/doctors/${action}?date=${encodeURIComponent(extra)}`;
        const language = await this.languageForTelegramUser(String(ctx.from.id));
        await ctx.answerCallbackQuery();
        await ctx.reply(botMessages(language).waitlistOpen, {
          reply_markup: this.webAppKeyboard(url, botMessages(language).findDoctor),
        });
        return;
      }

      if (prefix !== 'appt' || !action || !id) {
        await ctx.answerCallbackQuery();
        return;
      }

      const user = await this.prisma.user.findUnique({
        where: { telegramId: String(ctx.from.id) },
        select: { id: true, language: true },
      });
      const messages = botMessages(user?.language);

      if (!user) {
        await ctx.answerCallbackQuery({ text: messages.notFound });
        return;
      }

      if (action === 'confirm') {
        const owned = await this.prisma.appointment.findFirst({
          where: { id, patientId: user.id },
          select: { id: true },
        });
        await ctx.answerCallbackQuery({
          text: owned ? messages.confirmed : messages.notFound,
        });
        return;
      }

      if (action === 'reschedule') {
        const owned = await this.prisma.appointment.findFirst({
          where: { id, patientId: user.id },
          select: { id: true },
        });
        if (!owned) {
          await ctx.answerCallbackQuery({ text: messages.notFound });
          return;
        }
        await ctx.answerCallbackQuery();
        await ctx.reply(messages.reschedule, {
          reply_markup: this.webAppKeyboard(
            `${this.miniAppUrl}/bookings?reschedule=${encodeURIComponent(id)}`,
            messages.reschedule,
          ),
        });
        return;
      }

      if (action === 'cancel') {
        try {
          await this.appointmentsService.cancel(user.id, id, undefined, 'TELEGRAM');
          await ctx.answerCallbackQuery({ text: messages.cancelled });
          await ctx.reply(messages.cancelled);
        } catch (error) {
          if (error instanceof Error && !error.message.includes('not found')) {
            this.logger.warn(`Telegram cancellation failed: ${error.message}`);
          }
          await ctx.answerCallbackQuery({ text: messages.notFound });
        }
      }
    });
  }

  private async findStaff(
    ctx: Context,
  ): Promise<{ id: string; language: Language; clinicId: string | null } | null> {
    if (!ctx.from) {
      return null;
    }
    const user = await this.prisma.user.findUnique({
      where: { telegramId: String(ctx.from.id) },
      select: { id: true, language: true, role: true, clinicId: true },
    });
    if (!user || !STAFF_ROLES.includes(user.role)) {
      return null;
    }
    return { id: user.id, language: user.language, clinicId: user.clinicId };
  }
}
