import { LOCALE_TO_BCP47, type SupportedLocale } from '../constants/locales';

export const TASHKENT_TIME_ZONE = 'Asia/Tashkent';
/** Uzbekistan has used a fixed UTC+5 offset with no DST since 1992. */
export const TASHKENT_UTC_OFFSET = '+05:00';
export const TASHKENT_OFFSET_MINUTES = 300;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidIsoDate(date: string): boolean {
  const match = DATE_RE.exec(date);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function isValidTimeOfDay(time: string): boolean {
  return TIME_RE.test(time);
}

/** UTC bounds of a Tashkent calendar day. `2026-05-14` → 2026-05-13T19:00:00Z .. 2026-05-14T19:00:00Z. */
export function tashkentDateToUtcBounds(date: string): { start: Date; end: Date } {
  if (!isValidIsoDate(date)) {
    throw new Error(`Invalid calendar date: ${date}`);
  }
  const start = new Date(`${date}T00:00:00${TASHKENT_UTC_OFFSET}`);
  const end = new Date(start.getTime() + DAY_MS);
  return { start, end };
}

/** Convert a Tashkent wall-clock time to a UTC ISO instant. */
export function tashkentTimeToUtcIso(date: string, time: string): string {
  if (!isValidIsoDate(date)) {
    throw new Error(`Invalid calendar date: ${date}`);
  }
  if (!isValidTimeOfDay(time)) {
    throw new Error(`Invalid time of day: ${time}`);
  }
  return new Date(`${date}T${time}:00${TASHKENT_UTC_OFFSET}`).toISOString();
}

/** `2026-05-14T09:30:00.000Z` → `2026-05-14` in Tashkent. */
export function tashkentDateKey(date: Date | string): string {
  const instant = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`Invalid date: ${String(date)}`);
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TASHKENT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Display time in Tashkent, 24-hour format: "14:30". */
export function formatTashkentTime(date: Date | string, withSeconds = false): string {
  const instant = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`Invalid date: ${String(date)}`);
  }
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TASHKENT_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(withSeconds ? { second: '2-digit' as const } : {}),
  }).format(instant);
}

/** Display date in Tashkent with localized month/day names. */
export function formatTashkentDate(
  date: Date | string,
  locale: SupportedLocale = 'uz',
  dateStyle: 'short' | 'medium' | 'long' = 'medium',
): string {
  const instant = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`Invalid date: ${String(date)}`);
  }
  return new Intl.DateTimeFormat(LOCALE_TO_BCP47[locale], {
    timeZone: TASHKENT_TIME_ZONE,
    dateStyle,
  }).format(instant);
}

export function formatTashkentDateTime(
  date: Date | string,
  locale: SupportedLocale = 'uz',
  dateStyle: 'short' | 'medium' | 'long' = 'medium',
  timeStyle: 'short' | 'medium' = 'short',
): string {
  const instant = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`Invalid date: ${String(date)}`);
  }
  return new Intl.DateTimeFormat(LOCALE_TO_BCP47[locale], {
    timeZone: TASHKENT_TIME_ZONE,
    dateStyle,
    timeStyle,
  }).format(instant);
}

/** ISO weekday (1 = Monday … 7 = Sunday) for a Tashkent calendar date. */
export function tashkentIsoWeekday(date: string): number {
  const noon = new Date(`${date}T12:00:00${TASHKENT_UTC_OFFSET}`);
  const day = noon.getUTCDay();
  return ((day + 6) % 7) + 1;
}

export function tashkentHour(date: Date | string): number {
  const instant = typeof date === 'string' ? new Date(date) : date;
  return Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TASHKENT_TIME_ZONE,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(instant),
  );
}

export function addMinutesUtc(date: Date | string, minutes: number): Date {
  const instant = typeof date === 'string' ? new Date(date) : date;
  return new Date(instant.getTime() + minutes * 60_000);
}

export function minutesBetweenUtc(from: Date | string, to: Date | string): number {
  const a = typeof from === 'string' ? new Date(from) : from;
  const b = typeof to === 'string' ? new Date(to) : to;
  return Math.round((b.getTime() - a.getTime()) / 60_000);
}

/** Free cancellation / reschedule window (default 4 hours before the visit). */
export function isWithinFreeCancellationWindow(
  slotStartAt: Date | string,
  now: Date = new Date(),
  hours = 4,
): boolean {
  const slot = typeof slotStartAt === 'string' ? new Date(slotStartAt) : slotStartAt;
  return slot.getTime() - now.getTime() > hours * 60 * 60 * 1000;
}

/** True when two instants fall on the same Tashkent calendar day. */
export function isSameTashkentDay(a: Date | string, b: Date | string): boolean {
  return tashkentDateKey(a) === tashkentDateKey(b);
}

/** Start of the current Tashkent day, as a UTC instant. */
export function startOfTodayTashkent(now: Date = new Date()): Date {
  return tashkentDateToUtcBounds(tashkentDateKey(now)).start;
}
