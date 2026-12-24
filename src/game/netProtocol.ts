// Shared strict multiplayer protocol & validators used by both server.ts and client.
// Zero external dependencies so it runs cleanly in both Node.js and browser bundles.

export const MP_PROTOCOL_VERSION = 1;
export const MAX_PLAYERS_PER_ROOM = 20;
export const MAX_ROOMS = 32;
export const AOI_RADIUS_M = 140;
export const RADAR_RADIUS_M = 120;
export const CHAT_MAX_LEN = 140;
export const NAME_MAX_LEN = 18;
export const ROOM_CODE_MAX_LEN = 24;
export const DEFAULT_ROOM_PREFIX = 'mahalle-';
export const DEFAULT_ROOM_ID = 'mahalle-1';
export const MAX_WS_PAYLOAD_BYTES = 4096;
export const STATE_SEND_HZ = 10; // 10 Hz (100 ms) efficient mobile-friendly sync rate
export const STATE_MAX_RECEIVE_HZ = 28; // Server burst cap per player (cellular packet jitter headroom)
export const SERVER_SNAPSHOT_HZ = 10;
export const MAX_FOOT_SPEED_MPS = 16; // Walk/sprint + latency headroom
export const MAX_BIKE_SPEED_MPS = 78; // ~280 km/h (BMW S1000RR tuned + headroom)

export const WORLD_BOUND_X = 336;
export const WORLD_BOUND_Z_MIN = -336;
export const WORLD_BOUND_Z_MAX = 186;
export const WORLD_BOUND_Y_MIN = -2;
export const WORLD_BOUND_Y_MAX = 25;

export const ALLOWED_BIKE_IDS = new Set([
  'mondial_50_znu',
  'kuba_blueberry_50',
  'yamaha_ybr_125',
  'honda_pcx_125',
  'yamaha_nmax_155',
  'yamaha_r25',
  'ktm_duke_390',
  'bmw_s1000rr',
  'stealth_450_mx',
  'turuncu_450_sxf',
  'mavi_wr450f',
  'yesil_kx450',
  'kirmizi_crf250f',
]);

export const ALLOWED_ANIM_STATES = new Set([
  'idle',
  'walk',
  'run',
  'jump',
  'ride',
  'sit',
  'sleep',
  'punch',
  'kick',
  'fall',
  'stagger',
  'getup',
  'guard',
  'toss',
  'turn',
  'standup',
  'wave',
  'phone',
  'talk',
  'door',
  'carry',
]);

export const ALLOWED_JACKETS = new Set([
  'reis',
  'kara_cemil',
  'hoodie',
  'leather',
  'vest',
  'tshirt',
  'bomber',
  'track',
  'denim',
  'trench',
  'suit',
]);
export const ALLOWED_PANTS = new Set(['classic', 'slim', 'cargo', 'jogger', 'pleated', 'leather_pants']);
export const ALLOWED_SHOES = new Set(['sneaker', 'boot', 'classic', 'loafer', 'high_top']);
export const ALLOWED_HELMETS = new Set(['none', 'open', 'full']);
export const ALLOWED_HAIR_STYLES = new Set(['fade', 'buzz', 'wavy', 'cap', 'ponytail']);
export const ALLOWED_TURN_SIGNALS = new Set(['off', 'left', 'right']);

export type NetAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'ride'
  | 'sit'
  | 'sleep'
  | 'punch'
  | 'kick'
  | 'fall'
  | 'stagger'
  | 'getup'
  | 'guard'
  | 'toss'
  | 'turn'
  | 'standup'
  | 'wave'
  | 'phone'
  | 'talk'
  | 'door'
  | 'carry';

export interface NetAppearance {
  jacketStyle: 'reis' | 'kara_cemil' | 'hoodie' | 'leather' | 'vest' | 'tshirt' | 'bomber' | 'track' | 'denim' | 'trench' | 'suit';
  jacketColor: string;
  pantsStyle: 'classic' | 'slim' | 'cargo' | 'jogger' | 'pleated' | 'leather_pants';
  pantsColor: string;
  shoeStyle: 'sneaker' | 'boot' | 'classic' | 'loafer' | 'high_top';
  shoeColor: string;
  helmetType: 'none' | 'open' | 'full';
  helmetColor: string;
  sunglasses: boolean;
  hairStyle: 'fade' | 'buzz' | 'wavy' | 'cap' | 'ponytail';
  hairColor: string;
}

