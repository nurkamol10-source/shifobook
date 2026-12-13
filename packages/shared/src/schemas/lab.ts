import { z } from 'zod';
import { phoneSchema } from './auth';
import { bookingCodeSchema } from './booking';
import { entityIdSchema } from './ids';

/**
 * Multipart metadata for a clinic lab upload. Staff must prove the patient's
 * identity with phone + booking code, or phone + full name confirmation.
 * Fields arrive as strings because the request is `multipart/form-data`.
 */
export const labUploadMetaSchema = z
  .object({
    patientPhone: phoneSchema,
    bookingCode: bookingCodeSchema.optional(),
    patientFullName: z.string().trim().min(2).max(120).optional(),
    titleUz: z.string().trim().min(1).max(200),
    titleRu: z.string().trim().min(1).max(200),
  })
  .superRefine((data, ctx) => {
    if (!data.bookingCode && !data.patientFullName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['bookingCode'],
        message: 'LAB_PATIENT_VERIFICATION_REQUIRED',
      });
    }
  });

export type LabUploadMeta = z.infer<typeof labUploadMetaSchema>;

export const labResultSchema = z.object({
  id: z.string(),
  title: z.object({ uz: z.string(), ru: z.string() }),
  clinicName: z.object({ uz: z.string(), ru: z.string() }),
  fileSizeBytes: z.number().int().nonnegative(),
  pushedToTg: z.boolean(),
  createdAt: z.string().datetime(),
});

export type LabResultDto = z.infer<typeof labResultSchema>;

export const labListResponseSchema = z.object({
  items: z.array(labResultSchema),
});

export type LabListResponse = z.infer<typeof labListResponseSchema>;

export const labDownloadResponseSchema = z.object({
  url: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
});

export const labIdParamSchema = z.object({ id: entityIdSchema });
export type LabIdParam = z.infer<typeof labIdParamSchema>;

export type LabDownloadResponse = z.infer<typeof labDownloadResponseSchema>;
