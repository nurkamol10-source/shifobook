import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Language } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { RedisService } from '../../redis/redis.service';

const ESKIZ_TOKEN_KEY = 'eskiz:token';
const DEFAULT_TOKEN_TTL_SECONDS = 20 * 24 * 60 * 60;

function buildOtpMessage(code: string, language: Language, ttlSeconds: number): string {
  switch (language) {
    case 'RU':
      return `ShifoBook: код подтверждения ${code}. Действует ${ttlSeconds} секунд. Никому не сообщайте.`;
    case 'EN':
      return `ShifoBook verification code: ${code}. Valid for ${ttlSeconds} seconds. Never share it.`;
    case 'UZ':
    default:
      return `ShifoBook tasdiqlash kodi: ${code}. Amal qilish muddati ${ttlSeconds} soniya. Hech kimga bermang.`;
  }
}

function extractToken(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const data = (payload as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const token = (data as { token?: unknown }).token;
  return typeof token === 'string' && token.length > 0 ? token : null;
}

function maskPhone(phone: string): string {
  return phone.replace(/^(\+\d{3})\d+(\d{2})$/, '$1***$2');
}

/**
 * Eskiz.uz SMS transport. In `NODE_ENV=development` it logs the OTP to the
 * console and never performs a network call, so local flows are testable
 * without production credentials. The token is cached in Redis for 20 days.
 */
@Injectable()
export class EskizService {
  private readonly logger = new Logger(EskizService.name);
  private readonly baseUrl: string;
  private readonly email: string;
  private readonly password: string;
  private readonly from: string;
  private readonly isDevelopment: boolean;
  private readonly tokenTtlSeconds: number;

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    this.baseUrl = this.configService.getOrThrow<string>('ESKIZ_BASE_URL').replace(/\/+$/, '');
    this.email = this.configService.getOrThrow<string>('ESKIZ_EMAIL');
    this.password = this.configService.getOrThrow<string>('ESKIZ_PASSWORD');
    this.from = this.configService.getOrThrow<string>('ESKIZ_FROM');
    this.isDevelopment = this.configService.get<string>('NODE_ENV') !== 'production';
    const refreshDays = Number(this.configService.get<string>('ESKIZ_TOKEN_REFRESH_DAYS') ?? 20);
    this.tokenTtlSeconds = Number.isFinite(refreshDays)
      ? Math.max(1, refreshDays) * 24 * 60 * 60
      : DEFAULT_TOKEN_TTL_SECONDS;
  }

  async sendOtp(
    phone: string,
    code: string,
    language: Language,
    ttlSeconds: number,
  ): Promise<void> {
    const message = buildOtpMessage(code, language, ttlSeconds);

    if (this.isDevelopment) {
      // Deliberately development-only: this line must never run in production.
      this.logger.log(`[Eskiz mock] OTP for ${maskPhone(phone)}: ${code}`);
      return;
    }

    const token = await this.getToken();
    const body = new URLSearchParams({
      mobile_phone: phone.replace(/^\+/, ''),
      message,
      from: this.from,
      callback_url: '',
    });

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/message/sms/send`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      this.logger.error(
        `Eskiz SMS request failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      throw new AppError(
        503,
        'SMS_PROVIDER_UNAVAILABLE',
        'SMS provider is temporarily unavailable',
      );
    }

    if (!response.ok) {
      this.logger.error(`Eskiz SMS rejected the request with status ${response.status}`);
      throw new AppError(
        503,
        'SMS_PROVIDER_UNAVAILABLE',
        'SMS provider is temporarily unavailable',
      );
    }
  }

  private async getToken(): Promise<string> {
    const cached = await this.redisService.client.get(ESKIZ_TOKEN_KEY);
    if (cached) {
      return cached;
    }

    const body = new URLSearchParams({ email: this.email, password: this.password });
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      this.logger.error(
        `Eskiz login failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      throw new AppError(
        503,
        'SMS_PROVIDER_UNAVAILABLE',
        'SMS provider is temporarily unavailable',
      );
    }

    if (!response.ok) {
      this.logger.error(`Eskiz login rejected the credentials with status ${response.status}`);
      throw new AppError(
        503,
        'SMS_PROVIDER_UNAVAILABLE',
        'SMS provider is temporarily unavailable',
      );
    }

    const payload: unknown = await response.json();
    const token = extractToken(payload);
    if (!token) {
      this.logger.error('Eskiz login response did not contain a token');
      throw new AppError(
        503,
        'SMS_PROVIDER_UNAVAILABLE',
        'SMS provider is temporarily unavailable',
      );
    }

    await this.redisService.client.set(ESKIZ_TOKEN_KEY, token, 'EX', this.tokenTtlSeconds);
    return token;
  }
}
