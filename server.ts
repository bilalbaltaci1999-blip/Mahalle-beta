import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  AOI_RADIUS_M,
  DEFAULT_ROOM_ID,
  DEFAULT_ROOM_PREFIX,
  MAX_BIKE_SPEED_MPS,
  MAX_FOOT_SPEED_MPS,
  MAX_PLAYERS_PER_ROOM,
  MAX_ROOMS,
  MAX_WS_PAYLOAD_BYTES,
  MP_PROTOCOL_VERSION,
  NetAppearance,
  NetChatMessage,
  NetPlayerState,
  NetRoomSummary,
  RADAR_RADIUS_M,
  sanitizeAppearance,
  sanitizeChatText,
  sanitizeDisplayName,
  sanitizeHexColor,
  sanitizeRoomId,
  sanitizeStateDelta,
  SERVER_SNAPSHOT_HZ,
  ServerToClientMsg,
  STATE_MAX_RECEIVE_HZ,
} from './src/game/netProtocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Read public Firebase projectId for optional zero-IAM JWT verification (Google public X.509 certs).
let FIREBASE_PROJECT_ID = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    FIREBASE_PROJECT_ID = typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  }
} catch {
  FIREBASE_PROJECT_ID = '';
}

// Never hardcode session signing keys; use env secret or secure ephemeral key.
const SESSION_SECRET = process.env.MULTIPLAYER_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().toLowerCase())
    .filter(Boolean)
);

const MAX_CONNECTIONS_PER_IP = 48; // Carrier-grade NAT (mobile data) shares public IPs across many players
const AUTH_TIMEOUT_MS = 15000;
const HEARTBEAT_INTERVAL_MS = 25000;
const CHAT_MIN_INTERVAL_MS = 1100;
const CHAT_BURST_LIMIT = 6;
const CHAT_BURST_WINDOW_MS = 15000;
const MAX_CONTROL_MSGS_PER_SEC = 25;
const MAX_MODERATION_REPORTS = 200;

const PROFANITY_RE = /\b(amk|aq|oç|oc|siktir|piç|yarrak|göt|orospu)\b/gi;

function maskChatText(text: string): string {
  return text.replace(PROFANITY_RE, (m) => '*'.repeat(m.length));
}

