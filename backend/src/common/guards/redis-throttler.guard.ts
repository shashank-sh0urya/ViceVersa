import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { RedisService } from '../../redis/redis.service';
import type { AuthPrincipal } from '../decorators/current-user.decorator';

@Injectable()
export class RedisRateLimitGuard implements CanActivate {
  constructor(
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthPrincipal }>();
    const ttlMs = this.config.get<number>('THROTTLE_TTL_MS') ?? 60000;
    const maxReq = this.config.get<number>('THROTTLE_LIMIT') ?? 120;

    const actor = req.user?.userId ? `uid:${req.user.userId}` : `ip:${req.ip || 'unknown'}`;
    const key = `rl:http:${actor}:${req.route?.path || req.path}`;
    const { allowed, remaining, resetMs } = await this.redis.consumeRateLimit(key, maxReq, ttlMs);

    const res = context.switchToHttp().getResponse<{ setHeader: (k: string, v: string) => void }>();
    res.setHeader('X-RateLimit-Limit', String(maxReq));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, remaining)));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetMs / 1000)));

    if (!allowed) {
      throw new HttpException('Rate limit exceeded. Please slow down.', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
