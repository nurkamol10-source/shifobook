import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

const LOCK_TTL_MS = 10_000;
const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
end
return 0
`;

/**
 * Redis slot lock: a fast pre-filter in front of the authoritative PostgreSQL
 * partial unique index. The DB remains the source of truth; a lost Redis lock
 * can never create a double booking.
 */
@Injectable()
export class SlotLockService {
  private readonly logger = new Logger(SlotLockService.name);

  constructor(private readonly redisService: RedisService) {}

  static key(doctorId: string, slotStartAt: Date | string): string {
    const instant = typeof slotStartAt === 'string' ? new Date(slotStartAt) : slotStartAt;
    return `lock:slot:${doctorId}:${instant.toISOString()}`;
  }

  /** Returns the lock token, or null when another request holds the slot. */
  async acquire(doctorId: string, slotStartAt: Date | string): Promise<string | null> {
    const key = SlotLockService.key(doctorId, slotStartAt);
    const token = randomUUID();
    const result = await this.redisService.client.set(key, token, 'PX', LOCK_TTL_MS, 'NX');
    return result === 'OK' ? token : null;
  }

  /** Compare-and-delete so a slow request never releases somebody else's lock. */
  async release(doctorId: string, slotStartAt: Date | string, token: string): Promise<void> {
    const key = SlotLockService.key(doctorId, slotStartAt);
    try {
      await this.redisService.client.eval(RELEASE_SCRIPT, 1, key, token);
    } catch (error) {
      // The lock TTL is the safety net; never fail a booking because Redis blipped.
      this.logger.warn(`Failed to release slot lock ${key}: ${(error as Error).message}`);
    }
  }

  /** Test/helper guard used when Redis is unavailable but the DB can still decide. */
  async isRedisAvailable(): Promise<boolean> {
    return this.redisService.ping();
  }
}
