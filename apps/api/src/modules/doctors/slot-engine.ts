import type { AppointmentStatus } from '@prisma/client';
import {
  ACTIVE_APPOINTMENT_STATUSES,
  formatTashkentTime,
  tashkentDateKey,
  tashkentDateToUtcBounds,
  tashkentIsoWeekday,
  tashkentTimeToUtcIso,
} from '@shifobook/shared';

export interface ScheduleRuleInput {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
  isActive?: boolean;
}

export interface TimeRange {
  startAt: Date;
  endAt: Date;
}

export interface AppointmentOccupancy {
  slotStartAt: Date;
  slotEndAt: Date;
  status: AppointmentStatus;
  holdExpiresAt: Date | null;
}

export interface GenerateSlotsInput {
  date: string;
  slotDurationMin: number;
  rule: ScheduleRuleInput | null | undefined;
  blockedSlots: readonly TimeRange[];
  appointments: readonly AppointmentOccupancy[];
  now: Date;
  minNoticeMinutes: number;
}

export interface GeneratedSlot {
  startAt: string;
  endAt: string;
  displayTime: string;
  available: boolean;
}

const ACTIVE_STATUSES = new Set<string>(ACTIVE_APPOINTMENT_STATUSES);
const MINUTE_MS = 60_000;

function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.startAt.getTime() < b.endAt.getTime() && b.startAt.getTime() < a.endAt.getTime();
}

function isOccupied(appointment: AppointmentOccupancy, now: Date): boolean {
  if (!ACTIVE_STATUSES.has(appointment.status)) {
    return false;
  }
  // An expired payment hold must not keep the slot blocked.
  if (
    appointment.status === 'PENDING_PAYMENT' &&
    appointment.holdExpiresAt !== null &&
    appointment.holdExpiresAt.getTime() <= now.getTime()
  ) {
    return false;
  }
  return true;
}

/**
 * Generates available slots for one Tashkent calendar day.
 *
 * Order of the blueprint §5.2 algorithm: schedule rule → working window →
 * break → past/buffer → blocked slots → active appointments (ignoring expired
 * holds). All computation happens on UTC instants; wall-clock strings are only
 * interpreted through the Asia/Tashkent helpers.
 */
export function generateSlotsForDate(input: GenerateSlotsInput): GeneratedSlot[] {
  const { date, slotDurationMin, rule, blockedSlots, appointments, now, minNoticeMinutes } = input;

  if (!rule || rule.isActive === false || slotDurationMin <= 0) {
    return [];
  }

  const weekday = tashkentIsoWeekday(date);
  if (rule.dayOfWeek !== weekday) {
    return [];
  }

  const dayStart = new Date(tashkentTimeToUtcIso(date, rule.startTime));
  const dayEnd = new Date(tashkentTimeToUtcIso(date, rule.endTime));
  if (dayEnd.getTime() <= dayStart.getTime()) {
    return [];
  }

  const breakRange =
    rule.breakStart && rule.breakEnd
      ? {
          startAt: new Date(tashkentTimeToUtcIso(date, rule.breakStart)),
          endAt: new Date(tashkentTimeToUtcIso(date, rule.breakEnd)),
        }
      : null;

  const bufferEnd = new Date(now.getTime() + minNoticeMinutes * MINUTE_MS);
  const durationMs = slotDurationMin * MINUTE_MS;
  const slots: GeneratedSlot[] = [];

  for (
    let cursor = dayStart.getTime();
    cursor + durationMs <= dayEnd.getTime();
    cursor += durationMs
  ) {
    const candidate: TimeRange = {
      startAt: new Date(cursor),
      endAt: new Date(cursor + durationMs),
    };

    if (candidate.startAt.getTime() < bufferEnd.getTime()) {
      continue;
    }
    if (breakRange && overlaps(candidate, breakRange)) {
      continue;
    }
    if (blockedSlots.some((block) => overlaps(candidate, block))) {
      continue;
    }
    if (
      appointments.some(
        (appointment) =>
          isOccupied(appointment, now) &&
          overlaps(candidate, {
            startAt: appointment.slotStartAt,
            endAt: appointment.slotEndAt,
          }),
      )
    ) {
      continue;
    }

    slots.push({
      startAt: candidate.startAt.toISOString(),
      endAt: candidate.endAt.toISOString(),
      displayTime: formatTashkentTime(candidate.startAt),
      available: true,
    });
  }

  return slots;
}

const DAY_MS = 86_400_000;

/** Adds days to a Tashkent calendar date without DST pitfalls (fixed UTC+5). */
export function addDaysToTashkentDate(date: string, days: number): string {
  const { start } = tashkentDateToUtcBounds(date);
  return tashkentDateKey(new Date(start.getTime() + days * DAY_MS));
}
