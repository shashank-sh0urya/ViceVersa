import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../src/modules/auth/auth.service';
import type { DatabaseService } from '../src/database/database.service';
import type { RedisService } from '../src/redis/redis.service';
import type { StructuredLoggerService } from '../src/common/logger/structured-logger.service';

describe('AuthService', () => {
  const createDeps = () => {
    const mockClient = {
      query: jest.fn(),
    };
    const db = {
      query: jest.fn(),
      withTransaction: jest.fn((fn: (c: typeof mockClient) => Promise<unknown>) => fn(mockClient)),
    } as unknown as DatabaseService;

    const redis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
      getJson: jest.fn().mockResolvedValue(null),
      setJson: jest.fn().mockResolvedValue(undefined),
    } as unknown as RedisService;

    const config = new ConfigService({
      JWT_ACCESS_SECRET: 'test-access-secret-1234567890',
      JWT_REFRESH_SECRET: 'test-refresh-secret-1234567890',
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL_DAYS: 30,
    });
    const jwt = new JwtService({});
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      audit: jest.fn(),
    } as unknown as StructuredLoggerService;

    const service = new AuthService(db, jwt, config, redis, logger);
    return { service, db, mockClient, redis, jwt, config };
  };

  it('rejects registration for users under 18 years old', async () => {
    const { service } = createDeps();
    const recentYear = new Date().getUTCFullYear() - 16;
    await expect(
      service.register({
        email: 'minor@example.com',
        password: 'StrongPassword123!',
        username: 'YoungPlayer',
        birthDate: `${recentYear}-05-10`,
        adultConfirmed: true,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects registration when adultConfirmed is false', async () => {
    const { service } = createDeps();
    await expect(
      service.register({
        email: 'adult@example.com',
        password: 'StrongPassword123!',
        username: 'AdultPlayer',
        birthDate: '1997-05-10',
        adultConfirmed: false,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects invalid birthDate strings', () => {
    const { service } = createDeps();
    expect(() => service.assertAdultBirthDate('not-a-date')).toThrow(BadRequestException);
  });

  it('registers an adult user atomically with wallet, profile, and JWT pair', async () => {
    const { service, mockClient, db, jwt } = createDeps();
    mockClient.query
      .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // duplicate email/username check
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: '11111111-1111-4111-8111-111111111111', role: 'player', is_age_verified: true }],
      }) // insert user
      .mockResolvedValue({ rowCount: 1, rows: [] }); // profile, wallet, ledger, inventory
    (db.query as jest.Mock).mockResolvedValue({ rowCount: 1, rows: [] }); // insert refresh_tokens

    const res = await service.register({
      email: 'alex@viceverse.gg',
      password: 'StrongPassword123!',
      username: 'AlexMiami',
      birthDate: '1997-07-14',
      adultConfirmed: true,
      deviceId: 'ios_device_1',
    });

    expect(res.user.username).toBe('AlexMiami');
    expect(res.user.role).toBe('player');
    expect(res.accessToken).toBeTruthy();
    expect(res.refreshToken).toBeTruthy();

    const decoded = jwt.verify(res.accessToken, {
      secret: 'test-access-secret-1234567890',
    }) as { sub: string; age18: boolean };
    expect(decoded.sub).toBe('11111111-1111-4111-8111-111111111111');
    expect(decoded.age18).toBe(true);
  });

  it('detects refresh token reuse and revokes all user sessions', async () => {
    const { service, mockClient } = createDeps();
    mockClient.query
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            id: 'token-1',
            user_id: '11111111-1111-4111-8111-111111111111',
            expires_at: new Date(Date.now() + 86400000),
            revoked_at: new Date(), // already revoked -> token reuse attack!
            role: 'player',
            is_age_verified: true,
            username: 'AlexMiami',
          },
        ],
      })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] });

    await expect(service.refresh({ refreshToken: 'raw-refresh-token-at-least-20-chars' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(mockClient.query.mock.calls[1][0]).toContain('UPDATE refresh_tokens SET revoked_at = NOW()');
  });

  it('rejects login when user_sanctions shows an active ban', async () => {
    const { service, db } = createDeps();
    const storedHash = await service.hashPassword('StrongPassword123!');
    (db.query as jest.Mock)
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            password_hash: storedHash,
            role: 'player',
            is_age_verified: true,
            username: 'BannedUser',
          },
        ],
      })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 'sanc-1' }],
      });

    await expect(
      service.login({ email: 'banned@viceverse.gg', password: 'StrongPassword123!' }),
    ).rejects.toThrow(ForbiddenException);
  });
});
