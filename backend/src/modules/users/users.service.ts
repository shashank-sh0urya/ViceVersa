import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { RedisService } from '../../redis/redis.service';
import type { UpdatePrivacyDto, UpdateProfileDto } from './users.dto';

export interface PublicProfileDto {
  userId: string;
  username: string;
  bio: string;
  avatarConfig: Record<string, unknown>;
  equippedVehicleId: string;
  equippedVehicleColor: string;
  lastDistrictId: string;
  presenceStatus: 'online' | 'idle' | 'offline';
}

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
  ) {}

  async getMyAccount(userId: string) {
    const res = await this.db.query<{
      id: string;
      role: string;
      is_age_verified: boolean;
      privacy_allow_invites: boolean;
      privacy_show_online: boolean;
      quality_preset: string;
      username: string;
      bio: string;
      avatar_config: Record<string, unknown>;
      equipped_vehicle_id: string;
      equipped_vehicle_color: string;
      last_district_id: string;
      presence_status: string;
      vice_coins: string;
    }>(
      `SELECT u.id, u.role, u.is_age_verified, u.privacy_allow_invites, u.privacy_show_online,
              u.quality_preset, p.username, p.bio, p.avatar_config, p.equipped_vehicle_id,
              p.equipped_vehicle_color, p.last_district_id, p.presence_status, w.vice_coins
       FROM users u
       JOIN player_profiles p ON p.user_id = u.id
       JOIN wallets w ON w.user_id = u.id
       WHERE u.id = $1`,
      [userId],
    );
    if (!res.rowCount) throw new NotFoundException('Player account not found');
    const row = res.rows[0];

    const inv = await this.db.query<{ item_id: string; category: string }>(
      `SELECT ui.item_id, ci.category
       FROM user_inventory ui
       JOIN catalog_items ci ON ci.id = ui.item_id
       WHERE ui.user_id = $1`,
      [userId],
    );

    return {
      userId: row.id,
      role: row.role,
      isAgeVerified: row.is_age_verified,
      privacyAllowInvites: row.privacy_allow_invites,
      privacyShowOnline: row.privacy_show_online,
      qualityPreset: row.quality_preset,
      viceCoins: Number(row.vice_coins),
      profile: {
        userId: row.id,
        username: row.username,
        bio: row.bio,
        avatarConfig: row.avatar_config,
        equippedVehicleId: row.equipped_vehicle_id,
        equippedVehicleColor: row.equipped_vehicle_color,
        lastDistrictId: row.last_district_id,
        presenceStatus: row.presence_status,
      },
      inventory: inv.rows.map((r) => ({ itemId: r.item_id, category: r.category })),
    };
  }

  async getPublicProfile(viewerId: string, targetUserId: string): Promise<PublicProfileDto> {
    if (viewerId !== targetUserId) {
      const blocked = await this.db.query(
        `SELECT 1 FROM user_blocks
         WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)
         LIMIT 1`,
        [viewerId, targetUserId],
      );
      if (blocked.rowCount && blocked.rowCount > 0) {
        throw new ForbiddenException('Profile is unavailable');
      }
    }

    const cacheKey = `profile:pub:${targetUserId}`;
    const cached = await this.redis.getJson<PublicProfileDto>(cacheKey);
    if (cached) return cached;

    const res = await this.db.query<{
      user_id: string;
      username: string;
      bio: string;
      avatar_config: Record<string, unknown>;
      equipped_vehicle_id: string;
      equipped_vehicle_color: string;
      last_district_id: string;
      presence_status: 'online' | 'idle' | 'offline';
      privacy_show_online: boolean;
    }>(
      `SELECT p.user_id, p.username, p.bio, p.avatar_config, p.equipped_vehicle_id,
              p.equipped_vehicle_color, p.last_district_id, p.presence_status, u.privacy_show_online
       FROM player_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.user_id = $1`,
      [targetUserId],
    );
    if (!res.rowCount) throw new NotFoundException('Player profile not found');
    const row = res.rows[0];

    const dto: PublicProfileDto = {
      userId: row.user_id,
      username: row.username,
      bio: row.bio,
      avatarConfig: row.avatar_config,
      equippedVehicleId: row.equipped_vehicle_id,
      equippedVehicleColor: row.equipped_vehicle_color,
      lastDistrictId: row.privacy_show_online ? row.last_district_id : 'hidden',
      presenceStatus: row.privacy_show_online ? row.presence_status : 'offline',
    };
    await this.redis.setJson(cacheKey, dto, 120);
    return dto;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (dto.avatarConfig && dto.avatarConfig.outfit !== 'resort_linen') {
      const owned = await this.db.query(
        `SELECT 1 FROM user_inventory WHERE user_id = $1 AND item_id = $2`,
        [userId, dto.avatarConfig.outfit],
      );
      if (!owned.rowCount) {
        throw new ForbiddenException('You do not own this outfit');
      }
    }

    if (dto.username) {
      const conflict = await this.db.query(
        `SELECT 1 FROM player_profiles WHERE LOWER(username) = LOWER($1) AND user_id <> $2`,
        [dto.username.trim(), userId],
      );
      if (conflict.rowCount && conflict.rowCount > 0) {
        throw new ConflictException('Username is already taken');
      }
    }

    const res = await this.db.query(
      `UPDATE player_profiles
       SET username = COALESCE($2, username),
           bio = COALESCE($3, bio),
           avatar_config = COALESCE($4::jsonb, avatar_config),
           updated_at = NOW()
       WHERE user_id = $1
       RETURNING user_id, username, bio, avatar_config, equipped_vehicle_id, equipped_vehicle_color, last_district_id`,
      [
        userId,
        dto.username?.trim() ?? null,
        dto.bio?.trim() ?? null,
        dto.avatarConfig ? JSON.stringify(dto.avatarConfig) : null,
      ],
    );
    if (!res.rowCount) throw new NotFoundException('Profile not found');
    await this.redis.del(`profile:pub:${userId}`);
    return res.rows[0];
  }

  async updatePrivacy(userId: string, dto: UpdatePrivacyDto) {
    const res = await this.db.query(
      `UPDATE users
       SET privacy_allow_invites = COALESCE($2, privacy_allow_invites),
           privacy_show_online = COALESCE($3, privacy_show_online),
           quality_preset = COALESCE($4, quality_preset),
           updated_at = NOW()
       WHERE id = $1
       RETURNING privacy_allow_invites, privacy_show_online, quality_preset`,
      [userId, dto.privacyAllowInvites ?? null, dto.privacyShowOnline ?? null, dto.qualityPreset ?? null],
    );
    if (!res.rowCount) throw new NotFoundException('User not found');
    await this.redis.del(`profile:pub:${userId}`);
    return res.rows[0];
  }
}
