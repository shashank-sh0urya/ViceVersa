import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';
import { DEFAULT_AVATAR, resolveDistrictAt, resolveTerrainHeight, WORLD_BOUNDS } from './src/shared/worldData';
import type { AvatarConfig, AnimState, PlayerStatus, RemotePlayerState } from './src/types/game';

const PORT = 3000;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS || 24);
const MAX_VALID_SPEED = 45; // slightly above top vehicle speed to absorb jitter

// Load Firebase projectId from firebase-applet-config.json (token verification only, no IAM needed)
const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(configPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    firebaseProjectId = parsed.projectId || '';
  } catch {
    console.warn('Could not parse firebase-applet-config.json');
  }
}

const adminApp = firebaseProjectId
  ? (getApps().length ? getApp() : initializeApp({ projectId: firebaseProjectId }))
  : null;
const adminAuth = adminApp ? getAuth(adminApp) : null;

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

async function verifyBearerToken(authHeader?: string): Promise<{ uid: string; email?: string; name?: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !adminAuth) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return { uid: decoded.uid, email: decoded.email, name: decoded.name };
  } catch {
    return null;
  }
}

// Lightweight deterministic spam/profanity pre-filter
const BLOCKED_TERMS = ['http://', 'https://', 'discord.gg', 'telegram', 'whatsapp', 'cashapp', 'venmo', 'crypto'];
function quickModerationCheck(text: string): { allowed: boolean; reason?: string } {
  const lower = text.toLowerCase();
  if (text.trim().length === 0 || text.length > 500) {
    return { allowed: false, reason: 'Message must be between 1 and 500 characters.' };
  }
  for (const term of BLOCKED_TERMS) {
    if (lower.includes(term)) {
      return { allowed: false, reason: 'External links and off-platform contact handles are restricted for user safety.' };
    }
  }
  return { allowed: true };
}

