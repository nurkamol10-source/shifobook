import { z } from 'zod';

/**
 * Opaque entity identifier. Prisma emits 25-character cuids in production, but
 * seeded/demo records use stable readable ids (e.g. `cseeddoctor0000000000001`).
 * Keep the gate strict enough to reject junk while accepting both shapes.
 */
export const entityIdSchema = z
  .string()
  .trim()
  .regex(/^c[a-z0-9]{8,40}$/i, 'INVALID_ID');
