import { z } from 'zod';
import { TASHKENT_DISTRICT_SLUGS } from '../constants/districts';
import { TASHKENT_METRO_STATION_SLUGS } from '../constants/metro';
import { SPECIALTY_SLUGS } from '../constants/specialties';
import { isValidIsoDate } from '../utils/timezone';
import { entityIdSchema } from './ids';

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'INVALID_DATE_FORMAT')
  .refine(isValidIsoDate, 'INVALID_DATE');

export const districtSlugSchema = z.enum(TASHKENT_DISTRICT_SLUGS);
export const metroStationSlugSchema = z.enum(TASHKENT_METRO_STATION_SLUGS);
export const specialtySlugSchema = z.enum(SPECIALTY_SLUGS);

export const doctorSortSchema = z.enum(['nearest', 'cheapest', 'rating']);
export type DoctorSort = z.infer<typeof doctorSortSchema>;

export const booleanQuerySchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => value === true || value === 'true');

export const doctorSearchSchema = z.object({
  q: z.string().trim().max(120).optional(),
  specialty: specialtySlugSchema.optional(),
  district: districtSlugSchema.optional(),
  metro: metroStationSlugSchema.optional(),
  date: isoDateSchema.optional(),
  /** Blueprint `maxPrice`, expressed in whole UZS (converted to tiyin in the API). */
  maxPrice: z.coerce.number().int().positive().max(100_000_000).optional(),
  availableToday: booleanQuerySchema.optional(),
  onlinePayment: booleanQuerySchema.optional(),
  sort: doctorSortSchema.default('nearest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type DoctorSearchInput = z.infer<typeof doctorSearchSchema>;

export const doctorSlotsQuerySchema = z.object({
  date: isoDateSchema,
});

export type DoctorSlotsQuery = z.infer<typeof doctorSlotsQuerySchema>;

export const doctorIdParamSchema = z.object({
  id: entityIdSchema,
});

export type DoctorIdParam = z.infer<typeof doctorIdParamSchema>;

export const doctorSlotSchema = z.object({
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  displayTime: z.string().regex(/^\d{2}:\d{2}$/),
  available: z.boolean(),
});

export type DoctorSlot = z.infer<typeof doctorSlotSchema>;

export const doctorSlotsResponseSchema = z.object({
  doctorId: z.string(),
  date: z.string(),
  slots: z.array(doctorSlotSchema),
});

export type DoctorSlotsResponse = z.infer<typeof doctorSlotsResponseSchema>;

export const doctorSearchCardSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().url().nullable(),
  specialtySlug: z.string(),
  specialtyName: z.object({ uz: z.string(), ru: z.string(), en: z.string() }),
  experienceYears: z.number().int().nonnegative(),
  clinicId: z.string(),
  clinicName: z.object({ uz: z.string(), ru: z.string(), en: z.string() }),
  branch: z.object({
    id: z.string(),
    district: z.string(),
    metroStation: z.string().nullable(),
    address: z.object({ uz: z.string(), ru: z.string() }),
  }),
  ratingAvg: z.number().min(0).max(5),
  reviewCount: z.number().int().nonnegative(),
  priceTiyin: z.string(),
  primaryServiceId: z.string(),
  slots: z.array(doctorSlotSchema),
});

export type DoctorSearchCard = z.infer<typeof doctorSearchCardSchema>;

export const doctorSearchResponseSchema = z.object({
  items: z.array(doctorSearchCardSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
});

export type DoctorSearchResponse = z.infer<typeof doctorSearchResponseSchema>;

export const doctorServiceSummarySchema = z.object({
  id: z.string(),
  name: z.object({ uz: z.string(), ru: z.string() }),
  priceTiyin: z.string(),
  durationMin: z.number().int().positive(),
  isPrimary: z.boolean(),
  isHomeVisitAvailable: z.boolean(),
  homeVisitFeeTiyin: z.string().nullable(),
});

export type DoctorServiceSummary = z.infer<typeof doctorServiceSummarySchema>;

export const doctorDetailSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().url().nullable(),
  specialtySlug: z.string(),
  specialtyName: z.object({ uz: z.string(), ru: z.string(), en: z.string() }),
  experienceYears: z.number().int().nonnegative(),
  bio: z.object({ uz: z.string(), ru: z.string() }),
  ratingAvg: z.number().min(0).max(5),
  reviewCount: z.number().int().nonnegative(),
  clinic: z.object({
    id: z.string(),
    slug: z.string(),
    name: z.object({ uz: z.string(), ru: z.string(), en: z.string() }),
    isVerified: z.boolean(),
  }),
  branch: z.object({
    id: z.string(),
    name: z.object({ uz: z.string(), ru: z.string() }),
    district: z.string(),
    metroStation: z.string().nullable(),
    address: z.object({ uz: z.string(), ru: z.string() }),
    phone: z.string(),
    lat: z.number(),
    lng: z.number(),
  }),
  services: z.array(doctorServiceSummarySchema),
});

export type DoctorDetail = z.infer<typeof doctorDetailSchema>;
