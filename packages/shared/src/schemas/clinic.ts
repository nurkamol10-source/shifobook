import { z } from 'zod';
import { phoneSchema } from './auth';
import { bookingCodeSchema } from './booking';
import { isoDateSchema } from './search';
import { entityIdSchema } from './ids';

export const clinicAppointmentTransitionSchema = z.enum([
  'CHECKED_IN',
  'COMPLETED',
  'NO_SHOW',
  'CANCELLED_BY_CLINIC',
]);

export type ClinicAppointmentTransition = z.infer<typeof clinicAppointmentTransitionSchema>;

export const updateAppointmentStatusSchema = z.object({
  status: clinicAppointmentTransitionSchema,
  note: z.string().trim().max(500).optional(),
});

export type UpdateAppointmentStatusInput = z.infer<typeof updateAppointmentStatusSchema>;

export const blockSlotSchema = z
  .object({
    doctorId: entityIdSchema,
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((data) => new Date(data.endAt).getTime() > new Date(data.startAt).getTime(), {
    path: ['endAt'],
    message: 'INVALID_TIME_RANGE',
  });

export type BlockSlotInput = z.infer<typeof blockSlotSchema>;

/**
 * Metadata accompanying a multipart lab PDF upload. The patient must be matched by
 * BOTH phone and booking code before a private PDF is published to the vault.
 */
export const labUploadMetadataSchema = z.object({
  patientPhone: phoneSchema,
  bookingCode: bookingCodeSchema,
  titleUz: z.string().trim().min(2).max(200),
  titleRu: z.string().trim().min(2).max(200),
  testDate: isoDateSchema.optional(),
});

export type LabUploadMetadataInput = z.infer<typeof labUploadMetadataSchema>;

export const labPdfFileConstraint = {
  maxBytes: 15 * 1024 * 1024,
  allowedMimeType: 'application/pdf',
  magicBytes: '%PDF-',
} as const;
