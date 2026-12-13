import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, type Language, type User } from '@prisma/client';
import type { OtpSendInput, OtpVerifyInput, TelegramAuthInput } from '@shifobook/shared';
import { z } from 'zod';
import { parseDurationMs } from '../../common/duration';
import { AppError } from '../../common/errors/app-error';
import type {
  AccessTokenPayload,
  RefreshTokenPayload,
  TelegramLinkPayload,
} from '../../common/interfaces/jwt-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { RateLimitService } from '../../common/rate-limit.service';
import { EskizService } from './eskiz.service';
import { validateTelegramInitData, type TelegramProfile } from './telegram-init-data';

const TELEGRAM_LINK_TTL_SECONDS = 10 * 60;

const devTelegramUserSchema = z.object({
  id: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).optional(),
  firstName: z.string().max(128).optional(),
  lastName: z.string().max(128).optional(),
  username: z.string().max(128).optional(),
});

export interface PublicUser {
  id: string;
  phone: string;
  fullName: string;
  role: User['role'];
  language: User['language'];
  clinicId: string | null;
  telegramId: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: PublicUser;
}

export interface TelegramLinkRequired {
  requiresPhone: true;
  telegramLinkToken: string;
  telegram: {
    id: string;
    firstName: string;
    lastName: string | null;
    username: string | null;
  };
}

export type TelegramLoginResult = AuthTokens | TelegramLinkRequired;

export interface OtpSendResult {
  sent: true;
  expiresInSeconds: number;
  /** Development-only, for local testing. Never emitted in production. */
  devCode?: string;
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    phone: user.phone,
    fullName: user.fullName,
    role: user.role,
    language: user.language,
    clinicId: user.clinicId,
    telegramId: user.telegramId,
  };
}

function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Auth flows:
 * - Telegram Mini App `initData` → existing user gets JWTs; a verified user with
 *   no linked phone gets a 10-minute signed link token, then links via OTP.
 * - Eskiz.uz SMS OTP → Redis code + attempt counters → user upsert → JWTs.
 * - Refresh tokens are stateless 30-day JWTs rotated on every refresh.
 */
