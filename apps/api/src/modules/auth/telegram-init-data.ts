import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../../common/errors/app-error';

const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 5 * 60;

const telegramUserSchema = z.object({
  id: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  first_name: z.string().max(128).optional(),
  last_name: z.string().max(128).optional(),
  username: z.string().max(128).optional(),
  language_code: z.string().max(16).optional(),
  photo_url: z.string().url().optional(),
});

export interface TelegramProfile {
  id: string;
  firstName: string;
  lastName: string | null;
  username: string | null;
  languageCode: string | null;
  photoUrl: string | null;
  fullName: string;
}

function parseTelegramProfile(userJson: string | null): TelegramProfile {
  if (!userJson) {
    throw new AppError(401, 'TELEGRAM_USER_MISSING', 'initData does not contain a Telegram user');
  }

  let raw: unknown;
  try {
    raw = JSON.parse(userJson);
  } catch {
    throw new AppError(401, 'TELEGRAM_USER_INVALID', 'initData user payload is not valid JSON');
  }

  const parsed = telegramUserSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(401, 'TELEGRAM_USER_INVALID', 'initData user payload is invalid');
  }

  const user = parsed.data;
  const firstName = user.first_name?.trim() || 'Telegram user';
  const lastName = user.last_name?.trim() || null;
  const fullName = [firstName, lastName].filter(Boolean).join(' ');

  return {
    id: String(user.id),
    firstName,
    lastName,
    username: user.username ?? null,
    languageCode: user.language_code ?? null,
    photoUrl: user.photo_url ?? null,
    fullName,
  };
}

/**
 * Validates Telegram Mini App `initData` exactly per the official spec:
 * `secret = HMAC_SHA256("WebAppData", BOT_TOKEN)` then
 * `HMAC_SHA256(secret, sortedDataCheckString) === hash`, in constant time.
 * `auth_date` older than 24 hours (or far in the future) is rejected.
 */
export function validateTelegramInitData(
  initData: string,
  botToken: string,
  now: Date = new Date(),
): TelegramProfile {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');

  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) {
    throw new AppError(401, 'TELEGRAM_HASH_MISSING', 'initData hash is missing or malformed');
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== 'hash' && key !== 'signature')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computed = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const received = Buffer.from(hash, 'hex');

  if (received.length !== computed.length || !timingSafeEqual(received, computed)) {
    throw new AppError(401, 'TELEGRAM_HASH_INVALID', 'initData signature is invalid');
  }

  const authDateRaw = params.get('auth_date');
  const authDate = authDateRaw === null ? Number.NaN : Number.parseInt(authDateRaw, 10);
  if (!Number.isFinite(authDate)) {
    throw new AppError(401, 'TELEGRAM_AUTH_DATE_MISSING', 'initData auth_date is missing');
  }

  const nowSeconds = Math.floor(now.getTime() / 1000);
  const ageSeconds = nowSeconds - authDate;
  if (ageSeconds > MAX_AUTH_AGE_SECONDS) {
    throw new AppError(401, 'TELEGRAM_INIT_DATA_EXPIRED', 'initData is older than 24 hours');
  }
  if (ageSeconds < -MAX_FUTURE_SKEW_SECONDS) {
    throw new AppError(401, 'TELEGRAM_AUTH_DATE_INVALID', 'initData auth_date is in the future');
  }

  return parseTelegramProfile(params.get('user'));
}
