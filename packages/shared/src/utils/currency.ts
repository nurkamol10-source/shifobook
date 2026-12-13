import type { SupportedLocale } from '../constants/locales';

/**
 * Money in ShifoBook is always an integer number of tiyin.
 * 1 UZS = 100 tiyin. Never use floats for money.
 */
export const TIYIN_PER_UZS = 100n;

const GROUP_SEPARATOR = '\u00A0';
const CURRENCY_SUFFIX: Record<SupportedLocale, string> = {
  uz: "so'm",
  ru: 'сум',
  en: 'UZS',
};

export function toTiyin(value: bigint | number | string, field = 'amount'): bigint {
  if (typeof value === 'bigint') {
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`${field} must be a safe integer number`);
    }
    return BigInt(value);
  }

  const normalized = value.trim();
  if (!/^-?\d+$/.test(normalized)) {
    throw new RangeError(`${field} must be an integer string`);
  }
  return BigInt(normalized);
}

/** Convert a whole-UZS amount (e.g. 150000) to tiyin (15_000_000n). */
export function uzsToTiyin(uzs: bigint | number | string): bigint {
  return toTiyin(uzs, 'uzs') * TIYIN_PER_UZS;
}

/** Convert tiyin to whole UZS, truncating sub-UZS remainders (prices must be whole UZS). */
export function tiyinToUzs(tiyin: bigint | number | string): bigint {
  return toTiyin(tiyin, 'tiyin') / TIYIN_PER_UZS;
}

/** Serialize a tiyin value for JSON APIs without precision loss. */
export function tiyinToJson(tiyin: bigint | number | string): string {
  return toTiyin(tiyin, 'tiyin').toString();
}

function groupDigits(digits: string): string {
  const negative = digits.startsWith('-');
  const absolute = negative ? digits.slice(1) : digits;
  const grouped = absolute.replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEPARATOR);
  return negative ? `-${grouped}` : grouped;
}

/**
 * Format a tiyin amount for display.
 * 15_000_000n → "150 000 so'm" (uz) | "150 000 сум" (ru) | "150 000 UZS" (en)
 */
export function formatUzs(tiyin: bigint | number | string, locale: SupportedLocale = 'uz'): string {
  const sum = tiyinToUzs(tiyin);
  return `${groupDigits(sum.toString())} ${CURRENCY_SUFFIX[locale]}`;
}

/** Format a whole-UZS amount that is already in sums (for schema.org / provider fields). */
export function formatUzsSum(
  uzs: bigint | number | string,
  locale: SupportedLocale = 'uz',
): string {
  return `${groupDigits(toTiyin(uzs, 'uzs').toString())} ${CURRENCY_SUFFIX[locale]}`;
}

export function formatUzsRange(
  minTiyin: bigint | number | string,
  maxTiyin: bigint | number | string,
  locale: SupportedLocale = 'uz',
): string {
  return `${formatUzs(minTiyin, locale)} – ${formatUzs(maxTiyin, locale)}`;
}

/**
 * Parse a user-entered UZS string ("150 000", "150,000 so'm") into tiyin.
 * Returns null for malformed or negative input.
 */
export function parseUzsInputToTiyin(input: string): bigint | null {
  if (input.includes('-')) {
    return null;
  }
  const digits = input.replace(/[^\d]/g, '');
  if (!digits) {
    return null;
  }
  return BigInt(digits) * TIYIN_PER_UZS;
}
