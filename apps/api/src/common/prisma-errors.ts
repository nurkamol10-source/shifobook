import { Prisma } from '@prisma/client';

/**
 * PostgreSQL raises 23505 (unique_violation) for both Prisma `@unique` fields
 * and raw partial unique indexes. Prisma surfaces it as P2002; the partial
 * `uniq_active_doctor_slot` index may only be identifiable by its target list.
 */
export function isUniqueViolation(error: unknown, field?: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return false;
  }
  if (!field) {
    return true;
  }
  const target = error.meta?.target;
  const values = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
  return values.some((value) => value.includes(field));
}

export function isSlotConflict(error: unknown): boolean {
  return (
    isUniqueViolation(error, 'slotStartAt') || isUniqueViolation(error, 'uniq_active_doctor_slot')
  );
}
