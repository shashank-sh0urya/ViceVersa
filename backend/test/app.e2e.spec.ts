import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { RedisService } from '../src/redis/redis.service';

describe('VICEVERSE API Integration (HTTP Pipeline + Guards + Validation)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let configService: ConfigService;

  const mockDb = {
    ping: jest.fn().mockResolvedValue(true),
    query: jest.fn().mockResolvedValue({ rowCount: 0, rows: [] }),
    withTransaction: jest.fn(),
  };

  const mockRedis = {
    ping: jest.fn().mockResolvedValue(true),
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
    getJson: jest.fn().mockResolvedValue(null),
    setJson: jest.fn().mockResolvedValue(undefined),
    consumeRateLimit: jest.fn().mockResolvedValue({ allowed: true, remaining: 119, resetMs: 60000 }),
    getClient: jest.fn().mockReturnValue({ status: 'wait' }),
  };

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = 'integration-access-secret-123456';
    process.env.JWT_REFRESH_SECRET = 'integration-refresh-secret-123456';
    process.env.FUSION_TICKET_SECRET = 'integration-fusion-secret-123456';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(mockDb)
      .overrideProvider(RedisService)
      .useValue(mockRedis)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    jwtService = app.get(JwtService);
    configService = app.get(ConfigService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /api/v1/health reports ok with dependencies mocked', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.postgres).toBe(true);
    expect(res.body.redis).toBe(true);
  });

  it('GET /api/v1/world/districts returns all 8 districts publicly', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/world/districts').expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(8);
  });

  it('rejects protected endpoints without Bearer JWT (401)', async () => {
    await request(app.getHttpServer()).get('/api/v1/players/me').expect(401);
  });

  it('enforces strict DTO validation (rejects unknown fields)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'a@b.com', password: 'Password123!', unexpectedAdminFlag: true })
      .expect(400);
  });

  it('enforces RBAC: player role cannot call admin economy grant (403)', async () => {
    const playerToken = jwtService.sign(
      { sub: '11111111-1111-4111-8111-111111111111', role: 'player', age18: true, jti: 'jti-1' },
      { secret: configService.get<string>('JWT_ACCESS_SECRET') },
    );

    await request(app.getHttpServer())
      .post('/api/v1/economy/admin/grant')
      .set('Authorization', `Bearer ${playerToken}`)
      .send({
        targetUserId: '22222222-2222-4222-8222-222222222222',
        amount: 5000,
        reason: 'unauthorized',
      })
      .expect(403);
  });
});
