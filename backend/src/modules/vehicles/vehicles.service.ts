import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { RedisService } from '../../redis/redis.service';
import type { CustomizeVehicleDto, EquipVehicleDto } from './vehicles.dto';

@Injectable()
export class VehiclesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
  ) {}

  async getGarage(userId: string) {
    const [profileRes, ownedRes] = await Promise.all([
      this.db.query<{ equipped_vehicle_id: string; equipped_vehicle_color: string }>(
        `SELECT equipped_vehicle_id, equipped_vehicle_color FROM player_profiles WHERE user_id = $1`,
        [userId],
      ),
      this.db.query<{
        item_id: string;
        name: string;
        description: string;
        metadata: Record<string, unknown>;
        customization: Record<string, unknown>;
        acquired_at: Date;
      }>(
        `SELECT ui.item_id, ci.name, ci.description, ci.metadata, ui.customization, ui.acquired_at
         FROM user_inventory ui
         JOIN catalog_items ci ON ci.id = ui.item_id
         WHERE ui.user_id = $1 AND ci.category = 'vehicle'
         ORDER BY ui.acquired_at ASC`,
        [userId],
      ),
    ]);

    if (!profileRes.rowCount) throw new NotFoundException('Player profile not found');
    const equippedId = profileRes.rows[0].equipped_vehicle_id;
    const equippedColor = profileRes.rows[0].equipped_vehicle_color;

    return {
      equippedVehicleId: equippedId,
      equippedVehicleColor: equippedColor,
      vehicles: ownedRes.rows.map((v) => ({
        vehicleId: v.item_id,
        name: v.name,
        description: v.description,
        specs: v.metadata,
        customization: v.customization,
        isEquipped: v.item_id === equippedId,
        acquiredAt: v.acquired_at,
      })),
    };
  }

  async equipVehicle(userId: string, vehicleId: string, dto: EquipVehicleDto) {
    const owned = await this.db.query<{ metadata: Record<string, unknown>; customization: Record<string, unknown> }>(
      `SELECT ci.metadata, ui.customization
       FROM user_inventory ui
       JOIN catalog_items ci ON ci.id = ui.item_id
       WHERE ui.user_id = $1 AND ui.item_id = $2 AND ci.category = 'vehicle'`,
      [userId, vehicleId],
    );
    if (!owned.rowCount) {
      throw new ForbiddenException('You do not own this vehicle');
    }

    const row = owned.rows[0];
    const resolvedColor =
      dto.colorHex ||
      (typeof row.customization?.paintHex === 'string' ? row.customization.paintHex : undefined) ||
      (typeof row.metadata?.defaultColor === 'string' ? row.metadata.defaultColor : '#06b6d4');

    await this.db.query(
      `UPDATE player_profiles
       SET equipped_vehicle_id = $2, equipped_vehicle_color = $3, updated_at = NOW()
       WHERE user_id = $1`,
      [userId, vehicleId, resolvedColor],
    );
    await this.redis.del(`profile:pub:${userId}`);
    return { equippedVehicleId: vehicleId, equippedVehicleColor: resolvedColor };
  }

  async customizeVehicle(userId: string, vehicleId: string, dto: CustomizeVehicleDto) {
    const existing = await this.db.query<{ customization: Record<string, unknown> }>(
      `SELECT ui.customization
       FROM user_inventory ui
       JOIN catalog_items ci ON ci.id = ui.item_id
       WHERE ui.user_id = $1 AND ui.item_id = $2 AND ci.category = 'vehicle'`,
      [userId, vehicleId],
    );
    if (!existing.rowCount) {
      throw new ForbiddenException('You do not own this vehicle');
    }

    const merged = {
      ...(existing.rows[0].customization || {}),
      ...(dto.paintHex ? { paintHex: dto.paintHex } : {}),
      ...(dto.rimStyle ? { rimStyle: dto.rimStyle } : {}),
      ...(dto.neonUnderglowHex ? { neonUnderglowHex: dto.neonUnderglowHex } : {}),
      ...(dto.plateText ? { plateText: dto.plateText.toUpperCase() } : {}),
    };

    await this.db.query(
      `UPDATE user_inventory SET customization = $3::jsonb WHERE user_id = $1 AND item_id = $2`,
      [userId, vehicleId, JSON.stringify(merged)],
    );

    if (dto.paintHex) {
      await this.db.query(
        `UPDATE player_profiles
         SET equipped_vehicle_color = $3, updated_at = NOW()
         WHERE user_id = $1 AND equipped_vehicle_id = $2`,
        [userId, vehicleId, dto.paintHex],
      );
      await this.redis.del(`profile:pub:${userId}`);
    }

    return { vehicleId, customization: merged };
  }
}
