import { auth } from '../firebase';
import {
  ClientToServerMsg,
  DEFAULT_ROOM_ID,
  MAX_PLAYERS_PER_ROOM,
  MP_PROTOCOL_VERSION,
  NetAppearance,
  NetChatMessage,
  NetPlayerState,
  NetPlayerStateDelta,
  NetRoomSummary,
  ServerToClientMsg,
  STATE_SEND_HZ,
} from './netProtocol';

export type OnlineConnectionStatus =
  | 'offline'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface OnlineUiSnapshot {
  status: OnlineConnectionStatus;
  roomId: string | null;
  playerId: string | null;
  playerName: string;
  isVerified: boolean;
  roomCount: number;
  maxPlayers: number;
  pingMs: number | null;
  errorText: string | null;
  players: Array<{ id: string; name: string; isVerified: boolean; onBike: boolean; inTaxi: boolean }>;
  radarDots: Array<{ id: string; name: string; x: number; z: number; onBike: boolean }>;
  rooms: NetRoomSummary[];
  messages: NetChatMessage[];
  blockedIds: string[];
}

export interface MultiplayerClientCallbacks {
  getHelloPayload: () => {
    name: string;
    appearance: NetAppearance;
    bikeId: string;
    bikeColor: string;
    state: NetPlayerStateDelta;
  };
  onRemoteStateUpdate: (players: NetPlayerState[]) => void;
  onRemotePlayerLeft: (playerId: string) => void;
  onRemoteClear: () => void;
  onPositionCorrection: (x: number, y: number, z: number, reason: string) => void;
  onUiChange: (snapshot: OnlineUiSnapshot) => void;
  onNotice?: (text: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

const MAX_RECONNECT_ATTEMPTS = 12;
const MAX_CHAT_HISTORY = 60;
const MIN_SEND_INTERVAL_MS = Math.round(1000 / STATE_SEND_HZ);
const STATIONARY_HEARTBEAT_MS = 3200;
const PONG_WATCHDOG_MS = 22000;
const ID_TOKEN_TIMEOUT_MS = 5000;

interface NetworkInfoLike {
  effectiveType?: string;
  saveData?: boolean;
  type?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

function getNetworkInfo(): NetworkInfoLike | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as Navigator & { connection?: NetworkInfoLike }).connection;
}

export function isMobileDataSaving(): boolean {
  const conn = getNetworkInfo();
  if (!conn) return false;
  return Boolean(
    conn.saveData ||
      conn.effectiveType === '2g' ||
      conn.effectiveType === 'slow-2g' ||
      conn.effectiveType === '3g' ||
      conn.type === 'cellular'
  );
}

function getAdaptiveSendIntervalMs(): number {
  const conn = getNetworkInfo();
  if (!conn) return MIN_SEND_INTERVAL_MS;
  if (conn.saveData || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g') {
    return Math.max(MIN_SEND_INTERVAL_MS, 250);
  }
  if (conn.effectiveType === '3g') {
    return Math.max(MIN_SEND_INTERVAL_MS, 160);
  }
  return MIN_SEND_INTERVAL_MS;
}

function resolveDefaultWsUrl(): string {
  const custom = import.meta.env.VITE_MULTIPLAYER_WS_URL;
  if (typeof custom === 'string' && custom.trim().length > 0) {
    let raw = custom.trim().replace(/\/+$/, '');
    if (raw.startsWith('https://')) raw = `wss://${raw.slice('https://'.length)}`;
    else if (raw.startsWith('http://')) raw = `ws://${raw.slice('http://'.length)}`;
    else if (!raw.startsWith('wss://') && !raw.startsWith('ws://')) raw = `wss://${raw}`;
    if (!raw.endsWith('/ws')) raw = `${raw}/ws`;
    return raw;
  }
  const host = window.location.hostname.toLowerCase();
  if (host.endsWith('.vercel.app')) {
    throw new Error('VERCEL_WS_NOT_CONFIGURED');
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: MultiplayerClientCallbacks;
  private status: OnlineConnectionStatus = 'offline';
  private roomId: string | null = null;
  private desiredRoomId: string = DEFAULT_ROOM_ID;
  private playerId: string | null = null;
  private playerName = 'Mahalleli';
  private isVerified = false;
  private localOnBike = false;
  private localInTaxi = false;
  private guestToken: string | undefined; // Held strictly in memory for seamless reconnects
  private maxPlayers = MAX_PLAYERS_PER_ROOM;
  private remotePlayers = new Map<string, NetPlayerState>();
  private radarDots: OnlineUiSnapshot['radarDots'] = [];
  private rooms: NetRoomSummary[] = [];
  private messages: NetChatMessage[] = [];
  private blockedIds = new Set<string>();
  private errorText: string | null = null;
  private pingMs: number | null = null;

  private intentionalClose = false;
  private lastErrorFatal = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private lastPongAt = 0;
  private lastSendAt = 0;
  private lastSentSig = '';
  private lastSentAppearanceSig = '';
  private seq = 0;
  private tabHidden = false;
  private disposed = false;

  constructor(callbacks: MultiplayerClientCallbacks) {
    this.cb = callbacks;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
    getNetworkInfo()?.addEventListener?.('change', this.handleNetworkChange);
  }

  private handleNetworkChange = (): void => {
    if (this.disposed || this.intentionalClose || this.lastErrorFatal) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (this.isConnected()) {
      // Wi-Fi <-> 4G/5G handoff: probe immediately so dead sockets recover fast
      this.sendRaw({ type: 'ping', t: Date.now() });
    } else if (this.status === 'reconnecting' || this.status === 'error') {
      this.reconnectAttempts = 0;
      this.clearReconnectTimer();
      void this.openSocket(true);
    }
  };

  private handleOnline = (): void => {
    if (this.disposed || this.intentionalClose || this.lastErrorFatal) return;
    if (this.status === 'reconnecting' || this.status === 'error') {
      this.reconnectAttempts = 0;
      this.clearReconnectTimer();
      void this.openSocket(true);
    }
  };

  private handleOffline = (): void => {
    if (this.disposed || this.intentionalClose) return;
    if (this.status === 'connected' || this.status === 'connecting') {
      this.errorText = 'Mobil veri / internet bağlantısı kesildi, bekleniyor...';
      this.emitUi();
    }
  };

  private handleVisibilityChange = (): void => {
    this.tabHidden = document.visibilityState === 'hidden';
    if (!this.tabHidden && !this.disposed && !this.intentionalClose && !this.lastErrorFatal) {
      if (this.isConnected()) {
        // Verify NAT socket did not silently drop while phone was locked/backgrounded
        this.sendRaw({ type: 'ping', t: Date.now() });
      } else if (this.status === 'reconnecting' || this.status === 'error') {
        this.reconnectAttempts = 0;
        this.clearReconnectTimer();
        void this.openSocket(true);
      }
    }
  };

  public getSnapshot(): OnlineUiSnapshot {
    const selfList = Array.from(this.remotePlayers.values()).map((p) => ({
      id: p.id,
      name: p.name,
      isVerified: p.isVerified,
      onBike: p.onBike,
      inTaxi: p.inTaxi,
    }));
    if (this.playerId && this.status === 'connected') {
      selfList.unshift({
        id: this.playerId,
        name: `${this.playerName} (Sen)`,
        isVerified: this.isVerified,
        onBike: this.localOnBike,
        inTaxi: this.localInTaxi,
      });
    }
    return {
      status: this.status,
      roomId: this.roomId,
      playerId: this.playerId,
      playerName: this.playerName,
      isVerified: this.isVerified,
      roomCount:
        this.status === 'connected' ? this.remotePlayers.size + (this.playerId ? 1 : 0) : 0,
      maxPlayers: this.maxPlayers,
      pingMs: this.pingMs,
      errorText: this.errorText,
      players: selfList,
      radarDots: this.status === 'connected' ? this.radarDots : [],
      rooms: this.rooms,
      messages: this.messages,
      blockedIds: Array.from(this.blockedIds),
    };
  }

  private emitUi(): void {
    this.cb.onUiChange(this.getSnapshot());
  }

  public isConnected(): boolean {
    return this.status === 'connected' && this.ws?.readyState === WebSocket.OPEN;
  }

  public connect(roomId?: string): void {
    if (this.disposed) return;
    this.intentionalClose = false;
    this.lastErrorFatal = false;
    if (roomId && roomId.trim()) {
      this.desiredRoomId = roomId.trim().toLowerCase();
    }
    this.clearReconnectTimer();
    this.reconnectAttempts = 0;
    this.errorText = null;
    this.lastSentAppearanceSig = '';
    this.openSocket(false);
  }

  public disconnect(notify = true): void {
    this.intentionalClose = true;
    this.lastErrorFatal = false;
    this.clearReconnectTimer();
    this.stopPingTimer();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client disconnect');
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.remotePlayers.clear();
    this.radarDots = [];
    this.roomId = null;
    this.playerId = null;
    this.pingMs = null;
    this.lastSentSig = '';
    this.lastSentAppearanceSig = '';
    this.status = 'offline';
    this.errorText = null;
    this.cb.onRemoteClear();
    this.emitUi();
    if (notify) {
      this.cb.onNotice?.('Online moddan çıkıldı (Tek oyunculu devam ediyor).', 'info');
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private stopPingTimer(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private startPingTimer(): void {
    this.stopPingTimer();
    this.lastPongAt = Date.now();
    this.pingTimer = window.setInterval(() => {
      if (!this.isConnected() || this.tabHidden) return;
      if (this.lastPongAt > 0 && Date.now() - this.lastPongAt > PONG_WATCHDOG_MS) {
        // Dead TCP socket (common on cellular NAT handoffs) — force clean reconnect
        try {
          this.ws?.close();
        } catch {
          // ignore
        }
        return;
      }
      this.sendRaw({ type: 'ping', t: Date.now() });
    }, 6500);
  }

  private async openSocket(isReconnect: boolean): Promise<void> {
    if (this.disposed) return;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }

    this.status = isReconnect ? 'reconnecting' : 'connecting';
    this.emitUi();

    let url = '';
    try {
      url = resolveDefaultWsUrl();
    } catch (err) {
      this.status = 'error';
      this.lastErrorFatal = true;
      this.errorText =
        err instanceof Error && err.message === 'VERCEL_WS_NOT_CONFIGURED'
          ? 'Vercel kalıcı WebSocket sunucusu barındırmaz. Online mod için ücretsiz Render sunucusunu kurup Vercel ortam değişkenlerine VITE_MULTIPLAYER_WS_URL eklemelisin.'
          : 'Sunucu adresi oluşturulamadı.';
      this.emitUi();
      return;
    }

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect('Çevrim içi sunucuya bağlanılamadı.');
      return;
    }

    this.ws = ws;

    ws.onopen = async () => {
      if (this.ws !== ws || this.disposed) return;
      let authToken: string | undefined;
      try {
        if (auth.currentUser) {
          authToken = await Promise.race<string | undefined>([
            auth.currentUser.getIdToken(),
            new Promise<undefined>((resolve) =>
              window.setTimeout(() => resolve(undefined), ID_TOKEN_TIMEOUT_MS)
            ),
          ]);
        }
      } catch {
        authToken = undefined;
      }
      if (this.ws !== ws || this.disposed) return;

      const init = this.cb.getHelloPayload();
      this.seq += 1;
      this.sendRaw({
        type: 'hello',
        protocol: MP_PROTOCOL_VERSION,
        name: init.name,
        roomId: this.desiredRoomId,
        authToken,
        guestToken: this.guestToken,
        appearance: init.appearance,
        bikeId: init.bikeId,
        bikeColor: init.bikeColor,
        state: { ...init.state, seq: this.seq },
      });
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws || this.disposed) return;
      // Any incoming server packet proves the cellular TCP socket is still alive
      this.lastPongAt = Date.now();
      let msg: ServerToClientMsg;
      try {
        msg = JSON.parse(String(event.data)) as ServerToClientMsg;
      } catch {
        return;
      }
      this.handleServerMessage(msg);
    };

    ws.onerror = () => {
      if (this.ws !== ws || this.disposed) return;
      // Close event handles reconnect scheduling cleanly
    };

    ws.onclose = (ev) => {
      if (this.ws !== ws || this.disposed) return;
      this.ws = null;
      this.stopPingTimer();
      if (this.intentionalClose) return;

      if (ev.code === 4001 || ev.code === 4002 || ev.code === 4004 || ev.code === 4009) {
        this.status = 'error';
        this.lastErrorFatal = true;
        this.remotePlayers.clear();
        this.radarDots = [];
        this.cb.onRemoteClear();
        this.emitUi();
        return;
      }

      this.scheduleReconnect('Bağlantı kesildi, yeniden bağlanılıyor...');
    };
  }

  private scheduleReconnect(reason: string): void {
    if (this.intentionalClose || this.disposed || this.lastErrorFatal) return;
    this.reconnectAttempts += 1;
    if (this.reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
      this.status = 'error';
      this.errorText = 'Sunucuya ulaşılamadı. Mobil veriyi / internetini kontrol edip tekrar bağlanmayı dene.';
      this.remotePlayers.clear();
      this.radarDots = [];
      this.cb.onRemoteClear();
      this.emitUi();
      this.cb.onNotice?.('Online bağlantı kurulamadı.', 'error');
      return;
    }

    const jitter = Math.round(Math.random() * 600);
    const delayMs = Math.min(15000, 1000 * Math.pow(2, this.reconnectAttempts - 1)) + jitter;
    this.status = 'reconnecting';
    this.errorText = `${reason} (${this.reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`;
    this.emitUi();
    this.clearReconnectTimer();
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.openSocket(true);
    }, delayMs);
  }

