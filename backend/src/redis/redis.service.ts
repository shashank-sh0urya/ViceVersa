import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { StructuredLoggerService } from '../common/logger/structured-logger.service';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly client: Redis;

  constructor(
    private readonly config: ConfigService,
    private readonly logger: StructuredLoggerService,
  ) {
    this.client = new Redis(this.config.get<string>('REDIS_URL') || 'redis://localhost:6379', {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      retryStrategy: (times) => Math.min(times * 200, 2000),
    });
  }

  async onModuleInit() {
    try {
      await this.client.connect();
      await this.client.ping();
      this.logger.log('Redis connected', 'RedisService');
    } catch (err) {
      this.logger.warn(
        `Redis connection unavailable at boot: ${err instanceof Error ? err.message : String(err)}`,
        'RedisService',
      );
    }
  }

  async onModuleDestroy() {
    if (this.client.status !== 'end') {
      await this.client.quit().catch(() => undefined);
    }
  }

  getClient(): Redis {
    return this.client;
  }

  async get(key: string): Promise<string | null> {
    if (this.client.status !== 'ready') return null;
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.client.status !== 'ready') return;
    if (ttlSeconds && ttlSeconds > 0) {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, value);
    }
  }

  async del(key: string): Promise<void> {
    if (this.client.status !== 'ready') return;
    await this.client.del(key);
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.set(key, JSON.stringify(value), ttlSeconds);
  }

  async consumeRateLimit(
    key: string,
    maxRequests: number,
    windowMs: number,
  ): Promise<{ allowed: boolean; remaining: number; resetMs: number }> {
    if (this.client.status !== 'ready') {
      return { allowed: true, remaining: maxRequests, resetMs: windowMs };
    }
    const now = Date.now();
    const windowStart = now - windowMs;
    const member = `${now}:${Math.random().toString(36).slice(2, 8)}`;

    const multi = this.client.multi();
    multi.zremrangebyscore(key, 0, windowStart);
    multi.zadd(key, now, member);
    multi.zcard(key);
    multi.pexpire(key, windowMs);
    const results = await multi.exec();

    const count = Number(results?.[2]?.[1] ?? 1);
    return {
      allowed: count <= maxRequests,
      remaining: Math.max(0, maxRequests - count),
      resetMs: windowMs,
    };
  }

  async ping(): Promise<boolean> {
    try {
      if (this.client.status !== 'ready') return false;
      const res = await this.client.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }
}
