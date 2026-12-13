import { z } from 'zod';
import { isoDateSchema } from './search';
import { languageSchema, phoneSchema } from './auth';
import { entityIdSchema } from './ids';

export const appointmentStatusSchema = z.enum([
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCELLED_BY_PATIENT',
  'CANCELLED_BY_CLINIC',
  'NO_SHOW',
  'EXPIRED',
]);

export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;

/** Statuses that occupy a doctor's slot (must match uniq_active_doctor_slot SQL). */
export const ACTIVE_APPOINTMENT_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
] as const satisfies readonly AppointmentStatus[];

export const paymentProviderSchema = z.enum([
  'AT_CLINIC',
  'PAYME',
  'CLICK',
  'UZUM_NASIYA',
  'ALIF_NASIYA',
  'CORPORATE_WALLET',
]);

export type PaymentProvider = z.infer<typeof paymentProviderSchema>;

export const paymentStatusSchema = z.enum(['UNPAID', 'PENDING', 'PAID', 'REFUNDED', 'FAILED']);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

export const visitTypeSchema = z.enum(['IN_CLINIC', 'HOME_VISIT']);
export type VisitType = z.infer<typeof visitTypeSchema>;

export const acquisitionSourceSchema = z.enum(['MARKETPLACE', 'CLINIC_DIRECT']);
export type AcquisitionSource = z.infer<typeof acquisitionSourceSchema>;

export const createAppointmentSchema = z
  .object({
    doctorId: entityIdSchema,
    serviceId: entityIdSchema,
    slotStartAt: z.string().datetime({ offset: true }),
    patientName: z.string().trim().min(2).max(120),
    patientPhone: phoneSchema,
    visitType: visitTypeSchema.default('IN_CLINIC'),
    paymentProvider: paymentProviderSchema.default('AT_CLINIC'),
    homeAddress: z.string().trim().min(5).max(500).optional(),
    homeLat: z.number().finite().min(-90).max(90).optional(),
    homeLng: z.number().finite().min(-180).max(180).optional(),
    language: languageSchema.optional(),
    acquisitionSource: acquisitionSourceSchema.default('MARKETPLACE'),
  })
  .superRefine((data, ctx) => {
    if (data.visitType === 'HOME_VISIT' && !data.homeAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['homeAddress'],
        message: 'HOME_ADDRESS_REQUIRED',
      });
    }
    if (data.visitType === 'IN_CLINIC' && data.homeAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['homeAddress'],
        message: 'HOME_ADDRESS_NOT_ALLOWED_FOR_IN_CLINIC',
      });
    }
  });

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const rescheduleAppointmentSchema = z.object({
  slotStartAt: z.string().datetime({ offset: true }),
});

export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;

export const cancelAppointmentSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export type CancelAppointmentInput = z.infer<typeof cancelAppointmentSchema>;

export const waitlistSchema = z.object({
  doctorId: entityIdSchema,
  targetDate: isoDateSchema,
});

export type WaitlistInput = z.infer<typeof waitlistSchema>;

export const familyMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: phoneSchema,
  relationship: z.enum(['CHILD', 'PARENT', 'SPOUSE', 'OTHER']).default('OTHER'),
});

export type FamilyMemberInput = z.infer<typeof familyMemberSchema>;

export const appointmentIdSchema = z.object({
  id: entityIdSchema,
});

export const bookingCodeSchema = z
  .string()
  .trim()
  .regex(/^SB-\d{5}$/, 'INVALID_BOOKING_CODE');

export const appointmentDtoSchema = z.object({
  id: z.string(),
  bookingCode: z.string(),
  status: appointmentStatusSchema,
  paymentStatus: paymentStatusSchema,
  paymentProvider: paymentProviderSchema,
  visitType: visitTypeSchema,
  acquisitionSource: acquisitionSourceSchema,
  doctorId: z.string(),
  doctorName: z.string(),
  clinicId: z.string(),
  clinicName: z.object({ uz: z.string(), ru: z.string() }),
  branchId: z.string(),
  branchName: z.object({ uz: z.string(), ru: z.string() }),
  branchAddress: z.object({ uz: z.string(), ru: z.string() }),
  serviceId: z.string(),
  serviceName: z.object({ uz: z.string(), ru: z.string() }),
  slotStartAt: z.string().datetime(),
  slotEndAt: z.string().datetime(),
  displayDate: z.string(),
  displayTime: z.string(),
  priceTiyin: z.string(),
  holdExpiresAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export type AppointmentDto = z.infer<typeof appointmentDtoSchema>;

export const checkoutSessionSchema = z.object({
  provider: z.enum(['PAYME', 'CLICK']),
  url: z.string().url(),
  amountTiyin: z.string(),
  expiresAt: z.string().datetime(),
});

export type CheckoutSession = z.infer<typeof checkoutSessionSchema>;

export const createAppointmentResponseSchema = z.object({
  appointment: appointmentDtoSchema,
  checkout: checkoutSessionSchema.nullable(),
});

export type CreateAppointmentResponse = z.infer<typeof createAppointmentResponseSchema>;

export const appointmentListResponseSchema = z.object({
  upcoming: z.array(appointmentDtoSchema),
  past: z.array(appointmentDtoSchema),
});

export type AppointmentListResponse = z.infer<typeof appointmentListResponseSchema>;

export const waitlistEntrySchema = z.object({
  id: z.string(),
  doctorId: z.string(),
  targetDate: z.string(),
  notified: z.boolean(),
  createdAt: z.string().datetime(),
});

export type WaitlistEntryDto = z.infer<typeof waitlistEntrySchema>;

export const waitlistResponseSchema = z.object({ entry: waitlistEntrySchema });
export type WaitlistResponse = z.infer<typeof waitlistResponseSchema>;

export type AppointmentIdParam = z.infer<typeof appointmentIdSchema>;
