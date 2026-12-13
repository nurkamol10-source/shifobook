import { z } from 'zod';
import { entityIdSchema } from './ids';

export const createReviewSchema = z.object({
  appointmentId: entityIdSchema,
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;

export const reviewSchema = z.object({
  id: z.string(),
  patientName: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().nullable(),
  serviceNameUz: z.string().nullable(),
  serviceNameRu: z.string().nullable(),
  isVerified: z.boolean(),
  createdAt: z.string().datetime(),
});

export type ReviewDto = z.infer<typeof reviewSchema>;
