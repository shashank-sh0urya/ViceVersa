import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type Auth as FirebaseAdminAuth } from 'firebase-admin/auth';
import { DatabaseService } from '../../database/database.service';
import { RedisService } from '../../redis/redis.service';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import type { LoginDto, OidcExchangeDto, RefreshTokenDto, RegisterDto } from './auth.dto';

const scryptAsync = promisify(scrypt);

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: {
    id: string;
    username: string;
    role: 'player' | 'moderator' | 'admin';
    isAgeVerified: boolean;
  };
}

const DEFAULT_AVATAR_JSON = JSON.stringify({
  gender: 'female',
  skinTone: '#d49a73',
  hairStyle: 'waves',
  hairColor: '#1f1a24',
  outfit: 'resort_linen',
  outfitColor: '#0ea5e9',
  accessory: 'none',
  facePreset: 'warm',
});

@Injectable()
export class AuthService {
  private firebaseAuth: FirebaseAdminAuth | null = null;

  constructor(
    private readonly db: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly redis: RedisService,
    private readonly logger: StructuredLoggerService,
  ) {
    const projectId = this.config.get<string>('FIREBASE_PROJECT_ID');
    if (projectId) {
      const app = getApps().length ? getApp() : initializeApp({ projectId });
      this.firebaseAuth = getAuth(app);
    }
  }

