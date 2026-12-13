import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createAdapter } from '@socket.io/redis-adapter';
import type { Server, Socket } from 'socket.io';
import { DatabaseService } from '../../database/database.service';
import { RedisService } from '../../redis/redis.service';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import { ChatService } from './chat.service';

interface SocketAuthData {
  userId: string;
  role: string;
}

@WebSocketGateway({
  namespace: '/ws/v1/social',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class SocialGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly redis: RedisService,
    private readonly db: DatabaseService,
    private readonly chatService: ChatService,
    private readonly logger: StructuredLoggerService,
  ) {}

  afterInit(server: Server) {
    this.chatService.registerBroadcaster((conversationId, event, payload) => {
      server.to(`conv:${conversationId}`).emit(event, payload);
    });

    const redisClient = this.redis.getClient();
    if (redisClient.status === 'ready') {
      try {
        const pubClient = redisClient.duplicate();
        const subClient = redisClient.duplicate();
        server.adapter(createAdapter(pubClient, subClient));
        this.logger.log('Socket.IO Redis adapter configured', 'SocialGateway');
      } catch (err) {
        this.logger.warn(
          `Redis adapter skipped: ${err instanceof Error ? err.message : String(err)}`,
          'SocialGateway',
        );
      }
    }
  }

  async handleConnection(client: Socket) {
    try {
      const authHeader = client.handshake.headers?.authorization;
      const rawToken =
        (client.handshake.auth?.token as string | undefined) ||
        (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined);

      if (!rawToken) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        role: string;
        age18: boolean;
        jti: string;
      }>(rawToken, { secret: this.config.get<string>('JWT_ACCESS_SECRET') });

      if (!payload.age18) {
        client.disconnect(true);
        return;
      }

      const [revoked, banned] = await Promise.all([
        this.redis.get(`revoked_jti:${payload.jti}`),
        this.redis.get(`ban:${payload.sub}`),
      ]);
      if (revoked || banned) {
        client.disconnect(true);
        return;
      }

      (client.data as SocketAuthData) = { userId: payload.sub, role: payload.role };
      await client.join(`user:${payload.sub}`);
      await this.setPresence(payload.sub, 'online');
    } catch {
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket) {
    const auth = client.data as Partial<SocketAuthData>;
    if (auth?.userId) {
      await this.setPresence(auth.userId, 'offline');
    }
  }

  private async setPresence(userId: string, status: 'online' | 'idle' | 'offline') {
    await Promise.all([
      this.redis.setJson(`presence:${userId}`, { status, updatedAt: Date.now() }, 180),
      this.db
        .query(`UPDATE player_profiles SET presence_status = $2, updated_at = NOW() WHERE user_id = $1`, [
          userId,
          status,
        ])
        .catch(() => undefined),
    ]);
  }

  @SubscribeMessage('presence:heartbeat')
  async handlePresence(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { status?: 'online' | 'idle' },
  ) {
    const auth = client.data as Partial<SocketAuthData>;
    if (!auth?.userId) return { ok: false };
    const status = body?.status === 'idle' ? 'idle' : 'online';
    await this.setPresence(auth.userId, status);
    return { ok: true, status };
  }

  @SubscribeMessage('chat:join')
  async handleJoinConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    const auth = client.data as Partial<SocketAuthData>;
    if (!auth?.userId || !body?.conversationId) return { ok: false };
    try {
      await this.chatService.assertParticipantAndUnlocked(auth.userId, body.conversationId);
      await client.join(`conv:${body.conversationId}`);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Forbidden' };
    }
  }

  @SubscribeMessage('chat:typing')
  async handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string; isTyping?: boolean },
  ) {
    const auth = client.data as Partial<SocketAuthData>;
    if (!auth?.userId || !body?.conversationId) return;
    client.to(`conv:${body.conversationId}`).emit('chat:typing', {
      conversationId: body.conversationId,
      userId: auth.userId,
      isTyping: Boolean(body.isTyping),
    });
  }

  @SubscribeMessage('chat:send')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string; body?: string; kind?: 'text' | 'suggested' },
  ) {
    const auth = client.data as Partial<SocketAuthData>;
    if (!auth?.userId || !body?.conversationId || !body?.body) {
      return { ok: false, error: 'Missing conversationId or body' };
    }
    try {
      const msg = await this.chatService.sendMessage(auth.userId, body.conversationId, {
        body: body.body,
        kind: body.kind ?? 'text',
      });
      return { ok: true, message: msg };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Rejected' };
    }
  }
}
