import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

export const JOB_QUEUES = {
  slotLockExpiry: 'slot_lock_expiry',
  reminders24h: 'appointment_reminders_24h',
  reminders2h: 'appointment_reminders_2h',
  waitlist: 'waitlist_notifications',
  telegram: 'telegram_messages',
} as const;

export type JobQueueName = (typeof JOB_QUEUES)[keyof typeof JOB_QUEUES];

export type TelegramMessageKind =
  | 'booking_confirmation'
  | 'booking_cancelled'
  | 'payment_receipt'
  | 'refund_required'
  | 'clinic_new_booking'
  | 'lab_result';

export interface TelegramMessageJob {
  kind: TelegramMessageKind;
  appointmentId?: string;
  labResultId?: string;
  chatId?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * All BullMQ producers. Jobs are idempotent by `jobId` and use bounded retention
 * so Redis cannot grow without limit.
 */
@Injectable()
export class JobsService implements OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private readonly redisUrl: string;
  private readonly queues = new Map<JobQueueName, Queue>();
  private readonly connections: Redis[] = [];

  constructor(configService: ConfigService) {
    this.redisUrl = configService.getOrThrow<string>('REDIS_URL');
  }

  private queue(name: JobQueueName): Queue {
    const existing = this.queues.get(name);
    if (existing) {
      return existing;
    }
    const connection = new Redis(this.redisUrl, { maxRetriesPerRequest: null });
    this.connections.push(connection);
    const queue = new Queue(name, { connection });
    this.queues.set(name, queue);
    return queue;
  }

  /** Used by WorkersModule to give each Worker its own blocking connection. */
  createConnection(): Redis {
    const connection = new Redis(this.redisUrl, { maxRetriesPerRequest: null });
    this.connections.push(connection);
    return connection;
  }

  async scheduleSlotExpiry(appointmentId: string, delayMs: number): Promise<void> {
    try {
      await this.queue(JOB_QUEUES.slotLockExpiry).add(
        'expire',
        { appointmentId },
        { delay: Math.max(0, delayMs), jobId: `expiry:${appointmentId}`, removeOnComplete: 1000 },
      );
    } catch (error) {
      this.logger.warn(`Could not enqueue slot expiry: ${(error as Error).message}`);
    }
  }

  async cancelSlotExpiry(appointmentId: string): Promise<void> {
    try {
      const job = await this.queue(JOB_QUEUES.slotLockExpiry).getJob(`expiry:${appointmentId}`);
      if (job) {
        await job.remove();
      }
    } catch {
      // The worker re-checks status, so a missed removal is harmless.
    }
  }

  async scheduleReminders(appointmentId: string, slotStartAt: Date): Promise<void> {
    const now = Date.now();
    const offsets: Array<[JobQueueName, number]> = [
      [JOB_QUEUES.reminders24h, 24 * 60 * 60 * 1000],
      [JOB_QUEUES.reminders2h, 2 * 60 * 60 * 1000],
    ];
    for (const [queueName, offset] of offsets) {
      const delay = slotStartAt.getTime() - offset - now;
      if (delay <= 0) {
        continue;
      }
      try {
        await this.queue(queueName).add(
          'remind',
          { appointmentId },
          {
            delay,
            jobId: `${queueName}:${appointmentId}`,
            removeOnComplete: 1000,
            attempts: 5,
            backoff: { type: 'exponential', delay: 30_000 },
          },
        );
      } catch (error) {
        this.logger.warn(`Could not enqueue reminder: ${(error as Error).message}`);
      }
    }
  }

  async cancelReminders(appointmentId: string): Promise<void> {
    for (const queueName of [JOB_QUEUES.reminders24h, JOB_QUEUES.reminders2h]) {
      try {
        const job = await this.queue(queueName).getJob(`${queueName}:${appointmentId}`);
        if (job) {
          await job.remove();
        }
      } catch {
        // Best effort: the worker re-checks appointment status before sending.
      }
    }
  }

  async notifyWaitlist(doctorId: string, targetDate: Date): Promise<void> {
    try {
      await this.queue(JOB_QUEUES.waitlist).add(
        'notify',
        { doctorId, targetDate: targetDate.toISOString() },
        {
          jobId: `waitlist:${doctorId}:${targetDate.toISOString()}:${Date.now()}`,
          removeOnComplete: 1000,
          attempts: 5,
          backoff: { type: 'exponential', delay: 10_000 },
        },
      );
    } catch (error) {
      this.logger.warn(`Could not enqueue waitlist notification: ${(error as Error).message}`);
    }
  }

  async enqueueTelegram(message: TelegramMessageJob): Promise<void> {
    const target = message.appointmentId ?? message.labResultId ?? message.chatId ?? 'global';
    try {
      await this.queue(JOB_QUEUES.telegram).add('send', message, {
        jobId: `tg:${message.kind}:${target}`,
        // Completed jobs are removed so a later legitimate event (reschedule,
        // a second refund notice) can enqueue the same kind again.
        removeOnComplete: true,
        attempts: 5,
        backoff: { type: 'exponential', delay: 5_000 },
      });
    } catch (error) {
      this.logger.warn(`Could not enqueue Telegram message: ${(error as Error).message}`);
    }
  }

  /** Delay helper keeps the 24h/2h constants out of call sites. */
  static reminderDelayMs(slotStartAt: Date, offsetDays: number): number {
    return slotStartAt.getTime() - offsetDays * DAY_MS - Date.now();
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([...this.queues.values()].map((queue) => queue.close()));
    await Promise.allSettled(
      this.connections.map((connection) =>
        connection.status === 'end' ? Promise.resolve() : connection.quit(),
      ),
    );
  }
}
