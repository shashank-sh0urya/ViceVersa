import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SocialService } from '../src/modules/social/social.service';
import { ChatService } from '../src/modules/chat/chat.service';
import type { DatabaseService } from '../src/database/database.service';
import type { RedisService } from '../src/redis/redis.service';
import type { StructuredLoggerService } from '../src/common/logger/structured-logger.service';

describe('SocialService & ChatService', () => {
  const logger = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    audit: jest.fn(),
  } as unknown as StructuredLoggerService;

  describe('SocialService', () => {
    it('prevents a player from accepting their own relationship upgrade proposal', async () => {
      const mockClient = { query: jest.fn() };
      const db = {
        query: jest.fn(),
        withTransaction: jest.fn((fn: (c: typeof mockClient) => Promise<unknown>) => fn(mockClient)),
      } as unknown as DatabaseService;
      const redis = { set: jest.fn() } as unknown as RedisService;
      const social = new SocialService(db, redis, logger);

      const actor = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      const peer = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

      mockClient.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 'req-1',
              from_user_id: peer,
              to_user_id: actor,
              kind: 'relationship_upgrade',
              status: 'pending',
              venue_id: '',
              target_stage: 'dating',
              expires_at: new Date(Date.now() + 60000),
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // update request
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // unlock conversation
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 'rel-1',
              stage: 'getting_closer',
              pending_stage_proposal: 'dating',
              proposal_by_id: actor, // actor tries to accept their own proposal
            },
          ],
        });

      await expect(
        social.respondToRequest(actor, 'req-1', { decision: 'accepted' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('auto-suspends a player when 3 distinct reporters file safety reports in 24h', async () => {
      const db = { query: jest.fn() } as unknown as DatabaseService;
      const redis = { set: jest.fn().mockResolvedValue(undefined) } as unknown as RedisService;
      const social = new SocialService(db, redis, logger);

      (db.query as jest.Mock)
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ '1': 1 }] }) // reported user exists
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'rep-3', status: 'open' }] }) // insert report
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ cnt: '3' }] }) // threshold reached
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }); // insert user_sanctions

      await social.createReport('reporter-3', {
        reportedUserId: 'bad-actor',
        reason: 'harassment',
        details: 'Repeated harassment near Azure Cafe',
      });

      expect((redis.set as jest.Mock)).toHaveBeenCalledWith('ban:bad-actor', '1', 86400);
    });
  });

  describe('ChatService', () => {
    it('rejects sending messages when conversation is not mutually unlocked', async () => {
      const db = {
        query: jest
          .fn()
          .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // user_sanctions mute check
          .mockResolvedValueOnce({
            rowCount: 1,
            rows: [
              {
                id: 'conv-1',
                user_a_id: 'u1',
                user_b_id: 'u2',
                is_unlocked: false,
              },
            ],
          }),
      } as unknown as DatabaseService;
      const redis = {
        consumeRateLimit: jest.fn().mockResolvedValue({ allowed: true, remaining: 24, resetMs: 30000 }),
      } as unknown as RedisService;
      const config = new ConfigService({ GEMINI_API_KEY: '' });
      const chat = new ChatService(db, redis, config, logger);

      await expect(chat.sendMessage('u1', 'conv-1', { body: 'Hey there!' })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('blocks unsafe external link spam during deterministic moderation', async () => {
      const db = {
        query: jest
          .fn()
          .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // mute check
          .mockResolvedValueOnce({
            rowCount: 1,
            rows: [{ id: 'conv-1', user_a_id: 'u1', user_b_id: 'u2', is_unlocked: true }],
          })
          .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // block check
          .mockResolvedValueOnce({ rowCount: 1, rows: [] }), // insert blocked audit message
      } as unknown as DatabaseService;
      const redis = {
        consumeRateLimit: jest.fn().mockResolvedValue({ allowed: true, remaining: 24, resetMs: 30000 }),
      } as unknown as RedisService;
      const config = new ConfigService({ GEMINI_API_KEY: '' });
      const chat = new ChatService(db, redis, config, logger);

      await expect(
        chat.sendMessage('u1', 'conv-1', { body: 'Click https://phish.example.com now!' }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
