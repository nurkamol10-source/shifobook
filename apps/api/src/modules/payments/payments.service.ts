import { createHash, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type PaymentTransaction } from '@prisma/client';
import {
  paymeRpcRequestSchema,
  type ClickWebhookInput,
  type ClickWebhookResponse,
  type PaymeRpcRequest,
} from '@shifobook/shared';
import { AppError } from '../../common/errors/app-error';
import { isSlotConflict } from '../../common/prisma-errors';
import { JobsService } from '../../jobs/jobs.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AppointmentsService } from '../appointments/appointments.service';

export interface PaymeRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: Record<string, unknown>;
  error?: { code: number; message: string; data?: string };
}

const PAYME_ERRORS = {
  parse: { code: -32700, message: 'Parse error' },
  invalidRequest: { code: -32600, message: 'Invalid request' },
  auth: { code: -32504, message: 'Authorization failed' },
  orderNotFound: { code: -31001, message: 'Order not found' },
  transactionNotFound: { code: -31003, message: 'Transaction not found' },
  amountMismatch: { code: -31001, message: 'Incorrect amount' },
  cannotPerform: { code: -31008, message: 'Unable to perform operation' },
} as const;

const CLICK_ERRORS = {
  success: 0,
  signature: -1,
  amount: -2,
  action: -3,
  alreadyPaid: -4,
  userNotFound: -5,
  transactionNotFound: -6,
  failed: -7,
} as const;

function constantTimeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Click sends a decimal UZS string. Convert exactly once to integer tiyin
 * without ever touching floating point.
 */
export function clickAmountToTiyin(amount: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (!match) {
    throw new AppError(400, 'INVALID_CLICK_AMOUNT', 'Click amount is invalid');
  }
  const whole = BigInt(match[1] ?? '0');
  const fraction = BigInt((match[2] ?? '').padEnd(2, '0'));
  return whole * 100n + fraction;
}