// Per-user rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxPerWindow: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxPerWindow) return false;
  entry.count += 1;
  return true;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      playersOnline: activePlayers.size,
      maxPlayers: MAX_PLAYERS,
      authConfigured: Boolean(adminAuth),
      aiConfigured: Boolean(ai),
    });
  });

  // AI-generated conversation suggestions (never impersonates real players)
  app.post('/api/ai/conversation-suggestions', async (req, res) => {
    const user = await verifyBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!checkRateLimit(`ai_suggest_${user.uid}`, 12, 60_000)) {
      res.status(429).json({ error: 'Please wait a moment before requesting more suggestions.' });
      return;
    }
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const { district, venueName, partnerName, relationshipStage, recentMessages } = req.body as {
      district?: string;
      venueName?: string;
      partnerName?: string;
      relationshipStage?: string;
      recentMessages?: Array<{ sender: string; text: string }>;
    };

    const safeDistrict = String(district || 'Vice City Bay').slice(0, 40);
    const safeVenue = String(venueName || '').slice(0, 50);
    const safePartner = String(partnerName || 'someone nearby').slice(0, 30);
    const safeStage = String(relationshipStage || 'strangers').slice(0, 24);
    const transcript = Array.isArray(recentMessages)
      ? recentMessages.slice(-6).map((m) => `${String(m.sender).slice(0, 24)}: ${String(m.text).slice(0, 160)}`).join('\n')
      : '';

    try {
      const prompt = [
        `You are a respectful social conversation coach inside VICEVERSE, a tropical coastal city game (Vice City Bay).`,
        `Suggest 3 natural, charming, consensual reply options for the player to send to ${safePartner}.`,
        `Current district: ${safeDistrict}. ${safeVenue ? `Current venue: ${safeVenue}.` : ''}`,
        `Relationship stage: ${safeStage}.`,
        transcript ? `Recent chat:\n${transcript}` : `They just met in ${safeDistrict}.`,
        `Keep each suggestion warm, concise (under 90 characters), PG-13 romantic/friendly, and never pushy.`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim()) as { suggestions?: string[] };
      const clean = Array.isArray(parsed.suggestions)
        ? parsed.suggestions.map((s) => String(s).slice(0, 120)).slice(0, 3)
        : [];
      res.json({ suggestions: clean });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate suggestions';
      res.status(502).json({ error: msg });
    }
  });

  // Chat moderation check before persisting private message
  app.post('/api/ai/moderate-message', async (req, res) => {
    const user = await verifyBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!checkRateLimit(`mod_${user.uid}`, 30, 60_000)) {
      res.status(429).json({ allowed: false, reason: 'Slow down — sending too many messages.' });
      return;
    }

    const text = String(req.body?.text || '').trim();
    const quick = quickModerationCheck(text);
    if (!quick.allowed) {
      res.json(quick);
      return;
    }

    if (!ai) {
      res.json({ allowed: true });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Evaluate if this player chat message in an 18+ consensual social/dating game is safe (no harassment, hate speech, threats, doxxing, non-consensual sexual content, or scamming). Return JSON { "allowed": boolean, "reason": string }.\nMessage: "${text.slice(0, 400)}"`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              allowed: { type: Type.BOOLEAN },
              reason: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text || '{"allowed":true}').trim()) as { allowed?: boolean; reason?: string };
      res.json({ allowed: parsed.allowed !== false, reason: parsed.reason });
    } catch {
      // Fall back to deterministic safety check if upstream AI moderation times out
      res.json({ allowed: true });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  interface ConnectedClient {
    ws: WebSocket;
    uid: string;
    lastMoveAt: number;
    spoofStrikes: number;
  }

  const clientsByUid = new Map<string, ConnectedClient>();
  const activePlayers = new Map<string, RemotePlayerState>();

  function broadcastToAll(payload: unknown, excludeUid?: string) {
    const raw = JSON.stringify(payload);
    for (const [uid, client] of clientsByUid.entries()) {
      if (uid === excludeUid) continue;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(raw);
      }
    }
  }

  function sendToUid(uid: string, payload: unknown) {
    const client = clientsByUid.get(uid);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify(payload));
    }
  }

  wss.on('connection', (ws) => {
    let authedUid: string | null = null;

    ws.on('message', async (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      // 1. Authenticate WebSocket session using Firebase ID token
      if (type === 'auth') {
        const token = String(msg.token || '');
        if (!adminAuth) {
          ws.send(JSON.stringify({ type: 'error', message: 'Firebase Auth verification unavailable.' }));
          ws.close();
          return;
        }
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          if (activePlayers.size >= MAX_PLAYERS && !activePlayers.has(decoded.uid)) {
            ws.send(JSON.stringify({ type: 'error', message: `Session full (${MAX_PLAYERS} players max).` }));
            ws.close();
            return;
          }
          authedUid = decoded.uid;

          // Disconnect any stale socket for same user
          const existingClient = clientsByUid.get(authedUid);
          if (existingClient && existingClient.ws !== ws) {
            existingClient.ws.close();
          }

          clientsByUid.set(authedUid, {
            ws,
            uid: authedUid,
            lastMoveAt: Date.now(),
            spoofStrikes: 0,
          });

          const spawnX = Number.isFinite(Number(msg.x)) ? Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, Number(msg.x))) : 88;
          const spawnZ = Number.isFinite(Number(msg.z)) ? Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, Number(msg.z))) : -16;
          const avatar = (msg.avatar as AvatarConfig) || DEFAULT_AVATAR;
          const username = String(msg.username || decoded.name || 'Traveler').slice(0, 24);

          const playerState: RemotePlayerState = {
            uid: authedUid,
            username,
            avatar,
            x: spawnX,
            y: resolveTerrainHeight(spawnX, spawnZ),
            z: spawnZ,
            rotY: Number(msg.rotY) || 0,
            animState: 'idle',
            status: 'online',
            district: resolveDistrictAt(spawnX, spawnZ).name,
            inVehicleId: null,
            vehicleColor: String(msg.vehicleColor || '#06b6d4').slice(0, 7),
            isDriver: false,
            passengerOfUid: null,
            activeEmote: null,
            speed: 0,
            updatedAtMs: Date.now(),
          };

          activePlayers.set(authedUid, playerState);

          // Send initial authoritative world snapshot
          ws.send(
            JSON.stringify({
              type: 'init',
              selfUid: authedUid,
              maxPlayers: MAX_PLAYERS,
              players: Array.from(activePlayers.values()),
            }),
          );

          // Notify other connected players
          broadcastToAll({ type: 'player:joined', player: playerState }, authedUid);
        } catch {
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid session token.' }));
          ws.close();
        }
        return;
      }

      if (!authedUid) return;
      const client = clientsByUid.get(authedUid);
      const current = activePlayers.get(authedUid);
      if (!client || !current) return;

      // 2. Authoritative position validation & movement sync
      if (type === 'player:move') {
        const now = Date.now();
        const dt = Math.max(0.02, (now - client.lastMoveAt) / 1000);
        client.lastMoveAt = now;

        const nextX = Number(msg.x);
        const nextY = Number(msg.y);
        const nextZ = Number(msg.z);
        const nextRotY = Number(msg.rotY);

        if (![nextX, nextY, nextZ, nextRotY].every(Number.isFinite)) return;

        // Clamp within Vice City Bay playable bounds
        const clampedX = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, nextX));
        const clampedZ = Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, nextZ));
        const dist = Math.hypot(clampedX - current.x, clampedZ - current.z);
        const impliedSpeed = dist / dt;

        // Allow teleport only when explicitly entering a date venue or spawning, otherwise guard speed
        const isTeleport = Boolean(msg.venueTeleport);
        if (!isTeleport && impliedSpeed > MAX_VALID_SPEED * 1.4 && dist > 6) {
          client.spoofStrikes += 1;
          if (client.spoofStrikes > 5) {
            ws.send(
              JSON.stringify({
                type: 'position:reconcile',
                x: current.x,
                y: current.y,
                z: current.z,
              }),
            );
            return;
          }
        } else {
          client.spoofStrikes = Math.max(0, client.spoofStrikes - 1);
        }

        const groundY = resolveTerrainHeight(clampedX, clampedZ);
        const clampedY = Math.max(groundY, Math.min(groundY + 12, nextY));

        current.x = clampedX;
        current.y = clampedY;
        current.z = clampedZ;
        current.rotY = nextRotY;
        current.animState = (String(msg.animState || 'idle') as AnimState);
        current.status = (String(msg.status || 'online') as PlayerStatus);
        current.inVehicleId = msg.inVehicleId ? String(msg.inVehicleId).slice(0, 40) : null;
        current.vehicleColor = msg.vehicleColor ? String(msg.vehicleColor).slice(0, 7) : current.vehicleColor;
        current.isDriver = Boolean(msg.isDriver);
        current.passengerOfUid = msg.passengerOfUid ? String(msg.passengerOfUid).slice(0, 128) : null;
        current.speed = Math.max(0, Math.min(50, Number(msg.speed) || 0));
        current.district = resolveDistrictAt(clampedX, clampedZ).name;
        current.updatedAtMs = now;

        // Sync any passenger riding with this driver
        if (current.inVehicleId && current.isDriver) {
          for (const [, other] of activePlayers.entries()) {
            if (other.passengerOfUid === authedUid) {
              other.x = current.x;
              other.y = current.y;
              other.z = current.z;
              other.rotY = current.rotY;
              other.district = current.district;
            }
          }
        }
        return;
      }

      // 3. Emotes & Waves
      if (type === 'player:emote') {
        if (!checkRateLimit(`emote_${authedUid}`, 12, 10_000)) return;
        const emote = msg.emote ? String(msg.emote).slice(0, 24) : null;
        current.activeEmote = emote;
        broadcastToAll({ type: 'player:emote', uid: authedUid, emote });
        return;
      }

      // 4. Profile / Avatar hot update
      if (type === 'player:profile') {
        if (msg.username) current.username = String(msg.username).slice(0, 24);
        if (msg.avatar) current.avatar = msg.avatar as AvatarConfig;
        if (msg.vehicleColor) current.vehicleColor = String(msg.vehicleColor).slice(0, 7);
        broadcastToAll({ type: 'player:profile', uid: authedUid, username: current.username, avatar: current.avatar, vehicleColor: current.vehicleColor });
        return;
      }

      // 5. Real-time direct signals (typing indicator, wave alert, invite ping, date moment)
      if (type === 'direct:signal') {
        if (!checkRateLimit(`sig_${authedUid}`, 40, 10_000)) return;
        const toUid = String(msg.toUid || '');
        if (!toUid || toUid === authedUid) return;
        sendToUid(toUid, {
          type: 'direct:signal',
          fromUid: authedUid,
          fromName: current.username,
          signal: String(msg.signal || '').slice(0, 40),
          payload: msg.payload ?? null,
        });
      }
    });

    ws.on('close', () => {
      if (authedUid) {
        const stored = clientsByUid.get(authedUid);
        if (stored && stored.ws === ws) {
          clientsByUid.delete(authedUid);
          activePlayers.delete(authedUid);
          broadcastToAll({ type: 'player:left', uid: authedUid });
        }
      }
    });
  });

  // 20 Hz state broadcast tick
  const tickInterval = setInterval(() => {
    if (activePlayers.size === 0 || clientsByUid.size === 0) return;
    const snapshot = JSON.stringify({
      type: 'world:state',
      players: Array.from(activePlayers.values()),
    });
    for (const client of clientsByUid.values()) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(snapshot);
      }
    }
  }, 50);

  server.on('close', () => clearInterval(tickInterval));

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Serve a zero-WebSocket Vite client shim when HMR is disabled so CSS/module
    // helpers work without opening failing WebSocket connections behind proxies.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VICEVERSE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VICEVERSE server:', err);
  process.exit(1);
});
