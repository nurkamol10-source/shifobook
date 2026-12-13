import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { User, UserRole } from '@prisma/client';
import {
  type LabDownloadResponse,
  type LabListResponse,
  type LabResultDto,
  type LabUploadMeta,
} from '@shifobook/shared';
import { AppError } from '../../common/errors/app-error';
import type { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { S3Service } from '../storage/s3.service';
import { TelegramService } from '../telegram/telegram.service';

const STAFF_ROLES: readonly UserRole[] = ['CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'SUPER_ADMIN'];
const PDF_MAGIC = Buffer.from('%PDF-', 'ascii');

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface UploadedPdf {
  buffer: Buffer;
  size: number;
  mimetype: string;
  originalname: string;
}

interface ResolvedPatient {
  patient: User;
  clinicId: string;
}

@Injectable()
export class LabsService {
  private readonly logger = new Logger(LabsService.name);
  private readonly maxBytes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly s3Service: S3Service,
    private readonly telegramService: TelegramService,
  ) {
    this.maxBytes = Number(configService.get<string>('LAB_PDF_MAX_BYTES') ?? 15_728_640);
  }

  /**
   * 2-factor patient match before publishing:
   *   1. phone + booking code (preferred), or
   *   2. phone + confirmed full name.
   * The staff member is always pinned to their own clinic.
   */
  async upload(user: JwtUser, meta: LabUploadMeta, file: UploadedPdf): Promise<LabResultDto> {
    if (!STAFF_ROLES.includes(user.role)) {
      throw new AppError(403, 'INSUFFICIENT_ROLE', 'Only clinic staff can upload lab PDFs');
    }

    this.validatePdf(file);
    const resolved = await this.resolvePatient(user, meta);

    const key = `labs/${resolved.patient.id}/${randomUUID()}.pdf`;
    try {
      await this.s3Service.putPrivatePdf(key, file.buffer);
    } catch (error) {
      this.logger.error(`Lab PDF upload to object storage failed: ${(error as Error).message}`);
      throw new AppError(503, 'STORAGE_UNAVAILABLE', 'Could not store the lab PDF');
    }

    let lab;
    try {
      lab = await this.prisma.labResult.create({
        data: {
          patientId: resolved.patient.id,
          clinicId: resolved.clinicId,
          titleUz: meta.titleUz,
          titleRu: meta.titleRu,
          s3Key: key,
          fileSizeBytes: file.size,
        },
        include: { clinic: { select: { nameUz: true, nameRu: true } } },
      });
    } catch (error) {
      await this.s3Service.deleteObject(key).catch(() => undefined);
      throw error;
    }

    let pushedToTg = false;
    if (resolved.patient.telegramId && this.telegramService.enabled) {
      try {
        const url = await this.s3Service.presignGet(key);
        pushedToTg = await this.telegramService.sendDocument(
          resolved.patient.telegramId,
          url,
          `${meta.titleUz} / ${meta.titleRu}`,
        );
        if (pushedToTg) {
          await this.prisma.labResult.update({
            where: { id: lab.id },
            data: { pushedToTg: true },
          });
        }
      } catch (error) {
        this.logger.warn(`Lab PDF Telegram push failed: ${(error as Error).message}`);
      }
    }

    return {
      id: lab.id,
      title: { uz: lab.titleUz, ru: lab.titleRu },
      clinicName: { uz: lab.clinic.nameUz, ru: lab.clinic.nameRu },
      fileSizeBytes: lab.fileSizeBytes,
      pushedToTg: lab.pushedToTg,
      createdAt: lab.createdAt.toISOString(),
    };
  }

  async listMine(patientId: string): Promise<LabListResponse> {
    const rows = await this.prisma.labResult.findMany({
      where: { patientId },
      orderBy: { createdAt: 'desc' },
      include: { clinic: { select: { nameUz: true, nameRu: true } } },
      take: 100,
    });

    return {
      items: rows.map((row) => ({
        id: row.id,
        title: { uz: row.titleUz, ru: row.titleRu },
        clinicName: { uz: row.clinic.nameUz, ru: row.clinic.nameRu },
        fileSizeBytes: row.fileSizeBytes,
        pushedToTg: row.pushedToTg,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  /** Ownership is part of the query; foreign IDs return 404, never a leaked object. */
  async download(patientId: string, labId: string): Promise<LabDownloadResponse> {
    const lab = await this.prisma.labResult.findFirst({
      where: { id: labId, patientId },
      select: { id: true, s3Key: true },
    });
    if (!lab) {
      throw new AppError(404, 'LAB_RESULT_NOT_FOUND', 'Lab result not found');
    }

    const expiresInSeconds = this.s3Service.defaultExpiresInSeconds;
    return {
      url: await this.s3Service.presignGet(lab.s3Key, expiresInSeconds),
      expiresInSeconds,
    };
  }

  private validatePdf(file: UploadedPdf): void {
    if (!file || !file.buffer || file.size === 0) {
      throw new AppError(400, 'LAB_FILE_REQUIRED', 'A PDF file is required');
    }
    if (file.size > this.maxBytes) {
      throw new AppError(413, 'LAB_FILE_TOO_LARGE', 'The PDF exceeds the 15 MB limit', {
        maxBytes: this.maxBytes,
      });
    }
    if (file.mimetype !== 'application/pdf') {
      throw new AppError(400, 'LAB_FILE_NOT_PDF', 'Only application/pdf uploads are accepted');
    }
    if (
      file.buffer.length < PDF_MAGIC.length ||
      !file.buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)
    ) {
      throw new AppError(400, 'LAB_FILE_NOT_PDF', 'The file does not have PDF magic bytes');
    }
  }

  private async resolvePatient(user: JwtUser, meta: LabUploadMeta): Promise<ResolvedPatient> {
    const isSuperAdmin = user.role === 'SUPER_ADMIN';
    if (!isSuperAdmin && !user.clinicId) {
      throw new AppError(403, 'CLINIC_NOT_ASSIGNED', 'Staff account is not assigned to a clinic');
    }

    if (meta.bookingCode) {
      const appointment = await this.prisma.appointment.findUnique({
        where: { bookingCode: meta.bookingCode },
        include: { patient: true },
      });
      if (!appointment) {
        throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Booking code not found');
      }
      const phoneMatches =
        appointment.patientPhone === meta.patientPhone ||
        appointment.patient.phone === meta.patientPhone;
      if (!phoneMatches) {
        throw new AppError(
          403,
          'LAB_PATIENT_MISMATCH',
          'Phone number does not match the booking code',
        );
      }
      if (!isSuperAdmin && appointment.clinicId !== user.clinicId) {
        throw new AppError(403, 'CLINIC_SCOPE_VIOLATION', 'Appointment belongs to another clinic');
      }
      return { patient: appointment.patient, clinicId: appointment.clinicId };
    }

    const normalized = normalizeName(meta.patientFullName ?? '');
    if (!user.clinicId) {
      throw new AppError(
        403,
        'CLINIC_NOT_ASSIGNED',
        'A clinic assignment is required for name-based verification',
      );
    }
    const patient = await this.prisma.user.findUnique({ where: { phone: meta.patientPhone } });
    if (patient && normalizeName(patient.fullName) === normalized) {
      return { patient, clinicId: user.clinicId };
    }

    // Family-member bookings store the family member name on the appointment.
    const appointments = await this.prisma.appointment.findMany({
      where: { patientPhone: meta.patientPhone },
      include: { patient: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const match = appointments.find(
      (appointment) =>
        normalizeName(appointment.patientName) === normalized &&
        (isSuperAdmin || appointment.clinicId === user.clinicId),
    );
    if (match) {
      return { patient: match.patient, clinicId: match.clinicId };
    }

    throw new AppError(
      403,
      'LAB_PATIENT_MISMATCH',
      'Phone and full name do not match an existing patient',
    );
  }
}
