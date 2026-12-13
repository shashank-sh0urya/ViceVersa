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
import {
  AddMemoryDto,
  CoupleActivityDto,
  CreateReportDto,
  CreateSocialRequestDto,
  RELATIONSHIP_STAGES,
  ResolveReportDto,
  RespondSocialRequestDto,
} from './social.dto';

const STAGE_ORDER: Record<string, number> = {
  friends: 1,
  getting_closer: 2,
  dating: 3,
  virtual_couple: 4,
};

@Injectable()
export class SocialService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly logger: StructuredLoggerService,
  ) {}

  private sortPair(a: string, b: string): [string, string] {
    return a < b ? [a, b] : [b, a];
  }

  async discoverNearbyPlayers(viewerId: string, districtId?: string, limit = 30) {
    const safeLimit = Math.min(Math.max(1, limit), 50);
    const params: unknown[] = [viewerId, safeLimit];
    let districtClause = '';
    if (districtId) {
      params.push(districtId);
      districtClause = `AND p.last_district_id = $${params.length}`;
    }

    const res = await this.db.query(
      `SELECT p.user_id, p.username, p.bio, p.avatar_config, p.equipped_vehicle_id,
              p.equipped_vehicle_color, p.last_district_id, p.presence_status
       FROM player_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.user_id <> $1
         AND u.privacy_show_online = TRUE
         AND p.presence_status IN ('online', 'idle')
         ${districtClause}
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks b
           WHERE (b.blocker_id = $1 AND b.blocked_id = p.user_id)
              OR (b.blocker_id = p.user_id AND b.blocked_id = $1)
         )
         AND NOT EXISTS (
           SELECT 1 FROM user_sanctions s
           WHERE s.user_id = p.user_id
             AND s.sanction_type IN ('temp_ban', 'perm_ban')
             AND (s.expires_at IS NULL OR s.expires_at > NOW())
         )
       ORDER BY p.updated_at DESC
       LIMIT $2`,
      params,
    );
    return res.rows;
  }

  async listRequests(userId: string) {
    const [incoming, outgoing] = await Promise.all([
      this.db.query(
        `SELECT r.id, r.from_user_id, r.to_user_id, r.kind, r.status, r.venue_id,
                r.target_stage, r.expires_at, r.created_at,
                p.username AS from_username, p.avatar_config AS from_avatar
         FROM social_requests r
         JOIN player_profiles p ON p.user_id = r.from_user_id
         WHERE r.to_user_id = $1 AND r.status = 'pending' AND r.expires_at > NOW()
         ORDER BY r.created_at DESC`,
        [userId],
      ),
      this.db.query(
        `SELECT r.id, r.from_user_id, r.to_user_id, r.kind, r.status, r.venue_id,
                r.target_stage, r.expires_at, r.created_at,
                p.username AS to_username, p.avatar_config AS to_avatar
         FROM social_requests r
         JOIN player_profiles p ON p.user_id = r.to_user_id
         WHERE r.from_user_id = $1 AND r.status = 'pending' AND r.expires_at > NOW()
         ORDER BY r.created_at DESC`,
        [userId],
      ),
    ]);
    return { incoming: incoming.rows, outgoing: outgoing.rows };
  }

  async createRequest(fromUserId: string, dto: CreateSocialRequestDto) {
    if (fromUserId === dto.toUserId) {
      throw new BadRequestException('Cannot send a social request to yourself');
    }

    return this.db.withTransaction(async (client) => {
      const blocked = await client.query(
        `SELECT 1 FROM user_blocks
         WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
        [fromUserId, dto.toUserId],
      );
      if (blocked.rowCount && blocked.rowCount > 0) {
        throw new ForbiddenException('Interaction is unavailable for this player');
      }

      const targetRes = await client.query<{ privacy_allow_invites: boolean }>(
        `SELECT privacy_allow_invites FROM users WHERE id = $1`,
        [dto.toUserId],
      );
      if (!targetRes.rowCount) {
        throw new NotFoundException('Target player not found');
      }
      if (!targetRes.rows[0].privacy_allow_invites) {
        throw new ForbiddenException('Target player has disabled incoming invites');
      }

      const dup = await client.query(
        `SELECT 1 FROM social_requests
         WHERE from_user_id = $1 AND to_user_id = $2 AND kind = $3
           AND status = 'pending' AND expires_at > NOW()`,
        [fromUserId, dto.toUserId, dto.kind],
      );
      if (dup.rowCount && dup.rowCount > 0) {
        throw new ConflictException('An identical request is already pending');
      }

      const [uidA, uidB] = this.sortPair(fromUserId, dto.toUserId);

      if (dto.kind === 'relationship_upgrade') {
        if (!dto.targetStage || !RELATIONSHIP_STAGES.includes(dto.targetStage)) {
          throw new BadRequestException('targetStage is required for relationship_upgrade');
        }
        const rel = await client.query<{ id: string; stage: string }>(
          `SELECT id, stage FROM relationships WHERE user_a_id = $1 AND user_b_id = $2 FOR UPDATE`,
          [uidA, uidB],
        );
        if (!rel.rowCount) {
          throw new BadRequestException('Players must be friends before upgrading relationship stage');
        }
        if (STAGE_ORDER[dto.targetStage] <= STAGE_ORDER[rel.rows[0].stage]) {
          throw new BadRequestException('Target stage must advance beyond the current relationship stage');
        }
        await client.query(
          `UPDATE relationships
           SET pending_stage_proposal = $2, proposal_by_id = $3, updated_at = NOW()
           WHERE id = $1`,
          [rel.rows[0].id, dto.targetStage, fromUserId],
        );
      }

      const ins = await client.query(
        `INSERT INTO social_requests (from_user_id, to_user_id, kind, venue_id, target_stage)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, from_user_id, to_user_id, kind, status, venue_id, target_stage, expires_at, created_at`,
        [fromUserId, dto.toUserId, dto.kind, dto.venueId ?? '', dto.targetStage ?? ''],
      );
      return ins.rows[0];
    });
  }

  async respondToRequest(actorId: string, requestId: string, dto: RespondSocialRequestDto) {
    const result = await this.db.withTransaction(async (client) => {
      const reqRes = await client.query<{
        id: string;
        from_user_id: string;
        to_user_id: string;
        kind: string;
        status: string;
        venue_id: string;
        target_stage: string;
        expires_at: Date;
      }>(
        `SELECT id, from_user_id, to_user_id, kind, status, venue_id, target_stage, expires_at
         FROM social_requests WHERE id = $1 FOR UPDATE`,
        [requestId],
      );
      if (!reqRes.rowCount) throw new NotFoundException('Social request not found');
      const reqRow = reqRes.rows[0];

      if (reqRow.status !== 'pending') {
        throw new ConflictException(`Request has already been ${reqRow.status}`);
      }
      if (new Date(reqRow.expires_at).getTime() <= Date.now()) {
        await client.query(`UPDATE social_requests SET status = 'expired', updated_at = NOW() WHERE id = $1`, [requestId]);
        throw new BadRequestException('Social request has expired');
      }

      if (dto.decision === 'cancelled') {
        if (reqRow.from_user_id !== actorId) {
          throw new ForbiddenException('Only the sender can cancel a pending request');
        }
      } else {
        if (reqRow.to_user_id !== actorId) {
          throw new ForbiddenException('Only the recipient can accept or decline this request');
        }
      }

      const [uidA, uidB] = this.sortPair(reqRow.from_user_id, reqRow.to_user_id);

      await client.query(
        `UPDATE social_requests SET status = $2, updated_at = NOW() WHERE id = $1`,
        [requestId, dto.decision],
      );

      if (dto.decision !== 'accepted') {
        if (reqRow.kind === 'relationship_upgrade') {
          await client.query(
            `UPDATE relationships SET pending_stage_proposal = '', proposal_by_id = NULL, updated_at = NOW()
             WHERE user_a_id = $1 AND user_b_id = $2`,
            [uidA, uidB],
          );
        }
        return { requestId, status: dto.decision };
      }

      // Mutual acceptance: unlock private 1-on-1 conversation
      await client.query(
        `INSERT INTO conversations (user_a_id, user_b_id, is_unlocked)
         VALUES ($1, $2, TRUE)
         ON CONFLICT (user_a_id, user_b_id)
         DO UPDATE SET is_unlocked = TRUE, updated_at = NOW()`,
        [uidA, uidB],
      );

      // Ensure baseline relationship record exists
      const relRes = await client.query<{
        id: string;
        stage: string;
        pending_stage_proposal: string;
        proposal_by_id: string | null;
      }>(
        `INSERT INTO relationships (user_a_id, user_b_id, stage, affinity_points, initiated_by_id)
         VALUES ($1, $2, 'friends', 10, $3)
         ON CONFLICT (user_a_id, user_b_id) DO UPDATE SET updated_at = NOW()
         RETURNING id, stage, pending_stage_proposal, proposal_by_id`,
        [uidA, uidB, reqRow.from_user_id],
      );
      const rel = relRes.rows[0];

      // Handle date invites
      if (reqRow.kind.endsWith('_date') || reqRow.kind === 'city_ride') {
        const venue = reqRow.venue_id || reqRow.kind;
        await client.query(
          `INSERT INTO date_sessions (user_a_id, user_b_id, venue_id, shard_id, status)
           VALUES ($1, $2, $3, 'pending_shard', 'active')`,
          [uidA, uidB, venue],
        );
        await client.query(
          `UPDATE relationships SET affinity_points = LEAST(100000, affinity_points + 15), updated_at = NOW() WHERE id = $1`,
          [rel.id],
        );
        await client.query(
          `INSERT INTO relationship_memories (relationship_id, description, venue_id)
           VALUES ($1, $2, $3)`,
          [rel.id, `Shared a virtual ${reqRow.kind.replace('_', ' ')} together`, venue],
        );
      }

      // Handle mutual relationship stage advancement (only recipient can accept)
      if (reqRow.kind === 'relationship_upgrade') {
        if (!rel.pending_stage_proposal || rel.proposal_by_id === actorId) {
          throw new ForbiddenException('Cannot accept your own relationship upgrade proposal');
        }
        const nextStage = reqRow.target_stage || rel.pending_stage_proposal;
        if (STAGE_ORDER[nextStage] <= STAGE_ORDER[rel.stage]) {
          throw new BadRequestException('Invalid relationship progression');
        }
        const coupleTitle = nextStage === 'virtual_couple' ? (dto.coupleTitle?.trim() || 'Vice City Duo') : '';
        await client.query(
          `UPDATE relationships
           SET stage = $2,
               couple_title = CASE WHEN $3 <> '' THEN $3 ELSE couple_title END,
               affinity_points = LEAST(100000, affinity_points + 30),
               pending_stage_proposal = '',
               proposal_by_id = NULL,
               updated_at = NOW()
           WHERE id = $1`,
          [rel.id, nextStage, coupleTitle],
        );
        await client.query(
          `INSERT INTO relationship_memories (relationship_id, description, venue_id)
           VALUES ($1, $2, $3)`,
          [rel.id, `Relationship progressed to ${nextStage.replace('_', ' ')}`, reqRow.venue_id || ''],
        );
      }

      return { requestId, status: 'accepted', relationshipId: rel.id };
    });

    this.logger.audit('social.request.respond', { actorId, requestId, status: result.status });
    return result;
  }

  async listRelationships(userId: string) {
    const res = await this.db.query(
      `SELECT r.id, r.stage, r.affinity_points, r.couple_title, r.pending_stage_proposal,
              r.proposal_by_id, r.updated_at,
              p.user_id AS partner_id, p.username AS partner_username,
              p.avatar_config AS partner_avatar,
              CASE WHEN u.privacy_show_online THEN p.presence_status ELSE 'offline' END AS partner_presence
       FROM relationships r
       JOIN player_profiles p
         ON p.user_id = CASE WHEN r.user_a_id = $1 THEN r.user_b_id ELSE r.user_a_id END
       JOIN users u ON u.id = p.user_id
       WHERE (r.user_a_id = $1 OR r.user_b_id = $1)
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks b
           WHERE (b.blocker_id = $1 AND b.blocked_id = p.user_id)
              OR (b.blocker_id = p.user_id AND b.blocked_id = $1)
         )
       ORDER BY r.affinity_points DESC, r.updated_at DESC`,
      [userId],
    );
    return res.rows;
  }

  async triggerCoupleActivity(userId: string, relationshipId: string, dto: CoupleActivityDto) {
    return this.db.withTransaction(async (client) => {
      const rel = await client.query<{
        id: string;
        user_a_id: string;
        user_b_id: string;
        stage: string;
        affinity_points: number;
      }>(
        `SELECT id, user_a_id, user_b_id, stage, affinity_points FROM relationships WHERE id = $1 FOR UPDATE`,
        [relationshipId],
      );
      if (!rel.rowCount) throw new NotFoundException('Relationship not found');
      const row = rel.rows[0];
      if (row.user_a_id !== userId && row.user_b_id !== userId) {
        throw new ForbiddenException('Not a participant in this relationship');
      }
      if (row.stage !== 'dating' && row.stage !== 'virtual_couple') {
        throw new ForbiddenException('Couple activities require Dating or Virtual Couple stage');
      }

      const nextAffinity = Math.min(100000, row.affinity_points + 20);
      await client.query(`UPDATE relationships SET affinity_points = $2, updated_at = NOW() WHERE id = $1`, [
        relationshipId,
        nextAffinity,
      ]);

      const labels: Record<CoupleActivityDto['activityType'], string> = {
        rooftop_sunset_toast: 'Shared a Sunset Terrace Toast overlooking Vice Bay',
        coastal_night_drive: 'Cruised down Ocean Boulevard under the neon palms',
        yacht_stargazing: 'Watched the bay horizon from Marina Yacht Deck',
        lounge_duet: 'Danced together inside Club Mirage',
      };

      const mem = await client.query(
        `INSERT INTO relationship_memories (relationship_id, description, venue_id)
         VALUES ($1, $2, $3)
         RETURNING id, description, venue_id, created_at`,
        [relationshipId, labels[dto.activityType], dto.venueId ?? ''],
      );

      return { relationshipId, affinityPoints: nextAffinity, memory: mem.rows[0] };
    });
  }

  async listMemories(userId: string, relationshipId: string) {
    const rel = await this.db.query<{ user_a_id: string; user_b_id: string }>(
      `SELECT user_a_id, user_b_id FROM relationships WHERE id = $1`,
      [relationshipId],
    );
    if (!rel.rowCount) throw new NotFoundException('Relationship not found');
    if (rel.rows[0].user_a_id !== userId && rel.rows[0].user_b_id !== userId) {
      throw new ForbiddenException('Access denied');
    }
    const memories = await this.db.query(
      `SELECT id, description, venue_id, created_at
       FROM relationship_memories WHERE relationship_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [relationshipId],
    );
    return memories.rows;
  }

  async addMemory(userId: string, relationshipId: string, dto: AddMemoryDto) {
    const rel = await this.db.query<{ user_a_id: string; user_b_id: string }>(
      `SELECT user_a_id, user_b_id FROM relationships WHERE id = $1`,
      [relationshipId],
    );
    if (!rel.rowCount) throw new NotFoundException('Relationship not found');
    if (rel.rows[0].user_a_id !== userId && rel.rows[0].user_b_id !== userId) {
      throw new ForbiddenException('Access denied');
    }
    const res = await this.db.query(
      `INSERT INTO relationship_memories (relationship_id, description, venue_id)
       VALUES ($1, $2, $3) RETURNING id, description, venue_id, created_at`,
      [relationshipId, dto.description.trim(), dto.venueId ?? ''],
    );
    return res.rows[0];
  }

  async blockPlayer(blockerId: string, targetUserId: string) {
    if (blockerId === targetUserId) throw new BadRequestException('Cannot block yourself');
    await this.db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [blockerId, targetUserId],
      );
      await client.query(
        `UPDATE social_requests SET status = 'declined', updated_at = NOW()
         WHERE status = 'pending'
           AND ((from_user_id = $1 AND to_user_id = $2) OR (from_user_id = $2 AND to_user_id = $1))`,
        [blockerId, targetUserId],
      );
    });
    this.logger.audit('safety.block', { blockerId, targetUserId });
    return { blocked: true, targetUserId };
  }

  async unblockPlayer(blockerId: string, targetUserId: string) {
    await this.db.query(`DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2`, [
      blockerId,
      targetUserId,
    ]);
    return { blocked: false, targetUserId };
  }

  async listBlocks(blockerId: string) {
    const res = await this.db.query(
      `SELECT b.blocked_id, p.username, b.created_at
       FROM user_blocks b
       JOIN player_profiles p ON p.user_id = b.blocked_id
       WHERE b.blocker_id = $1
       ORDER BY b.created_at DESC`,
      [blockerId],
    );
    return res.rows;
  }

  async createReport(reporterId: string, dto: CreateReportDto) {
    if (reporterId === dto.reportedUserId) {
      throw new BadRequestException('Cannot report yourself');
    }
    const targetExists = await this.db.query(`SELECT 1 FROM users WHERE id = $1`, [dto.reportedUserId]);
    if (!targetExists.rowCount) throw new NotFoundException('Reported user not found');

    const report = await this.db.query<{ id: string }>(
      `INSERT INTO safety_reports (reporter_id, reported_id, reason, details)
       VALUES ($1, $2, $3, $4)
       RETURNING id, status, created_at`,
      [reporterId, dto.reportedUserId, dto.reason, dto.details.trim()],
    );

    // Automated safety threshold: 3+ distinct reporters in 24h triggers temporary suspension review
    const recentCount = await this.db.query<{ cnt: string }>(
      `SELECT COUNT(DISTINCT reporter_id)::text AS cnt
       FROM safety_reports
       WHERE reported_id = $1 AND status IN ('open', 'reviewing')
         AND created_at > NOW() - INTERVAL '24 hours'`,
      [dto.reportedUserId],
    );
    if (Number(recentCount.rows[0]?.cnt ?? 0) >= 3) {
      await this.db.query(
        `INSERT INTO user_sanctions (user_id, sanction_type, reason, expires_at)
         VALUES ($1, 'temp_ban', 'Automated review hold after multiple safety reports', NOW() + INTERVAL '24 hours')`,
        [dto.reportedUserId],
      );
      await this.redis.set(`ban:${dto.reportedUserId}`, '1', 86400);
      this.logger.audit('safety.auto_suspend', { reportedUserId: dto.reportedUserId });
    }

    this.logger.audit('safety.report_created', { reporterId, reportedUserId: dto.reportedUserId, reason: dto.reason });
    return report.rows[0];
  }

  async resolveReport(moderatorId: string, reportId: string, dto: ResolveReportDto) {
    const res = await this.db.query<{ id: string; reported_id: string }>(
      `UPDATE safety_reports
       SET status = $2, reviewed_by = $3
       WHERE id = $1
       RETURNING id, reported_id`,
      [reportId, dto.status, moderatorId],
    );
    if (!res.rowCount) throw new NotFoundException('Report not found');

    const reportedId = res.rows[0].reported_id;
    if (dto.sanction && dto.sanction !== 'none') {
      const ttl = dto.sanction === 'temp_ban' ? 86400 * 3 : dto.sanction === 'mute' ? 3600 * 12 : 86400 * 3650;
      await this.db.query(
        `INSERT INTO user_sanctions (user_id, sanction_type, reason, expires_at)
         VALUES ($1, $2, $3, NOW() + ($4 || ' seconds')::interval)`,
        [reportedId, dto.sanction, `Moderator sanction for report ${reportId}`, String(ttl)],
      );
      if (dto.sanction === 'temp_ban' || dto.sanction === 'perm_ban') {
        await this.redis.set(`ban:${reportedId}`, '1', ttl);
      }
    }

    this.logger.audit('safety.report_resolved', { moderatorId, reportId, status: dto.status, sanction: dto.sanction });
    return { reportId, status: dto.status };
  }
}