// --- Zero-IAM Google SecureToken Public Cert Cache (for optional Firebase Auth ID tokens) ---
let cachedCerts: Record<string, string> = {};
let certsExpireAt = 0;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpireAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`Public cert fetch failed: ${resp.status}`);
  }
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(21600, Number(maxAgeMatch[1]))) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpireAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function base64UrlToBuffer(input: string): Buffer {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  const b64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(b64, 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<{ uid: string; name?: string } | null> {
  if (!FIREBASE_PROJECT_ID || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(base64UrlToBuffer(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

    const certs = await fetchGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const signedData = Buffer.from(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlToBuffer(parts[2]);
    const ok = crypto.verify('RSA-SHA256', signedData, certPem, signature);
    if (!ok) return null;

    const payload = JSON.parse(base64UrlToBuffer(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      exp?: number;
      iat?: number;
      sub?: string;
      name?: string;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 120) return null;
    if (typeof payload.sub !== 'string' || payload.sub.length < 1 || payload.sub.length > 128) return null;

    return { uid: payload.sub, name: typeof payload.name === 'string' ? payload.name : undefined };
  } catch {
    return null;
  }
}

// --- HMAC Signed Guest Session Tokens ---
function createGuestToken(guestId: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(guestId).digest('base64url');
  return `${guestId}.${sig}`;
}

function verifyGuestToken(token: unknown): string | null {
  if (typeof token !== 'string') return null;
  const idx = token.indexOf('.');
  if (idx <= 0 || idx >= token.length - 1) return null;
  const guestId = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  if (!/^g_[a-f0-9]{16}$/.test(guestId)) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(guestId).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  return crypto.timingSafeEqual(sigBuf, expBuf) ? guestId : null;
}

interface ServerPlayer {
  id: string;
  accountUid: string | null;
  isVerified: boolean;
  name: string;
  ws: WebSocket;
  ip: string;
  roomId: string;
  alive: boolean;
  authenticated: boolean;
  state: NetPlayerState;
  dirty: boolean;
  lastStateAt: number;
  stateWindowStart: number;
  stateWindowCount: number;
  controlWindowStart: number;
  controlWindowCount: number;
  lastChatAt: number;
  lastChatText: string;
  chatTimestamps: number[];
  blockedIds: Set<string>;
  antiCheatStrikes: number;
  lastSentRoomsKey: string;
  authTimer: ReturnType<typeof setTimeout> | null;
}

interface RoomState {
  id: string;
  players: Map<string, ServerPlayer>;
  createdAt: number;
}

interface ModerationReport {
  id: string;
  reporterId: string;
  targetId: string;
  targetName: string;
  roomId: string;
  reason: string;
  at: number;
}

const rooms = new Map<string, RoomState>();
const sessionsByAccountUid = new Map<string, ServerPlayer>();
const connectionsByIp = new Map<string, number>();
const moderationReports: ModerationReport[] = [];

function getRoomSummaries(): NetRoomSummary[] {
  const list: NetRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.players.size > 0) {
      list.push({
        roomId: room.id,
        playerCount: room.players.size,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
      });
    }
  }
  if (!list.some((r) => r.roomId === DEFAULT_ROOM_ID)) {
    list.unshift({
      roomId: DEFAULT_ROOM_ID,
      playerCount: 0,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
    });
  }
  return list.sort((a, b) => a.roomId.localeCompare(b.roomId));
}

function sendJson(ws: WebSocket, payload: ServerToClientMsg): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing sockets
    }
  }
}

function broadcastToRoom(room: RoomState, payload: ServerToClientMsg, excludeId?: string): void {
  const raw = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      try {
        p.ws.send(raw);
      } catch {
        // Ignore broken pipe
      }
    }
  }
}

