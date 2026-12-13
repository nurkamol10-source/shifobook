import {
  formatTashkentDate,
  formatTashkentDateTime,
  formatTashkentTime,
  isSupportedLocale,
  tashkentDateKey,
  type SupportedLocale,
} from '@shifobook/shared';

export function asLocale(value: string): SupportedLocale {
  return isSupportedLocale(value) ? value : 'uz';
}

export function money(tiyin: string | bigint, locale: 'uz' | 'ru' | 'en'): string {
  const tiyinValue = typeof tiyin === 'bigint' ? tiyin : BigInt(tiyin);
  const sum = tiyinValue / 100n; // 100 tiyin = 1 UZS
  const formatted = sum.toLocaleString('en-US');
  const suffixes = { uz: 'so\'m', ru: 'сум', en: 'UZS' };
  return `${formatted} ${suffixes[locale]}`;
}

export function dateLabel(value: string, locale: string): string {
  return formatTashkentDate(value, asLocale(locale), 'medium');
}

export function shortDateLabel(value: string, locale: string): string {
  return formatTashkentDate(value, asLocale(locale), 'short');
}

export function timeLabel(value: string): string {
  return formatTashkentTime(value);
}

export function dateTimeLabel(value: string, locale: string): string {
  return formatTashkentDateTime(value, asLocale(locale), 'medium', 'short');
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const base = new Date(`${dateKey}T12:00:00+05:00`);
  base.setUTCDate(base.getUTCDate() + days);
  return tashkentDateKey(base);
}

export function upcomingDateKeys(count: number): string[] {
  const today = tashkentDateKey(new Date());
  return Array.from({ length: count }, (_, index) => addDaysToDateKey(today, index));
}

export function weekdayShort(dateKey: string, locale: string): string {
  const date = new Date(`${dateKey}T12:00:00+05:00`);
  return new Intl.DateTimeFormat(asLocale(locale) === 'en' ? 'en-GB' : asLocale(locale), {
    weekday: 'short',
    timeZone: 'Asia/Tashkent',
  }).format(date);
}

export function dayNumber(dateKey: string): string {
  return dateKey.slice(8, 10);
}

export function monthShort(dateKey: string, locale: string): string {
  const date = new Date(`${dateKey}T12:00:00+05:00`);
  return new Intl.DateTimeFormat(asLocale(locale) === 'en' ? 'en-GB' : asLocale(locale), {
    month: 'short',
    timeZone: 'Asia/Tashkent',
  }).format(date);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function phoneHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function isTerminalStatus(status: string): boolean {
  return [
    'CANCELLED_BY_PATIENT',
    'CANCELLED_BY_CLINIC',
    'NO_SHOW',
    'EXPIRED',
  ].includes(status);
}

export function statusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' | 'info' {
  switch (status) {
    case 'CONFIRMED':
    case 'COMPLETED':
      return 'success';
    case 'PENDING_PAYMENT':
      return 'warning';
    case 'CHECKED_IN':
      return 'info';
    case 'CANCELLED_BY_PATIENT':
    case 'CANCELLED_BY_CLINIC':
    case 'NO_SHOW':
    case 'EXPIRED':
      return 'danger';
    default:
      return 'neutral';
  }
}
