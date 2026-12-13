import { BadRequestException, ConflictException } from '@nestjs/common';
import { EconomyService } from '../src/modules/economy/economy.service';
import type { DatabaseService } from '../src/database/database.service';
import type { RedisService } from '../src/redis/redis.service';
import type { StructuredLoggerService } from '../src/common/logger/structured-logger.service';

describe('EconomyService', () => {
  const makeService = () => {
    const mockClient = { query: jest.fn() };
    const db = {
      query: jest.fn(),
      withTransaction: jest.fn((fn: (c: typeof mockClient) => Promise<unknown>) => fn(mockClient)),
    } as unknown as DatabaseService;
    const redis = {
      getJson: jest.fn().mockResolvedValue(null),
      setJson: jest.fn().mockResolvedValue(undefined),
    } as unknown as RedisService;
    const logger = {
      audit: jest.fn(),
    } as unknown as StructuredLoggerService;

    return {
      service: new EconomyService(db, redis, logger),
      mockClient,
    };
  };

  it('returns idempotent replay when same Idempotency-Key is submitted twice', async () => {
    const { service, mockClient } = makeService();
    mockClient.query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ id: 'led-1', balance_after: '600', reference_id: 'solaris_gt' }],
    });

    const res = await service.purchaseItem('u1', { itemId: 'solaris_gt' }, 'idem-key-123456');
    expect(res).toEqual({
      idempotentReplay: true,
      ledgerId: 'led-1',
      itemId: 'solaris_gt',
      viceCoins: 600,
    });
  });

  it('rejects duplicate ownership of non-furniture catalog items', async () => {
    const { service, mockClient } = makeService();
    mockClient.query
      .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // idempotency check
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 'solaris_gt', category: 'vehicle', price_vc: '1400', metadata: {} }],
      })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ '1': 1 }] }); // already owned

    await expect(
      service.purchaseItem('u1', { itemId: 'solaris_gt' }, 'idem-key-unique-2'),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects purchase when wallet balance is insufficient', async () => {
    const { service, mockClient } = makeService();
    mockClient.query
      .mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 'hills_villa', category: 'apartment', price_vc: '3200', metadata: {} }],
      })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ vice_coins: '2000' }] });

    await expect(
      service.purchaseItem('u1', { itemId: 'hills_villa' }, 'idem-key-unique-3'),
    ).rejects.toThrow(BadRequestException);
  });

  it('locks wallets in sorted UUID order when sending a gift', async () => {
    const { service, mockClient } = makeService();
    const sender = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const recipient = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    mockClient.query
      .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // idempotency check
      .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // block check
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 'sunset_rose', name: 'Sunset Rose Bouquet', price_vc: '50', metadata: { receiverBonus: 10, affinityBonus: 15 } }],
      })
      .mockResolvedValueOnce({
        rowCount: 2,
        rows: [
          { user_id: recipient, vice_coins: '100' },
          { user_id: sender, vice_coins: '500' },
        ],
      })
      .mockResolvedValue({ rowCount: 1, rows: [] });

    const res = await service.sendGift(sender, { toUserId: recipient, giftItemId: 'sunset_rose' }, 'gift-idem-12345');
    expect(res).toEqual({ idempotentReplay: false, viceCoins: 450, giftName: 'Sunset Rose Bouquet' });
    // Verify lock query received sorted UUIDs [recipient, sender]
    expect(mockClient.query.mock.calls[3][1]).toEqual([recipient, sender]);
  });
});
