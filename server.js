// server.ts
import crypto from "crypto";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocket, WebSocketServer } from "ws";

// src/game/netProtocol.ts
var MP_PROTOCOL_VERSION = 1;
var MAX_PLAYERS_PER_ROOM = 20;
var MAX_ROOMS = 32;
var AOI_RADIUS_M = 140;
var RADAR_RADIUS_M = 120;
var CHAT_MAX_LEN = 140;
var NAME_MAX_LEN = 18;
var ROOM_CODE_MAX_LEN = 24;
var DEFAULT_ROOM_PREFIX = "mahalle-";
var DEFAULT_ROOM_ID = "mahalle-1";
var MAX_WS_PAYLOAD_BYTES = 4096;
var STATE_MAX_RECEIVE_HZ = 18;
var SERVER_SNAPSHOT_HZ = 10;
var MAX_FOOT_SPEED_MPS = 16;
var MAX_BIKE_SPEED_MPS = 78;
var WORLD_BOUND_X = 336;
var WORLD_BOUND_Z_MIN = -336;
var WORLD_BOUND_Z_MAX = 186;
var WORLD_BOUND_Y_MIN = -2;
var WORLD_BOUND_Y_MAX = 25;
var ALLOWED_BIKE_IDS = /* @__PURE__ */ new Set([
  "mondial_50_znu",
  "kuba_blueberry_50",
  "yamaha_ybr_125",
  "honda_pcx_125",
  "yamaha_nmax_155",
  "yamaha_r25",
  "ktm_duke_390",
  "bmw_s1000rr",
  "stealth_450_mx",
  "turuncu_450_sxf",
  "mavi_wr450f",
  "yesil_kx450",
  "kirmizi_crf250f"
]);
var ALLOWED_ANIM_STATES = /* @__PURE__ */ new Set([
  "idle",
  "walk",
  "run",
  "jump",
  "ride",
  "sit",
  "sleep",
  "punch",
  "kick",
  "fall",
  "stagger",
  "getup",
  "guard",
  "toss",
  "turn",
  "standup",
  "wave",
  "phone",
  "talk",
  "door",
  "carry"
]);
var ALLOWED_JACKETS = /* @__PURE__ */ new Set([
  "kara_cemil",
  "hoodie",
  "leather",
  "vest",
  "tshirt",
  "bomber",
  "track",
  "denim",
  "trench",
  "suit"
]);
var ALLOWED_PANTS = /* @__PURE__ */ new Set(["classic", "slim", "cargo", "jogger", "pleated", "leather_pants"]);
var ALLOWED_SHOES = /* @__PURE__ */ new Set(["sneaker", "boot", "classic", "loafer", "high_top"]);
var ALLOWED_HELMETS = /* @__PURE__ */ new Set(["none", "open", "full"]);
var ALLOWED_HAIR_STYLES = /* @__PURE__ */ new Set(["fade", "buzz", "wavy", "cap", "ponytail"]);
var ALLOWED_TURN_SIGNALS = /* @__PURE__ */ new Set(["off", "left", "right"]);
var HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
var ROOM_ID_RE = /^[a-z0-9][a-z0-9_-]{1,23}$/;
function sanitizeHexColor(raw, fallback) {
  return typeof raw === "string" && HEX_COLOR_RE.test(raw) ? raw.toLowerCase() : fallback;
}
function sanitizeDisplayName(raw) {
  if (typeof raw !== "string") return "Mahalleli";
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX_LEN);
  return cleaned.length >= 2 ? cleaned : "Mahalleli";
}
function sanitizeRoomId(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw.toLowerCase().replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9_-]/g, "").slice(0, ROOM_CODE_MAX_LEN);
  return ROOM_ID_RE.test(cleaned) ? cleaned : null;
}
function sanitizeChatText(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, CHAT_MAX_LEN);
  return cleaned.length > 0 ? cleaned : null;
}
function sanitizeAppearance(raw) {
  const obj = raw && typeof raw === "object" ? raw : {};
  const jacketStyle = typeof obj.jacketStyle === "string" && ALLOWED_JACKETS.has(obj.jacketStyle) ? obj.jacketStyle : "hoodie";
  const pantsStyle = typeof obj.pantsStyle === "string" && ALLOWED_PANTS.has(obj.pantsStyle) ? obj.pantsStyle : "classic";
  const shoeStyle = typeof obj.shoeStyle === "string" && ALLOWED_SHOES.has(obj.shoeStyle) ? obj.shoeStyle : "sneaker";
  const helmetType = typeof obj.helmetType === "string" && ALLOWED_HELMETS.has(obj.helmetType) ? obj.helmetType : "open";
  const hairStyle = typeof obj.hairStyle === "string" && ALLOWED_HAIR_STYLES.has(obj.hairStyle) ? obj.hairStyle : "fade";
  return {
    jacketStyle,
    jacketColor: sanitizeHexColor(obj.jacketColor, "#1e3a8a"),
    pantsStyle,
    pantsColor: sanitizeHexColor(obj.pantsColor, "#1d4ed8"),
    shoeStyle,
    shoeColor: sanitizeHexColor(obj.shoeColor, "#f8fafc"),
    helmetType,
    helmetColor: sanitizeHexColor(obj.helmetColor, "#18181b"),
    sunglasses: Boolean(obj.sunglasses),
    hairStyle,
    hairColor: sanitizeHexColor(obj.hairColor, "#181412")
  };
}
function clampFinite(val, min, max, fallback) {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}
function sanitizeStateDelta(raw) {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw;
  const bikeId = typeof obj.bikeId === "string" && ALLOWED_BIKE_IDS.has(obj.bikeId) ? obj.bikeId : "mondial_50_znu";
  const turnSignal = typeof obj.turnSignal === "string" && ALLOWED_TURN_SIGNALS.has(obj.turnSignal) ? obj.turnSignal : "off";
  const animState = typeof obj.animState === "string" && ALLOWED_ANIM_STATES.has(obj.animState) ? obj.animState : "idle";
  return {
    x: clampFinite(obj.x, -WORLD_BOUND_X, WORLD_BOUND_X, 0),
    y: clampFinite(obj.y, WORLD_BOUND_Y_MIN, WORLD_BOUND_Y_MAX, 0),
    z: clampFinite(obj.z, WORLD_BOUND_Z_MIN, WORLD_BOUND_Z_MAX, -14),
    rotY: clampFinite(obj.rotY, -Math.PI * 100, Math.PI * 100, 0),
    speed: clampFinite(obj.speed, -25, MAX_BIKE_SPEED_MPS, 0),
    onBike: Boolean(obj.onBike),
    inTaxi: Boolean(obj.inTaxi),
    bikeId,
    bikeColor: sanitizeHexColor(obj.bikeColor, "#dc2626"),
    leanAngle: clampFinite(obj.leanAngle, -1, 1, 0),
    wheelieAngle: clampFinite(obj.wheelieAngle, 0, 1, 0),
    headlightOn: Boolean(obj.headlightOn),
    turnSignal,
    isBurnout: Boolean(obj.isBurnout),
    isDrifting: Boolean(obj.isDrifting),
    animState,
    isSmoking: Boolean(obj.isSmoking),
    seq: Math.max(0, Math.floor(clampFinite(obj.seq, 0, 1e9, 0)))
  };
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
var FIREBASE_PROJECT_ID = "";
try {
  const cfgPath = path.resolve(__dirname, "firebase-applet-config.json");
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    FIREBASE_PROJECT_ID = typeof parsed.projectId === "string" ? parsed.projectId.trim() : "";
  }
} catch {
  FIREBASE_PROJECT_ID = "";
}
var SESSION_SECRET = process.env.MULTIPLAYER_SESSION_SECRET || crypto.randomBytes(32).toString("hex");
var ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim().toLowerCase()).filter(Boolean)
);
var MAX_CONNECTIONS_PER_IP = 12;
var AUTH_TIMEOUT_MS = 8e3;
var HEARTBEAT_INTERVAL_MS = 25e3;
var CHAT_MIN_INTERVAL_MS = 1100;
var CHAT_BURST_LIMIT = 6;
var CHAT_BURST_WINDOW_MS = 15e3;
var MAX_CONTROL_MSGS_PER_SEC = 25;
var MAX_MODERATION_REPORTS = 200;
var PROFANITY_RE = /\b(amk|aq|oç|oc|siktir|piç|yarrak|göt|orospu)\b/gi;
function maskChatText(text) {
  return text.replace(PROFANITY_RE, (m) => "*".repeat(m.length));
}
var cachedCerts = {};
var certsExpireAt = 0;
async function fetchGooglePublicCerts() {
  const now = Date.now();
  if (now < certsExpireAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
  );
  if (!resp.ok) {
    throw new Error(`Public cert fetch failed: ${resp.status}`);
  }
  const cc = resp.headers.get("cache-control") || "";
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(21600, Number(maxAgeMatch[1]))) : 3600;
  cachedCerts = await resp.json();
  certsExpireAt = now + maxAgeSec * 1e3;
  return cachedCerts;
}
function base64UrlToBuffer(input) {
  const pad = "=".repeat((4 - input.length % 4) % 4);
  const b64 = (input + pad).replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(b64, "base64");
}
async function verifyFirebaseIdToken(token) {
  if (!FIREBASE_PROJECT_ID || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(base64UrlToBuffer(parts[0]).toString("utf8"));
    if (header.alg !== "RS256" || typeof header.kid !== "string") return null;
    const certs = await fetchGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;
    const signedData = Buffer.from(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlToBuffer(parts[2]);
    const ok = crypto.verify("RSA-SHA256", signedData, certPem, signature);
    if (!ok) return null;
    const payload = JSON.parse(base64UrlToBuffer(parts[1]).toString("utf8"));
    const nowSec = Math.floor(Date.now() / 1e3);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 120) return null;
    if (typeof payload.sub !== "string" || payload.sub.length < 1 || payload.sub.length > 128) return null;
    return { uid: payload.sub, name: typeof payload.name === "string" ? payload.name : void 0 };
  } catch {
    return null;
  }
}
function createGuestToken(guestId) {
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(guestId).digest("base64url");
  return `${guestId}.${sig}`;
}
function verifyGuestToken(token) {
  if (typeof token !== "string") return null;
  const idx = token.indexOf(".");
  if (idx <= 0 || idx >= token.length - 1) return null;
  const guestId = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  if (!/^g_[a-f0-9]{16}$/.test(guestId)) return null;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(guestId).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  return crypto.timingSafeEqual(sigBuf, expBuf) ? guestId : null;
}
var rooms = /* @__PURE__ */ new Map();
var sessionsByAccountUid = /* @__PURE__ */ new Map();
var connectionsByIp = /* @__PURE__ */ new Map();
var moderationReports = [];
function getRoomSummaries() {
  const list = [];
  for (const room of rooms.values()) {
    if (room.players.size > 0) {
      list.push({
        roomId: room.id,
        playerCount: room.players.size,
        maxPlayers: MAX_PLAYERS_PER_ROOM
      });
    }
  }
  if (!list.some((r) => r.roomId === DEFAULT_ROOM_ID)) {
    list.unshift({
      roomId: DEFAULT_ROOM_ID,
      playerCount: 0,
      maxPlayers: MAX_PLAYERS_PER_ROOM
    });
  }
  return list.sort((a, b) => a.roomId.localeCompare(b.roomId));
}
function sendJson(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
    }
  }
}
function broadcastToRoom(room, payload, excludeId) {
  const raw = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      try {
        p.ws.send(raw);
      } catch {
      }
    }
  }
}
function broadcastSystemChat(room, text) {
  const message = {
    id: `sys_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
    senderId: "system",
    senderName: "Sistem",
    isVerified: true,
    text,
    sentAt: Date.now(),
    system: true
  };
  broadcastToRoom(room, { type: "chat_msg", message });
}
function pickAvailableRoom(requested) {
  if (requested) {
    const existing = rooms.get(requested);
    if (existing && existing.players.size >= MAX_PLAYERS_PER_ROOM) {
      return {
        roomId: "",
        error: `"${requested}" odas\u0131 dolu (${MAX_PLAYERS_PER_ROOM}/${MAX_PLAYERS_PER_ROOM}). Ba\u015Fka bir oda se\xE7.`
      };
    }
    if (!existing && rooms.size >= MAX_ROOMS) {
      return {
        roomId: "",
        error: "Maksimum oda say\u0131s\u0131na ula\u015F\u0131ld\u0131. Mevcut odalardan birine kat\u0131l."
      };
    }
    return { roomId: requested };
  }
  for (let i = 1; i <= MAX_ROOMS; i++) {
    const candidate = `${DEFAULT_ROOM_PREFIX}${i}`;
    const existing = rooms.get(candidate);
    if (!existing || existing.players.size < MAX_PLAYERS_PER_ROOM) {
      return { roomId: candidate };
    }
  }
  return { roomId: "", error: "T\xFCm odalar \u015Fu anda dolu. L\xFCtfen daha sonra tekrar dene." };
}
function getOrCreateRoom(roomId) {
  let room = rooms.get(roomId);
  if (!room) {
    room = { id: roomId, players: /* @__PURE__ */ new Map(), createdAt: Date.now() };
    rooms.set(roomId, room);
  }
  return room;
}
function removePlayerFromCurrentRoom(player, notifyOthers) {
  const room = rooms.get(player.roomId);
  if (!room) return;
  if (!room.players.has(player.id)) return;
  room.players.delete(player.id);
  if (notifyOthers) {
    broadcastToRoom(room, {
      type: "player_left",
      playerId: player.id,
      name: player.name
    });
    broadcastSystemChat(room, `${player.name} mahalleden ayr\u0131ld\u0131.`);
  }
  if (room.players.size === 0) {
    rooms.delete(room.id);
  }
}
function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length > 0) {
    return fwd.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}
function isOriginAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  let originHost = "";
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const fwdHost = typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"].toLowerCase() : "";
  const reqHost = typeof req.headers.host === "string" ? req.headers.host.toLowerCase() : "";
  if (originHost === reqHost || fwdHost && originHost === fwdHost) return true;
  if (ALLOWED_ORIGINS.has(origin.toLowerCase())) return true;
  if (!IS_PROD && (originHost.startsWith("localhost:") || originHost.startsWith("127.0.0.1:"))) {
    return true;
  }
  return false;
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));
  app.get("/api/online/status", (req, res) => {
    const reqOrigin = typeof req.headers.origin === "string" ? req.headers.origin : "";
    if (reqOrigin && isOriginAllowed(req)) {
      res.setHeader("Access-Control-Allow-Origin", reqOrigin);
      res.setHeader("Vary", "Origin");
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
      serverTime: Date.now()
    });
  });
  const server = http.createServer(app);
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          maxAge: "1h",
          index: false,
          setHeaders: (res, filePath) => {
            if (filePath.endsWith("version.json") || filePath.endsWith("sw.js") || filePath.endsWith("index.html")) {
              res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
            }
          }
        })
      );
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api/") || req.path.startsWith("/ws")) return next();
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.sendFile(path.join(distDir, "index.html"));
      });
    } else {
      app.get("/", (_req, res) => {
        res.json({
          ok: true,
          service: "mahalle-krali-ws",
          wsPath: "/ws",
          statusPath: "/api/online/status",
          protocol: MP_PROTOCOL_VERSION
        });
      });
    }
  }
  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: MAX_WS_PAYLOAD_BYTES,
    verifyClient: ({ req }, done) => {
      if (!isOriginAllowed(req)) {
        done(false, 403, "Forbidden origin");
        return;
      }
      const ip = getClientIp(req);
      const count = connectionsByIp.get(ip) ?? 0;
      if (count >= MAX_CONNECTIONS_PER_IP) {
        done(false, 429, "Too many connections");
        return;
      }
      done(true);
    }
  });
  const allPlayers = /* @__PURE__ */ new Set();
  wss.on("connection", (ws, req) => {
    const ip = getClientIp(req);
    connectionsByIp.set(ip, (connectionsByIp.get(ip) ?? 0) + 1);
    const player = {
      id: "",
      accountUid: null,
      isVerified: false,
      name: "Mahalleli",
      ws,
      ip,
      roomId: "",
      alive: true,
      authenticated: false,
      state: {
        id: "",
        name: "Mahalleli",
        isVerified: false,
        x: -4,
        y: 0,
        z: -14,
        rotY: 0,
        speed: 0,
        onBike: true,
        inTaxi: false,
        bikeId: "mondial_50_znu",
        bikeColor: "#dc2626",
        leanAngle: 0,
        wheelieAngle: 0,
        headlightOn: true,
        turnSignal: "off",
        isBurnout: false,
        isDrifting: false,
        animState: "ride",
        isSmoking: false,
        appearance: sanitizeAppearance({}),
        seq: 0
      },
      dirty: false,
      lastStateAt: 0,
      stateWindowStart: Date.now(),
      stateWindowCount: 0,
      controlWindowStart: Date.now(),
      controlWindowCount: 0,
      lastChatAt: 0,
      lastChatText: "",
      chatTimestamps: [],
      blockedIds: /* @__PURE__ */ new Set(),
      antiCheatStrikes: 0,
      lastSentRoomsKey: "",
      authTimer: null
    };
    player.authTimer = setTimeout(() => {
      if (!player.authenticated) {
        sendJson(ws, {
          type: "error",
          code: "AUTH_TIMEOUT",
          message: "Oturum do\u011Frulama s\xFCresi doldu.",
          fatal: true
        });
        ws.close(4001, "Auth timeout");
      }
    }, AUTH_TIMEOUT_MS);
    ws.on("pong", () => {
      player.alive = true;
    });
    ws.on("message", async (rawData, isBinary) => {
      if (isBinary) {
        sendJson(ws, {
          type: "error",
          code: "INVALID_FORMAT",
          message: "Desteklenmeyen veri format\u0131 reddedildi."
        });
        return;
      }
      const now = Date.now();
      let msg;
      try {
        const parsed = JSON.parse(rawData.toString("utf8"));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("Not an object");
        }
        msg = parsed;
      } catch {
        sendJson(ws, {
          type: "error",
          code: "INVALID_JSON",
          message: "Ge\xE7ersiz JSON paketi reddedildi."
        });
        return;
      }
      const msgType = typeof msg.type === "string" ? msg.type : "";
      if (msgType !== "state") {
        if (now - player.controlWindowStart > 1e3) {
          player.controlWindowStart = now;
          player.controlWindowCount = 0;
        }
        player.controlWindowCount += 1;
        if (player.controlWindowCount > MAX_CONTROL_MSGS_PER_SEC) {
          sendJson(ws, {
            type: "error",
            code: "RATE_LIMIT",
            message: "\xC7ok s\u0131k istek g\xF6nderdin, l\xFCtfen biraz yava\u015Fla."
          });
          return;
        }
      }
      if (!player.authenticated) {
        if (msgType !== "hello") {
          sendJson(ws, {
            type: "error",
            code: "UNAUTHENTICATED",
            message: "\xD6nce oturum ba\u015Flatmal\u0131s\u0131n.",
            fatal: true
          });
          ws.close(4003, "Must send hello first");
          return;
        }
        if (msg.protocol !== MP_PROTOCOL_VERSION) {
          sendJson(ws, {
            type: "error",
            code: "PROTOCOL_MISMATCH",
            message: "Oyun s\xFCr\xFCm\xFC sunucuyla uyumsuz. Sayfay\u0131 yenileyip tekrar dene.",
            fatal: true
          });
          ws.close(4002, "Protocol mismatch");
          return;
        }
        let issuedGuestToken;
        let resolvedName = sanitizeDisplayName(msg.name);
        if (typeof msg.authToken === "string" && msg.authToken.length > 20) {
          const verified = await verifyFirebaseIdToken(msg.authToken);
          if (verified) {
            player.accountUid = verified.uid;
            player.isVerified = true;
            player.id = `u_${crypto.createHash("sha256").update(verified.uid).digest("hex").slice(0, 14)}`;
            if (!msg.name && verified.name) {
              resolvedName = sanitizeDisplayName(verified.name);
            }
          }
        }
        if (!player.id) {
          const reusedGuestId = verifyGuestToken(msg.guestToken);
          if (reusedGuestId) {
            player.id = reusedGuestId;
            issuedGuestToken = msg.guestToken;
          } else {
            player.id = `g_${crypto.randomBytes(8).toString("hex")}`;
            issuedGuestToken = createGuestToken(player.id);
          }
        }
        if (player.accountUid) {
          const existing = sessionsByAccountUid.get(player.accountUid);
          if (existing && existing.ws !== ws) {
            sendJson(existing.ws, {
              type: "error",
              code: "SESSION_REPLACED",
              message: "Hesab\u0131n ba\u015Fka bir pencere veya cihazdan ba\u011Fland\u0131.",
              fatal: true
            });
            removePlayerFromCurrentRoom(existing, true);
            allPlayers.delete(existing);
            try {
              existing.ws.close(4009, "Session replaced");
            } catch {
            }
          }
          sessionsByAccountUid.set(player.accountUid, player);
        }
        for (const other of allPlayers) {
          if (other !== player && other.id === player.id) {
            removePlayerFromCurrentRoom(other, false);
            allPlayers.delete(other);
            try {
              other.ws.close(4009, "Session resumed");
            } catch {
            }
          }
        }
        const requestedRoom = msg.roomId ? sanitizeRoomId(msg.roomId) : null;
        const picked = pickAvailableRoom(requestedRoom);
        if (!picked.roomId) {
          sendJson(ws, {
            type: "error",
            code: "ROOM_FULL",
            message: picked.error || "Oda dolu.",
            fatal: true
          });
          ws.close(4004, "Room full");
          return;
        }
        if (player.authTimer) {
          clearTimeout(player.authTimer);
          player.authTimer = null;
        }
        const initDelta = sanitizeStateDelta(msg.state);
        const initAppearance = sanitizeAppearance(msg.appearance);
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
          bikeId: initDelta?.bikeId ?? "mondial_50_znu",
          bikeColor: sanitizeHexColor(msg.bikeColor ?? initDelta?.bikeColor, "#dc2626"),
          leanAngle: initDelta?.leanAngle ?? 0,
          wheelieAngle: initDelta?.wheelieAngle ?? 0,
          headlightOn: initDelta?.headlightOn ?? true,
          turnSignal: initDelta?.turnSignal ?? "off",
          isBurnout: initDelta?.isBurnout ?? false,
          isDrifting: initDelta?.isDrifting ?? false,
          animState: initDelta?.animState ?? "idle",
          isSmoking: initDelta?.isSmoking ?? false,
          appearance: initAppearance,
          seq: initDelta?.seq ?? 0
        };
        const room = getOrCreateRoom(player.roomId);
        const existingPlayers = Array.from(room.players.values()).map((p) => p.state);
        room.players.set(player.id, player);
        allPlayers.add(player);
        const summaries = getRoomSummaries();
        player.lastSentRoomsKey = JSON.stringify(summaries);
        sendJson(ws, {
          type: "welcome",
          playerId: player.id,
          name: player.name,
          isVerified: player.isVerified,
          guestToken: issuedGuestToken,
          roomId: player.roomId,
          maxPlayers: MAX_PLAYERS_PER_ROOM,
          players: existingPlayers,
          rooms: summaries,
          serverTime: now
        });
        broadcastToRoom(
          room,
          {
            type: "player_joined",
            player: player.state
          },
          player.id
        );
        broadcastSystemChat(room, `${player.name} mahalleye kat\u0131ld\u0131.`);
        return;
      }
      switch (msgType) {
        case "ping": {
          const t = typeof msg.t === "number" && Number.isFinite(msg.t) ? msg.t : now;
          sendJson(ws, { type: "pong", t, st: now });
          return;
        }
        case "join_room": {
          const targetId = sanitizeRoomId(msg.roomId);
          if (!targetId) {
            sendJson(ws, {
              type: "error",
              code: "INVALID_ROOM",
              message: "Oda kodu 2-24 karakter (harf, rakam, - veya _) olmal\u0131."
            });
            return;
          }
          if (targetId === player.roomId) return;
          const picked = pickAvailableRoom(targetId);
          if (!picked.roomId) {
            sendJson(ws, {
              type: "error",
              code: "ROOM_FULL",
              message: picked.error || "Se\xE7ilen oda dolu."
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
            type: "room_joined",
            roomId: player.roomId,
            maxPlayers: MAX_PLAYERS_PER_ROOM,
            players: existingPlayers,
            rooms: summaries
          });
          broadcastToRoom(nextRoom, { type: "player_joined", player: player.state }, player.id);
          broadcastSystemChat(nextRoom, `${player.name} odaya kat\u0131ld\u0131.`);
          return;
        }
        case "state": {
          if (now - player.stateWindowStart >= 1e3) {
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
              type: "error",
              code: "INVALID_STATE",
              message: "Ge\xE7ersiz konum paketi reddedildi."
            });
            return;
          }
          const dtSec = Math.max(0.05, Math.min(2.5, (now - player.lastStateAt) / 1e3));
          const dx = delta.x - player.state.x;
          const dz = delta.z - player.state.z;
          const dist = Math.hypot(dx, dz);
          const maxSpeed = delta.onBike ? MAX_BIKE_SPEED_MPS : MAX_FOOT_SPEED_MPS;
          const allowedDist = maxSpeed * dtSec * 1.45 + 3.5;
          if (dist > allowedDist) {
            if (dist > 45 || player.antiCheatStrikes >= 2) {
              player.antiCheatStrikes += 1;
              sendJson(ws, {
                type: "position_correction",
                x: player.state.x,
                y: player.state.y,
                z: player.state.z,
                reason: "H\u0131z s\u0131n\u0131r\u0131 a\u015F\u0131ld\u0131, konum sunucu taraf\u0131ndan do\u011Fruland\u0131."
              });
              player.lastStateAt = now;
              return;
            }
            player.antiCheatStrikes += 1;
          } else if (player.antiCheatStrikes > 0) {
            player.antiCheatStrikes = Math.max(0, player.antiCheatStrikes - 0.25);
          }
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
        case "chat": {
          const text = sanitizeChatText(msg.text);
          if (!text) return;
          if (now - player.lastChatAt < CHAT_MIN_INTERVAL_MS) {
            sendJson(ws, {
              type: "error",
              code: "CHAT_COOLDOWN",
              message: "Mesaj g\xF6ndermek i\xE7in k\u0131sa bir s\xFCre bekle."
            });
            return;
          }
          player.chatTimestamps = player.chatTimestamps.filter((ts) => now - ts < CHAT_BURST_WINDOW_MS);
          if (player.chatTimestamps.length >= CHAT_BURST_LIMIT) {
            sendJson(ws, {
              type: "error",
              code: "CHAT_SPAM",
              message: "\xC7ok fazla mesaj g\xF6nderdin. L\xFCtfen biraz bekle."
            });
            return;
          }
          const masked = maskChatText(text);
          if (masked.toLowerCase() === player.lastChatText.toLowerCase() && now - player.lastChatAt < 8e3) {
            sendJson(ws, {
              type: "error",
              code: "CHAT_DUPLICATE",
              message: "Ayn\u0131 mesaj\u0131 tekrar g\xF6nderemezsin."
            });
            return;
          }
          player.lastChatAt = now;
          player.lastChatText = masked;
          player.chatTimestamps.push(now);
          const room = rooms.get(player.roomId);
          if (!room) return;
          const message = {
            id: `m_${now}_${crypto.randomBytes(3).toString("hex")}`,
            senderId: player.id,
            senderName: player.name,
            isVerified: player.isVerified,
            text: masked,
            sentAt: now
          };
          const rawMsg = JSON.stringify({ type: "chat_msg", message });
          for (const member of room.players.values()) {
            if (member.blockedIds.has(player.id)) continue;
            if (member.ws.readyState === WebSocket.OPEN) {
              try {
                member.ws.send(rawMsg);
              } catch {
              }
            }
          }
          return;
        }
        case "block_player": {
          const targetId = typeof msg.targetId === "string" ? msg.targetId.slice(0, 64) : "";
          if (!targetId || targetId === player.id) return;
          if (msg.blocked) {
            if (player.blockedIds.size < 64) player.blockedIds.add(targetId);
          } else {
            player.blockedIds.delete(targetId);
          }
          sendJson(ws, { type: "blocked_list", ids: Array.from(player.blockedIds) });
          return;
        }
        case "report_player": {
          const targetId = typeof msg.targetId === "string" ? msg.targetId.slice(0, 64) : "";
          const reason = sanitizeChatText(msg.reason) || "Uygunsuz davran\u0131\u015F";
          const room = rooms.get(player.roomId);
          const target = room?.players.get(targetId);
          if (!targetId || targetId === player.id) return;
          if (moderationReports.length >= MAX_MODERATION_REPORTS) {
            moderationReports.shift();
          }
          moderationReports.push({
            id: `rpt_${now}_${crypto.randomBytes(2).toString("hex")}`,
            reporterId: player.id,
            targetId,
            targetName: target?.name ?? "Bilinmiyor",
            roomId: player.roomId,
            reason: reason.slice(0, 120),
            at: now
          });
          sendJson(ws, {
            type: "report_ack",
            ok: true,
            message: "\u015Eik\xE2yetin kaydedildi. Te\u015Fekk\xFCrler."
          });
          return;
        }
        default: {
          sendJson(ws, {
            type: "error",
            code: "UNAUTHORIZED_ACTION",
            message: "Bu i\u015Flem sunucu taraf\u0131ndan desteklenmiyor veya yetkisiz."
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
    ws.on("close", cleanup);
    ws.on("error", cleanup);
  });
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
        const nearbyPlayers = [];
        const radarDots = [];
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
              onBike: other.state.onBike
            });
          }
        }
        viewer.lastSentRoomsKey = roomsKey;
        sendJson(viewer.ws, {
          type: "snapshot",
          t: now,
          players: nearbyPlayers,
          radarDots,
          roomCount: members.length,
          rooms: summaries
        });
      }
      for (const m of members) {
        m.dirty = false;
      }
    }
  }, Math.round(1e3 / SERVER_SNAPSHOT_HZ));
  const heartbeatTimer = setInterval(() => {
    for (const p of allPlayers) {
      if (!p.alive) {
        try {
          p.ws.terminate();
        } catch {
        }
        continue;
      }
      p.alive = false;
      try {
        p.ws.ping();
      } catch {
      }
    }
  }, HEARTBEAT_INTERVAL_MS);
  const onShutdown = () => {
    clearInterval(snapshotTimer);
    clearInterval(heartbeatTimer);
    wss.close();
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", onShutdown);
  process.on("SIGTERM", onShutdown);
  server.listen(PORT, "0.0.0.0", () => {
    console.log(
      `[MahalleKral\u0131] Server running on http://0.0.0.0:${PORT} (WS: /ws, mode: ${IS_PROD ? "production" : "development"})`
    );
  });
}
startServer().catch((err) => {
  console.error("[MahalleKral\u0131] Failed to start server:", err);
  process.exit(1);
});
