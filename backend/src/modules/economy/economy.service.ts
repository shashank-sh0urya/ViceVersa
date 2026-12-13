import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { RedisService } from '../../redis/redis.service';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import type { AdminGrantCoinsDto, PurchaseItemDto, SendGiftDto } from './economy.dto';

@Injectable()
export class EconomyService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async getCatalog(category?: string) {
    const cacheKey = `catalog:${category || 'all'}`;
    const cached = await this.redis.getJson<unknown[]>(cacheKey);
    if (cached) return cached;

    const res = category
      ? await this.db.query(
          `SELECT id, category, name, price_vc, description, metadata
           FROM catalog_items WHERE is_active = TRUE AND category = $1 ORDER BY price_vc ASC`,
          [category],
        )
      : await this.db.query(
          `SELECT id, category, name, price_vc, description, metadata
           FROM catalog_items WHERE is_active = TRUE ORDER BY category, price_vc ASC`,
        );

    await this.redis.setJson(cacheKey, res.rows, 600);
    return res.rows;
  }

  async getWalletAndLedger(userId: string) {
    const [wallet, ledger] = await Promise.all([
      this.db.query<{ vice_coins: string; version: string }>(
        `SELECT vice_coins, version FROM wallets WHERE user_id = $1`,
        [userId],
      ),
      this.db.query(
        `SELECT id, delta, balance_after, tx_type, reference_id, created_at
         FROM wallet_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
        [userId],
      ),
    ]);
    if (!wallet.rowCount) throw new NotFoundException('Wallet not found');
    return {
      viceCoins: Number(wallet.rows[0].vice_coins),
      version: Number(wallet.rows[0].version),
      ledger: ledger.rows,
    };
  }

  async purchaseItem(userId: string, dto: PurchaseItemDto, idempotencyKey: string) {
    if (!idempotencyKey || idempotencyKey.length < 8) {
      throw new BadRequestException('Idempotency-Key header is required');
    }

    const result = await this.db.withTransaction(async (client) => {
      const existingTx = await client.query<{ id: string; balance_after: string; reference_id: string }>(
        `SELECT id, balance_after, reference_id FROM wallet_ledger WHERE idempotency_key = $1 AND user_id = $2`,
        [idempotencyKey, userId],
      );
      if (existingTx.rowCount && existingTx.rowCount > 0) {
        return {
          idempotentReplay: true,
          ledgerId: existingTx.rows[0].id,
          itemId: existingTx.rows[0].reference_id,
          viceCoins: Number(existingTx.rows[0].balance_after),
        };
      }

      const itemRes = await client.query<{ id: string; category: string; price_vc: string; metadata: Record<string, unknown> }>(
        `SELECT id, category, price_vc, metadata FROM catalog_items WHERE id = $1 AND is_active = TRUE`,
        [dto.itemId],
      );
      if (!itemRes.rowCount) throw new NotFoundException('Catalog item not found');
      const item = itemRes.rows[0];
      if (item.category === 'gift') {
        throw new BadRequestException('Use /api/v1/economy/gifts to send virtual gifts');
      }
      const price = Number(item.price_vc);

      const alreadyOwned = await client.query(
        `SELECT 1 FROM user_inventory WHERE user_id = $1 AND item_id = $2`,
        [userId, item.id],
      );
      if (alreadyOwned.rowCount && alreadyOwned.rowCount > 0 && item.category !== 'furniture') {
        throw new ConflictException('Item is already owned');
      }

      const walletRes = await client.query<{ vice_coins: string }>(
        `SELECT vice_coins FROM wallets WHERE user_id = $1 FOR UPDATE`,
        [userId],
      );
      if (!walletRes.rowCount) throw new NotFoundException('Wallet not found');
      const currentBalance = Number(walletRes.rows[0].vice_coins);
      if (currentBalance < price) {
        throw new BadRequestException(`Insufficient ViceCoins (need ${price}, have ${currentBalance})`);
      }

      const nextBalance = currentBalance - price;
      await client.query(
        `UPDATE wallets SET vice_coins = $2, version = version + 1, updated_at = NOW() WHERE user_id = $1`,
        [userId, nextBalance],
      );

      let ledgerId = '';
      if (price > 0) {
        const ledRes = await client.query<{ id: string }>(
          `INSERT INTO wallet_ledger (user_id, delta, balance_after, tx_type, reference_id, idempotency_key)
           VALUES ($1, $2, $3, 'item_purchase', $4, $5)
           RETURNING id`,
          [userId, -price, nextBalance, item.id, idempotencyKey],
        );
        ledgerId = ledRes.rows[0].id;
      }

      if (item.category === 'apartment') {
        const theme = String(item.metadata?.theme || 'coastal_modern');
        await client.query(
          `INSERT INTO user_apartments (user_id, apartment_item_id, interior_theme)
           VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [userId, item.id, theme],
        );
      }

      await client.query(
        `INSERT INTO user_inventory (user_id, item_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, item.id],
      );

      return { idempotentReplay: false, ledgerId, itemId: item.id, category: item.category, viceCoins: nextBalance };
    });

    this.logger.audit('economy.purchase', { userId, itemId: dto.itemId, replay: result.idempotentReplay });
    return result;
  }

  async sendGift(senderId: string, dto: SendGiftDto, idempotencyKey: string) {
    if (!idempotencyKey || idempotencyKey.length < 8) {
      throw new BadRequestException('Idempotency-Key header is required');
    }
    if (senderId === dto.toUserId) {
      throw new BadRequestException('Cannot send a gift to yourself');
    }

    const result = await this.db.withTransaction(async (client) => {
      const existingTx = await client.query<{ id: string; balance_after: string }>(
        `SELECT id, balance_after FROM wallet_ledger WHERE idempotency_key = $1 AND user_id = $2`,
        [idempotencyKey, senderId],
      );
      if (existingTx.rowCount && existingTx.rowCount > 0) {
        return { idempotentReplay: true, viceCoins: Number(existingTx.rows[0].balance_after) };
      }

      const blocked = await client.query(
        `SELECT 1 FROM user_blocks
         WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
        [senderId, dto.toUserId],
      );
      if (blocked.rowCount && blocked.rowCount > 0) {
        throw new ForbiddenException('Cannot interact with this player');
      }

      const giftRes = await client.query<{ id: string; name: string; price_vc: string; metadata: Record<string, unknown> }>(
        `SELECT id, name, price_vc, metadata FROM catalog_items WHERE id = $1 AND category = 'gift' AND is_active = TRUE`,
        [dto.giftItemId],
      );
      if (!giftRes.rowCount) throw new NotFoundException('Gift item not found');
      const gift = giftRes.rows[0];
      const price = Number(gift.price_vc);
      const receiverBonus = Math.max(0, Number(gift.metadata?.receiverBonus ?? 10));

      // Lock wallets in deterministic UUID order to prevent deadlocks
      const [firstId, secondId] = senderId < dto.toUserId ? [senderId, dto.toUserId] : [dto.toUserId, senderId];
      const lockedWallets = await client.query<{ user_id: string; vice_coins: string }>(
        `SELECT user_id, vice_coins FROM wallets WHERE user_id IN ($1, $2) ORDER BY user_id ASC FOR UPDATE`,
        [firstId, secondId],
      );
      if (lockedWallets.rowCount !== 2) throw new NotFoundException('Recipient wallet not found');

      const senderWallet = lockedWallets.rows.find((w) => w.user_id === senderId)!;
      const receiverWallet = lockedWallets.rows.find((w) => w.user_id === dto.toUserId)!;
      const senderBal = Number(senderWallet.vice_coins);
      const receiverBal = Number(receiverWallet.vice_coins);

      if (senderBal < price) {
        throw new BadRequestException(`Insufficient ViceCoins (need ${price})`);
      }

      const nextSenderBal = senderBal - price;
      const nextReceiverBal = receiverBal + receiverBonus;

      await client.query(`UPDATE wallets SET vice_coins = $2, version = version + 1, updated_at = NOW() WHERE user_id = $1`, [
        senderId,
        nextSenderBal,
      ]);
      await client.query(`UPDATE wallets SET vice_coins = $2, version = version + 1, updated_at = NOW() WHERE user_id = $1`, [
        dto.toUserId,
        nextReceiverBal,
      ]);

      await client.query(
        `INSERT INTO wallet_ledger (user_id, delta, balance_after, tx_type, reference_id, idempotency_key)
         VALUES ($1, $2, $3, 'gift_sent', $4, $5)`,
        [senderId, -price, nextSenderBal, `${gift.id}:${dto.toUserId}`, idempotencyKey],
      );
      if (receiverBonus > 0) {
        await client.query(
          `INSERT INTO wallet_ledger (user_id, delta, balance_after, tx_type, reference_id, idempotency_key)
           VALUES ($1, $2, $3, 'gift_received', $4, $5)`,
          [dto.toUserId, receiverBonus, nextReceiverBal, `${gift.id}:${senderId}`, `${idempotencyKey}:rx`],
        );
      }

      // Award relationship affinity if they have an active relationship
      const [uidA, uidB] = senderId < dto.toUserId ? [senderId, dto.toUserId] : [dto.toUserId, senderId];
      await client.query(
        `UPDATE relationships
         SET affinity_points = LEAST(100000, affinity_points + $3), updated_at = NOW()
         WHERE user_a_id = $1 AND user_b_id = $2`,
        [uidA, uidB, Number(gift.metadata?.affinityBonus ?? 15)],
      );

      return { idempotentReplay: false, viceCoins: nextSenderBal, giftName: gift.name };
    });

    this.logger.audit('economy.gift', { senderId, toUserId: dto.toUserId, giftItemId: dto.giftItemId });
    return result;
  }

  async adminGrantCoins(adminId: string, dto: AdminGrantCoinsDto, idempotencyKey: string) {
    if (!idempotencyKey) throw new BadRequestException('Idempotency-Key header is required');
    return this.db.withTransaction(async (client) => {
      const w = await client.query<{ vice_coins: string }>(
        `SELECT vice_coins FROM wallets WHERE user_id = $1 FOR UPDATE`,
        [dto.targetUserId],
      );
      if (!w.rowCount) throw new NotFoundException('Target wallet not found');
      const next = Number(w.rows[0].vice_coins) + dto.amount;
      await client.query(`UPDATE wallets SET vice_coins = $2, version = version + 1, updated_at = NOW() WHERE user_id = $1`, [
        dto.targetUserId,
        next,
      ]);
      await client.query(
        `INSERT INTO wallet_ledger (user_id, delta, balance_after, tx_type, reference_id, idempotency_key)
         VALUES ($1, $2, $3, 'admin_adjustment', $4, $5)`,
        [dto.targetUserId, dto.amount, next, `${adminId}:${dto.reason}`, idempotencyKey],
      );
      return { userId: dto.targetUserId, viceCoins: next };
    });
  }
}
