import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VehiclesService } from '../src/modules/vehicles/vehicles.service';
import { PropertiesService } from '../src/modules/properties/properties.service';
import { WorldService } from '../src/modules/world/world.service';
import type { DatabaseService } from '../src/database/database.service';
import type { RedisService } from '../src/redis/redis.service';
import type { StructuredLoggerService } from '../src/common/logger/structured-logger.service';

describe('VehiclesService, PropertiesService & WorldService', () => {
  const logger = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    audit: jest.fn(),
  } as unknown as StructuredLoggerService;

  it('forbids equipping a vehicle that the player does not own', async () => {
    const db = { query: jest.fn().mockResolvedValueOnce({ rowCount: 0, rows: [] }) } as unknown as DatabaseService;
    const redis = { del: jest.fn() } as unknown as RedisService;
    const vehicles = new VehiclesService(db, redis);

    await expect(vehicles.equipVehicle('u1', 'solaris_gt', {})).rejects.toThrow(ForbiddenException);
  });

  it('rejects placing apartment furniture outside room bounds', async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 'apt-1', metadata: { boundsX: 12, boundsZ: 10, maxFurniture: 25 } }],
      }),
    };
    const db = {
      withTransaction: jest.fn((fn: (c: typeof mockClient) => Promise<unknown>) => fn(mockClient)),
    } as unknown as DatabaseService;
    const props = new PropertiesService(db);

    await expect(
      props.placeFurniture('u1', 'apt-1', {
        furnitureItemId: 'velvet_sofa',
        posX: 40,
        posY: 0,
        posZ: 2,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('issues signed HMAC Photon Fusion join ticket on world entry and validates S2S secret', async () => {
    const store = new Map<string, unknown>();
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              username: 'NeonDriver',
              equipped_vehicle_id: 'breeze_cabrio',
              equipped_vehicle_color: '#06b6d4',
              avatar_config: {},
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ item_id: 'breeze_cabrio' }] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }),
    } as unknown as DatabaseService;
    const redis = {
      del: jest.fn().mockResolvedValue(undefined),
      getJson: jest.fn(async (k: string) => (store.get(k) as unknown) ?? null),
      setJson: jest.fn(async (k: string, v: unknown) => {
        store.set(k, v);
      }),
    } as unknown as RedisService;
    const config = new ConfigService({
      FUSION_TICKET_SECRET: 'fusion-secret-1234567890',
      FUSION_APP_ID: 'app-id-test',
      FUSION_REGION: 'us-east',
      FUSION_DEFAULT_MAX_PLAYERS: 80,
    });

    const world = new WorldService(db, redis, config, logger);
    const res = await world.enterWorld('u1', 'ocean_blvd');

    expect(res.district.id).toBe('ocean_blvd');
    expect(res.shard.shardId).toContain('ocean_blvd_us-east');
    expect(res.fusionJoinToken.split('.').length).toBe(2);

    expect(() => world.assertFusionServerSecret('wrong-secret')).toThrow(UnauthorizedException);
    expect(() => world.assertFusionServerSecret('fusion-secret-1234567890')).not.toThrow();
  });
});
