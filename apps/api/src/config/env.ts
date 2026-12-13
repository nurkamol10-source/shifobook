import { z } from 'zod';

/**
 * Runtime environment contract. The API refuses to boot with a missing or
 * malformed secret instead of failing later on the first request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  TZ: z.string().default('Asia/Tashkent'),

  API_PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z
    .string()
    .trim()
    .regex(/^\/?[a-z0-9/_-]*$/i, 'INVALID_API_PREFIX')
    .default('/api/v1'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),

  BOT_TOKEN: z.string().min(1, 'BOT_TOKEN is required'),
  BOT_USERNAME: z.string().default('ShifoBookBot'),
  /** Dev-only: enables the header-driven mock Telegram user outside Telegram. */
  TELEGRAM_DEV_MOCK_SECRET: z.string().optional(),

  ESKIZ_BASE_URL: z.string().url().default('https://notify.eskiz.uz/api'),
  ESKIZ_EMAIL: z.string().min(1).default('dev@shifobook.local'),
  ESKIZ_PASSWORD: z.string().min(1).default('dev-eskiz-password'),
  ESKIZ_FROM: z.string().min(1).default('4546'),
  ESKIZ_TOKEN_REFRESH_DAYS: z.coerce.number().int().positive().default(20),

  OTP_TTL_SECONDS: z.coerce.number().int().positive().default(180),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
  OTP_WINDOW_SECONDS: z.coerce.number().int().positive().default(600),
  RATE_LIMIT_OTP_PER_10MIN: z.coerce.number().int().positive().default(3),
  RATE_LIMIT_OTP_IP_PER_10MIN: z.coerce.number().int().positive().default(30),
  RATE_LIMIT_OTP_VERIFY_IP_PER_10MIN: z.coerce.number().int().positive().default(30),
  RATE_LIMIT_TELEGRAM_PER_10MIN: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_REFRESH_PER_10MIN: z.coerce.number().int().positive().default(120),

  BOOKING_MIN_NOTICE_MINUTES: z.coerce.number().int().nonnegative().default(30),
  BOOKING_MIN_NOTICE_NON_API_MINUTES: z.coerce.number().int().nonnegative().default(60),
  CANCELLATION_FREE_WINDOW_HOURS: z.coerce.number().int().nonnegative().default(4),

  PATIENT_APP_URL: z.string().url().default('http://localhost:3000'),
  CLINIC_PORTAL_URL: z.string().url().default('http://localhost:3001'),
  TELEGRAM_MINI_APP_URL: z.string().url().default('http://localhost:3000'),
  CORS_ORIGINS: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional(),
  TELEGRAM_MAX_MSG_PER_SEC: z.coerce.number().int().positive().default(25),
  /** Real Bot API sends are enabled explicitly; tests/local defaults stay offline. */
  TELEGRAM_SEND_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),

  PAYME_MERCHANT_ID: z.string().min(1).default('dev-payme-merchant'),
  PAYME_SECRET_KEY: z.string().min(1).default('dev-payme-secret'),
  PAYME_LOGIN: z.string().min(1).default('Paycom'),
  PAYME_PAYMENT_URL: z.string().url().default('https://checkout.paycom.uz'),
  PAYME_TEST_MODE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),

  CLICK_SERVICE_ID: z.string().min(1).default('00000'),
  CLICK_MERCHANT_ID: z.string().min(1).default('dev-click-merchant'),
  CLICK_MERCHANT_USER_ID: z.string().min(1).default('dev-click-user'),
  CLICK_SECRET_KEY: z.string().min(1).default('dev-click-secret'),
  CLICK_PAYMENT_URL: z.string().url().default('https://my.click.uz/services/pay'),

  S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(1).default('shifobook-lab-results'),
  S3_ACCESS_KEY: z.string().min(1).default('shifobook'),
  S3_SECRET_KEY: z.string().min(1).default('shifobook-local-secret'),
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  S3_PRESIGN_EXPIRES_SECONDS: z.coerce.number().int().positive().max(3600).default(60),
  LAB_PDF_MAX_BYTES: z.coerce.number().int().positive().default(15_728_640),

  PAYMENT_HOLD_MINUTES: z.coerce.number().int().positive().default(10),
  PLATFORM_COMMISSION_BPS: z.coerce.number().int().nonnegative().default(1000),
  BNPL_MIN_AMOUNT_TIYIN: z.coerce.number().int().nonnegative().default(100_000_000),

  /** BullMQ workers run inside the API process by default; tests disable them. */
  JOBS_WORKERS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * `ConfigModule.validate` hook. Returning the parsed data gives the rest of the
 * app defaults for optional values (ports, TTLs, booking buffers).
 */
export function validateEnv(config: Record<string, unknown>): AppEnv {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration — ${issues}`);
  }
  return parsed.data;
}