function stateFor(transaction: PaymentTransaction): number {
  if (transaction.cancelledAt) {
    return transaction.performedAt ? -2 : -1;
  }
  if (transaction.status === 'PAID' || transaction.performedAt) {
    return 2;
  }
  if (transaction.status === 'REFUNDED') {
    return -2;
  }
  if (transaction.status === 'FAILED') {
    return -1;
  }
  return 1;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly paymeSecret: string;
  private readonly paymeLogin: string;
  private readonly clickSecret: string;
  private readonly clickServiceId: string;
  private readonly clickMerchantId: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly appointmentsService: AppointmentsService,
    private readonly jobsService: JobsService,
  ) {
    this.paymeSecret = configService.getOrThrow<string>('PAYME_SECRET_KEY');
    this.paymeLogin = configService.getOrThrow<string>('PAYME_LOGIN');
    this.clickSecret = configService.getOrThrow<string>('CLICK_SECRET_KEY');
    this.clickServiceId = configService.getOrThrow<string>('CLICK_SERVICE_ID');
    this.clickMerchantId = configService.getOrThrow<string>('CLICK_MERCHANT_ID');
  }

  // ---------------------------------------------------------------- Payme ---

  async handlePayme(authorization: string | undefined, body: unknown): Promise<PaymeRpcResponse> {
    const rawId = this.extractJsonRpcId(body);

    if (!this.isPaymeAuthorized(authorization)) {
      return this.paymeError(rawId, PAYME_ERRORS.auth);
    }

    const parsed = paymeRpcRequestSchema.safeParse(body);
    if (!parsed.success) {
      return this.paymeError(rawId, PAYME_ERRORS.invalidRequest);
    }

    const request = parsed.data;
    try {
      const result = await this.dispatchPayme(request);
      return { jsonrpc: '2.0', id: request.id, result };
    } catch (error) {
      if (error instanceof PaymeRpcFailure) {
        return this.paymeError(request.id, { code: error.code, message: error.message });
      }
      this.logger.error(`Payme handler error: ${(error as Error).message}`);
      return this.paymeError(request.id, PAYME_ERRORS.cannotPerform);
    }
  }

  private extractJsonRpcId(body: unknown): string | number | null {
    if (typeof body !== 'object' || body === null) {
      return null;
    }
    const id = (body as { id?: unknown }).id;
    return typeof id === 'string' || typeof id === 'number' ? id : null;
  }

  private isPaymeAuthorized(authorization: string | undefined): boolean {
    if (!authorization) {
      return false;
    }
    const expected = `Basic ${Buffer.from(`${this.paymeLogin}:${this.paymeSecret}`).toString('base64')}`;
    return constantTimeEqualString(authorization, expected);
  }

  private paymeError(
    id: string | number | null,
    error: { code: number; message: string },
  ): PaymeRpcResponse {
    return { jsonrpc: '2.0', id, error: { code: error.code, message: error.message } };
  }

  private async dispatchPayme(request: PaymeRpcRequest): Promise<Record<string, unknown>> {
    switch (request.method) {
      case 'CheckPerformTransaction':
        return this.paymeCheckPerform(request);
      case 'CreateTransaction':
        return this.paymeCreate(request);
      case 'PerformTransaction':
        return this.paymePerform(request);
      case 'CancelTransaction':
        return this.paymeCancel(request);
      case 'CheckTransaction':
        return this.paymeCheck(request);
      case 'GetStatement':
        return this.paymeStatement(request);
      default:
        throw new PaymeRpcFailure(
          PAYME_ERRORS.invalidRequest.code,
          PAYME_ERRORS.invalidRequest.message,
        );
    }
  }

  private async paymeCheckPerform(request: PaymeRpcRequest): Promise<Record<string, unknown>> {
    const orderId = request.params.account?.order_id;
    if (!orderId) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.orderNotFound.code,
        PAYME_ERRORS.orderNotFound.message,
      );
    }
    const appointment = await this.findAppointment(orderId);
    if (!appointment || !this.isPayable(appointment.status)) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.orderNotFound.code,
        PAYME_ERRORS.orderNotFound.message,
      );
    }
    if (request.params.amount === undefined) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.amountMismatch.code,
        PAYME_ERRORS.amountMismatch.message,
      );
    }
    if (!this.amountMatches(request.params.amount, appointment.priceTiyin)) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.amountMismatch.code,
        PAYME_ERRORS.amountMismatch.message,
      );
    }
    return { allow: true };
  }

  private async paymeCreate(request: PaymeRpcRequest): Promise<Record<string, unknown>> {
    const externalTxId = request.params.id;
    const orderId = request.params.account?.order_id;
    if (!externalTxId || !orderId || request.params.amount === undefined) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.invalidRequest.code,
        PAYME_ERRORS.invalidRequest.message,
      );
    }

    const appointment = await this.findAppointment(orderId);
    if (!appointment) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.orderNotFound.code,
        PAYME_ERRORS.orderNotFound.message,
      );
    }
    if (!this.amountMatches(request.params.amount, appointment.priceTiyin)) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.amountMismatch.code,
        PAYME_ERRORS.amountMismatch.message,
      );
    }
    if (!this.isPayable(appointment.status)) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.cannotPerform.code,
        PAYME_ERRORS.cannotPerform.message,
      );
    }

    const existing = await this.prisma.paymentTransaction.findUnique({
      where: { externalTxId },
    });
    if (existing) {
      if (existing.appointmentId !== appointment.id) {
        throw new PaymeRpcFailure(
          PAYME_ERRORS.cannotPerform.code,
          PAYME_ERRORS.cannotPerform.message,
        );
      }
      return {
        create_time: existing.createdAt.getTime(),
        transaction: existing.id,
        state: stateFor(existing),
      };
    }

    const appointmentTx = await this.prisma.paymentTransaction.findUnique({
      where: { appointmentId: appointment.id },
    });
    if (appointmentTx) {
      // The checkout created a placeholder transaction; adopt it for this id.
      if (!appointmentTx.externalTxId && appointmentTx.status === 'PENDING') {
        try {
          const adopted = await this.prisma.paymentTransaction.update({
            where: { id: appointmentTx.id },
            data: {
              externalTxId,
              provider: 'PAYME',
              rawPayload: request.params as Prisma.InputJsonValue,
            },
          });
          return {
            create_time: adopted.createdAt.getTime(),
            transaction: adopted.id,
            state: stateFor(adopted),
          };
        } catch {
          const raced = await this.prisma.paymentTransaction.findUnique({
            where: { externalTxId },
          });
          if (raced && raced.appointmentId === appointment.id) {
            return {
              create_time: raced.createdAt.getTime(),
              transaction: raced.id,
              state: stateFor(raced),
            };
          }
        }
      }
      // One Payme transaction per appointment; a different id is a second charge.
      throw new PaymeRpcFailure(
        PAYME_ERRORS.cannotPerform.code,
        PAYME_ERRORS.cannotPerform.message,
      );
    }

    const transaction = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.appointment.updateMany({
        where: { id: appointment.id, status: { in: ['PENDING_PAYMENT', 'EXPIRED'] } },
        data: { paymentProvider: 'PAYME' },
      });
      if (claimed.count === 0) {
        throw new PaymeRpcFailure(
          PAYME_ERRORS.cannotPerform.code,
          PAYME_ERRORS.cannotPerform.message,
        );
      }
      return tx.paymentTransaction.create({
        data: {
          appointmentId: appointment.id,
          provider: 'PAYME',
          externalTxId,
          amountTiyin: appointment.priceTiyin,
          status: 'PENDING',
          rawPayload: request.params as Prisma.InputJsonValue,
        },
      });
    });

    return {
      create_time: transaction.createdAt.getTime(),
      transaction: transaction.id,
      state: 1,
    };
  }

  private async paymePerform(request: PaymeRpcRequest): Promise<Record<string, unknown>> {
    const externalTxId = request.params.id;
    if (!externalTxId) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.invalidRequest.code,
        PAYME_ERRORS.invalidRequest.message,
      );
    }
    const transaction = await this.prisma.paymentTransaction.findUnique({
      where: { externalTxId },
      include: { appointment: true },
    });
    if (!transaction) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.transactionNotFound.code,
        PAYME_ERRORS.transactionNotFound.message,
      );
    }
    if (transaction.performedAt) {
      return {
        perform_time: transaction.performedAt.getTime(),
        transaction: transaction.id,
        state: 2,
      };
    }
    // A late webhook may arrive after the expiry worker marked the tx FAILED.
    // If the appointment is EXPIRED we still attempt recovery or refund.
    const lateRecoverable =
      transaction.status === 'FAILED' &&
      (transaction.appointment.status === 'EXPIRED' ||
        transaction.appointment.status.startsWith('CANCELLED'));
    if (transaction.status !== 'PENDING' && !lateRecoverable) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.cannotPerform.code,
        PAYME_ERRORS.cannotPerform.message,
      );
    }

    const outcome = await this.performPayment(transaction.id);
    const refreshed = await this.prisma.paymentTransaction.findUniqueOrThrow({
      where: { id: transaction.id },
    });
    return {
      perform_time: (refreshed.performedAt ?? new Date()).getTime(),
      transaction: transaction.id,
      state: 2,
      ...(outcome.refunded ? { refunded: true } : {}),
    };
  }

  private async paymeCancel(request: PaymeRpcRequest): Promise<Record<string, unknown>> {
    const externalTxId = request.params.id;
    if (!externalTxId) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.invalidRequest.code,
        PAYME_ERRORS.invalidRequest.message,
      );
    }
    const transaction = await this.prisma.paymentTransaction.findUnique({
      where: { externalTxId },
    });
    if (!transaction) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.transactionNotFound.code,
        PAYME_ERRORS.transactionNotFound.message,
      );
    }

    const reason = request.params.reason ?? null;
    const cancelled = await this.cancelPayment(transaction.id, reason);
    return {
      cancel_time: (cancelled.cancelledAt ?? new Date()).getTime(),
      transaction: transaction.id,
      state: stateFor(cancelled),
    };
  }

  private async paymeCheck(request: PaymeRpcRequest): Promise<Record<string, unknown>> {
    const externalTxId = request.params.id;
    if (!externalTxId) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.invalidRequest.code,
        PAYME_ERRORS.invalidRequest.message,
      );
    }
    const transaction = await this.prisma.paymentTransaction.findUnique({
      where: { externalTxId },
    });
    if (!transaction) {
      throw new PaymeRpcFailure(
        PAYME_ERRORS.transactionNotFound.code,
        PAYME_ERRORS.transactionNotFound.message,
      );
    }
    return {
      create_time: transaction.createdAt.getTime(),
      perform_time: transaction.performedAt?.getTime() ?? 0,
      cancel_time: transaction.cancelledAt?.getTime() ?? 0,
      transaction: transaction.id,
      state: stateFor(transaction),
      reason: null,
    };
  }

  /** Payme reconciliation: transactions created in the requested time window. */
  private async paymeStatement(request: PaymeRpcRequest): Promise<Record<string, unknown>> {
    const from = request.params.from ?? 0;
    const to = request.params.to ?? Date.now();
    const rows = await this.prisma.paymentTransaction.findMany({
      where: {
        provider: 'PAYME',
        externalTxId: { not: null },
        createdAt: { gte: new Date(from), lte: new Date(to) },
      },
      include: { appointment: { select: { id: true } } },
      orderBy: { createdAt: 'asc' },
      take: 1000,
    });

    return {
      transactions: rows.map((transaction) => {
        const payload = (transaction.rawPayload as Record<string, unknown> | null) ?? {};
        const account = (payload.account as Record<string, unknown> | undefined) ?? {};
        return {
          id: transaction.externalTxId ?? transaction.id,
          time: typeof payload.time === 'number' ? payload.time : transaction.createdAt.getTime(),
          amount: Number(transaction.amountTiyin),
          account: {
            order_id:
              typeof account.order_id === 'string' ? account.order_id : transaction.appointmentId,
          },
          create_time: transaction.createdAt.getTime(),
          perform_time: transaction.performedAt?.getTime() ?? 0,
          cancel_time: transaction.cancelledAt?.getTime() ?? 0,
          transaction: transaction.id,
          state: stateFor(transaction),
          reason: typeof payload.cancel_reason === 'number' ? payload.cancel_reason : null,
        };
      }),
    };
  }

  // ---------------------------------------------------------------- Click ---

  async handleClick(input: ClickWebhookInput, rawAmount: string): Promise<ClickWebhookResponse> {
    if (!this.verifyClickSignature(input, rawAmount)) {
      return this.clickError(input, CLICK_ERRORS.signature, 'Sign check failed');
    }
    if (input.service_id !== this.clickServiceId) {
      return this.clickError(input, CLICK_ERRORS.userNotFound, 'Unknown service');
    }

    const appointment = await this.findAppointment(input.merchant_trans_id);
    if (!appointment) {
      return this.clickError(input, CLICK_ERRORS.transactionNotFound, 'Order not found');
    }
    if (clickAmountToTiyin(input.amount) !== appointment.priceTiyin) {
      return this.clickError(input, CLICK_ERRORS.amount, 'Incorrect amount');
    }

    if (input.action === 0) {
      if (!this.isPayable(appointment.status)) {
        return this.clickError(input, CLICK_ERRORS.alreadyPaid, 'Order is not payable');
      }
      const transaction = await this.ensureClickTransaction(appointment.id, input);
      return {
        error: 0,
        error_note: 'Success',
        click_trans_id: input.click_trans_id,
        merchant_trans_id: input.merchant_trans_id,
        merchant_prepare_id: transaction.id,
      };
    }

    if (input.error !== undefined && input.error !== 0) {
      return this.clickError(input, CLICK_ERRORS.failed, input.error_note ?? 'Payment failed');
    }

    const transaction = await this.ensureClickTransaction(appointment.id, input);
    if (transaction.performedAt) {
      return {
        error: 0,
        error_note: 'Already paid',
        click_trans_id: input.click_trans_id,
        merchant_trans_id: input.merchant_trans_id,
        merchant_prepare_id: transaction.id,
      };
    }

    await this.performPayment(transaction.id);
    return {
      error: 0,
      error_note: 'Success',
      click_trans_id: input.click_trans_id,
      merchant_trans_id: input.merchant_trans_id,
      merchant_prepare_id: transaction.id,
    };
  }

  private verifyClickSignature(input: ClickWebhookInput, rawAmount: string): boolean {
    const signString = `${input.click_trans_id}${input.service_id}${this.clickSecret}${input.merchant_trans_id}${rawAmount}${input.action}${input.sign_time}`;
    const expected = createHash('md5').update(signString).digest('hex');
    return constantTimeEqualString(expected, input.sign_string.toLowerCase());
  }

  private clickError(input: ClickWebhookInput, error: number, note: string): ClickWebhookResponse {
    return {
      error,
      error_note: note,
      click_trans_id: input.click_trans_id,
      merchant_trans_id: input.merchant_trans_id,
    };
  }

  private async ensureClickTransaction(
    appointmentId: string,
    input: ClickWebhookInput,
  ): Promise<PaymentTransaction> {
    const existing = await this.prisma.paymentTransaction.findUnique({
      where: { externalTxId: input.click_trans_id },
    });
    if (existing) {
      if (existing.appointmentId !== appointmentId) {
        throw new AppError(409, 'CLICK_TX_CONFLICT', 'Click transaction belongs to another order');
      }
      return existing;
    }

    const appointmentTx = await this.prisma.paymentTransaction.findUnique({
      where: { appointmentId },
    });
    if (appointmentTx) {
      if (appointmentTx.externalTxId === input.click_trans_id) {
        return appointmentTx;
      }
      if (!appointmentTx.externalTxId && appointmentTx.status === 'PENDING') {
        return this.prisma.paymentTransaction.update({
          where: { id: appointmentTx.id },
          data: { externalTxId: input.click_trans_id, provider: 'CLICK' },
        });
      }
      throw new AppError(409, 'CLICK_TX_CONFLICT', 'Another Click transaction is already open');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.appointment.update({
        where: { id: appointmentId },
        data: { paymentProvider: 'CLICK' },
      });
      return tx.paymentTransaction.create({
        data: {
          appointmentId,
          provider: 'CLICK',
          externalTxId: input.click_trans_id,
          amountTiyin: (await tx.appointment.findUniqueOrThrow({ where: { id: appointmentId } }))
            .priceTiyin,
          status: 'PENDING',
          rawPayload: {
            click_trans_id: input.click_trans_id,
            service_id: input.service_id,
            amount: input.amount,
            action: input.action,
            sign_time: input.sign_time,
          },
        },
      });
    });
  }

  // ------------------------------------------------------------- internals ---

  private async findAppointment(orderId: string) {
    return this.prisma.appointment.findFirst({
      where: {
        OR: [{ id: orderId }, { bookingCode: orderId }],
      },
      select: {
        id: true,
        bookingCode: true,
        status: true,
        priceTiyin: true,
        doctorId: true,
        slotStartAt: true,
        holdExpiresAt: true,
        paymentStatus: true,
      },
    });
  }

  private isPayable(status: string): boolean {
    return status === 'PENDING_PAYMENT' || status === 'EXPIRED';
  }

  private amountMatches(amount: number, priceTiyin: bigint): boolean {
    return Number.isSafeInteger(amount) && BigInt(amount) === priceTiyin;
  }

  /**
   * Shared Payme/Click confirmation. Handles the late-webhook case atomically:
   * re-confirm when the slot is still free, otherwise refund 100%.
   */
  private async performPayment(
    paymentTransactionId: string,
  ): Promise<{ refunded: boolean; appointmentId: string }> {
    const now = new Date();

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const transaction = await tx.paymentTransaction.findUniqueOrThrow({
          where: { id: paymentTransactionId },
          include: { appointment: true },
        });
        if (transaction.performedAt) {
          return {
            refunded: transaction.status === 'REFUNDED',
            appointmentId: transaction.appointmentId,
          };
        }

        // Atomic claim: a replayed/concurrent webhook must not confirm twice.
        const claimed = await tx.paymentTransaction.updateMany({
          where: {
            id: transaction.id,
            performedAt: null,
            status: { in: ['PENDING', 'FAILED'] },
          },
          data: { status: 'PAID', performedAt: now },
        });
        if (claimed.count === 0) {
          const fresh = await tx.paymentTransaction.findUniqueOrThrow({
            where: { id: transaction.id },
          });
          return {
            refunded: fresh.status === 'REFUNDED',
            appointmentId: fresh.appointmentId,
          };
        }

        const appointment = transaction.appointment;
        const slotStillFree = await this.slotStillFree(
          tx,
          appointment.doctorId,
          appointment.slotStartAt,
          appointment.id,
        );

        if (
          (appointment.status === 'EXPIRED' ||
            (appointment.status === 'PENDING_PAYMENT' &&
              appointment.holdExpiresAt !== null &&
              appointment.holdExpiresAt <= now) ||
            appointment.status.startsWith('CANCELLED')) &&
          !slotStillFree
        ) {
          // Late webhook and the slot has been resold: refund 100%, keep booking cancelled.
          await tx.paymentTransaction.update({
            where: { id: transaction.id },
            data: { status: 'REFUNDED', cancelledAt: now },
          });
          await tx.appointment.update({
            where: { id: appointment.id },
            data: {
              status: appointment.status === 'EXPIRED' ? 'EXPIRED' : appointment.status,
              paymentStatus: 'REFUNDED',
              cancellationNote: 'Late payment: slot no longer available, 100% refund issued',
            },
          });
          return { refunded: true, appointmentId: appointment.id };
        }

        if (appointment.status.startsWith('CANCELLED')) {
          // Cancelled while payment was in flight: refund.
          await tx.paymentTransaction.update({
            where: { id: transaction.id },
            data: { status: 'REFUNDED', cancelledAt: now },
          });
          await tx.appointment.update({
            where: { id: appointment.id },
            data: { paymentStatus: 'REFUNDED' },
          });
          return { refunded: true, appointmentId: appointment.id };
        }

        // Normal confirmation or late-webhook auto-recovery. Conditional so a
        // cancellation committed during payment always wins.
        const confirmed = await tx.appointment.updateMany({
          where: {
            id: appointment.id,
            status: { in: ['PENDING_PAYMENT', 'EXPIRED'] },
          },
          data: { status: 'CONFIRMED', paymentStatus: 'PAID', holdExpiresAt: null },
        });
        if (confirmed.count === 0) {
          await tx.paymentTransaction.update({
            where: { id: transaction.id },
            data: { status: 'REFUNDED', cancelledAt: now },
          });
          await tx.appointment.update({
            where: { id: appointment.id },
            data: {
              paymentStatus: 'REFUNDED',
              cancellationNote: 'Payment raced a cancellation; 100% refund issued',
            },
          });
          return { refunded: true, appointmentId: appointment.id };
        }
        return { refunded: false, appointmentId: appointment.id };
      });

      if (result.refunded) {
        await this.jobsService.enqueueTelegram({
          kind: 'refund_required',
          appointmentId: result.appointmentId,
        });
      } else {
        await this.appointmentsService.afterPaymentConfirmed(result.appointmentId);
      }
      return result;
    } catch (error) {
      if (isSlotConflict(error)) {
        // Two concurrent late recoveries: the loser refunds atomically.
        const transaction = await this.prisma.paymentTransaction.findUniqueOrThrow({
          where: { id: paymentTransactionId },
          include: { appointment: true },
        });
        if (!transaction.performedAt) {
          await this.prisma.paymentTransaction.update({
            where: { id: transaction.id },
            data: { status: 'REFUNDED', performedAt: now, cancelledAt: now },
          });
        } else {
          await this.prisma.paymentTransaction.update({
            where: { id: transaction.id },
            data: { status: 'REFUNDED', cancelledAt: now },
          });
        }
        await this.prisma.appointment.update({
          where: { id: transaction.appointmentId },
          data: {
            paymentStatus: 'REFUNDED',
            cancellationNote: 'Late payment race: 100% refund issued',
          },
        });
        await this.jobsService.enqueueTelegram({
          kind: 'refund_required',
          appointmentId: transaction.appointmentId,
        });
        return { refunded: true, appointmentId: transaction.appointmentId };
      }
      throw error;
    }
  }

  private async slotStillFree(
    tx: Prisma.TransactionClient,
    doctorId: string,
    slotStartAt: Date,
    excludeAppointmentId: string,
  ): Promise<boolean> {
    await tx.appointment.updateMany({
      where: {
        doctorId,
        slotStartAt,
        id: { not: excludeAppointmentId },
        status: 'PENDING_PAYMENT',
        holdExpiresAt: { lte: new Date() },
      },
      data: { status: 'EXPIRED', paymentStatus: 'FAILED' },
    });

    const clash = await tx.appointment.findFirst({
      where: {
        doctorId,
        slotStartAt,
        id: { not: excludeAppointmentId },
        OR: [
          { status: { in: ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] } },
          {
            status: 'PENDING_PAYMENT',
            OR: [{ holdExpiresAt: null }, { holdExpiresAt: { gt: new Date() } }],
          },
        ],
      },
      select: { id: true },
    });
    return clash === null;
  }

  private async cancelPayment(
    paymentTransactionId: string,
    reason: number | null,
  ): Promise<PaymentTransaction> {
    const now = new Date();
    const transaction = await this.prisma.$transaction(async (tx) => {
      const current = await tx.paymentTransaction.findUniqueOrThrow({
        where: { id: paymentTransactionId },
      });
      if (current.cancelledAt) {
        return current;
      }

      const performed = current.performedAt !== null;
      const updated = await tx.paymentTransaction.update({
        where: { id: current.id },
        data: {
          status: performed ? 'REFUNDED' : 'FAILED',
          cancelledAt: now,
          rawPayload: {
            ...((current.rawPayload as Record<string, unknown> | null) ?? {}),
            cancel_reason: reason,
          },
        },
      });

      await tx.appointment.updateMany({
        where: {
          id: current.appointmentId,
          status: {
            in: ['PENDING_PAYMENT', 'CONFIRMED'],
          },
        },
        data: {
          status: 'CANCELLED_BY_PATIENT',
          paymentStatus: performed ? 'REFUNDED' : 'FAILED',
          cancellationNote: 'Cancelled by payment provider',
        },
      });
      return updated;
    });

    if (transaction.cancelledAt) {
      const appointment = await this.prisma.appointment.findUnique({
        where: { id: transaction.appointmentId },
        select: { doctorId: true, slotStartAt: true },
      });
      if (appointment) {
        await this.appointmentsService.notifyWaitlist(
          appointment.doctorId,
          appointment.slotStartAt,
        );
      }
    }
    return transaction;
  }
}

class PaymeRpcFailure extends Error {
  constructor(
    public readonly code: number,
    message: string,
  ) {
    super(message);
  }
}
