import { createHmac, timingSafeEqual } from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../../database/database.service';
import { RedisService } from '../../redis/redis.service';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import { DISTRICT_IDS, ShardHeartbeatDto, ValidateInteractionDto } from './world.dto';

export interface DistrictMetadata {
  id: (typeof DISTRICT_IDS)[number];
  name: string;
  vibe: string;
  spawnPosition: { x: number; y: number; z: number };
  venues: string[];
}

export const VICEVERSE_DISTRICTS: DistrictMetadata[] = [
  {
    id: 'ocean_blvd',
    name: 'Ocean Boulevard',
    vibe: 'Palm-lined coastal strip with sunlit cafes and neon art deco facades',
    spawnPosition: { x: 0, y: 0.5, z: -24 },
    venues: ['azure_cafe'],
  },
  {
    id: 'downtown_skyline',
    name: 'Downtown Skyline',
    vibe: 'High-rise glass towers and sunset observation terraces',
    spawnPosition: { x: 48, y: 0.5, z: -48 },
    venues: ['sunset_rooftop'],
  },
  {
    id: 'neon_district',
    name: 'Neon District',
    vibe: 'Late-night holographic lounges and kinetic street plazas',
    spawnPosition: { x: -46, y: 0.5, z: -38 },
    venues: ['club_mirage'],
  },
  {
    id: 'sunset_beach',
    name: 'Sunset Beach',
    vibe: 'Golden sand shoreline, boardwalk cabanas, and twilight surf',
    spawnPosition: { x: -64, y: 0.4, z: 32 },
    venues: ['bay_beach_bar'],
  },
  {
    id: 'marina_harbor',
    name: 'Marina Harbor',
    vibe: 'Deepwater yacht berths, waterfront lofts, and bay promenades',
    spawnPosition: { x: 56, y: 0.5, z: 36 },
    venues: ['marina_yacht_deck'],
  },
  {
    id: 'racing_circuit',
    name: 'Racing District',
    vibe: 'Sweeping coastal expressway loops and pit showcase pads',
    spawnPosition: { x: 84, y: 0.5, z: -12 },
    venues: ['velocity_lounge'],
  },
  {
    id: 'luxury_hills',
    name: 'Luxury Hills',
    vibe: 'Elevated hillside estates and panoramic city overlooks',
    spawnPosition: { x: 18, y: 8.5, z: -86 },
    venues: [],
  },
  {
    id: 'romance_island',
    name: 'Romance Island',
    vibe: 'Quiet lantern bridge sanctuary overlooking Vice City Bay',
    spawnPosition: { x: 0, y: 0.5, z: 88 },
    venues: [],
  },
];

export interface ShardRecord {
  shardId: string;
  districtId: string;
  sessionName: string;
  playerCount: number;
  maxPlayers: number;
  region: string;
  updatedAt: number;
}

