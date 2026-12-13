import type { AvatarConfig, AnimState, PlayerStatus, RemotePlayerState } from '../types/game';

export type ServerSignalCallback = (msg: {
  type: string;
  fromUid?: string;
  fromName?: string;
  signal?: string;
  payload?: unknown;
  uid?: string;
  emote?: string | null;
  x?: number;
  y?: number;
  z?: number;
  message?: string;
}) => void;

export class MultiplayerManager {
  private ws: WebSocket | null = null;
  private token: string = '';
  private selfUid: string = '';
  private players = new Map<string, RemotePlayerState>();
  private reconnectTimer: number | null = null;
  private isDisposed = false;
  private lastSentAt = 0;

  public maxPlayers = 24;
  public isConnected = false;
  public onPlayersChanged: ((players: Map<string, RemotePlayerState>) => void) | null = null;
  public onSignal: ServerSignalCallback | null = null;
  public onConnectionChange: ((connected: boolean) => void) | null = null;

  public connect(params: {
    token: string;
    uid: string;
    username: string;
    avatar: AvatarConfig;
    vehicleColor: string;
    x: number;
    z: number;
  }) {
    this.isDisposed = false;
    this.token = params.token;
    this.selfUid = params.uid;

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.isConnected = true;
      this.onConnectionChange?.(true);
      socket.send(
        JSON.stringify({
          type: 'auth',
          token: this.token,
          username: params.username,
          avatar: params.avatar,
          vehicleColor: params.vehicleColor,
          x: params.x,
          z: params.z,
        }),
      );
    };

    socket.onmessage = (event) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }

      const type = String(data.type || '');

      if (type === 'init') {
        this.maxPlayers = Number(data.maxPlayers || 24);
        this.players.clear();
        const list = (data.players as RemotePlayerState[]) || [];
        for (const p of list) {
          if (p.uid !== this.selfUid) {
            this.players.set(p.uid, p);
          }
        }
        this.onPlayersChanged?.(this.players);
      } else if (type === 'world:state') {
        const list = (data.players as RemotePlayerState[]) || [];
        const incomingIds = new Set<string>();
        for (const p of list) {
          if (p.uid === this.selfUid) continue;
          incomingIds.add(p.uid);
          this.players.set(p.uid, p);
        }
        for (const existingUid of this.players.keys()) {
          if (!incomingIds.has(existingUid)) {
            this.players.delete(existingUid);
          }
        }
        this.onPlayersChanged?.(this.players);
      } else if (type === 'player:joined') {
        const p = data.player as RemotePlayerState;
        if (p && p.uid !== this.selfUid) {
          this.players.set(p.uid, p);
          this.onPlayersChanged?.(this.players);
        }
      } else if (type === 'player:left') {
        const uid = String(data.uid || '');
        if (this.players.delete(uid)) {
          this.onPlayersChanged?.(this.players);
        }
      } else if (type === 'player:emote') {
        const uid = String(data.uid || '');
        const p = this.players.get(uid);
        if (p) {
          p.activeEmote = data.emote ? String(data.emote) : null;
        }
        this.onSignal?.(data as never);
      } else if (type === 'player:profile') {
        const uid = String(data.uid || '');
        const p = this.players.get(uid);
        if (p) {
          if (data.username) p.username = String(data.username);
          if (data.avatar) p.avatar = data.avatar as AvatarConfig;
          if (data.vehicleColor) p.vehicleColor = String(data.vehicleColor);
          this.onPlayersChanged?.(this.players);
        }
      } else if (type === 'direct:signal' || type === 'position:reconcile' || type === 'error') {
        this.onSignal?.(data as never);
      }
    };

    socket.onclose = () => {
      this.isConnected = false;
      this.onConnectionChange?.(false);
      if (!this.isDisposed) {
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.isDisposed && this.token) {
            this.connect(params);
          }
        }, 2500);
      }
    };
  }

  public sendMove(payload: {
    x: number;
    y: number;
    z: number;
    rotY: number;
    animState: AnimState;
    status: PlayerStatus;
    inVehicleId: string | null;
    vehicleColor: string;
    isDriver: boolean;
    passengerOfUid: string | null;
    speed: number;
    venueTeleport?: boolean;
  }) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (!payload.venueTeleport && now - this.lastSentAt < 48) return;
    this.lastSentAt = now;
    this.ws.send(JSON.stringify({ type: 'player:move', ...payload }));
  }

  public sendEmote(emote: string | null) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'player:emote', emote }));
  }

  public sendProfileUpdate(payload: { username: string; avatar: AvatarConfig; vehicleColor: string }) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'player:profile', ...payload }));
  }

  public sendDirectSignal(toUid: string, signal: string, payload?: unknown) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'direct:signal', toUid, signal, payload }));
  }

  public getPlayers(): RemotePlayerState[] {
    return Array.from(this.players.values());
  }

  public disconnect() {
    this.isDisposed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.players.clear();
  }
}