export interface NetPlayerState {
  id: string;
  name: string;
  isVerified: boolean;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  onBike: boolean;
  inTaxi: boolean;
  bikeId: string;
  bikeColor: string;
  leanAngle: number;
  wheelieAngle: number;
  headlightOn: boolean;
  turnSignal: 'off' | 'left' | 'right';
  isBurnout: boolean;
  isDrifting: boolean;
  animState: NetAnimState;
  isSmoking: boolean;
  appearance: NetAppearance;
  seq: number;
}

export interface NetPlayerStateDelta {
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  onBike: boolean;
  inTaxi: boolean;
  bikeId: string;
  bikeColor: string;
  leanAngle: number;
  wheelieAngle: number;
  headlightOn: boolean;
  turnSignal: 'off' | 'left' | 'right';
  isBurnout: boolean;
  isDrifting: boolean;
  animState: NetAnimState;
  isSmoking: boolean;
  seq: number;
}

export interface NetChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  isVerified: boolean;
  text: string;
  sentAt: number;
  system?: boolean;
}

export interface NetRoomSummary {
  roomId: string;
  playerCount: number;
  maxPlayers: number;
}

export type ClientToServerMsg =
  | {
      type: 'hello';
      protocol: number;
      name: string;
      roomId?: string;
      authToken?: string;
      guestToken?: string;
      appearance: NetAppearance;
      bikeId: string;
      bikeColor: string;
      state: NetPlayerStateDelta;
    }
  | {
      type: 'join_room';
      roomId: string;
    }
  | {
      type: 'state';
      state: NetPlayerStateDelta;
      appearance?: NetAppearance;
    }
  | {
      type: 'chat';
      text: string;
    }
  | {
      type: 'block_player';
      targetId: string;
      blocked: boolean;
    }
  | {
      type: 'report_player';
      targetId: string;
      reason: string;
    }
  | {
      type: 'ping';
      t: number;
    };

export type ServerToClientMsg =
  | {
      type: 'welcome';
      playerId: string;
      name: string;
      isVerified: boolean;
      guestToken?: string;
      roomId: string;
      maxPlayers: number;
      players: NetPlayerState[];
      rooms: NetRoomSummary[];
      serverTime: number;
    }
  | {
      type: 'room_joined';
      roomId: string;
      maxPlayers: number;
      players: NetPlayerState[];
      rooms: NetRoomSummary[];
    }
  | {
      type: 'player_joined';
      player: NetPlayerState;
    }
  | {
      type: 'player_left';
      playerId: string;
      name: string;
    }
  | {
      type: 'snapshot';
      t: number;
      players: Array<Partial<NetPlayerState> & { id: string }>;
      radarDots: Array<{ id: string; name: string; x: number; z: number; onBike: boolean }>;
      roomCount: number;
      rooms: NetRoomSummary[];
    }
  | {
      type: 'position_correction';
      x: number;
      y: number;
      z: number;
      reason: string;
    }
  | {
      type: 'chat_msg';
      message: NetChatMessage;
    }
  | {
      type: 'blocked_list';
      ids: string[];
    }
  | {
      type: 'report_ack';
      ok: boolean;
      message: string;
    }
  | {
      type: 'pong';
      t: number;
      st: number;
    }
  | {
      type: 'error';
      code: string;
      message: string;
      fatal?: boolean;
    };

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ROOM_ID_RE = /^[a-z0-9][a-z0-9_-]{1,23}$/;

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && HEX_COLOR_RE.test(raw) ? raw.toLowerCase() : fallback;
}

export function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Mahalleli';
  // Strip control characters and angle brackets (safe plain text only)
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX_LEN);
  return cleaned.length >= 2 ? cleaned : 'Mahalleli';
}