  private handleServerMessage(msg: ServerToClientMsg): void {
    switch (msg.type) {
      case 'welcome': {
        this.reconnectAttempts = 0;
        this.status = 'connected';
        this.errorText = null;
        this.playerId = msg.playerId;
        this.playerName = msg.name;
        this.isVerified = msg.isVerified;
        if (msg.guestToken) this.guestToken = msg.guestToken;
        this.roomId = msg.roomId;
        this.desiredRoomId = msg.roomId;
        this.maxPlayers = msg.maxPlayers;
        this.rooms = msg.rooms;
        this.remotePlayers.clear();
        for (const p of msg.players) {
          if (p.id !== msg.playerId) {
            this.remotePlayers.set(p.id, p);
          }
        }
        this.radarDots = Array.from(this.remotePlayers.values()).map((p) => ({
          id: p.id,
          name: p.name,
          x: p.x,
          z: p.z,
          onBike: p.onBike,
        }));
        this.cb.onRemoteClear();
        this.cb.onRemoteStateUpdate(Array.from(this.remotePlayers.values()));
        this.startPingTimer();
        this.lastSentAppearanceSig = '';
        this.sendRaw({ type: 'ping', t: Date.now() });
        this.emitUi();
        this.cb.onNotice?.(
          `Online bağlandın · ${msg.roomId} (${this.remotePlayers.size + 1}/${msg.maxPlayers})`,
          'success'
        );
        return;
      }

      case 'room_joined': {
        this.roomId = msg.roomId;
        this.desiredRoomId = msg.roomId;
        this.maxPlayers = msg.maxPlayers;
        this.rooms = msg.rooms;
        this.remotePlayers.clear();
        for (const p of msg.players) {
          if (p.id !== this.playerId) {
            this.remotePlayers.set(p.id, p);
          }
        }
        this.radarDots = Array.from(this.remotePlayers.values()).map((p) => ({
          id: p.id,
          name: p.name,
          x: p.x,
          z: p.z,
          onBike: p.onBike,
        }));
        this.cb.onRemoteClear();
        this.cb.onRemoteStateUpdate(Array.from(this.remotePlayers.values()));
        this.emitUi();
        this.cb.onNotice?.(`Odaya geçildi: ${msg.roomId}`, 'info');
        return;
      }

      case 'player_joined': {
        if (msg.player.id === this.playerId) return;
        if (!this.remotePlayers.has(msg.player.id)) {
          this.remotePlayers.set(msg.player.id, msg.player);
          this.cb.onRemoteStateUpdate(Array.from(this.remotePlayers.values()));
          this.emitUi();
        }
        return;
      }

      case 'player_left': {
        if (this.remotePlayers.delete(msg.playerId)) {
          this.radarDots = this.radarDots.filter((d) => d.id !== msg.playerId);
          this.cb.onRemotePlayerLeft(msg.playerId);
          this.emitUi();
        }
        return;
      }

      case 'snapshot': {
        this.rooms = msg.rooms;
        this.radarDots = msg.radarDots;
        const aliveNearby = new Set<string>();
        for (const patch of msg.players) {
          if (patch.id === this.playerId) continue;
          aliveNearby.add(patch.id);
          const existing = this.remotePlayers.get(patch.id);
          if (existing) {
            this.remotePlayers.set(patch.id, { ...existing, ...patch });
          } else if (patch.name && typeof patch.x === 'number' && typeof patch.z === 'number') {
            this.remotePlayers.set(patch.id, patch as NetPlayerState);
          }
        }
        // Keep radar roster aligned with room membership (remove players who left radar/room)
        const roomMemberIds = new Set(msg.radarDots.map((d) => d.id));
        for (const id of Array.from(this.remotePlayers.keys())) {
          if (!aliveNearby.has(id) && !roomMemberIds.has(id)) {
            this.remotePlayers.delete(id);
            this.cb.onRemotePlayerLeft(id);
          }
        }
        this.cb.onRemoteStateUpdate(Array.from(this.remotePlayers.values()));
        this.emitUi();
        return;
      }

      case 'position_correction': {
        this.cb.onPositionCorrection(msg.x, msg.y, msg.z, msg.reason);
        this.cb.onNotice?.(msg.reason, 'warn');
        return;
      }

      case 'chat_msg': {
        if (this.messages.some((m) => m.id === msg.message.id)) return;
        if (this.blockedIds.has(msg.message.senderId)) return;
        this.messages = [...this.messages.slice(-(MAX_CHAT_HISTORY - 1)), msg.message];
        this.emitUi();
        return;
      }

      case 'blocked_list': {
        this.blockedIds = new Set(msg.ids);
        this.emitUi();
        return;
      }

      case 'report_ack': {
        this.cb.onNotice?.(msg.message, msg.ok ? 'success' : 'warn');
        return;
      }

      case 'pong': {
        this.lastPongAt = Date.now();
        const rtt = Math.max(1, Math.round(Date.now() - msg.t));
        this.pingMs = rtt;
        this.emitUi();
        return;
      }

      case 'error': {
        this.errorText = msg.message;
        if (msg.fatal) {
          this.intentionalClose = true;
          this.lastErrorFatal = true;
          this.status = 'error';
          this.stopPingTimer();
          this.clearReconnectTimer();
          this.remotePlayers.clear();
          this.radarDots = [];
          this.cb.onRemoteClear();
        }
        this.emitUi();
        this.cb.onNotice?.(msg.message, 'error');
        return;
      }
    }
  }

