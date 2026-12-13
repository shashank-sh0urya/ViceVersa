import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { MoveFurnitureDto, PlaceFurnitureDto, UpdateApartmentDto } from './properties.dto';

@Injectable()
export class PropertiesService {
  constructor(private readonly db: DatabaseService) {}

  async listMyProperties(userId: string) {
    const res = await this.db.query(
      `SELECT ua.id, ua.apartment_item_id, ua.interior_theme, ua.custom_name,
              ua.allow_partner_access, ua.acquired_at, ci.name AS catalog_name, ci.metadata
       FROM user_apartments ua
       JOIN catalog_items ci ON ci.id = ua.apartment_item_id
       WHERE ua.user_id = $1
       ORDER BY ua.acquired_at ASC`,
      [userId],
    );
    return res.rows;
  }

  async getPropertyDetail(viewerId: string, apartmentId: string) {
    const aptRes = await this.db.query<{
      id: string;
      user_id: string;
      apartment_item_id: string;
      interior_theme: string;
      custom_name: string;
      allow_partner_access: boolean;
      metadata: Record<string, unknown>;
    }>(
      `SELECT ua.id, ua.user_id, ua.apartment_item_id, ua.interior_theme,
              ua.custom_name, ua.allow_partner_access, ci.metadata
       FROM user_apartments ua
       JOIN catalog_items ci ON ci.id = ua.apartment_item_id
       WHERE ua.id = $1`,
      [apartmentId],
    );
    if (!aptRes.rowCount) throw new NotFoundException('Apartment not found');
    const apt = aptRes.rows[0];

    if (apt.user_id !== viewerId) {
      if (!apt.allow_partner_access) {
        throw new ForbiddenException('Apartment is private');
      }
      const blocked = await this.db.query(
        `SELECT 1 FROM user_blocks
         WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
        [viewerId, apt.user_id],
      );
      if (blocked.rowCount && blocked.rowCount > 0) {
        throw new ForbiddenException('Access denied');
      }
      const [uidA, uidB] = viewerId < apt.user_id ? [viewerId, apt.user_id] : [apt.user_id, viewerId];
      const rel = await this.db.query(
        `SELECT 1 FROM relationships
         WHERE user_a_id = $1 AND user_b_id = $2 AND stage IN ('dating', 'virtual_couple')`,
        [uidA, uidB],
      );
      if (!rel.rowCount) {
        throw new ForbiddenException('Partner access requires Dating or Virtual Couple relationship');
      }
    }

    const furniture = await this.db.query(
      `SELECT af.id, af.furniture_item_id, af.pos_x, af.pos_y, af.pos_z, af.rot_y, af.color_hex,
              ci.name AS furniture_name, ci.metadata
       FROM apartment_furniture af
       JOIN catalog_items ci ON ci.id = af.furniture_item_id
       WHERE af.apartment_id = $1
       ORDER BY af.updated_at ASC`,
      [apartmentId],
    );

    return { apartment: apt, furniture: furniture.rows };
  }

  async updateApartment(ownerId: string, apartmentId: string, dto: UpdateApartmentDto) {
    const res = await this.db.query(
      `UPDATE user_apartments
       SET custom_name = COALESCE($3, custom_name),
           interior_theme = COALESCE($4, interior_theme),
           allow_partner_access = COALESCE($5, allow_partner_access)
       WHERE id = $1 AND user_id = $2
       RETURNING id, custom_name, interior_theme, allow_partner_access`,
      [
        apartmentId,
        ownerId,
        dto.customName?.trim() ?? null,
        dto.interiorTheme ?? null,
        dto.allowPartnerAccess ?? null,
      ],
    );
    if (!res.rowCount) throw new NotFoundException('Owned apartment not found');
    return res.rows[0];
  }

  async placeFurniture(ownerId: string, apartmentId: string, dto: PlaceFurnitureDto) {
    return this.db.withTransaction(async (client) => {
      const aptRes = await client.query<{ id: string; metadata: Record<string, unknown> }>(
        `SELECT ua.id, ci.metadata
         FROM user_apartments ua
         JOIN catalog_items ci ON ci.id = ua.apartment_item_id
         WHERE ua.id = $1 AND ua.user_id = $2
         FOR UPDATE`,
        [apartmentId, ownerId],
      );
      if (!aptRes.rowCount) throw new NotFoundException('Owned apartment not found');

      const boundsX = Number(aptRes.rows[0].metadata?.boundsX ?? 12);
      const boundsZ = Number(aptRes.rows[0].metadata?.boundsZ ?? 10);
      const maxFurniture = Number(aptRes.rows[0].metadata?.maxFurniture ?? 25);

      if (Math.abs(dto.posX) > boundsX || Math.abs(dto.posZ) > boundsZ) {
        throw new BadRequestException(`Furniture placement exceeds interior bounds (${boundsX}x${boundsZ})`);
      }

      const ownedFurniture = await client.query(
        `SELECT 1 FROM user_inventory ui
         JOIN catalog_items ci ON ci.id = ui.item_id
         WHERE ui.user_id = $1 AND ui.item_id = $2 AND ci.category = 'furniture'`,
        [ownerId, dto.furnitureItemId],
      );
      if (!ownedFurniture.rowCount) {
        throw new ForbiddenException('You do not own this furniture item');
      }

      const countRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM apartment_furniture WHERE apartment_id = $1`,
        [apartmentId],
      );
      if (Number(countRes.rows[0]?.cnt ?? 0) >= maxFurniture) {
        throw new BadRequestException(`Apartment furniture capacity reached (${maxFurniture})`);
      }

      const ins = await client.query(
        `INSERT INTO apartment_furniture (apartment_id, furniture_item_id, pos_x, pos_y, pos_z, rot_y, color_hex)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, apartment_id, furniture_item_id, pos_x, pos_y, pos_z, rot_y, color_hex`,
        [
          apartmentId,
          dto.furnitureItemId,
          dto.posX,
          dto.posY,
          dto.posZ,
          dto.rotY ?? 0,
          dto.colorHex ?? '#ffffff',
        ],
      );
      return ins.rows[0];
    });
  }

  async moveFurniture(ownerId: string, apartmentId: string, placementId: string, dto: MoveFurnitureDto) {
    const aptRes = await this.db.query<{ metadata: Record<string, unknown> }>(
      `SELECT ci.metadata FROM user_apartments ua
       JOIN catalog_items ci ON ci.id = ua.apartment_item_id
       WHERE ua.id = $1 AND ua.user_id = $2`,
      [apartmentId, ownerId],
    );
    if (!aptRes.rowCount) throw new NotFoundException('Owned apartment not found');

    const boundsX = Number(aptRes.rows[0].metadata?.boundsX ?? 12);
    const boundsZ = Number(aptRes.rows[0].metadata?.boundsZ ?? 10);
    if (
      (dto.posX !== undefined && Math.abs(dto.posX) > boundsX) ||
      (dto.posZ !== undefined && Math.abs(dto.posZ) > boundsZ)
    ) {
      throw new BadRequestException(`Furniture placement exceeds interior bounds (${boundsX}x${boundsZ})`);
    }

    const res = await this.db.query(
      `UPDATE apartment_furniture
       SET pos_x = COALESCE($3, pos_x),
           pos_y = COALESCE($4, pos_y),
           pos_z = COALESCE($5, pos_z),
           rot_y = COALESCE($6, rot_y),
           color_hex = COALESCE($7, color_hex),
           updated_at = NOW()
       WHERE id = $1 AND apartment_id = $2
       RETURNING id, apartment_id, furniture_item_id, pos_x, pos_y, pos_z, rot_y, color_hex`,
      [
        placementId,
        apartmentId,
        dto.posX ?? null,
        dto.posY ?? null,
        dto.posZ ?? null,
        dto.rotY ?? null,
        dto.colorHex ?? null,
      ],
    );
    if (!res.rowCount) throw new NotFoundException('Furniture placement not found');
    return res.rows[0];
  }

  async removeFurniture(ownerId: string, apartmentId: string, placementId: string) {
    const res = await this.db.query(
      `DELETE FROM apartment_furniture af
       USING user_apartments ua
       WHERE af.id = $1 AND af.apartment_id = $2 AND ua.id = af.apartment_id AND ua.user_id = $3`,
      [placementId, apartmentId, ownerId],
    );
    if (!res.rowCount) throw new NotFoundException('Furniture placement not found');
    return { removed: true, placementId };
  }
}
