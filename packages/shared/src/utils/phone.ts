/** Uzbek mobile/modem prefixes accepted for patient accounts. */
const UZ_PREFIXES = [
  '20',
  '33',
  '50',
  '55',
  '77',
  '88',
  '90',
  '91',
  '93',
  '94',
  '95',
  '97',
  '98',
  '99',
];

export const UZ_PHONE_E164_REGEX = /^\+998(?:20|33|50|55|77|88|90|91|93|94|95|97|98|99)\d{7}$/;

/**
 * Normalize an Uzbek phone number to E.164 (`+998901234567`).
 * Accepts `+998…`, `998…`, `8…`, `0…` and bare 9-digit numbers, with spaces/dashes/parentheses.
 */
export function normalizeUzPhone(input: string): string | null {
  const cleaned = input.replace(/[\s().-]/g, '');
  let national: string;

  if (cleaned.startsWith('+998')) {
    national = cleaned.slice(4);
  } else if (cleaned.startsWith('998')) {
    national = cleaned.slice(3);
  } else if (cleaned.startsWith('8') && cleaned.length === 10) {
    national = cleaned.slice(1);
  } else if (cleaned.startsWith('0') && cleaned.length === 10) {
    national = cleaned.slice(1);
  } else if (/^\d{9}$/.test(cleaned)) {
    national = cleaned;
  } else {
    return null;
  }

  if (!/^\d{9}$/.test(national)) {
    return null;
  }
  if (!UZ_PREFIXES.some((prefix) => national.startsWith(prefix))) {
    return null;
  }
  return `+998${national}`;
}

export function isValidUzPhone(input: string): boolean {
  return UZ_PHONE_E164_REGEX.test(input) || normalizeUzPhone(input) !== null;
}

/** `+998901234567` → `+998 90 123 45 67` (display only). */
export function formatUzPhone(phone: string): string {
  const normalized = normalizeUzPhone(phone);
  if (!normalized) {
    return phone;
  }
  const national = normalized.slice(4);
  return `+998 ${national.slice(0, 2)} ${national.slice(2, 5)} ${national.slice(5, 7)} ${national.slice(7, 9)}`;
}

/** `+998901234567` → `90 123 45 67` (compact mobile display). */
export function formatUzPhoneNational(phone: string): string {
  const normalized = normalizeUzPhone(phone);
  return normalized ? formatUzPhone(normalized).slice(5) : phone;
}

export function maskUzPhone(phone: string): string {
  const normalized = normalizeUzPhone(phone);
  if (!normalized) {
    return '***';
  }
  return `${normalized.slice(0, 7)}***${normalized.slice(-2)}`;
}