  private sendRaw(payload: ClientToServerMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // Ignore transient write errors
      }
    }
  }

  public joinRoom(roomId: string): void {
    const clean = roomId.trim().toLowerCase();
    if (!clean) return;
    if (!this.isConnected()) {
      this.connect(clean);
      return;
    }
    this.sendRaw({ type: 'join_room', roomId: clean });
  }

  public sendState(state: Omit<NetPlayerStateDelta, 'seq'>, appearance?: NetAppearance): void {
    // Keep the local roster accurate even when offline or the tab is temporarily hidden.
    this.localOnBike = state.onBike;
    this.localInTaxi = state.inTaxi;
    if (!this.isConnected() || this.tabHidden) return;
    const now = performance.now();
    if (now - this.lastSendAt < getAdaptiveSendIntervalMs()) return;

    const appSig = appearance
      ? `${appearance.jacketStyle}:${appearance.jacketColor}:${appearance.pantsStyle}:${appearance.pantsColor}:${appearance.shoeStyle}:${appearance.shoeColor}:${appearance.helmetType}:${appearance.helmetColor}:${appearance.sunglasses ? 1 : 0}:${appearance.hairStyle}:${appearance.hairColor}`
      : '';
    const appearanceChanged = Boolean(appearance && appSig !== this.lastSentAppearanceSig);

    const sig = `${Math.round(state.x * 10)}|${Math.round(state.y * 10)}|${Math.round(
      state.z * 10
    )}|${Math.round(state.rotY * 20)}|${state.onBike ? 1 : 0}|${state.inTaxi ? 1 : 0}|${
      state.bikeId
    }|${state.bikeColor}|${state.animState}|${state.isSmoking ? 1 : 0}|${state.turnSignal}|${
      state.isBurnout ? 1 : 0
    }|${state.headlightOn ? 1 : 0}|${appSig}`;

    if (sig === this.lastSentSig && now - this.lastSendAt < STATIONARY_HEARTBEAT_MS) {
      return;
    }
    this.lastSendAt = now;
    this.lastSentSig = sig;
    if (appearanceChanged) {
      this.lastSentAppearanceSig = appSig;
    }
    this.seq += 1;
    this.sendRaw({
      type: 'state',
      state: { ...state, seq: this.seq },
      appearance: appearanceChanged ? appearance : undefined,
    });
  }

  public sendChat(text: string): void {
    if (!this.isConnected()) {
      this.cb.onNotice?.('Mesaj göndermek için önce online bağlan.', 'warn');
      return;
    }
    const trimmed = text.trim().slice(0, 140);
    if (!trimmed) return;
    this.sendRaw({ type: 'chat', text: trimmed });
  }

  public blockPlayer(targetId: string, blocked: boolean): void {
    if (!this.isConnected()) return;
    this.sendRaw({ type: 'block_player', targetId, blocked });
  }

  public reportPlayer(targetId: string, reason = 'Uygunsuz davranış'): void {
    if (!this.isConnected()) return;
    this.sendRaw({ type: 'report_player', targetId, reason });
  }

  public dispose(): void {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('online', this.handleOnline);
    window.removeEventListener('offline', this.handleOffline);
    getNetworkInfo()?.removeEventListener?.('change', this.handleNetworkChange);
    this.disconnect(false);
  }
}
