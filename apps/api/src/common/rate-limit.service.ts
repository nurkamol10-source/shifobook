import { Injectable } from '@nestjs/common';
import { AppError } from './errors/app-error';
import { RedisService } from '../redis/redis.service';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Fixed-window Redis counter shared by auth and (Phase 3) booking/payment
 * endpoints. `enforce` throws the standard 429 envelope; the global filter turns
 * `retryAfterSeconds` into an HTTP `Retry-After` header.
 */
@Injectable()
export class RateLimitService {
  constructor(private readonly redisService: RedisService) {}

  async consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const redisKey = `rate:${key}`;
    const count = await this.redisService.client.incr(redisKey);
    if (count === 1) {
      await this.redisService.client.expire(redisKey, windowSeconds);
    }

    if (count > limit) {
      const ttl = await this.redisService.client.ttl(redisKey);
      return { allowed: false, retryAfterSeconds: Math.max(1, ttl) };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  async enforce(
    key: string,
    limit: number,
    windowSeconds: number,
    code = 'RATE_LIMITED',
    message = 'Too many requests',
  ): Promise<void> {
    const result = await this.consume(key, limit, windowSeconds);
    if (!result.allowed) {
      throw new AppError(429, code, message, {
        retryAfterSeconds: result.retryAfterSeconds,
      });
    }
  }
}