function broadcastSystemChat(room: RoomState, text: string): void {
  const message: NetChatMessage = {
    id: `sys_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    senderId: 'system',
    senderName: 'Sistem',
    isVerified: true,
    text,
    sentAt: Date.now(),
    system: true,
  };
  broadcastToRoom(room, { type: 'chat_msg', message });
}

function pickAvailableRoom(requested: string | null): { roomId: string; error?: string } {
  if (requested) {
    const existing = rooms.get(requested);
    if (existing && existing.players.size >= MAX_PLAYERS_PER_ROOM) {
      return {
        roomId: '',
        error: `"${requested}" odası dolu (${MAX_PLAYERS_PER_ROOM}/${MAX_PLAYERS_PER_ROOM}). Başka bir oda seç.`,
      };
    }
    if (!existing && rooms.size >= MAX_ROOMS) {
      return {
        roomId: '',
        error: 'Maksimum oda sayısına ulaşıldı. Mevcut odalardan birine katıl.',
      };
    }
    return { roomId: requested };
  }

  // Auto-assign to first non-full default room (mahalle-1, mahalle-2, ...)
  for (let i = 1; i <= MAX_ROOMS; i++) {
    const candidate = `${DEFAULT_ROOM_PREFIX}${i}`;
    const existing = rooms.get(candidate);
    if (!existing || existing.players.size < MAX_PLAYERS_PER_ROOM) {
      return { roomId: candidate };
    }
  }
  return { roomId: '', error: 'Tüm odalar şu anda dolu. Lütfen daha sonra tekrar dene.' };
}

function getOrCreateRoom(roomId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = { id: roomId, players: new Map(), createdAt: Date.now() };
    rooms.set(roomId, room);
  }
  return room;
}

function removePlayerFromCurrentRoom(player: ServerPlayer, notifyOthers: boolean): void {
  const room = rooms.get(player.roomId);
  if (!room) return;
  if (!room.players.has(player.id)) return;
  room.players.delete(player.id);
  if (notifyOthers) {
    broadcastToRoom(room, {
      type: 'player_left',
      playerId: player.id,
      name: player.name,
    });
    broadcastSystemChat(room, `${player.name} mahalleden ayrıldı.`);
  }
  if (room.players.size === 0) {
    rooms.delete(room.id);
  }
}

function getClientIp(req: http.IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function isOriginAllowed(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser clients (CLI tests / native apps)
  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const fwdHostHeader = typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'].toLowerCase() : '';
  const fwdHosts = fwdHostHeader ? fwdHostHeader.split(',').map((h) => h.trim()).filter(Boolean) : [];
  const reqHost = typeof req.headers.host === 'string' ? req.headers.host.toLowerCase() : '';
  if (originHost === reqHost || fwdHosts.includes(originHost)) return true;
  if (ALLOWED_ORIGINS.has(origin.toLowerCase())) return true;
  // Allow localhost loopback in dev only
  if (!IS_PROD && (originHost.startsWith('localhost:') || originHost.startsWith('127.0.0.1:'))) {
    return true;
  }
  return false;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Public safe health & room capacity endpoint (zero PII, zero secrets)
  app.get('/api/online/status', (req, res) => {
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (reqOrigin && isOriginAllowed(req)) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
    const summary = getRoomSummaries();
    let totalPlayers = 0;
    for (const r of rooms.values()) {
      totalPlayers += r.players.size;
    }
    res.json({
      ok: true,
      protocol: MP_PROTOCOL_VERSION,
      totalPlayers,
      activeRooms: rooms.size,
      maxPlayersPerRoom: MAX_PLAYERS_PER_ROOM,
      maxRooms: MAX_ROOMS,
      rooms: summary,
      uptimeSec: Math.floor(process.uptime()),
      serverTime: Date.now(),
    });
  });

  // Dev Vite middlewares OR production static serving
  const server = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          maxAge: '1h',
          index: false,
          setHeaders: (res, filePath) => {
            if (
              filePath.endsWith('version.json') ||
              filePath.endsWith('sw.js') ||
              filePath.endsWith('index.html')
            ) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else if (filePath.endsWith('.glb') || filePath.endsWith('.png') || filePath.endsWith('.svg') || filePath.endsWith('.webp')) {
              res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
            }
          },
        })
      );
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) return next();
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      // Standalone WebSocket backend mode (e.g. Render paired with Vercel frontend)
      app.get('/', (_req, res) => {
        res.json({
          ok: true,
          service: 'mahalle-krali-ws',
          wsPath: '/ws',
          statusPath: '/api/online/status',
          protocol: MP_PROTOCOL_VERSION,
        });
      });
    }
  }

  // Real WebSocket multiplayer server attached to the same HTTP server (port 3000)
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: MAX_WS_PAYLOAD_BYTES,
    verifyClient: ({ req }, done) => {
      if (!isOriginAllowed(req)) {
        done(false, 403, 'Forbidden origin');
        return;
      }
      const ip = getClientIp(req);
      const count = connectionsByIp.get(ip) ?? 0;
      if (count >= MAX_CONNECTIONS_PER_IP) {
        done(false, 429, 'Too many connections');
        return;
      }
      done(true);
    },
  });

  const allPlayers = new Set<ServerPlayer>();

  wss.on('connection', (ws, req) => {
    const ip = getClientIp(req);
    connectionsByIp.set(ip, (connectionsByIp.get(ip) ?? 0) + 1);

    const player: ServerPlayer = {
      id: '',
      accountUid: null,
      isVerified: false,
      name: 'Mahalleli',
      ws,
      ip,
      roomId: '',
      alive: true,
      authenticated: false,
      state: {
        id: '',
        name: 'Mahalleli',
        isVerified: false,
        x: -4,
        y: 0,
        z: -14,
        rotY: 0,
        speed: 0,
        onBike: true,
        inTaxi: false,
        bikeId: 'mondial_50_znu',
        bikeColor: '#dc2626',
        leanAngle: 0,
        wheelieAngle: 0,
        headlightOn: true,
        turnSignal: 'off',
        isBurnout: false,
        isDrifting: false,
        animState: 'ride',
        isSmoking: false,
        appearance: sanitizeAppearance({}),
        seq: 0,
      },
      dirty: false,
      lastStateAt: 0,
      stateWindowStart: Date.now(),
      stateWindowCount: 0,
      controlWindowStart: Date.now(),
      controlWindowCount: 0,
      lastChatAt: 0,
      lastChatText: '',
      chatTimestamps: [],
      blockedIds: new Set(),
      antiCheatStrikes: 0,
      lastSentRoomsKey: '',
      authTimer: null,
    };

    player.authTimer = setTimeout(() => {
      if (!player.authenticated) {
        sendJson(ws, {
          type: 'error',
          code: 'AUTH_TIMEOUT',
          message: 'Oturum doğrulama süresi doldu.',
          fatal: true,
        });
        ws.close(4001, 'Auth timeout');
      }
    }, AUTH_TIMEOUT_MS);

    ws.on('pong', () => {
      player.alive = true;
    });

    ws.on('message', async (rawData, isBinary) => {
      if (isBinary) {
        sendJson(ws, {
          type: 'error',
          code: 'INVALID_FORMAT',
          message: 'Desteklenmeyen veri formatı reddedildi.',
        });
        return;
      }

      const now = Date.now();
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawData.toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Not an object');
        }
        msg = parsed as Record<string, unknown>;
      } catch {
        sendJson(ws, {
          type: 'error',
          code: 'INVALID_JSON',
          message: 'Geçersiz JSON paketi reddedildi.',
        });
        return;
      }

      const msgType = typeof msg.type === 'string' ? msg.type : '';

      // Global control message rate guard (excluding high-frequency 'state' handled separately)
      if (msgType !== 'state') {
        if (now - player.controlWindowStart > 1000) {
          player.controlWindowStart = now;
          player.controlWindowCount = 0;
        }
        player.controlWindowCount += 1;
        if (player.controlWindowCount > MAX_CONTROL_MSGS_PER_SEC) {
          sendJson(ws, {
            type: 'error',
            code: 'RATE_LIMIT',
            message: 'Çok sık istek gönderdin, lütfen biraz yavaşla.',
          });
          return;
        }
      }

      // First packet must be 'hello'
      if (!player.authenticated) {
        if (msgType !== 'hello') {
          sendJson(ws, {
            type: 'error',
            code: 'UNAUTHENTICATED',
            message: 'Önce oturum başlatmalısın.',
            fatal: true,
          });
          ws.close(4003, 'Must send hello first');
          return;
        }

        if (msg.protocol !== MP_PROTOCOL_VERSION) {
          sendJson(ws, {
            type: 'error',
            code: 'PROTOCOL_MISMATCH',
            message: 'Oyun sürümü sunucuyla uyumsuz. Sayfayı yenileyip tekrar dene.',
            fatal: true,
          });
          ws.close(4002, 'Protocol mismatch');
          return;
        }

        // Verify optional Firebase Google Auth ID token OR issue/verify signed guest token
        let issuedGuestToken: string | undefined;
        let resolvedName = sanitizeDisplayName(msg.name);
        if (typeof msg.authToken === 'string' && msg.authToken.length > 20) {
          const verified = await verifyFirebaseIdToken(msg.authToken);
          if (verified) {
            player.accountUid = verified.uid;
            player.isVerified = true;
            player.id = `u_${crypto.createHash('sha256').update(verified.uid).digest('hex').slice(0, 14)}`;
            if (!msg.name && verified.name) {
              resolvedName = sanitizeDisplayName(verified.name);
            }
          }
        }

        if (!player.id) {
          const reusedGuestId = verifyGuestToken(msg.guestToken);
          if (reusedGuestId) {
            player.id = reusedGuestId;
            issuedGuestToken = msg.guestToken as string;
          } else {
            player.id = `g_${crypto.randomBytes(8).toString('hex')}`;
            issuedGuestToken = createGuestToken(player.id);
          }
        }

        // Single active session guard for verified accounts
        if (player.accountUid) {
          const existing = sessionsByAccountUid.get(player.accountUid);
          if (existing && existing.ws !== ws) {
            sendJson(existing.ws, {
              type: 'error',
              code: 'SESSION_REPLACED',
              message: 'Hesabın başka bir pencere veya cihazdan bağlandı.',
              fatal: true,
            });
            removePlayerFromCurrentRoom(existing, true);
            allPlayers.delete(existing);
            try {
              existing.ws.close(4009, 'Session replaced');
            } catch {
              // Ignore
            }
          }
          sessionsByAccountUid.set(player.accountUid, player);
        }

        // Reconnect race cleanup for same guest ID
        for (const other of allPlayers) {
          if (other !== player && other.id === player.id) {
            removePlayerFromCurrentRoom(other, false);
            allPlayers.delete(other);
            try {
              other.ws.close(4009, 'Session resumed');
            } catch {
              // Ignore
            }
          }
        }

        const requestedRoom = msg.roomId ? sanitizeRoomId(msg.roomId) : null;
        const picked = pickAvailableRoom(requestedRoom);
        if (!picked.roomId) {
          sendJson(ws, {
            type: 'error',
            code: 'ROOM_FULL',
            message: picked.error || 'Oda dolu.',
            fatal: true,
          });
          ws.close(4004, 'Room full');
          return;
        }

        if (player.authTimer) {
          clearTimeout(player.authTimer);
          player.authTimer = null;
        }

        const initDelta = sanitizeStateDelta(msg.state);
        const initAppearance: NetAppearance = sanitizeAppearance(msg.appearance);
        player.name = resolvedName;
        player.roomId = picked.roomId;
        player.authenticated = true;
        player.lastStateAt = now;
        player.state = {
          id: player.id,
          name: player.name,
          isVerified: player.isVerified,
          x: initDelta?.x ?? -4,
          y: initDelta?.y ?? 0,
          z: initDelta?.z ?? -14,
          rotY: initDelta?.rotY ?? 0,
          speed: initDelta?.speed ?? 0,
          onBike: initDelta?.onBike ?? true,
          inTaxi: initDelta?.inTaxi ?? false,
          bikeId: initDelta?.bikeId ?? 'mondial_50_znu',
          bikeColor: sanitizeHexColor(msg.bikeColor ?? initDelta?.bikeColor, '#dc2626'),
          leanAngle: initDelta?.leanAngle ?? 0,
          wheelieAngle: initDelta?.wheelieAngle ?? 0,
          headlightOn: initDelta?.headlightOn ?? true,
          turnSignal: initDelta?.turnSignal ?? 'off',
          isBurnout: initDelta?.isBurnout ?? false,
          isDrifting: initDelta?.isDrifting ?? false,
          animState: initDelta?.animState ?? 'idle',
          isSmoking: initDelta?.isSmoking ?? false,
          appearance: initAppearance,
          seq: initDelta?.seq ?? 0,
        };

        const room = getOrCreateRoom(player.roomId);
        const existingPlayers = Array.from(room.players.values()).map((p) => p.state);
        room.players.set(player.id, player);
        allPlayers.add(player);

        const summaries = getRoomSummaries();
        player.lastSentRoomsKey = JSON.stringify(summaries);

        sendJson(ws, {
          type: 'welcome',
          playerId: player.id,
          name: player.name,
          isVerified: player.isVerified,
          guestToken: issuedGuestToken,
          roomId: player.roomId,
          maxPlayers: MAX_PLAYERS_PER_ROOM,
          players: existingPlayers,
          rooms: summaries,
          serverTime: now,
        });

        broadcastToRoom(
          room,
          {
            type: 'player_joined',
            player: player.state,
          },
          player.id
        );
        broadcastSystemChat(room, `${player.name} mahalleye katıldı.`);
        return;
      }

      // --- Authenticated packet routing (strict allowlist; rejects money/xp/admin tampers!) ---
      switch (msgType) {
        case 'ping': {
          const t = typeof msg.t === 'number' && Number.isFinite(msg.t) ? msg.t : now;
          sendJson(ws, { type: 'pong', t, st: now });
          return;
        }

        case 'join_room': {
          const targetId = sanitizeRoomId(msg.roomId);
          if (!targetId) {
            sendJson(ws, {
              type: 'error',
              code: 'INVALID_ROOM',
              message: 'Oda kodu 2-24 karakter (harf, rakam, - veya _) olmalı.',
            });
            return;
          }
          if (targetId === player.roomId) return;
          const picked = pickAvailableRoom(targetId);
          if (!picked.roomId) {
            sendJson(ws, {
              type: 'error',
              code: 'ROOM_FULL',
              message: picked.error || 'Seçilen oda dolu.',
            });
            return;
          }

          removePlayerFromCurrentRoom(player, true);
          player.roomId = picked.roomId;
          const nextRoom = getOrCreateRoom(player.roomId);
          const existingPlayers = Array.from(nextRoom.players.values()).map((p) => p.state);
          nextRoom.players.set(player.id, player);
          const summaries = getRoomSummaries();
          player.lastSentRoomsKey = JSON.stringify(summaries);

          sendJson(ws, {
            type: 'room_joined',
            roomId: player.roomId,
            maxPlayers: MAX_PLAYERS_PER_ROOM,
            players: existingPlayers,
            rooms: summaries,
          });
          broadcastToRoom(nextRoom, { type: 'player_joined', player: player.state }, player.id);
          broadcastSystemChat(nextRoom, `${player.name} odaya katıldı.`);
          return;
        }

        case 'state': {
          // Per-player rate limit (mobile-friendly cap)
          if (now - player.stateWindowStart >= 1000) {
            player.stateWindowStart = now;
            player.stateWindowCount = 0;
          }
          player.stateWindowCount += 1;
          if (player.stateWindowCount > STATE_MAX_RECEIVE_HZ) {
            return;
          }

          const delta = sanitizeStateDelta(msg.state);
          if (!delta) {
            sendJson(ws, {
              type: 'error',
              code: 'INVALID_STATE',
              message: 'Geçersiz konum paketi reddedildi.',
            });
            return;
          }

          // Server-authoritative movement speed sanity check (cellular jitter tolerant, still blocks teleports/speed hacks)
          const dtSec = Math.max(0.12, Math.min(3.0, (now - player.lastStateAt) / 1000));
          const dx = delta.x - player.state.x;
          const dz = delta.z - player.state.z;
          const dist = Math.hypot(dx, dz);
          const maxSpeed = delta.onBike ? MAX_BIKE_SPEED_MPS : MAX_FOOT_SPEED_MPS;
          const allowedDist = maxSpeed * dtSec * 1.6 + 6.5;

          if (dist > allowedDist) {
            // Allow brief cellular burst catch-up, block real teleports & sustained speed hacks
            if (dist > 65 || player.antiCheatStrikes >= 4) {
              player.antiCheatStrikes += 1;
              sendJson(ws, {
                type: 'position_correction',
                x: player.state.x,
                y: player.state.y,
                z: player.state.z,
                reason: 'Hız sınırı aşıldı, konum sunucu tarafından doğrulandı.',
              });
              player.lastStateAt = now;
              return;
            }
            player.antiCheatStrikes += 1;
          } else if (player.antiCheatStrikes > 0) {
            player.antiCheatStrikes = Math.max(0, player.antiCheatStrikes - 0.35);
          }

          // Ignore stale out-of-order packets
          if (delta.seq > 0 && player.state.seq > 0 && delta.seq < player.state.seq) {
            return;
          }

          player.state.x = delta.x;
          player.state.y = delta.y;
          player.state.z = delta.z;
          player.state.rotY = delta.rotY;
          player.state.speed = delta.speed;
          player.state.onBike = delta.onBike;
          player.state.inTaxi = delta.inTaxi;
          player.state.bikeId = delta.bikeId;
          player.state.bikeColor = delta.bikeColor;
          player.state.leanAngle = delta.leanAngle;
          player.state.wheelieAngle = delta.wheelieAngle;
          player.state.headlightOn = delta.headlightOn;
          player.state.turnSignal = delta.turnSignal;
          player.state.isBurnout = delta.isBurnout;
          player.state.isDrifting = delta.isDrifting;
          player.state.animState = delta.animState;
          player.state.isSmoking = delta.isSmoking;
          player.state.seq = delta.seq;
          if (msg.appearance) {
            player.state.appearance = sanitizeAppearance(msg.appearance);
          }
          player.lastStateAt = now;
          player.dirty = true;
          return;
        }

        case 'chat': {
          const text = sanitizeChatText(msg.text);
          if (!text) return;

          if (now - player.lastChatAt < CHAT_MIN_INTERVAL_MS) {
            sendJson(ws, {
              type: 'error',
              code: 'CHAT_COOLDOWN',
              message: 'Mesaj göndermek için kısa bir süre bekle.',
            });
            return;
          }

          player.chatTimestamps = player.chatTimestamps.filter((ts) => now - ts < CHAT_BURST_WINDOW_MS);
          if (player.chatTimestamps.length >= CHAT_BURST_LIMIT) {
            sendJson(ws, {
              type: 'error',
              code: 'CHAT_SPAM',
              message: 'Çok fazla mesaj gönderdin. Lütfen biraz bekle.',
            });
            return;
          }

          const masked = maskChatText(text);
          if (masked.toLowerCase() === player.lastChatText.toLowerCase() && now - player.lastChatAt < 8000) {
            sendJson(ws, {
              type: 'error',
              code: 'CHAT_DUPLICATE',
              message: 'Aynı mesajı tekrar gönderemezsin.',
            });
            return;
          }

          player.lastChatAt = now;
          player.lastChatText = masked;
          player.chatTimestamps.push(now);

          const room = rooms.get(player.roomId);
          if (!room) return;

          const message: NetChatMessage = {
            id: `m_${now}_${crypto.randomBytes(3).toString('hex')}`,
            senderId: player.id,
            senderName: player.name,
            isVerified: player.isVerified,
            text: masked,
            sentAt: now,
          };

          const rawMsg = JSON.stringify({ type: 'chat_msg', message });
          for (const member of room.players.values()) {
            // Respect per-player block list server-side
            if (member.blockedIds.has(player.id)) continue;
            if (member.ws.readyState === WebSocket.OPEN) {
              try {
                member.ws.send(rawMsg);
              } catch {
                // Ignore
              }
            }
          }
          return;
        }

        case 'block_player': {
          const targetId = typeof msg.targetId === 'string' ? msg.targetId.slice(0, 64) : '';
          if (!targetId || targetId === player.id) return;
          if (msg.blocked) {
            if (player.blockedIds.size < 64) player.blockedIds.add(targetId);
          } else {
            player.blockedIds.delete(targetId);
          }
          sendJson(ws, { type: 'blocked_list', ids: Array.from(player.blockedIds) });
          return;
        }

        case 'report_player': {
          const targetId = typeof msg.targetId === 'string' ? msg.targetId.slice(0, 64) : '';
          const reason = sanitizeChatText(msg.reason) || 'Uygunsuz davranış';
          const room = rooms.get(player.roomId);
          const target = room?.players.get(targetId);
          if (!targetId || targetId === player.id) return;
          if (moderationReports.length >= MAX_MODERATION_REPORTS) {
            moderationReports.shift();
          }
          moderationReports.push({
            id: `rpt_${now}_${crypto.randomBytes(2).toString('hex')}`,
            reporterId: player.id,
            targetId,
            targetName: target?.name ?? 'Bilinmiyor',
            roomId: player.roomId,
            reason: reason.slice(0, 120),
            at: now,
          });
          sendJson(ws, {
            type: 'report_ack',
            ok: true,
            message: 'Şikâyetin kaydedildi. Teşekkürler.',
          });
          return;
        }

        default: {
          // Explicitly reject unknown / economy-tampering packets (e.g. set_money, reward, admin)
          sendJson(ws, {
            type: 'error',
            code: 'UNAUTHORIZED_ACTION',
            message: 'Bu işlem sunucu tarafından desteklenmiyor veya yetkisiz.',
          });
        }
      }
    });

    const cleanup = () => {
      if (player.authTimer) {
        clearTimeout(player.authTimer);
        player.authTimer = null;
      }
      const nextCount = (connectionsByIp.get(ip) ?? 1) - 1;
      if (nextCount <= 0) connectionsByIp.delete(ip);
      else connectionsByIp.set(ip, nextCount);

      if (player.accountUid && sessionsByAccountUid.get(player.accountUid) === player) {
        sessionsByAccountUid.delete(player.accountUid);
      }
      if (player.authenticated) {
        removePlayerFromCurrentRoom(player, true);
      }
      allPlayers.delete(player);
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  });

  // Authoritative room snapshot tick (10 Hz, AOI-filtered, low mobile bandwidth)
  const snapshotTimer = setInterval(() => {
    if (rooms.size === 0) return;
    const now = Date.now();
    const summaries = getRoomSummaries();
    const roomsKey = JSON.stringify(summaries);
    const aoiSq = AOI_RADIUS_M * AOI_RADIUS_M;
    const radarSq = RADAR_RADIUS_M * RADAR_RADIUS_M;

    for (const room of rooms.values()) {
      const members = Array.from(room.players.values());
      if (members.length === 0) continue;

      const anyDirty = members.some((m) => m.dirty);
      for (const viewer of members) {
        if (viewer.ws.readyState !== WebSocket.OPEN) continue;
        const roomsChanged = viewer.lastSentRoomsKey !== roomsKey;
        if (!anyDirty && !roomsChanged) continue;

        const nearbyPlayers: NetPlayerState[] = [];
        const radarDots: Array<{ id: string; name: string; x: number; z: number; onBike: boolean }> = [];

        for (const other of members) {
          if (other.id === viewer.id) continue;
          const dx = other.state.x - viewer.state.x;
          const dz = other.state.z - viewer.state.z;
          const dSq = dx * dx + dz * dz;
          if (dSq <= aoiSq) {
            nearbyPlayers.push(other.state);
          }
          if (dSq <= radarSq) {
            radarDots.push({
              id: other.id,
              name: other.name,
              x: Math.round(other.state.x * 10) / 10,
              z: Math.round(other.state.z * 10) / 10,
              onBike: other.state.onBike,
            });
          }
        }

        viewer.lastSentRoomsKey = roomsKey;
        sendJson(viewer.ws, {
          type: 'snapshot',
          t: now,
          players: nearbyPlayers,
          radarDots,
          roomCount: members.length,
          rooms: summaries,
        });
      }

      for (const m of members) {
        m.dirty = false;
      }
    }
  }, Math.round(1000 / SERVER_SNAPSHOT_HZ));

  // WebSocket heartbeat to cleanly prune dead mobile connections
  const heartbeatTimer = setInterval(() => {
    for (const p of allPlayers) {
      if (!p.alive) {
        try {
          p.ws.terminate();
        } catch {
          // Ignore
        }
        continue;
      }
      p.alive = false;
      try {
        p.ws.ping();
      } catch {
        // Ignore
      }
    }
  }, HEARTBEAT_INTERVAL_MS);

  const onShutdown = () => {
    clearInterval(snapshotTimer);
    clearInterval(heartbeatTimer);
    wss.close();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', onShutdown);
  process.on('SIGTERM', onShutdown);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[MahalleKralı] Server running on http://0.0.0.0:${PORT} (WS: /ws, mode: ${IS_PROD ? 'production' : 'development'})`
    );
  });
}

startServer().catch((err) => {
  console.error('[MahalleKralı] Failed to start server:', err);
  process.exit(1);
});