export function sanitizeRoomId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, ROOM_CODE_MAX_LEN);
  return ROOM_ID_RE.test(cleaned) ? cleaned : null;
}

export function sanitizeChatText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CHAT_MAX_LEN);
  return cleaned.length > 0 ? cleaned : null;
}

export function sanitizeAppearance(raw: unknown): NetAppearance {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const jacketStyle =
    typeof obj.jacketStyle === 'string' && ALLOWED_JACKETS.has(obj.jacketStyle)
      ? (obj.jacketStyle as NetAppearance['jacketStyle'])
      : 'hoodie';
  const pantsStyle =
    typeof obj.pantsStyle === 'string' && ALLOWED_PANTS.has(obj.pantsStyle)
      ? (obj.pantsStyle as NetAppearance['pantsStyle'])
      : 'classic';
  const shoeStyle =
    typeof obj.shoeStyle === 'string' && ALLOWED_SHOES.has(obj.shoeStyle)
      ? (obj.shoeStyle as NetAppearance['shoeStyle'])
      : 'sneaker';
  const helmetType =
    typeof obj.helmetType === 'string' && ALLOWED_HELMETS.has(obj.helmetType)
      ? (obj.helmetType as NetAppearance['helmetType'])
      : 'open';
  const hairStyle =
    typeof obj.hairStyle === 'string' && ALLOWED_HAIR_STYLES.has(obj.hairStyle)
      ? (obj.hairStyle as NetAppearance['hairStyle'])
      : 'fade';

  return {
    jacketStyle,
    jacketColor: sanitizeHexColor(obj.jacketColor, '#1e3a8a'),
    pantsStyle,
    pantsColor: sanitizeHexColor(obj.pantsColor, '#1d4ed8'),
    shoeStyle,
    shoeColor: sanitizeHexColor(obj.shoeColor, '#f8fafc'),
    helmetType,
    helmetColor: sanitizeHexColor(obj.helmetColor, '#18181b'),
    sunglasses: Boolean(obj.sunglasses),
    hairStyle,
    hairColor: sanitizeHexColor(obj.hairColor, '#181412'),
  };
}

function clampFinite(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function sanitizeStateDelta(raw: unknown): NetPlayerStateDelta | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const bikeId =
    typeof obj.bikeId === 'string' && ALLOWED_BIKE_IDS.has(obj.bikeId)
      ? obj.bikeId
      : 'mondial_50_znu';
  const turnSignal =
    typeof obj.turnSignal === 'string' && ALLOWED_TURN_SIGNALS.has(obj.turnSignal)
      ? (obj.turnSignal as 'off' | 'left' | 'right')
      : 'off';
  const animState =
    typeof obj.animState === 'string' && ALLOWED_ANIM_STATES.has(obj.animState)
      ? (obj.animState as NetAnimState)
      : 'idle';

  return {
    x: clampFinite(obj.x, -WORLD_BOUND_X, WORLD_BOUND_X, 0),
    y: clampFinite(obj.y, WORLD_BOUND_Y_MIN, WORLD_BOUND_Y_MAX, 0),
    z: clampFinite(obj.z, WORLD_BOUND_Z_MIN, WORLD_BOUND_Z_MAX, -14),
    rotY: clampFinite(obj.rotY, -Math.PI * 100, Math.PI * 100, 0),
    speed: clampFinite(obj.speed, -25, MAX_BIKE_SPEED_MPS, 0),
    onBike: Boolean(obj.onBike),
    inTaxi: Boolean(obj.inTaxi),
    bikeId,
    bikeColor: sanitizeHexColor(obj.bikeColor, '#dc2626'),
    leanAngle: clampFinite(obj.leanAngle, -1.0, 1.0, 0),
    wheelieAngle: clampFinite(obj.wheelieAngle, 0, 1.0, 0),
    headlightOn: Boolean(obj.headlightOn),
    turnSignal,
    isBurnout: Boolean(obj.isBurnout),
    isDrifting: Boolean(obj.isDrifting),
    animState,
    isSmoking: Boolean(obj.isSmoking),
    seq: Math.max(0, Math.floor(clampFinite(obj.seq, 0, 1_000_000_000, 0))),
  };
}
