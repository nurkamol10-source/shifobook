import { z } from 'zod';
import { normalizeUzPhone } from '../utils/phone';

export const languageSchema = z.enum(['UZ', 'RU', 'EN']);
export type Language = z.infer<typeof languageSchema>;

export const localeSchema = z.enum(['uz', 'ru', 'en']);
export type Locale = z.infer<typeof localeSchema>;

/** Normalizes Uzbek input formats to E.164 before validation. */
export const phoneSchema = z
  .string()
  .trim()
  .min(1)
  .transform((value, ctx) => {
    const normalized = normalizeUzPhone(value);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'INVALID_UZ_PHONE',
      });
      return z.NEVER;
    }
    return normalized;
  });

export type Phone = z.infer<typeof phoneSchema>;

export const otpSendSchema = z.object({
  phone: phoneSchema,
  language: languageSchema.optional(),
});

export type OtpSendInput = z.infer<typeof otpSendSchema>;

export const otpVerifySchema = z.object({
  phone: phoneSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'INVALID_OTP_FORMAT'),
  fullName: z.string().trim().min(2).max(120).optional(),
  language: languageSchema.optional(),
  /**
   * Short-lived token returned by `POST /auth/telegram` when a verified Telegram
   * user has no linked phone yet. Verified server-side; never trusted raw.
   */
  telegramLinkToken: z.string().min(1).max(4096).optional(),
});

export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;

export const telegramAuthSchema = z.object({
  initData: z.string().min(1).max(8192),
  language: languageSchema.optional(),
});

export type TelegramAuthInput = z.infer<typeof telegramAuthSchema>;

export const refreshTokenSchema = z.object({
  /** Optional body fallback for native clients; web uses the HttpOnly cookie. */
  refreshToken: z.string().min(1).max(4096).optional(),
});

export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;

export const staffPasswordLoginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(8).max(128),
});

export type StaffPasswordLoginInput = z.infer<typeof staffPasswordLoginSchema>;