@Injectable()
export class WorldService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
    private readonly logger: StructuredLoggerService,
  ) {}

  getDistricts() {
    return VICEVERSE_DISTRICTS;
  }

  assertFusionServerSecret(providedSecret?: string) {
    const expected = this.config.get<string>('FUSION_TICKET_SECRET') || '';
    if (!expected || !providedSecret) {
      throw new UnauthorizedException('Missing Photon Fusion server credentials');
    }
    const a = Buffer.from(providedSecret, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid Photon Fusion server credentials');
    }
  }

  async recordShardHeartbeat(dto: ShardHeartbeatDto) {
    const record: ShardRecord = {
      shardId: dto.shardId,
      districtId: dto.districtId,
      sessionName: dto.sessionName,
      playerCount: dto.playerCount,
      maxPlayers: dto.maxPlayers,
      region: dto.region || this.config.get<string>('FUSION_REGION') || 'us-east',
      updatedAt: Date.now(),
    };
    await this.redis.setJson(`shard:${dto.shardId}`, record, 45);

    const indexKey = `district:shards:${dto.districtId}`;
    const existing = (await this.redis.getJson<string[]>(indexKey)) || [];
    if (!existing.includes(dto.shardId)) {
      existing.push(dto.shardId);
    }
    await this.redis.setJson(indexKey, existing, 300);
    return { ok: true, shard: record };
  }

  async listActiveShards(districtId?: string) {
    const targetDistricts = districtId ? [districtId] : [...DISTRICT_IDS];
    const shards: ShardRecord[] = [];
    for (const dId of targetDistricts) {
      const ids = (await this.redis.getJson<string[]>(`district:shards:${dId}`)) || [];
      for (const sId of ids) {
        const rec = await this.redis.getJson<ShardRecord>(`shard:${sId}`);
        if (rec && Date.now() - rec.updatedAt < 45000) {
          shards.push(rec);
        }
      }
    }
    return shards;
  }

  private async selectShardForDistrict(districtId: string, preferredShardId?: string): Promise<ShardRecord> {
    const region = this.config.get<string>('FUSION_REGION') || 'us-east';
    const maxPlayers = this.config.get<number>('FUSION_DEFAULT_MAX_PLAYERS') ?? 80;

    if (preferredShardId) {
      const pref = await this.redis.getJson<ShardRecord>(`shard:${preferredShardId}`);
      if (pref && pref.districtId === districtId && pref.playerCount < pref.maxPlayers) {
        return pref;
      }
    }

    const active = await this.listActiveShards(districtId);
    const available = active
      .filter((s) => s.playerCount < s.maxPlayers)
      .sort((a, b) => b.playerCount - a.playerCount);

    if (available.length > 0) {
      return available[0];
    }

    // Deterministic shard ID assignment for Fusion dedicated/auto-hosted session creation
    const shardIndex = active.length + 1;
    const shardId = `${districtId}_${region}_${String(shardIndex).padStart(2, '0')}`;
    const created: ShardRecord = {
      shardId,
      districtId,
      sessionName: `vv-${shardId}`,
      playerCount: 0,
      maxPlayers,
      region,
      updatedAt: Date.now(),
    };
    await this.redis.setJson(`shard:${shardId}`, created, 45);
    const ids = (await this.redis.getJson<string[]>(`district:shards:${districtId}`)) || [];
    if (!ids.includes(shardId)) {
      ids.push(shardId);
      await this.redis.setJson(`district:shards:${districtId}`, ids, 300);
    }
    return created;
  }

  private signFusionJoinToken(payload: Record<string, unknown>): string {
    const secret = this.config.get<string>('FUSION_TICKET_SECRET')!;
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = createHmac('sha256', secret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  async enterWorld(userId: string, districtId: (typeof DISTRICT_IDS)[number], preferredShardId?: string) {
    const district = VICEVERSE_DISTRICTS.find((d) => d.id === districtId);
    if (!district) throw new BadRequestException('Unknown district');

    const [profileRes, vehiclesRes] = await Promise.all([
      this.db.query<{
        username: string;
        equipped_vehicle_id: string;
        equipped_vehicle_color: string;
        avatar_config: Record<string, unknown>;
      }>(
        `SELECT username, equipped_vehicle_id, equipped_vehicle_color, avatar_config
         FROM player_profiles WHERE user_id = $1`,
        [userId],
      ),
      this.db.query<{ item_id: string }>(
        `SELECT ui.item_id
         FROM user_inventory ui
         JOIN catalog_items ci ON ci.id = ui.item_id
         WHERE ui.user_id = $1 AND ci.category = 'vehicle'`,
        [userId],
      ),
    ]);

    if (!profileRes.rowCount) throw new NotFoundException('Player profile not found');
    const profile = profileRes.rows[0];
    const ownedVehicleIds = vehiclesRes.rows.map((r) => r.item_id);

    await this.db.query(
      `UPDATE player_profiles SET last_district_id = $2, presence_status = 'online', updated_at = NOW() WHERE user_id = $1`,
      [userId, districtId],
    );
    await this.redis.del(`profile:pub:${userId}`);

    const shard = await this.selectShardForDistrict(districtId, preferredShardId);
    const expiresAt = Math.floor(Date.now() / 1000) + 120;

    const tokenPayload = {
      uid: userId,
      username: profile.username,
      districtId,
      shardId: shard.shardId,
      sessionName: shard.sessionName,
      equippedVehicleId: profile.equipped_vehicle_id,
      equippedVehicleColor: profile.equipped_vehicle_color,
      ownedVehicleIds,
      exp: expiresAt,
    };

    const fusionJoinToken = this.signFusionJoinToken(tokenPayload);
    this.logger.audit('world.enter', { userId, districtId, shardId: shard.shardId });

    return {
      district,
      shard,
      fusionAppId: this.config.get<string>('FUSION_APP_ID') || '',
      fusionJoinToken,
      expiresAt,
    };
  }

  async transferDistrict(
    userId: string,
    targetDistrictId: (typeof DISTRICT_IDS)[number],
    fromShardId?: string,
  ) {
    const enterResult = await this.enterWorld(userId, targetDistrictId);
    return {
      fromShardId: fromShardId || null,
      toShardId: enterResult.shard.shardId,
      ...enterResult,
    };
  }

  async validateServerInteraction(dto: ValidateInteractionDto) {
    const banned = await this.redis.get(`ban:${dto.actorUserId}`);
    if (banned) {
      throw new ForbiddenException('Player is sanctioned');
    }

    if (dto.peerUserId && dto.peerUserId !== dto.actorUserId) {
      const blocked = await this.db.query(
        `SELECT 1 FROM user_blocks
         WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
        [dto.actorUserId, dto.peerUserId],
      );
      if (blocked.rowCount && blocked.rowCount > 0) {
        return { allowed: false, reason: 'Players have an active block' };
      }
    }

    if (dto.action === 'vehicle_enter') {
      if (!dto.targetId) return { allowed: false, reason: 'Missing vehicleId' };
      const owned = await this.db.query(
        `SELECT 1 FROM user_inventory ui
         JOIN catalog_items ci ON ci.id = ui.item_id
         WHERE ui.user_id = $1 AND ui.item_id = $2 AND ci.category = 'vehicle'`,
        [dto.actorUserId, dto.targetId],
      );
      return {
        allowed: Boolean(owned.rowCount && owned.rowCount > 0),
        reason: owned.rowCount ? 'ok' : 'Vehicle not owned by player',
      };
    }

    if (dto.action === 'vehicle_passenger') {
      if (!dto.peerUserId) return { allowed: false, reason: 'Driver peerUserId required' };
      const [uidA, uidB] =
        dto.actorUserId < dto.peerUserId
          ? [dto.actorUserId, dto.peerUserId]
          : [dto.peerUserId, dto.actorUserId];
      const rel = await this.db.query(
        `SELECT 1 FROM relationships WHERE user_a_id = $1 AND user_b_id = $2`,
        [uidA, uidB],
      );
      return {
        allowed: Boolean(rel.rowCount && rel.rowCount > 0),
        reason: rel.rowCount ? 'ok' : 'Passenger seating requires mutual connection or active ride invite',
      };
    }

    if (dto.action === 'emote_trigger') {
      if (!dto.targetId) return { allowed: false, reason: 'Missing emoteId' };
      const owned = await this.db.query(
        `SELECT 1 FROM user_inventory ui
         JOIN catalog_items ci ON ci.id = ui.item_id
         WHERE ui.user_id = $1 AND ui.item_id = $2 AND ci.category = 'emote'`,
        [dto.actorUserId, dto.targetId],
      );
      return {
        allowed: Boolean(owned.rowCount && owned.rowCount > 0),
        reason: owned.rowCount ? 'ok' : 'Emote not unlocked',
      };
    }

    if (dto.action === 'apartment_enter') {
      if (!dto.targetId) return { allowed: false, reason: 'Missing apartmentId' };
      const apt = await this.db.query<{ user_id: string; allow_partner_access: boolean }>(
        `SELECT user_id, allow_partner_access FROM user_apartments WHERE id = $1`,
        [dto.targetId],
      );
      if (!apt.rowCount) return { allowed: false, reason: 'Apartment not found' };
      const ownerId = apt.rows[0].user_id;
      if (ownerId === dto.actorUserId) return { allowed: true, reason: 'owner' };
      if (!apt.rows[0].allow_partner_access) return { allowed: false, reason: 'Apartment is private' };

      const [uidA, uidB] =
        dto.actorUserId < ownerId ? [dto.actorUserId, ownerId] : [ownerId, dto.actorUserId];
      const rel = await this.db.query(
        `SELECT 1 FROM relationships WHERE user_a_id = $1 AND user_b_id = $2 AND stage IN ('dating', 'virtual_couple')`,
        [uidA, uidB],
      );
      return {
        allowed: Boolean(rel.rowCount && rel.rowCount > 0),
        reason: rel.rowCount ? 'partner' : 'Requires owner invite or partner relationship',
      };
    }

    return { allowed: true, reason: 'ok' };
  }
}
