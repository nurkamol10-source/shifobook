import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Language } from '@prisma/client';
import { formatTashkentTime, tashkentDateKey } from '@shifobook/shared';
import { Worker, type Job } from 'bullmq';
import {
  JOB_QUEUES,
  JobsService,
  type JobQueueName,
  type TelegramMessageJob,
} from './jobs.service';
import { AppointmentsService } from '../modules/appointments/appointments.service';
import { PrismaService } from '../prisma/prisma.service';
import { S3Service } from '../modules/storage/s3.service';
import { botMessages, escapeHtml } from '../modules/telegram/bot-messages';
import { TelegramService } from '../modules/telegram/telegram.service';

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

@Injectable()
export class JobsProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsProcessor.name);
  private readonly workers: Worker[] = [];
  private readonly enabled: boolean;
  private readonly patientAppUrl: string;

  constructor(
    configService: ConfigService,
    private readonly jobsService: JobsService,
    private readonly appointmentsService: AppointmentsService,
    private readonly prisma: PrismaService,
    private readonly telegramService: TelegramService,
    private readonly s3Service: S3Service,
  ) {
    this.enabled = configService.get<boolean>('JOBS_WORKERS_ENABLED') ?? true;
    this.patientAppUrl = configService.getOrThrow<string>('PATIENT_APP_URL');
  }

  onModuleInit(): void {
    if (!this.enabled) {
      this.logger.log('BullMQ workers disabled for this process');
      return;
    }

    const handlers: Array<[JobQueueName, (job: Job) => Promise<unknown>]> = [
      [JOB_QUEUES.slotLockExpiry, (job) => this.expireHold(job)],
      [JOB_QUEUES.reminders24h, (job) => this.sendReminder(job, 24)],
      [JOB_QUEUES.reminders2h, (job) => this.sendReminder(job, 2)],
      [JOB_QUEUES.waitlist, (job) => this.notifyWaitlist(job)],
      [JOB_QUEUES.telegram, (job) => this.sendTelegramJob(job)],
    ];

    for (const [name, handler] of handlers) {
      const worker = new Worker(name, handler, {
        connection: this.jobsService.createConnection(),
        concurrency: 5,
      });
      worker.on('failed', (job, error) => {
        this.logger.error(`Job ${name}:${job?.id ?? '?'} failed: ${error.message}`);
      });
      this.workers.push(worker);
    }
  }

  private async expireHold(job: Job): Promise<boolean> {
    const appointmentId = String(job.data?.appointmentId ?? '');
    if (!appointmentId) {
      return false;
    }
    return this.appointmentsService.expirePendingHold(appointmentId);
  }

  private async sendReminder(job: Job, hours: number): Promise<void> {
    const appointmentId = String(job.data?.appointmentId ?? '');
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { select: { telegramId: true, language: true } },
        doctor: { select: { fullName: true } },
        clinic: { select: { nameUz: true, nameRu: true } },
      },
    });
    if (
      !appointment ||
      !appointment.patient.telegramId ||
      !['CONFIRMED', 'CHECKED_IN'].includes(appointment.status)
    ) {
      return;
    }

    const messages = botMessages(appointment.patient.language);
    const template = hours === 24 ? messages.reminder24h : messages.reminder2h;
    const text = fill(template, {
      time: formatTashkentTime(appointment.slotStartAt),
      doctor: escapeHtml(appointment.doctor.fullName),
      clinic: escapeHtml(appointment.clinic.nameUz),
    });

    await this.telegramService.sendMessage(appointment.patient.telegramId, text, {
      inline_keyboard: [
        [
          { text: messages.confirm, callback_data: `appt:confirm:${appointment.id}` },
          { text: messages.reschedule, callback_data: `appt:reschedule:${appointment.id}` },
        ],
        [{ text: messages.cancel, callback_data: `appt:cancel:${appointment.id}` }],
      ],
    });
  }

  private async notifyWaitlist(job: Job): Promise<void> {
    const doctorId = String(job.data?.doctorId ?? '');
    const targetDate = new Date(String(job.data?.targetDate ?? ''));
    if (!doctorId || Number.isNaN(targetDate.getTime())) {
      return;
    }

    const entries = await this.prisma.waitlistEntry.findMany({
      where: { doctorId, targetDate, notified: false },
      include: {
        patient: { select: { telegramId: true, language: true } },
        doctor: { select: { fullName: true } },
      },
      take: 100,
    });

    const dateKey = tashkentDateKey(targetDate);
    for (const entry of entries) {
      if (entry.patient.telegramId) {
        const messages = botMessages(entry.patient.language);
        await this.telegramService.sendMessage(
          entry.patient.telegramId,
          `${messages.waitlistOpen} ${escapeHtml(entry.doctor.fullName)}`,
          {
            inline_keyboard: [
              [
                {
                  text: messages.findDoctor,
                  callback_data: `wl:${doctorId}:${dateKey}`,
                },
              ],
            ],
          },
        );
      }
      await this.prisma.waitlistEntry.update({
        where: { id: entry.id },
        data: { notified: true },
      });
    }
  }

  private async sendTelegramJob(job: Job): Promise<void> {
    const message = job.data as TelegramMessageJob;
    switch (message.kind) {
      case 'booking_confirmation':
        return this.sendBookingCard(message.appointmentId);
      case 'payment_receipt':
        return this.sendReceipt(message.appointmentId);
      case 'booking_cancelled':
        return this.sendCancelled(message.appointmentId);
      case 'refund_required':
        return this.sendRefund(message.appointmentId);
      case 'clinic_new_booking':
        return this.notifyClinic(message.appointmentId);
      case 'lab_result':
        return this.sendLabResult(message.labResultId);
      default:
        return;
    }
  }

  private async appointmentContext(appointmentId: string | undefined) {
    if (!appointmentId) {
      return null;
    }
    return this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { select: { telegramId: true, language: true } },
        doctor: { select: { fullName: true } },
        clinic: { select: { nameUz: true, nameRu: true } },
        branch: { select: { addressUz: true, addressRu: true } },
      },
    });
  }

  private language(language: Language | undefined): Language {
    return language ?? 'UZ';
  }

  private async sendBookingCard(appointmentId: string | undefined): Promise<void> {
    const appointment = await this.appointmentContext(appointmentId);
    if (
      !appointment ||
      !appointment.patient.telegramId ||
      !['CONFIRMED', 'CHECKED_IN'].includes(appointment.status)
    ) {
      return;
    }
    const messages = botMessages(this.language(appointment.patient.language));
    const text = fill(messages.bookingCard, {
      code: appointment.bookingCode,
      doctor: escapeHtml(appointment.doctor.fullName),
      clinic: escapeHtml(appointment.clinic.nameUz),
      address: escapeHtml(appointment.branch.addressUz),
      time: `${tashkentDateKey(appointment.slotStartAt)} ${formatTashkentTime(appointment.slotStartAt)}`,
    });
    await this.telegramService.sendMessage(appointment.patient.telegramId, text, {
      inline_keyboard: [
        [{ text: messages.cancel, callback_data: `appt:cancel:${appointment.id}` }],
      ],
    });
  }

  private async sendReceipt(appointmentId: string | undefined): Promise<void> {
    const appointment = await this.appointmentContext(appointmentId);
    if (!appointment || !appointment.patient.telegramId || appointment.paymentStatus !== 'PAID') {
      return;
    }
    const messages = botMessages(this.language(appointment.patient.language));
    await this.telegramService.sendMessage(
      appointment.patient.telegramId,
      fill(messages.paymentReceived, { code: appointment.bookingCode }),
    );
  }

  private async sendCancelled(appointmentId: string | undefined): Promise<void> {
    const appointment = await this.appointmentContext(appointmentId);
    if (!appointment || !appointment.patient.telegramId) {
      return;
    }
    const messages = botMessages(this.language(appointment.patient.language));
    await this.telegramService.sendMessage(appointment.patient.telegramId, messages.cancelled);
  }

  private async sendRefund(appointmentId: string | undefined): Promise<void> {
    const appointment = await this.appointmentContext(appointmentId);
    if (!appointment || !appointment.patient.telegramId) {
      return;
    }
    const messages = botMessages(this.language(appointment.patient.language));
    await this.telegramService.sendMessage(appointment.patient.telegramId, messages.refundIssued, {
      inline_keyboard: [
        [
          {
            text: messages.findDoctor,
            url: `${this.patientAppUrl.replace(/\/+$/, '')}/book`,
          },
        ],
      ],
    });
  }

  private async notifyClinic(appointmentId: string | undefined): Promise<void> {
    const appointment = await this.appointmentContext(appointmentId);
    if (!appointment) {
      return;
    }
    const staff = await this.prisma.user.findMany({
      where: {
        clinicId: appointment.clinicId,
        telegramId: { not: null },
        role: { in: ['CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR'] },
      },
      select: { telegramId: true, language: true },
      take: 20,
    });

    for (const member of staff) {
      if (!member.telegramId) {
        continue;
      }
      const messages = botMessages(this.language(member.language));
      await this.telegramService.sendMessage(
        member.telegramId,
        fill(messages.newBooking, {
          code: appointment.bookingCode,
          time: `${tashkentDateKey(appointment.slotStartAt)} ${formatTashkentTime(appointment.slotStartAt)}`,
          doctor: escapeHtml(appointment.doctor.fullName),
        }),
      );
    }
  }

  private async sendLabResult(labResultId: string | undefined): Promise<void> {
    if (!labResultId) {
      return;
    }
    const lab = await this.prisma.labResult.findUnique({
      where: { id: labResultId },
      include: {
        patient: { select: { telegramId: true, language: true } },
        clinic: { select: { nameUz: true, nameRu: true } },
      },
    });
    if (!lab || !lab.patient.telegramId) {
      return;
    }
    const url = await this.s3Service.presignGet(lab.s3Key);
    const sent = await this.telegramService.sendDocument(
      lab.patient.telegramId,
      url,
      `${lab.titleUz} / ${lab.titleRu} — ${lab.clinic.nameUz}`,
    );
    if (sent) {
      await this.prisma.labResult.update({
        where: { id: lab.id },
        data: { pushedToTg: true },
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled(this.workers.map((worker) => worker.close()));
  }
}
