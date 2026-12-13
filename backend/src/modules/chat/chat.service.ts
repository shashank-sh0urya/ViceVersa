import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { DatabaseService } from '../../database/database.service';
import { RedisService } from '../../redis/redis.service';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import type { SendMessageDto } from './chat.dto';

export type ModerationVerdict = 'approved' | 'flagged' | 'blocked';

const BLOCKED_PATTERNS = [
  /https?:\/\/\S+/i,
  /\b(telegram|whatsapp|snapchat|cashapp|venmo)\b\s*[:@/]/i,
  /\b(kill yourself|kys|csam)\b/i,
];

const FLAGGED_PATTERNS = [
  /\b(send\s+money|wire\s+transfer|crypto\s+wallet)\b/i,
];

@Injectable()
export class ChatService {
  private readonly aiClient: GoogleGenAI | null;
  private broadcaster?: (conversationId: string, event: string, payload: unknown) => void;

  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
    private readonly logger: StructuredLoggerService,
  ) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    this.aiClient = apiKey ? new GoogleGenAI({ apiKey }) : null;
  }

  registerBroadcaster(fn: (conversationId: string, event: string, payload: unknown) => void) {
    this.broadcaster = fn;
  }

  async listConversations(userId: string) {
    const res = await this.db.query(
      `SELECT c.id, c.is_unlocked, c.last_message_preview, c.updated_at,
              p.user_id AS partner_id, p.username AS partner_username, p.avatar_config AS partner_avatar,
              CASE WHEN u.privacy_show_online THEN p.presence_status ELSE 'offline' END AS partner_presence,
              COALESCE(r.stage, 'friends') AS relationship_stage
       FROM conversations c
       JOIN player_profiles p
         ON p.user_id = CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END
       JOIN users u ON u.id = p.user_id
       LEFT JOIN relationships r ON r.user_a_id = c.user_a_id AND r.user_b_id = c.user_b_id
       WHERE (c.user_a_id = $1 OR c.user_b_id = $1)
         AND c.is_unlocked = TRUE
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks b
           WHERE (b.blocker_id = $1 AND b.blocked_id = p.user_id)
              OR (b.blocker_id = p.user_id AND b.blocked_id = $1)
         )
       ORDER BY c.updated_at DESC`,
      [userId],
    );
    return res.rows;
  }

  async assertParticipantAndUnlocked(userId: string, conversationId: string) {
    const convRes = await this.db.query<{
      id: string;
      user_a_id: string;
      user_b_id: string;
      is_unlocked: boolean;
    }>(
      `SELECT id, user_a_id, user_b_id, is_unlocked FROM conversations WHERE id = $1`,
      [conversationId],
    );
    if (!convRes.rowCount) throw new NotFoundException('Conversation not found');
    const conv = convRes.rows[0];
    if (conv.user_a_id !== userId && conv.user_b_id !== userId) {
      throw new ForbiddenException('You are not a participant in this conversation');
    }
    if (!conv.is_unlocked) {
      throw new ForbiddenException('Mutual chat consent has not been granted yet');
    }

    const peerId = conv.user_a_id === userId ? conv.user_b_id : conv.user_a_id;
    const blocked = await this.db.query(
      `SELECT 1 FROM user_blocks
       WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
      [userId, peerId],
    );
    if (blocked.rowCount && blocked.rowCount > 0) {
      throw new ForbiddenException('Conversation is blocked');
    }
    return { conv, peerId };
  }

  async getMessages(userId: string, conversationId: string, limit = 50) {
    await this.assertParticipantAndUnlocked(userId, conversationId);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const res = await this.db.query(
      `SELECT id, conversation_id, sender_id, body, kind, moderation_status, created_at
       FROM messages
       WHERE conversation_id = $1 AND moderation_status <> 'blocked'
       ORDER BY created_at DESC
       LIMIT $2`,
      [conversationId, safeLimit],
    );
    return res.rows.reverse();
  }

  async moderateText(text: string): Promise<ModerationVerdict> {
    if (BLOCKED_PATTERNS.some((p) => p.test(text))) {
      return 'blocked';
    }
    const softFlag = FLAGGED_PATTERNS.some((p) => p.test(text));
    if (!this.aiClient) {
      return softFlag ? 'flagged' : 'approved';
    }

    try {
      const model = this.config.get<string>('GEMINI_MODEL') || 'gemini-2.5-flash';
      const resp = await this.aiClient.models.generateContent({
        model,
        contents: `Classify this in-game social chat message into one word only: APPROVED, FLAGGED, or BLOCKED.
Block hate speech, threats, harassment, scams, sexual explicitness, or off-platform personal contact solicitation.
Message: ${JSON.stringify(text)}`,
      });
      const out = (resp.text || '').trim().toUpperCase();
      if (out.includes('BLOCKED')) return 'blocked';
      if (out.includes('FLAGGED')) return 'flagged';
      return softFlag ? 'flagged' : 'approved';
    } catch (err) {
      this.logger.warn(
        `Gemini moderation fallback triggered: ${err instanceof Error ? err.message : String(err)}`,
        'ChatService',
      );
      return softFlag ? 'flagged' : 'approved';
    }
  }

  async sendMessage(userId: string, conversationId: string, dto: SendMessageDto) {
    const cleanBody = dto.body.trim();
    if (!cleanBody) {
      throw new BadRequestException('Message cannot be empty');
    }

    const muted = await this.db.query(
      `SELECT 1 FROM user_sanctions
       WHERE user_id = $1 AND sanction_type = 'mute'
         AND (expires_at IS NULL OR expires_at > NOW())
       LIMIT 1`,
      [userId],
    );
    if (muted.rowCount && muted.rowCount > 0) {
      throw new ForbiddenException('Your account is currently muted from chat');
    }

    // Per-user chat burst rate limit (25 messages per 30s)
    const rl = await this.redis.consumeRateLimit(`rl:chat:${userId}`, 25, 30000);
    if (!rl.allowed) {
      throw new HttpException('Chat rate limit exceeded. Please pause briefly.', HttpStatus.TOO_MANY_REQUESTS);
    }

    await this.assertParticipantAndUnlocked(userId, conversationId);

    const verdict = await this.moderateText(cleanBody);
    const kind = dto.kind ?? 'text';

    if (verdict === 'blocked') {
      await this.db.query(
        `INSERT INTO messages (conversation_id, sender_id, body, kind, moderation_status)
         VALUES ($1, $2, $3, $4, 'blocked')`,
        [conversationId, userId, cleanBody, kind],
      );
      this.logger.audit('chat.moderation.blocked', { userId, conversationId });
      throw new BadRequestException('Message rejected by community safety guidelines');
    }

    const ins = await this.db.query(
      `INSERT INTO messages (conversation_id, sender_id, body, kind, moderation_status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, conversation_id, sender_id, body, kind, moderation_status, created_at`,
      [conversationId, userId, cleanBody, kind, verdict],
    );
    const saved = ins.rows[0];

    await this.db.query(
      `UPDATE conversations SET last_message_preview = $2, updated_at = NOW() WHERE id = $1`,
      [conversationId, cleanBody.slice(0, 115)],
    );

    if (this.broadcaster) {
      this.broadcaster(conversationId, 'chat:message', saved);
    }

    return saved;
  }

  async getSuggestedReplies(userId: string, conversationId: string, venueContext?: string) {
    const { conv } = await this.assertParticipantAndUnlocked(userId, conversationId);
    const relRes = await this.db.query<{ stage: string }>(
      `SELECT stage FROM relationships WHERE user_a_id = $1 AND user_b_id = $2`,
      [conv.user_a_id, conv.user_b_id],
    );
    const stage = relRes.rows[0]?.stage ?? 'friends';

    const fallback: Record<string, string[]> = {
      friends: [
        'Want to cruise down Ocean Boulevard together?',
        'Grabbing an espresso at Azure Cafe—care to join?',
        'This sunset lighting at the beach pier looks incredible.',
      ],
      getting_closer: [
        'I always look forward to running into you in the city.',
        'Want to catch the skyline view from Sunset Rooftop?',
        'Let us take the convertible up to the hills overlook.',
      ],
      dating: [
        'Table for two at Sunset Rooftop Lounge tonight?',
        'Care to dance at Club Mirage for a bit?',
        'You make every district feel like the best spot on the map.',
      ],
      virtual_couple: [
        'Ready for our yacht stargazing evening at the marina?',
        'Picked a new vibe for our waterfront loft—come check it out.',
        'Coastal night drive along Ocean Boulevard, just the two of us?',
      ],
    };

    if (!this.aiClient) {
      return { stage, suggestions: fallback[stage] ?? fallback.friends };
    }

    try {
      const model = this.config.get<string>('GEMINI_MODEL') || 'gemini-2.5-flash';
      const resp = await this.aiClient.models.generateContent({
        model,
        contents: `Generate 3 tasteful, friendly, PG-13 in-game dialogue lines for two adult players in a Miami-inspired open-world social game called VICEVERSE.
Relationship stage: ${stage}.
Venue context: ${venueContext || 'Ocean Boulevard'}.
Return ONLY a JSON array of 3 short strings (max 110 chars each).`,
      });
      const raw = (resp.text || '').trim().replace(/^```json\s*|\s*```$/g, '');
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { stage, suggestions: parsed.slice(0, 3).map((s) => String(s).slice(0, 120)) };
      }
    } catch {
      // Fall back deterministically
    }
    return { stage, suggestions: fallback[stage] ?? fallback.friends };
  }
}
