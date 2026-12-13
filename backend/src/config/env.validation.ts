import { randomBytes } from 'crypto';
import { z } from 'zod';

const ephemeralAccessSecret = randomBytes(32).toString('hex');
const ephemeralRefreshSecret = randomBytes(32).toString('hex');
const ephemeralFusionSecret = randomBytes(32).toString('hex');

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().default('postgresql://viceverse:viceverse_dev_pw@localhost:5432/viceverse'),
  PG_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: z.string().min(16).optional().default(ephemeralAccessSecret),
  JWT_REFRESH_SECRET: z.string().min(16).optional().default(ephemeralRefreshSecret),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  FUSION_TICKET_SECRET: z.string().min(16).optional().default(ephemeralFusionSecret),
  FUSION_APP_ID: z.string().default(''),
  FUSION_REGION: z.string().default('us-east'),
  FUSION_DEFAULT_MAX_PLAYERS: z.coerce.number().int().min(4).max(200).default(80),
  FIREBASE_PROJECT_ID: z.string().default(''),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  THROTTLE_TTL_MS: z.coerce.number().int().min(1000).default(60000),
  THROTTLE_LIMIT: z.coerce.number().int().min(5).default(120),
});

export type AppEnv = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const normalized = { ...config };
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'FUSION_TICKET_SECRET']) {
    if (normalized[key] === '') {
      delete normalized[key];
    }
  }
  const parsed = envSchema.safeParse(normalized);
  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  }
  if (parsed.data.NODE_ENV === 'production') {
    if (
      parsed.data.JWT_ACCESS_SECRET === ephemeralAccessSecret ||
      parsed.data.JWT_REFRESH_SECRET === ephemeralRefreshSecret ||
      parsed.data.FUSION_TICKET_SECRET === ephemeralFusionSecret
    ) {
      throw new Error('Production requires explicit JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, and FUSION_TICKET_SECRET');
    }
  }
  return parsed.data;
}
