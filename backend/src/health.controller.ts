import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/public.decorator';
import { DatabaseService } from './database/database.service';
import { RedisService } from './redis/redis.service';

@ApiTags('Health')
@Controller('api/v1/health')
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Readiness & dependency health probe (PostgreSQL & Redis)' })
  async check() {
    const [postgres, redis] = await Promise.all([this.db.ping(), this.redis.ping()]);
    return {
      status: postgres && redis ? 'ok' : 'degraded',
      postgres,
      redis,
      timestamp: new Date().toISOString(),
    };
  }
}