@Injectable()
export class AuthService {
  private readonly botToken: string;
  private readonly jwtSecret: string;
  private readonly refreshSecret: string;
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlSeconds: number;
  private readonly otpTtlSeconds: number;
  private readonly otpMaxAttempts: number;
  private readonly otpWindowSeconds: number;
  private readonly otpRateLimit: number;
  private readonly otpIpRateLimit: number;
  private readonly otpVerifyIpRateLimit: number;
  private readonly telegramRateLimit: number;
  private readonly refreshRateLimit: number;
  private readonly isDevelopment: boolean;

  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly eskizService: EskizService,
    private readonly rateLimitService: RateLimitService,
  ) {
    this.botToken = this.configService.getOrThrow<string>('BOT_TOKEN');
    this.jwtSecret = this.configService.getOrThrow<string>('JWT_SECRET');
    this.refreshSecret = this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
    this.accessTtlSeconds = Math.max(
      1,
      Math.floor(
        parseDurationMs(this.configService.get<string>('JWT_ACCESS_TTL') ?? '15m', 900_000) / 1000,
      ),
    );
    this.refreshTtlSeconds = Math.max(
      1,
      Math.floor(
        parseDurationMs(
          this.configService.get<string>('JWT_REFRESH_TTL') ?? '30d',
          30 * 24 * 60 * 60 * 1000,
        ) / 1000,
      ),
    );
    this.otpTtlSeconds = Number(this.configService.get<string>('OTP_TTL_SECONDS') ?? 180);
    this.otpMaxAttempts = Number(this.configService.get<string>('OTP_MAX_ATTEMPTS') ?? 3);
    this.otpWindowSeconds = Number(this.configService.get<string>('OTP_WINDOW_SECONDS') ?? 600);
    this.otpRateLimit = Number(this.configService.get<string>('RATE_LIMIT_OTP_PER_10MIN') ?? 3);
    this.otpIpRateLimit = Number(
      this.configService.get<string>('RATE_LIMIT_OTP_IP_PER_10MIN') ?? 30,
    );
    this.otpVerifyIpRateLimit = Number(
      this.configService.get<string>('RATE_LIMIT_OTP_VERIFY_IP_PER_10MIN') ?? 30,
    );
    this.telegramRateLimit = Number(
      this.configService.get<string>('RATE_LIMIT_TELEGRAM_PER_10MIN') ?? 100,
    );
    this.refreshRateLimit = Number(
      this.configService.get<string>('RATE_LIMIT_REFRESH_PER_10MIN') ?? 120,
    );
    this.isDevelopment = this.configService.get<string>('NODE_ENV') !== 'production';
  }

  get refreshTokenMaxAgeMs(): number {
    return this.refreshTtlSeconds * 1000;
  }

  async loginWithTelegram(
    input: TelegramAuthInput,
    clientIp: string,
    devSecret?: string,
    devUserJson?: string,
  ): Promise<TelegramLoginResult> {
    await this.rateLimitService.enforce(
      `auth:telegram:ip:${clientIp}`,
      this.telegramRateLimit,
      this.otpWindowSeconds,
      'TELEGRAM_RATE_LIMITED',
      'Too many Telegram authentication attempts',
    );

    const devProfile = this.resolveDevProfile(devSecret, devUserJson);
    const profile = devProfile ?? validateTelegramInitData(input.initData, this.botToken);

    const existing = await this.prisma.user.findUnique({ where: { telegramId: profile.id } });
    if (existing) {
      const updated = await this.prisma.user.update({
        where: { id: existing.id },
        data: {
          ...(input.language ? { language: input.language } : {}),
          ...(existing.fullName.trim().length === 0 ? { fullName: profile.fullName } : {}),
        },
      });
      return this.issueTokens(updated);
    }

    const telegramLinkToken = await this.jwtService.signAsync(
      { typ: 'telegram_link', telegramId: profile.id, fullName: profile.fullName },
      { secret: this.jwtSecret, expiresIn: TELEGRAM_LINK_TTL_SECONDS },
    );

    return {
      requiresPhone: true,
      telegramLinkToken,
      telegram: {
        id: profile.id,
        firstName: profile.firstName,
        lastName: profile.lastName,
        username: profile.username,
      },
    };
  }

  async sendOtp(input: OtpSendInput, clientIp: string): Promise<OtpSendResult> {
    await this.rateLimitService.enforce(
      `otp:send:phone:${input.phone}`,
      this.otpRateLimit,
      this.otpWindowSeconds,
      'OTP_RATE_LIMITED',
      'Too many verification codes requested',
    );
    await this.rateLimitService.enforce(
      `otp:send:ip:${clientIp}`,
      this.otpIpRateLimit,
      this.otpWindowSeconds,
      'OTP_RATE_LIMITED',
      'Too many verification codes requested',
    );

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const codeKey = `otp:code:${input.phone}`;
    const attemptsKey = `otp:attempts:${input.phone}`;
    const language: Language = input.language ?? 'UZ';

    await this.redisService.client.set(
      codeKey,
      this.hashOtp(input.phone, code),
      'EX',
      this.otpTtlSeconds,
    );
    await this.redisService.client.del(attemptsKey);

    try {
      await this.eskizService.sendOtp(input.phone, code, language, this.otpTtlSeconds);
    } catch (error) {
      await this.redisService.client.del(codeKey);
      throw error;
    }

    return {
      sent: true,
      expiresInSeconds: this.otpTtlSeconds,
      ...(this.isDevelopment ? { devCode: code } : {}),
    };
  }

  async verifyOtp(input: OtpVerifyInput, clientIp: string): Promise<AuthTokens> {
    await this.rateLimitService.enforce(
      `otp:verify:ip:${clientIp}`,
      this.otpVerifyIpRateLimit,
      this.otpWindowSeconds,
      'OTP_VERIFY_RATE_LIMITED',
      'Too many verification attempts',
    );

    const codeKey = `otp:code:${input.phone}`;
    const attemptsKey = `otp:attempts:${input.phone}`;

    const storedHash = await this.redisService.client.get(codeKey);
    if (!storedHash) {
      throw new AppError(400, 'OTP_EXPIRED', 'The verification code has expired');
    }

    const attempts = await this.redisService.client.incr(attemptsKey);
    if (attempts === 1) {
      await this.redisService.client.expire(attemptsKey, this.otpTtlSeconds);
    }
    if (attempts > this.otpMaxAttempts) {
      await this.redisService.client.del(codeKey);
      throw new AppError(429, 'OTP_ATTEMPTS_EXCEEDED', 'Too many incorrect verification attempts');
    }

    const matches = constantTimeEqual(storedHash, this.hashOtp(input.phone, input.code));
    if (!matches) {
      throw new AppError(400, 'OTP_INVALID', 'The verification code is incorrect', {
        attemptsRemaining: Math.max(0, this.otpMaxAttempts - attempts),
      });
    }

    await Promise.all([
      this.redisService.client.del(codeKey),
      this.redisService.client.del(attemptsKey),
    ]);

    const telegramLink = input.telegramLinkToken
      ? await this.readTelegramLinkToken(input.telegramLinkToken)
      : null;

    return this.linkOrCreateUser(input, telegramLink);
  }

  async refresh(refreshToken: string, clientIp: string): Promise<AuthTokens> {
    await this.rateLimitService.enforce(
      `auth:refresh:ip:${clientIp}`,
      this.refreshRateLimit,
      this.otpWindowSeconds,
      'REFRESH_RATE_LIMITED',
      'Too many refresh attempts',
    );

    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(refreshToken, {
        secret: this.refreshSecret,
      });
    } catch {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'The refresh token is invalid or expired');
    }

    if (payload.typ !== 'refresh' || !payload.sub || !payload.jti) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'The refresh token is invalid or expired');
    }

    // Atomic one-time-use check: a reused token is already gone.
    const storedUserId = await this.redisService.client.getdel(`refresh:jti:${payload.jti}`);
    if (!storedUserId || storedUserId !== payload.sub) {
      throw new AppError(401, 'REFRESH_TOKEN_REUSED', 'The refresh token has already been used');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw new AppError(401, 'ACCOUNT_NOT_FOUND', 'The account no longer exists');
    }

    return this.issueTokens(user);
  }

  /** Best-effort revocation used by logout; expired tokens are ignored. */
  async revokeRefreshToken(refreshToken: string): Promise<void> {
    try {
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(refreshToken, {
        secret: this.refreshSecret,
      });
      if (payload.typ === 'refresh' && payload.jti) {
        await this.redisService.client.del(`refresh:jti:${payload.jti}`);
      }
    } catch {
      // Logout must stay idempotent even when the cookie is stale.
    }
  }

  async getMe(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError(401, 'ACCOUNT_NOT_FOUND', 'The account no longer exists');
    }
    return toPublicUser(user);
  }

  private async linkOrCreateUser(
    input: OtpVerifyInput,
    telegramLink: TelegramLinkPayload | null,
  ): Promise<AuthTokens> {
    const existing = await this.prisma.user.findUnique({ where: { phone: input.phone } });

    if (telegramLink && telegramLink.telegramId) {
      const owner = await this.prisma.user.findUnique({
        where: { telegramId: telegramLink.telegramId },
      });
      if (owner && owner.id !== existing?.id) {
        throw new AppError(
          409,
          'TELEGRAM_ALREADY_LINKED',
          'This Telegram account is already linked to another phone number',
        );
      }
    }

    try {
      if (existing) {
        const updated = await this.prisma.user.update({
          where: { id: existing.id },
          data: {
            ...(input.fullName ? { fullName: input.fullName } : {}),
            ...(input.language ? { language: input.language } : {}),
            ...(telegramLink && !existing.telegramId
              ? { telegramId: telegramLink.telegramId }
              : {}),
            ...(telegramLink && existing.fullName.trim().length === 0
              ? { fullName: telegramLink.fullName }
              : {}),
          },
        });
        return this.issueTokens(updated);
      }

      const created = await this.prisma.user.create({
        data: {
          phone: input.phone,
          fullName: input.fullName ?? telegramLink?.fullName ?? 'ShifoBook Patient',
          language: input.language ?? 'UZ',
          telegramId: telegramLink?.telegramId ?? null,
        },
      });
      return this.issueTokens(created);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError(
          409,
          'ACCOUNT_LINK_CONFLICT',
          'Phone or Telegram account already linked',
        );
      }
      throw error;
    }
  }

  private async readTelegramLinkToken(token: string): Promise<TelegramLinkPayload> {
    try {
      const payload = await this.jwtService.verifyAsync<TelegramLinkPayload>(token, {
        secret: this.jwtSecret,
      });
      if (payload.typ !== 'telegram_link' || !payload.telegramId) {
        throw new Error('wrong token type');
      }
      return payload;
    } catch {
      throw new AppError(
        401,
        'INVALID_TELEGRAM_LINK_TOKEN',
        'The Telegram link token is invalid or expired',
      );
    }
  }

  private async issueTokens(user: User): Promise<AuthTokens> {
    const accessPayload: AccessTokenPayload = {
      sub: user.id,
      phone: user.phone,
      role: user.role,
      clinicId: user.clinicId,
      telegramId: user.telegramId,
      typ: 'access',
    };
    const refreshPayload: RefreshTokenPayload = {
      sub: user.id,
      typ: 'refresh',
      jti: randomUUID(),
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.jwtSecret,
        expiresIn: this.accessTtlSeconds,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.refreshSecret,
        expiresIn: this.refreshTtlSeconds,
      }),
    ]);

    await this.redisService.client.set(
      `refresh:jti:${refreshPayload.jti}`,
      user.id,
      'EX',
      this.refreshTtlSeconds,
    );

    return {
      accessToken,
      refreshToken,
      expiresInSeconds: this.accessTtlSeconds,
      user: toPublicUser(user),
    };
  }

  private hashOtp(phone: string, code: string): string {
    return createHmac('sha256', this.jwtSecret).update(`otp:${phone}:${code}`).digest('hex');
  }

  /**
   * Development-only header fallback for browser testing outside Telegram.
   * Requires `TELEGRAM_DEV_MOCK_SECRET` and is impossible in production.
   */
  private resolveDevProfile(devSecret?: string, devUserJson?: string): TelegramProfile | null {
    if (!this.isDevelopment || !devSecret) {
      return null;
    }

    const expectedSecret = this.configService.get<string>('TELEGRAM_DEV_MOCK_SECRET');
    if (!expectedSecret || !constantTimeEqual(devSecret, expectedSecret)) {
      throw new AppError(401, 'DEV_MOCK_FORBIDDEN', 'The development mock secret is invalid');
    }
    if (!devUserJson) {
      throw new AppError(
        401,
        'DEV_MOCK_USER_REQUIRED',
        'The development mock user header is missing',
      );
    }

    let raw: unknown;
    try {
      raw = JSON.parse(devUserJson);
    } catch {
      throw new AppError(
        401,
        'DEV_MOCK_USER_INVALID',
        'The development mock user is not valid JSON',
      );
    }

    const parsed = devTelegramUserSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(401, 'DEV_MOCK_USER_INVALID', 'The development mock user is invalid');
    }

    const firstName = parsed.data.firstName?.trim() || 'Dev';
    const lastName = parsed.data.lastName?.trim() || 'Telegram';
    const fullName = `${firstName} ${lastName}`;
    const id = parsed.data.id === undefined ? '900000001' : String(parsed.data.id);

    return {
      id,
      firstName,
      lastName,
      username: parsed.data.username ?? null,
      languageCode: 'uz',
      photoUrl: null,
      fullName,
    };
  }
}