  async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derived = (await scryptAsync(password, salt, 64)) as Buffer;
    return `${salt}:${derived.toString('hex')}`;
  }

  async verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return false;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = (await scryptAsync(password, salt, 64)) as Buffer;
    if (keyBuf.length !== derived.length) return false;
    return timingSafeEqual(keyBuf, derived);
  }

  assertAdultBirthDate(birthDateIso: string): void {
    const dob = new Date(birthDateIso);
    if (Number.isNaN(dob.getTime())) {
      throw new BadRequestException('Invalid birthDate');
    }
    const now = new Date();
    let age = now.getUTCFullYear() - dob.getUTCFullYear();
    const m = now.getUTCMonth() - dob.getUTCMonth();
    if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
      age -= 1;
    }
    if (age < 18 || age > 120) {
      throw new ForbiddenException('VICEVERSE requires players to be 18 years or older');
    }
  }

  async register(dto: RegisterDto): Promise<TokenPair> {
    if (!dto.adultConfirmed) {
      throw new ForbiddenException('You must confirm 18+ age and community safety terms');
    }
    this.assertAdultBirthDate(dto.birthDate);

    const emailNormalized = dto.email.trim().toLowerCase();
    const usernameClean = dto.username.trim();
    const passwordHash = await this.hashPassword(dto.password);

    const created = await this.db.withTransaction(async (client) => {
      const existing = await client.query<{ id: string }>(
        `SELECT u.id FROM users u
         LEFT JOIN player_profiles p ON p.user_id = u.id
         WHERE u.email = $1 OR LOWER(p.username) = LOWER($2)
         LIMIT 1`,
        [emailNormalized, usernameClean],
      );
      if (existing.rowCount && existing.rowCount > 0) {
        throw new ConflictException('Email or username is already registered');
      }

      const userRes = await client.query<{ id: string; role: 'player' | 'moderator' | 'admin'; is_age_verified: boolean }>(
        `INSERT INTO users (email, password_hash, birth_date, is_age_verified, role)
         VALUES ($1, $2, $3::date, TRUE, 'player')
         RETURNING id, role, is_age_verified`,
        [emailNormalized, passwordHash, dto.birthDate],
      );
      const user = userRes.rows[0];

      await client.query(
        `INSERT INTO player_profiles (user_id, username, avatar_config)
         VALUES ($1, $2, $3::jsonb)`,
        [user.id, usernameClean, DEFAULT_AVATAR_JSON],
      );

      await client.query(
        `INSERT INTO wallets (user_id, vice_coins) VALUES ($1, 2500)`,
        [user.id],
      );

      await client.query(
        `INSERT INTO wallet_ledger (user_id, delta, balance_after, tx_type, reference_id, idempotency_key)
         VALUES ($1, 2500, 2500, 'signup_bonus', 'onboarding', $2)`,
        [user.id, `signup_bonus:${user.id}`],
      );

      await client.query(
        `INSERT INTO user_inventory (user_id, item_id)
         VALUES ($1, 'breeze_cabrio'), ($1, 'resort_linen'), ($1, 'wave')`,
        [user.id],
      );

      return { ...user, username: usernameClean };
    });

    this.logger.audit('user.registered', { userId: created.id });
    return this.issueTokenPair(created.id, created.username, created.role, created.is_age_verified, dto.deviceId);
  }

  async login(dto: LoginDto): Promise<TokenPair> {
    const emailNormalized = dto.email.trim().toLowerCase();
    const res = await this.db.query<{
      id: string;
      password_hash: string | null;
      role: 'player' | 'moderator' | 'admin';
      is_age_verified: boolean;
      username: string;
    }>(
      `SELECT u.id, u.password_hash, u.role, u.is_age_verified, p.username
       FROM users u
       JOIN player_profiles p ON p.user_id = u.id
       WHERE u.email = $1`,
      [emailNormalized],
    );

    const row = res.rows[0];
    if (!row || !row.password_hash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await this.verifyPassword(dto.password, row.password_hash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.assertNotBanned(row.id);
    this.logger.audit('user.login', { userId: row.id });
    return this.issueTokenPair(row.id, row.username, row.role, row.is_age_verified, dto.deviceId);
  }

  async exchangeOidcToken(dto: OidcExchangeDto): Promise<TokenPair> {
    if (!this.firebaseAuth) {
      throw new ServiceUnavailableException('OIDC authentication provider is not configured on this server');
    }
    let decoded;
    try {
      decoded = await this.firebaseAuth.verifyIdToken(dto.idToken, true);
    } catch {
      throw new UnauthorizedException('Invalid or revoked OIDC ID token');
    }

    const existing = await this.db.query<{
      id: string;
      role: 'player' | 'moderator' | 'admin';
      is_age_verified: boolean;
      username: string;
    }>(
      `SELECT u.id, u.role, u.is_age_verified, p.username
       FROM users u
       JOIN player_profiles p ON p.user_id = u.id
       WHERE u.firebase_uid = $1`,
      [decoded.uid],
    );

    if (existing.rowCount && existing.rowCount > 0) {
      const row = existing.rows[0];
      await this.assertNotBanned(row.id);
      return this.issueTokenPair(row.id, row.username, row.role, row.is_age_verified, dto.deviceId);
    }

    if (!dto.birthDate || !dto.adultConfirmed || !dto.username) {
      throw new BadRequestException('First-time OIDC login requires username, birthDate, and adultConfirmed=true');
    }
    this.assertAdultBirthDate(dto.birthDate);
    if (!decoded.email) {
      throw new BadRequestException('OIDC provider must supply a verified email');
    }

    const usernameClean = dto.username.trim();
    const created = await this.db.withTransaction(async (client) => {
      const userRes = await client.query<{ id: string; role: 'player' | 'moderator' | 'admin'; is_age_verified: boolean }>(
        `INSERT INTO users (email, firebase_uid, birth_date, is_age_verified, role)
         VALUES ($1, $2, $3::date, TRUE, 'player')
         RETURNING id, role, is_age_verified`,
        [decoded.email!.toLowerCase(), decoded.uid, dto.birthDate],
      );
      const user = userRes.rows[0];
      await client.query(
        `INSERT INTO player_profiles (user_id, username, avatar_config) VALUES ($1, $2, $3::jsonb)`,
        [user.id, usernameClean, DEFAULT_AVATAR_JSON],
      );
      await client.query(`INSERT INTO wallets (user_id, vice_coins) VALUES ($1, 2500)`, [user.id]);
      await client.query(
        `INSERT INTO wallet_ledger (user_id, delta, balance_after, tx_type, reference_id, idempotency_key)
         VALUES ($1, 2500, 2500, 'signup_bonus', 'oidc_onboarding', $2)`,
        [user.id, `signup_bonus:${user.id}`],
      );
      await client.query(
        `INSERT INTO user_inventory (user_id, item_id) VALUES ($1, 'breeze_cabrio'), ($1, 'resort_linen'), ($1, 'wave')`,
        [user.id],
      );
      return { ...user, username: usernameClean };
    });

    return this.issueTokenPair(created.id, created.username, created.role, created.is_age_verified, dto.deviceId);
  }

  async refresh(dto: RefreshTokenDto): Promise<TokenPair> {
    const tokenHash = createHash('sha256').update(dto.refreshToken).digest('hex');

    const rotated = await this.db.withTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        user_id: string;
        expires_at: Date;
        revoked_at: Date | null;
        role: 'player' | 'moderator' | 'admin';
        is_age_verified: boolean;
        username: string;
      }>(
        `SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at, u.role, u.is_age_verified, p.username
         FROM refresh_tokens rt
         JOIN users u ON u.id = rt.user_id
         JOIN player_profiles p ON p.user_id = u.id
         WHERE rt.token_hash = $1
         FOR UPDATE`,
        [tokenHash],
      );

      if (!res.rowCount) {
        throw new UnauthorizedException('Invalid refresh token');
      }
      const row = res.rows[0];
      if (row.revoked_at) {
        // Reuse detection: revoke all tokens for this user
        await client.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [
          row.user_id,
        ]);
        throw new UnauthorizedException('Refresh token already rotated or revoked');
      }
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        throw new UnauthorizedException('Refresh token expired');
      }

      await client.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1`, [row.id]);
      return row;
    });

    await this.assertNotBanned(rotated.user_id);
    return this.issueTokenPair(
      rotated.user_id,
      rotated.username,
      rotated.role,
      rotated.is_age_verified,
      dto.deviceId,
    );
  }

  async logout(userId: string, jti: string, refreshToken?: string): Promise<void> {
    await this.redis.set(`revoked_jti:${jti}`, '1', 900);
    if (refreshToken) {
      const tokenHash = createHash('sha256').update(refreshToken).digest('hex');
      await this.db.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND user_id = $2`, [
        tokenHash,
        userId,
      ]);
    }
    this.logger.audit('user.logout', { userId });
  }

  private async assertNotBanned(userId: string): Promise<void> {
    const activeBan = await this.db.query<{ id: string }>(
      `SELECT id FROM user_sanctions
       WHERE user_id = $1 AND sanction_type IN ('temp_ban', 'perm_ban')
         AND (expires_at IS NULL OR expires_at > NOW())
       LIMIT 1`,
      [userId],
    );
    if (activeBan.rowCount && activeBan.rowCount > 0) {
      await this.redis.set(`ban:${userId}`, '1', 300);
      throw new ForbiddenException('Account is suspended');
    }
  }

  private async issueTokenPair(
    userId: string,
    username: string,
    role: 'player' | 'moderator' | 'admin',
    isAgeVerified: boolean,
    deviceId = 'mobile',
  ): Promise<TokenPair> {
    const jti = randomUUID();
    const accessTtl = this.config.get<string>('JWT_ACCESS_TTL') || '15m';
    const accessToken = await this.jwtService.signAsync(
      { sub: userId, role, age18: isAgeVerified, jti },
      { secret: this.config.get<string>('JWT_ACCESS_SECRET'), expiresIn: accessTtl },
    );

    const rawRefresh = randomBytes(48).toString('base64url');
    const tokenHash = createHash('sha256').update(rawRefresh).digest('hex');
    const ttlDays = this.config.get<number>('JWT_REFRESH_TTL_DAYS') ?? 30;
    const expiresAt = new Date(Date.now() + ttlDays * 86400_000);

    await this.db.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, device_id, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [userId, tokenHash, deviceId.slice(0, 128), expiresAt],
    );

    return {
      accessToken,
      refreshToken: rawRefresh,
      expiresIn: accessTtl,
      user: { id: userId, username, role, isAgeVerified },
    };
  }
}
