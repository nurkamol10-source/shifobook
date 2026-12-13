import { randomInt } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Prisma,
  type AppointmentStatus,
  type DoctorService,
  type PaymentProvider,
} from '@prisma/client';
import {
  formatTashkentTime,
  tashkentDateKey,
  tashkentDateToUtcBounds,
  type AppointmentDto,
  type AppointmentListResponse,
  type CreateAppointmentInput,
  type CreateAppointmentResponse,
  type DoctorSlot,
  type RescheduleAppointmentInput,
} from '@shifobook/shared';
import { AppError } from '../../common/errors/app-error';
import { isSlotConflict, isUniqueViolation } from '../../common/prisma-errors';
import { SlotLockService } from '../../common/slot-lock.service';
import { JobsService } from '../../jobs/jobs.service';
import { PrismaService } from '../../prisma/prisma.service';
import { DoctorsService } from '../doctors/doctors.service';
import { buildClickCheckoutUrl, buildPaymeCheckoutUrl } from '../payments/checkout-url';

const BOOKING_RETRIES = 5;
const ALTERNATIVE_SLOTS = 3;
const ACTIVE_STATUSES: readonly AppointmentStatus[] = ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'];
const TERMINAL_STATUSES: readonly AppointmentStatus[] = [
  'CANCELLED_BY_PATIENT',
  'CANCELLED_BY_CLINIC',
  'NO_SHOW',
  'EXPIRED',
];

const appointmentInclude = {
  doctor: { select: { id: true, fullName: true } },
  clinic: { select: { id: true, nameUz: true, nameRu: true } },
  branch: {
    select: { id: true, nameUz: true, nameRu: true, addressUz: true, addressRu: true },
  },
  service: { select: { id: true, nameUz: true, nameRu: true } },
} satisfies Prisma.AppointmentInclude;

type AppointmentRow = Prisma.AppointmentGetPayload<{ include: typeof appointmentInclude }>;

export interface CancelResult {
  appointment: AppointmentDto;
  refunded: boolean;
}

