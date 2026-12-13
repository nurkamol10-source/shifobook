import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { S3Service } from '../storage/s3.service';

interface HealthResponse {
  status: 'ok' | 'degraded';
  checks: {
    database: boolean;
    redis: boolean;
    storage: boolean;
  };
  uptimeSeconds: number;
  timestamp: string;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly s3Service: S3Service,
  ) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Liveness and dependency checks',
    description: 'PostgreSQL, Redis and the private object-storage bucket are checked.',
  })
  async health(): Promise<HealthResponse> {
    const [database, redis, storage] = await Promise.all([
      this.prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
      this.redisService.ping(),
      this.s3Service.ping(),
    ]);

    return {
      status: database && redis && storage ? 'ok' : 'degraded',
      checks: { database, redis, storage },
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}