interface CreateAppointmentContext {
  doctor: Prisma.DoctorGetPayload<{
    include: {
      clinic: true;
      branch: true;
      services: true;
    };
  }>;
  service: DoctorService;
  amountTiyin: bigint;
  slotEndAt: Date;
}

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);
  private readonly paymentHoldMinutes: number;
  private readonly freeCancellationHours: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly doctorsService: DoctorsService,
    private readonly slotLockService: SlotLockService,
    private readonly jobsService: JobsService,
  ) {
    this.paymentHoldMinutes = Number(this.configService.get<string>('PAYMENT_HOLD_MINUTES') ?? 10);
    this.freeCancellationHours = Number(
      this.configService.get<string>('CANCELLATION_FREE_WINDOW_HOURS') ?? 4,
    );
  }

  /**
   * Booking flow (§5.3): Redis pre-lock → authoritative DB re-check → insert.
   * The partial unique index `uniq_active_doctor_slot` is the hard guardrail.
   */
  async create(
    patientId: string,
    input: CreateAppointmentInput,
  ): Promise<CreateAppointmentResponse> {
    if (!['AT_CLINIC', 'PAYME', 'CLICK'].includes(input.paymentProvider)) {
      throw new AppError(
        400,
        'PAYMENT_PROVIDER_NOT_SUPPORTED',
        'This payment provider is not available yet',
      );
    }

    const context = await this.loadBookingContext(input);
    const requestedStart = new Date(input.slotStartAt);
    if (Number.isNaN(requestedStart.getTime())) {
      throw new AppError(400, 'INVALID_SLOT_TIME', 'The slot time is invalid');
    }

    await this.assertSlotIsBookable(context.doctor.id, requestedStart);

    const lockToken = await this.safeAcquire(context.doctor.id, requestedStart);
    if (lockToken === null) {
      throw await this.slotConflict(
        context.doctor.id,
        requestedStart,
        'SLOT_LOCKED',
        'This slot is being booked by another patient',
      );
    }

    try {
      const appointment = await this.insertWithUniqueCode(patientId, input, context);
      const dto = this.toDto(appointment);
      await this.afterCreated(appointment);

      let checkout = null;
      if (appointment.paymentProvider === 'PAYME') {
        checkout = {
          provider: 'PAYME' as const,
          url: buildPaymeCheckoutUrl(this.configService, {
            appointmentId: appointment.id,
            bookingCode: appointment.bookingCode,
            amountTiyin: appointment.priceTiyin,
          }),
          amountTiyin: appointment.priceTiyin.toString(),
          expiresAt: (appointment.holdExpiresAt ?? new Date()).toISOString(),
        };
      } else if (appointment.paymentProvider === 'CLICK') {
        checkout = {
          provider: 'CLICK' as const,
          url: buildClickCheckoutUrl(this.configService, {
            appointmentId: appointment.id,
            bookingCode: appointment.bookingCode,
            amountTiyin: appointment.priceTiyin,
          }),
          amountTiyin: appointment.priceTiyin.toString(),
          expiresAt: (appointment.holdExpiresAt ?? new Date()).toISOString(),
        };
      }

      return { appointment: dto, checkout };
    } catch (error) {
      if (isSlotConflict(error)) {
        throw await this.slotConflict(
          context.doctor.id,
          requestedStart,
          'SLOT_TAKEN',
          'This slot was just booked by another patient',
        );
      }
      throw error;
    } finally {
      await this.slotLockService.release(context.doctor.id, requestedStart, lockToken);
    }
  }

  async listMine(patientId: string): Promise<AppointmentListResponse> {
    const now = new Date();
    const rows = await this.prisma.appointment.findMany({
      where: { patientId },
      include: appointmentInclude,
      orderBy: { slotStartAt: 'asc' },
      take: 200,
    });

    const upcoming: AppointmentDto[] = [];
    const past: AppointmentDto[] = [];
    for (const row of rows) {
      const isTerminal = TERMINAL_STATUSES.includes(row.status);
      if (!isTerminal && row.slotStartAt.getTime() >= now.getTime()) {
        upcoming.push(this.toDto(row));
      } else {
        past.push(this.toDto(row));
      }
    }
    past.reverse();
    return { upcoming, past };
  }

  async getMine(patientId: string, appointmentId: string): Promise<AppointmentDto> {
    const row = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, patientId },
      include: appointmentInclude,
    });
    if (!row) {
      throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
    }
    return this.toDto(row);
  }

  /** Atomic move; the old slot frees only when the new slot is secured. */
  async reschedule(
    patientId: string,
    appointmentId: string,
    input: RescheduleAppointmentInput,
  ): Promise<AppointmentDto> {
    const current = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, patientId },
      include: { paymentTx: true },
    });
    if (!current) {
      throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
    }
    if (TERMINAL_STATUSES.includes(current.status) || current.status === 'COMPLETED') {
      throw new AppError(409, 'APPOINTMENT_NOT_RESCHEDULABLE', 'This appointment cannot be moved');
    }
    if (!this.isFreeChangeWindow(current.slotStartAt)) {
      throw new AppError(
        409,
        'RESCHEDULE_WINDOW_CLOSED',
        `Rescheduling is only allowed more than ${this.freeCancellationHours} hours before the visit`,
      );
    }

    const newStart = new Date(input.slotStartAt);
    if (Number.isNaN(newStart.getTime()) || newStart.getTime() === current.slotStartAt.getTime()) {
      throw new AppError(400, 'INVALID_SLOT_TIME', 'Choose a different valid slot');
    }
    await this.assertSlotIsBookable(current.doctorId, newStart);

    const lockToken = await this.safeAcquire(current.doctorId, newStart);
    if (lockToken === null) {
      throw await this.slotConflict(
        current.doctorId,
        newStart,
        'SLOT_LOCKED',
        'This slot is being booked by another patient',
      );
    }

    try {
      const durationMs = current.slotEndAt.getTime() - current.slotStartAt.getTime();
      const updated = await this.prisma.$transaction(async (tx) => {
        await this.expireStaleHoldAt(tx, current.doctorId, newStart);
        await this.assertNoClash(tx, current.doctorId, newStart, current.id);

        return tx.appointment.update({
          where: { id: current.id },
          data: {
            slotStartAt: newStart,
            slotEndAt: new Date(newStart.getTime() + durationMs),
            ...(current.status === 'PENDING_PAYMENT'
              ? { holdExpiresAt: this.holdDeadline(10) }
              : {}),
          },
          include: appointmentInclude,
        });
      });

      await this.jobsService.cancelReminders(current.id);
      await this.jobsService.cancelSlotExpiry(current.id);
      await this.afterCreated(updated);
      return this.toDto(updated);
    } catch (error) {
      if (isSlotConflict(error)) {
        throw await this.slotConflict(
          current.doctorId,
          newStart,
          'SLOT_TAKEN',
          'The new slot was just taken',
        );
      }
      throw error;
    } finally {
      await this.slotLockService.release(current.doctorId, newStart, lockToken);
    }
  }

  /** Cancel + policy refund (>4h free) + immediate waitlist ping. */
  async cancel(
    patientId: string,
    appointmentId: string,
    reason?: string,
    source: 'PATIENT' | 'TELEGRAM' = 'PATIENT',
  ): Promise<CancelResult> {
    const current = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, patientId },
      include: { paymentTx: true },
    });
    if (!current) {
      throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
    }
    if (TERMINAL_STATUSES.includes(current.status) || current.status === 'COMPLETED') {
      throw new AppError(
        409,
        'APPOINTMENT_NOT_CANCELLABLE',
        'This appointment cannot be cancelled',
      );
    }

    const freeWindow = this.isFreeChangeWindow(current.slotStartAt);
    const wasPaid = current.paymentStatus === 'PAID' || current.paymentTx?.status === 'PAID';
    const refunded = wasPaid && freeWindow;

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.appointment.update({
        where: { id: current.id },
        data: {
          status: 'CANCELLED_BY_PATIENT',
          cancellationNote: reason?.slice(0, 500) ?? `Cancelled via ${source}`,
          ...(refunded
            ? { paymentStatus: 'REFUNDED' }
            : current.paymentStatus === 'PENDING'
              ? { paymentStatus: 'FAILED' }
              : {}),
        },
        include: appointmentInclude,
      });

      if (current.paymentTx) {
        await tx.paymentTransaction.update({
          where: { id: current.paymentTx.id },
          data: {
            status: refunded
              ? 'REFUNDED'
              : current.paymentTx.status === 'PENDING'
                ? 'FAILED'
                : current.paymentTx.status,
            ...(refunded ? { cancelledAt: new Date() } : {}),
          },
        });
      }
      return next;
    });

    await this.jobsService.cancelReminders(current.id);
    await this.jobsService.cancelSlotExpiry(current.id);
    await this.notifyWaitlist(current.doctorId, current.slotStartAt);
    await this.jobsService.enqueueTelegram({
      kind: refunded ? 'refund_required' : 'booking_cancelled',
      appointmentId: current.id,
    });

    return { appointment: this.toDto(updated), refunded };
  }

  /**
   * BullMQ `slot_lock_expiry` worker entry point. Uses a conditional update so a
   * payment racing at the 10:00 boundary always wins.
   */
  async expirePendingHold(appointmentId: string): Promise<boolean> {
    const now = new Date();
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { paymentTx: true },
    });
    if (!appointment || appointment.status !== 'PENDING_PAYMENT') {
      return false;
    }
    if (appointment.holdExpiresAt && appointment.holdExpiresAt.getTime() > now.getTime()) {
      return false;
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.appointment.updateMany({
        where: { id: appointmentId, status: 'PENDING_PAYMENT' },
        data: { status: 'EXPIRED', paymentStatus: 'FAILED' },
      });
      if (updated.count === 0) {
        return false;
      }
      if (appointment.paymentTx) {
        await tx.paymentTransaction.updateMany({
          where: { id: appointment.paymentTx.id, status: 'PENDING' },
          data: { status: 'FAILED' },
        });
      }
      return true;
    });

    if (result) {
      await this.notifyWaitlist(appointment.doctorId, appointment.slotStartAt);
    }
    return result;
  }

  /**
   * Called after a payment webhook confirmed an appointment. Safe to call more
   * than once: it only enqueues side effects when the row is `CONFIRMED`.
   */
  async afterPaymentConfirmed(appointmentId: string): Promise<void> {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      select: { id: true, status: true, slotStartAt: true, bookingCode: true },
    });
    if (!appointment || appointment.status !== 'CONFIRMED') {
      return;
    }
    await this.jobsService.cancelSlotExpiry(appointment.id);
    await this.jobsService.scheduleReminders(appointment.id, appointment.slotStartAt);
    await this.jobsService.enqueueTelegram({
      kind: 'payment_receipt',
      appointmentId: appointment.id,
    });
    await this.jobsService.enqueueTelegram({
      kind: 'booking_confirmation',
      appointmentId: appointment.id,
    });
    await this.jobsService.enqueueTelegram({
      kind: 'clinic_new_booking',
      appointmentId: appointment.id,
    });
  }

  async notifyWaitlist(doctorId: string, slotStartAt: Date): Promise<void> {
    const targetDate = tashkentDateToUtcBounds(tashkentDateKey(slotStartAt)).start;
    await this.jobsService.notifyWaitlist(doctorId, targetDate);
  }

  /** Next three open slots for 409 conflict responses. */
  async alternativeSlots(doctorId: string, dateKey: string): Promise<DoctorSlot[]> {
    try {
      const response = await this.doctorsService.getSlotsForDate(doctorId, dateKey);
      return response.slots.slice(0, ALTERNATIVE_SLOTS);
    } catch {
      return [];
    }
  }

  private async loadBookingContext(
    input: CreateAppointmentInput,
  ): Promise<CreateAppointmentContext> {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: input.doctorId },
      include: {
        clinic: true,
        branch: true,
        services: true,
      },
    });
    if (!doctor || !doctor.isActive || !doctor.clinic.isActive) {
      throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Doctor not found');
    }

    const service = doctor.services.find((item) => item.id === input.serviceId);
    if (!service) {
      throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found for this doctor');
    }
    if (service.priceTiyin <= 0n) {
      throw new AppError(409, 'INVALID_SERVICE_PRICE', 'This service has no fixed price');
    }
    if (input.visitType === 'HOME_VISIT' && !service.isHomeVisitAvailable) {
      throw new AppError(
        409,
        'HOME_VISIT_UNAVAILABLE',
        'Home visits are not available for this service',
      );
    }

    const homeFee = input.visitType === 'HOME_VISIT' ? (service.homeVisitFeeTiyin ?? 0n) : 0n;
    const amountTiyin = service.priceTiyin + homeFee;
    const requestedStart = new Date(input.slotStartAt);
    // Booking grid is owned by the doctor's slotDurationMin; services inherit it.
    const durationMs = Math.max(5, doctor.slotDurationMin) * 60_000;

    return {
      doctor,
      service,
      amountTiyin,
      slotEndAt: new Date(requestedStart.getTime() + durationMs),
    };
  }

  private async assertSlotIsBookable(doctorId: string, slotStartAt: Date): Promise<void> {
    const dateKey = tashkentDateKey(slotStartAt);
    const response = await this.doctorsService.getSlotsForDate(doctorId, dateKey);
    const match = response.slots.find((slot) => slot.startAt === slotStartAt.toISOString());
    if (!match) {
      throw await this.slotConflict(
        doctorId,
        slotStartAt,
        'SLOT_UNAVAILABLE',
        'This slot is not available on the doctor schedule',
      );
    }
  }

  private async insertWithUniqueCode(
    patientId: string,
    input: CreateAppointmentInput,
    context: CreateAppointmentContext,
  ): Promise<AppointmentRow> {
    const slotStartAt = new Date(input.slotStartAt);
    let lastError: unknown;

    for (let attempt = 0; attempt < BOOKING_RETRIES; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          // A stale PENDING_PAYMENT row still matches the partial unique index
          // even though slot generation ignores it. Expire it first.
          await this.expireStaleHoldAt(tx, context.doctor.id, slotStartAt);
          await this.assertNoClash(tx, context.doctor.id, slotStartAt);

          const online = input.paymentProvider === 'PAYME' || input.paymentProvider === 'CLICK';
          const holdExpiresAt = online ? this.holdDeadline(this.paymentHoldMinutes) : null;
          const status: AppointmentStatus = online ? 'PENDING_PAYMENT' : 'CONFIRMED';

          const appointment = await tx.appointment.create({
            data: {
              bookingCode: this.generateBookingCode(),
              acquisitionSource: input.acquisitionSource,
              patientId,
              patientName: input.patientName,
              patientPhone: input.patientPhone,
              clinicId: context.doctor.clinicId,
              branchId: context.doctor.branchId,
              doctorId: context.doctor.id,
              serviceId: context.service.id,
              slotStartAt,
              slotEndAt: context.slotEndAt,
              visitType: input.visitType,
              homeAddress: input.visitType === 'HOME_VISIT' ? (input.homeAddress ?? null) : null,
              homeLat: input.visitType === 'HOME_VISIT' ? (input.homeLat ?? null) : null,
              homeLng: input.visitType === 'HOME_VISIT' ? (input.homeLng ?? null) : null,
              priceTiyin: context.amountTiyin,
              status,
              paymentProvider: input.paymentProvider as PaymentProvider,
              paymentStatus: online ? 'PENDING' : 'UNPAID',
              holdExpiresAt,
            },
            include: appointmentInclude,
          });

          if (online) {
            await tx.paymentTransaction.create({
              data: {
                appointmentId: appointment.id,
                provider: input.paymentProvider as PaymentProvider,
                amountTiyin: context.amountTiyin,
                status: 'PENDING',
              },
            });
          }

          return appointment;
        });
      } catch (error) {
        lastError = error;
        if (isUniqueViolation(error, 'bookingCode')) {
          continue;
        }
        throw error;
      }
    }

    this.logger.error(`Could not allocate a unique booking code: ${String(lastError)}`);
    throw new AppError(500, 'BOOKING_CODE_EXHAUSTED', 'Could not create a booking code');
  }

  private async expireStaleHoldAt(
    tx: Prisma.TransactionClient,
    doctorId: string,
    slotStartAt: Date,
  ): Promise<void> {
    await tx.appointment.updateMany({
      where: {
        doctorId,
        slotStartAt,
        status: 'PENDING_PAYMENT',
        holdExpiresAt: { lte: new Date() },
      },
      data: { status: 'EXPIRED', paymentStatus: 'FAILED' },
    });
  }

  private async assertNoClash(
    tx: Prisma.TransactionClient,
    doctorId: string,
    slotStartAt: Date,
    excludeAppointmentId?: string,
  ): Promise<void> {
    const clash = await tx.appointment.findFirst({
      where: {
        doctorId,
        slotStartAt,
        ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
        OR: [
          { status: { in: [...ACTIVE_STATUSES] } },
          {
            status: 'PENDING_PAYMENT',
            OR: [{ holdExpiresAt: null }, { holdExpiresAt: { gt: new Date() } }],
          },
        ],
      },
      select: { id: true },
    });
    if (clash) {
      throw new AppError(409, 'SLOT_TAKEN', 'This slot is already booked');
    }
  }

  private async afterCreated(appointment: AppointmentRow): Promise<void> {
    if (appointment.status === 'PENDING_PAYMENT' && appointment.holdExpiresAt) {
      await this.jobsService.scheduleSlotExpiry(
        appointment.id,
        appointment.holdExpiresAt.getTime() - Date.now(),
      );
      return;
    }
    if (appointment.status === 'CONFIRMED') {
      await this.jobsService.scheduleReminders(appointment.id, appointment.slotStartAt);
      await this.jobsService.enqueueTelegram({
        kind: 'booking_confirmation',
        appointmentId: appointment.id,
      });
      await this.jobsService.enqueueTelegram({
        kind: 'clinic_new_booking',
        appointmentId: appointment.id,
      });
    }
  }

  private async safeAcquire(doctorId: string, slotStartAt: Date): Promise<string | null> {
    try {
      return await this.slotLockService.acquire(doctorId, slotStartAt);
    } catch (error) {
      // Redis is a pre-filter: if it is down, PostgreSQL remains authoritative.
      this.logger.warn(`Slot lock unavailable, using DB guard only: ${(error as Error).message}`);
      return 'db-only';
    }
  }

  private async slotConflict(
    doctorId: string,
    slotStartAt: Date,
    code: string,
    message: string,
  ): Promise<AppError> {
    const alternatives = await this.alternativeSlots(doctorId, tashkentDateKey(slotStartAt));
    return new AppError(409, code, message, { alternatives });
  }

  private holdDeadline(minutes: number): Date {
    return new Date(Date.now() + minutes * 60_000);
  }

  private isFreeChangeWindow(slotStartAt: Date): boolean {
    return slotStartAt.getTime() - Date.now() > this.freeCancellationHours * 60 * 60 * 1000;
  }

  private generateBookingCode(): string {
    return `SB-${randomInt(10_000, 100_000)}`;
  }

  toDto(row: AppointmentRow): AppointmentDto {
    return {
      id: row.id,
      bookingCode: row.bookingCode,
      status: row.status,
      paymentStatus: row.paymentStatus,
      paymentProvider: row.paymentProvider,
      visitType: row.visitType,
      acquisitionSource: row.acquisitionSource as AppointmentDto['acquisitionSource'],
      doctorId: row.doctorId,
      doctorName: row.doctor.fullName,
      clinicId: row.clinicId,
      clinicName: { uz: row.clinic.nameUz, ru: row.clinic.nameRu },
      branchId: row.branchId,
      branchName: { uz: row.branch.nameUz, ru: row.branch.nameRu },
      branchAddress: { uz: row.branch.addressUz, ru: row.branch.addressRu },
      serviceId: row.serviceId,
      serviceName: { uz: row.service.nameUz, ru: row.service.nameRu },
      slotStartAt: row.slotStartAt.toISOString(),
      slotEndAt: row.slotEndAt.toISOString(),
      displayDate: tashkentDateKey(row.slotStartAt),
      displayTime: formatTashkentTime(row.slotStartAt),
      priceTiyin: row.priceTiyin.toString(),
      holdExpiresAt: row.holdExpiresAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
