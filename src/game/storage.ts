import {
  ACHIEVEMENTS,
  BARBER_HAIRSTYLES,
  BUSINESSES,
  CAREER_PATHS,
  DEFAULT_BIKE_MODS,
  DEFAULT_CLOTHING,
  DEFAULT_HOUSE_DECOR,
  DEFAULT_PHONE_CONTACTS,
  DEFAULT_SETTINGS,
  DISCOVERY_ZONES,
  GANG_COLORS,
  GANG_MAX_MEMBERS,
  getDefneStageFromScore,
  HOUSES,
  JOB_GIGS,
  MARKET_ITEMS,
  MAX_BIRDS_PER_COOP,
  MISSIONS,
  MOTORCYCLES,
  normalizePlateText,
  PET_BIRDS,
  SAVE_STORAGE_KEY,
  SAVE_VERSION,
  TURF_DISTRICTS,
  xpForNextLevel,
} from './config';
import {
  BankLoanState,
  BankTransaction,
  BikeMods,
  CareerPathId,
  DefneMemoryState,
  GarageTheme,
  HairStyleId,
  HouseCoopState,
  HouseDecor,
  PhoneContact,
  PhoneGalleryItem,
  PhoneMessage,
  PhoneNotification,
  PhoneState,
  PlayerGangState,
  SaveData,
  TurfDistrictState,
} from './types';

export function createInitialDefneState(): DefneMemoryState {
  return {
    met: false,
    score: 0,
    stage: 'ilk_tanisma',
    hasPhoneNumber: false,
    talkCount: 0,
    datesCompleted: 0,
    ridesCompleted: 0,
    lastChoiceId: null,
    lastInteractionDay: 0,
    mood: 'sakin',
    activeDateSpotId: null,
    proactiveMsgCount: 0,
  };
}

export function createInitialPhoneState(): PhoneState {
  return {
    contacts: DEFAULT_PHONE_CONTACTS.map((c) => ({ ...c })),
    messages: [
      {
        id: 'msg_welcome_ahmet',
        contactId: 'sofor_ahmet',
        sender: 'them',
        text: 'Selam Cemil! Motorla ek iş istersen taksi durağına uğra, iyi müşteriler var.',
        timeLabel: '09:15',
        read: false,
        timestamp: Date.now() - 1000 * 60 * 12,
      },
    ],
    gallery: [],
    bankTransactions: [
      {
        id: 'txn_init',
        kind: 'deposit',
        amount: 500,
        note: 'Başlangıç Banka Bakiyesi',
        timeLabel: '08:00',
        balanceAfter: 500,
      },
    ],
    notifications: [
      {
        id: 'notif_welcome',
        title: 'Mahalle Cep Hazır',
        body: 'Mesajlar, Rehber, Harita, Galeri ve Banka uygulamalarını kullanabilirsin.',
        kind: 'system',
        timeLabel: '09:00',
        read: false,
      },
    ],
    recentCalls: [],
  };
}

function formatLocalDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getTodayKey(): string {
  return formatLocalDateKey(new Date());
}

export function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatLocalDateKey(d);
}

export function getWeekKey(): string {
  const d = new Date();
  const jan1 = new Date(d.getFullYear(), 0, 1);
  const days = Math.floor((d.getTime() - jan1.getTime()) / 86400000);
  const week = Math.ceil((days + jan1.getDay() + 1) / 7);
  return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function applyXpGain(save: SaveData, gainXp: number): { next: SaveData; leveledUp: boolean } {
  const safeGain = Number.isFinite(gainXp) && gainXp > 0 ? Math.round(gainXp) : 0;
  let xp = save.xp + safeGain;
  let level = save.level;
  let leveledUp = false;
  while (level < 99 && xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level += 1;
    leveledUp = true;
  }
  return {
    next: { ...save, xp, level },
    leveledUp,
  };
}

export function generatePlayerId(): string {
  return `MKP-${Math.floor(100000 + Math.random() * 900000)}`;
}

export function normalizePlayerId(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (/^MKP-[0-9]{6}$/.test(cleaned)) return cleaned;
  if (/^[0-9]{6}$/.test(cleaned)) return `MKP-${cleaned}`;
  return null;
}

export function createInitialSaveData(): SaveData {
  const starterBike = MOTORCYCLES[0];
  const bikeModsById: Record<string, BikeMods> = {};
  const bikeFuelById: Record<string, number> = {};
  const bikeHealthById: Record<string, number> = {};

  for (const bike of MOTORCYCLES) {
    bikeModsById[bike.id] = DEFAULT_BIKE_MODS(bike.defaultColor);
    bikeFuelById[bike.id] = 100;
    bikeHealthById[bike.id] = 100;
  }

  return {
    version: SAVE_VERSION,
    playerId: generatePlayerId(),
    playerName: 'Kara Cemil',
    money: 1500,
    xp: 0,
    level: 1,
    ownedBikeIds: [starterBike.id],
    activeBikeId: starterBike.id,
    bikeModsById,
    bikeFuelById,
    bikeHealthById,
    clothing: { ...DEFAULT_CLOTHING },
    ownedClothingIds: [
      'jacket_reis',
      'jacket_kara_cemil',
      'jacket_hoodie',
      'pants_classic',
      'shoe_classic',
      'shoe_sneaker',
      'helmet_none',
      'helmet_open',
    ],
    ownedHouseIds: [],
    activeHouseId: null,
    houseDecorById: {},
    houseCoopById: {},
    birdFeedCount: 2,
    garageTheme: 'classic',
    ownedGarageThemes: ['classic'],
    discoveredZoneIds: [],
    completedChainMissionIds: [],
    bestRaceTimesSec: {},
    dailyReward: {
      lastClaimDate: null,
      streak: 0,
    },
    dailyTasks: {
      dateKey: getTodayKey(),
      progress: {},
      claimedIds: [],
    },
    weeklyGoal: {
      weekKey: getWeekKey(),
      completedCount: 0,
      targetCount: 6,
      claimed: false,
    },
    unlockedAchievementIds: [],
    stats: {
      totalDeliveries: 0,
      totalRacesWon: 0,
      totalRepairsDone: 0,
      maxSpeedReachedKmh: 0,
      totalWheelieSeconds: 0,
      nearMissCount: 0,
      bestJumpSec: 0,
      bestWheelieSec: 0,
      bestStoppieSec: 0,
      totalBonusMoneyEarned: 0,
      speedTrapRecords: {},
    },
    totalMissionsCompleted: 0,
    totalDistanceKm: 0,
    bankBalance: 500,
    inventory: { water: 1, simit: 1 },
    acceptedNpcQuestIds: [],
    completedNpcQuestIds: [],
    npcQuestFlags: {},
    ownedHairStyles: ['fade', 'wavy'],
    reputation: 25,
    health: 100,
    characterId: 'kara_cemil',
    reisLook: true,
    motoTaxiCompleted: 0,
    courierCompletedCount: 0,
    heistCompletedCount: 0,
    heistCooldowns: {},
    gangRaidsCompleted: 0,
    gangCooldowns: {},
    gangReputation: 0,
    collectedSecretIds: [],
    starterQuestStep: 0,
    starterQuestRewardedSteps: [],
    ownedBusinessIds: [],
    businessLastCollectAt: Date.now(),
    turfControl: Object.fromEntries(
      TURF_DISTRICTS.map((t) => [
        t.id,
        { owner: 'rival' as const, influence: 0, lastClaimedAt: 0 },
      ])
    ),
    arrestCount: 0,
    totalHeistLoot: 0,
    totalBusinessEarned: 0,
    gang: null,
    loan: null,
    careerPath: 'resident',
    jobCooldowns: {},
    fishCaughtCount: 0,
    heistStoryDone: 0,
    activitiesWon: 0,
    totalJobsEarned: 0,
    totalActivitiesEarned: 0,
    defne: createInitialDefneState(),
    phone: createInitialPhoneState(),
    settings: { ...DEFAULT_SETTINGS },
  };
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function uniqueValidIds(arr: unknown, validSet?: Set<string>): string[] {
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    if (typeof item === 'string' && !seen.has(item) && (!validSet || validSet.has(item))) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

const LEGACY_BIKE_ID_MAP: Record<string, string> = {
  kuba_50: 'mondial_50_znu',
  marti_125: 'honda_pcx_125',
  bora_250: 'ktm_duke_390',
  atak_600: 'yamaha_r25',
  sahin_1000: 'bmw_s1000rr',
};

function mapBikeId(id: string): string {
  return LEGACY_BIKE_ID_MAP[id] ?? id;
}

export function validateSaveData(raw: unknown): SaveData {
  const base = createInitialSaveData();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;

  const validBikeIds = new Set<string>(MOTORCYCLES.map((m) => m.id));
  const validHouseIds = new Set(HOUSES.map((h) => h.id));
  const validBirdIds = new Set(PET_BIRDS.map((b) => b.id));
  const validZoneIds = new Set(DISCOVERY_ZONES.map((z) => z.id));
  const validMissionIds = new Set(MISSIONS.map((m) => m.id));
  const validAchIds = new Set(ACHIEVEMENTS.map((a) => a.id));

  const mappedOwnedInput = Array.isArray(obj.ownedBikeIds)
    ? obj.ownedBikeIds.map((id) => (typeof id === 'string' ? mapBikeId(id) : id))
    : [];
  const ownedBikes = uniqueValidIds(mappedOwnedInput, validBikeIds);
  if (ownedBikes.length === 0) ownedBikes.push(MOTORCYCLES[0].id);

  const mappedActiveBike =
    typeof obj.activeBikeId === 'string' ? mapBikeId(obj.activeBikeId) : '';
  const activeBikeId =
    mappedActiveBike && ownedBikes.includes(mappedActiveBike)
      ? mappedActiveBike
      : ownedBikes[0];

  const bikeModsById = { ...base.bikeModsById };
  if (obj.bikeModsById && typeof obj.bikeModsById === 'object') {
    const rawMods = obj.bikeModsById as Record<string, Partial<BikeMods>>;
    const remappedMods: Record<string, Partial<BikeMods>> = {};
    for (const [k, v] of Object.entries(rawMods)) {
      const targetId = mapBikeId(k);
      if (!remappedMods[targetId] || k === targetId) {
        remappedMods[targetId] = v;
      }
    }
    for (const bike of MOTORCYCLES) {
      const m = remappedMods[bike.id];
      if (m && typeof m === 'object') {
        bikeModsById[bike.id] = {
          paintColor: typeof m.paintColor === 'string' ? m.paintColor : bike.defaultColor,
          seatColor: typeof m.seatColor === 'string' ? m.seatColor : '#1f2937',
          rimType: m.rimType === 'sport' || m.rimType === 'gold' ? m.rimType : 'classic',
          rimColor: typeof m.rimColor === 'string' ? m.rimColor : '#cbd5e1',
          exhaustType:
            m.exhaustType === 'dual' ||
            m.exhaustType === 'titanium' ||
            m.exhaustType === 'carbon_gp' ||
            m.exhaustType === 'sc_shorty' ||
            m.exhaustType === 'pro_race'
              ? m.exhaustType
              : 'stock',
          mirrorType: m.mirrorType === 'sport' || m.mirrorType === 'none' ? m.mirrorType : 'round',
          headlightType: m.headlightType === 'xenon' ? 'xenon' : 'halogen',
          decalType: m.decalType === 'racing' || m.decalType === 'flame' ? m.decalType : 'none',
          liveryType:
            m.liveryType === 'stealth_carbon' ||
            m.liveryType === 'race_46' ||
            m.liveryType === 'neon_street' ||
            m.liveryType === 'turkish_special'
              ? m.liveryType
              : 'factory',
          guardAccessory:
            m.guardAccessory === 'crash_bar' ||
            m.guardAccessory === 'handguards' ||
            m.guardAccessory === 'full_kit'
              ? m.guardAccessory
              : 'none',
          neonColor: typeof m.neonColor === 'string' ? m.neonColor : 'none',
          underglowEnabled: Boolean(m.underglowEnabled),
          engineLevel: Math.round(clampNumber(m.engineLevel, 0, 3, 0)),
          brakeLevel: Math.round(clampNumber(m.brakeLevel, 0, 3, 0)),
          suspensionLevel: Math.round(clampNumber(m.suspensionLevel, 0, 3, 0)),
          tireLevel: Math.round(clampNumber(m.tireLevel, 0, 3, 0)),
          plateText: typeof m.plateText === 'string' ? normalizePlateText(m.plateText) : normalizePlateText(),
          exhaustSmokeColor:
            typeof m.exhaustSmokeColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.exhaustSmokeColor)
              ? m.exhaustSmokeColor
              : '#e2e8f0',
          exhaustSmokeStyle:
            m.exhaustSmokeStyle === 'thick' ||
            m.exhaustSmokeStyle === 'sport_blue' ||
            m.exhaustSmokeStyle === 'pop_flame' ||
            m.exhaustSmokeStyle === 'drift_cloud'
              ? m.exhaustSmokeStyle
              : 'clean',
          exhaustFlameColor:
            typeof m.exhaustFlameColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.exhaustFlameColor)
              ? m.exhaustFlameColor
              : '#f97316',
          specialModLevel: Math.round(clampNumber(m.specialModLevel, 0, 3, 0)),
        };
      }
    }
  }

  const bikeFuelById = { ...base.bikeFuelById };
  if (obj.bikeFuelById && typeof obj.bikeFuelById === 'object') {
    const rawFuel = obj.bikeFuelById as Record<string, unknown>;
    const remappedFuel: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawFuel)) {
      const targetId = mapBikeId(k);
      if (remappedFuel[targetId] === undefined || k === targetId) {
        remappedFuel[targetId] = v;
      }
    }
    for (const bike of MOTORCYCLES) {
      bikeFuelById[bike.id] = clampNumber(remappedFuel[bike.id], 0, 100, 100);
    }
  }

  const bikeHealthById = { ...base.bikeHealthById };
  if (obj.bikeHealthById && typeof obj.bikeHealthById === 'object') {
    const rawHealth = obj.bikeHealthById as Record<string, unknown>;
    const remappedHealth: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawHealth)) {
      const targetId = mapBikeId(k);
      if (remappedHealth[targetId] === undefined || k === targetId) {
        remappedHealth[targetId] = v;
      }
    }
    for (const bike of MOTORCYCLES) {
      bikeHealthById[bike.id] = clampNumber(remappedHealth[bike.id], 15, 100, 100);
    }
  }

  const rawClothing = (obj.clothing && typeof obj.clothing === 'object'
    ? obj.clothing
    : {}) as Partial<SaveData['clothing']>;

  const rawSettings = (obj.settings && typeof obj.settings === 'object'
    ? obj.settings
    : {}) as Partial<SaveData['settings']>;

  // One-time move: saves still wearing the untouched old default get the Reis look.
  const wearsOldDefault =
    obj.reisLook !== true &&
    rawClothing.jacketStyle === 'kara_cemil' &&
    rawClothing.jacketColor === '#2d2018' &&
    rawClothing.pantsColor === '#281e18' &&
    rawClothing.shoeColor === '#2e1a12';

  const today = getTodayKey();
  const thisWeek = getWeekKey();

  const rawDaily = (obj.dailyTasks && typeof obj.dailyTasks === 'object'
    ? obj.dailyTasks
    : {}) as Partial<SaveData['dailyTasks']>;
  const dailySameDay = rawDaily.dateKey === today;
  const cleanDailyProgress: Record<string, number> = {};
  if (dailySameDay && rawDaily.progress && typeof rawDaily.progress === 'object') {
    for (const [k, v] of Object.entries(rawDaily.progress)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        cleanDailyProgress[k] = v;
      }
    }
  }

  const rawWeekly = (obj.weeklyGoal && typeof obj.weeklyGoal === 'object'
    ? obj.weeklyGoal
    : {}) as Partial<SaveData['weeklyGoal']>;
  const weeklySame = rawWeekly.weekKey === thisWeek;

  const rawStats = (obj.stats && typeof obj.stats === 'object' ? obj.stats : {}) as Partial<SaveData['stats']>;

  const ownedHouseIds = uniqueValidIds(obj.ownedHouseIds, validHouseIds);
  const activeHouseId =
    typeof obj.activeHouseId === 'string' && ownedHouseIds.includes(obj.activeHouseId)
      ? obj.activeHouseId
      : null;

  const houseDecorById: Record<string, HouseDecor> = {};
  if (obj.houseDecorById && typeof obj.houseDecorById === 'object') {
    for (const [k, v] of Object.entries(obj.houseDecorById as Record<string, Partial<HouseDecor>>)) {
      if (validHouseIds.has(k) && v && typeof v === 'object') {
        houseDecorById[k] = {
          wallTint: typeof v.wallTint === 'string' ? v.wallTint : DEFAULT_HOUSE_DECOR.wallTint,
          gardenLights: Boolean(v.gardenLights),
          bikeStand: v.bikeStand !== false,
        };
      }
    }
  }

  const houseCoopById: Record<string, HouseCoopState> = {};
  if (obj.houseCoopById && typeof obj.houseCoopById === 'object') {
    for (const [k, v] of Object.entries(obj.houseCoopById as Record<string, Partial<HouseCoopState>>)) {
      if (validHouseIds.has(k) && v && typeof v === 'object') {
        const cleanBirds = Array.isArray(v.birds)
          ? v.birds
              .filter((id): id is string => typeof id === 'string' && validBirdIds.has(id))
              .slice(0, MAX_BIRDS_PER_COOP)
          : [];
        houseCoopById[k] = {
          built: Boolean(v.built),
          birds: cleanBirds,
          lastFedAt:
            typeof v.lastFedAt === 'number' && Number.isFinite(v.lastFedAt) && v.lastFedAt >= 0
              ? v.lastFedAt
              : 0,
          totalFedCount: Math.round(clampNumber(v.totalFedCount, 0, 999999, 0)),
        };
      }
    }
  }

  const ownedGarageThemes: GarageTheme[] = Array.isArray(obj.ownedGarageThemes)
    ? Array.from(
        new Set(
          obj.ownedGarageThemes.filter(
            (t): t is GarageTheme => t === 'classic' || t === 'modern' || t === 'industrial'
          )
        )
      )
    : ['classic'];
  if (!ownedGarageThemes.includes('classic')) ownedGarageThemes.unshift('classic');

  const garageTheme: GarageTheme =
    (obj.garageTheme === 'modern' || obj.garageTheme === 'industrial') &&
    ownedGarageThemes.includes(obj.garageTheme)
      ? obj.garageTheme
      : 'classic';

  const bestRaceTimesSec: Record<string, number> = {};
  if (obj.bestRaceTimesSec && typeof obj.bestRaceTimesSec === 'object') {
    for (const [k, v] of Object.entries(obj.bestRaceTimesSec as Record<string, unknown>)) {
      if (validMissionIds.has(k) && typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 9999) {
        bestRaceTimesSec[k] = v;
      }
    }
  }

  const ownedClothingIds = uniqueValidIds(obj.ownedClothingIds);
  for (const starterCloth of base.ownedClothingIds) {
    if (!ownedClothingIds.includes(starterCloth)) ownedClothingIds.unshift(starterCloth);
  }

  return {
    version: SAVE_VERSION,
    playerId: normalizePlayerId(typeof obj.playerId === 'string' ? obj.playerId : null) ?? base.playerId,
    playerName:
      typeof obj.playerName === 'string' && obj.playerName.trim().length > 0
        ? obj.playerName.trim().slice(0, 18)
        : base.playerName,
    money: Math.round(clampNumber(obj.money, 0, 999999999, base.money)),
    xp: Math.round(clampNumber(obj.xp, 0, 999999, 0)),
    level: Math.round(clampNumber(obj.level, 1, 99, 1)),
    ownedBikeIds: ownedBikes,
    activeBikeId,
    bikeModsById,
    bikeFuelById,
    bikeHealthById,
    reisLook: true,
    clothing: wearsOldDefault ? { ...DEFAULT_CLOTHING } : {
      jacketStyle:
        rawClothing.jacketStyle === 'reis' ||
        rawClothing.jacketStyle === 'kara_cemil' ||
        rawClothing.jacketStyle === 'leather' ||
        rawClothing.jacketStyle === 'vest' ||
        rawClothing.jacketStyle === 'tshirt' ||
        rawClothing.jacketStyle === 'bomber' ||
        rawClothing.jacketStyle === 'track' ||
        rawClothing.jacketStyle === 'hoodie'
          ? rawClothing.jacketStyle
          : 'reis',
      jacketColor: typeof rawClothing.jacketColor === 'string' ? rawClothing.jacketColor : base.clothing.jacketColor,
      innerShirtColor:
        typeof rawClothing.innerShirtColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawClothing.innerShirtColor)
          ? rawClothing.innerShirtColor
          : base.clothing.innerShirtColor,
      pantsStyle:
        rawClothing.pantsStyle === 'slim' ||
        rawClothing.pantsStyle === 'cargo' ||
        rawClothing.pantsStyle === 'jogger'
          ? rawClothing.pantsStyle
          : 'classic',
      pantsColor: typeof rawClothing.pantsColor === 'string' ? rawClothing.pantsColor : base.clothing.pantsColor,
      shoeStyle:
        rawClothing.shoeStyle === 'boot' || rawClothing.shoeStyle === 'classic'
          ? rawClothing.shoeStyle
          : 'sneaker',
      shoeColor: typeof rawClothing.shoeColor === 'string' ? rawClothing.shoeColor : base.clothing.shoeColor,
      helmetType:
        rawClothing.helmetType === 'none' || rawClothing.helmetType === 'full'
          ? rawClothing.helmetType
          : 'open',
      helmetColor: typeof rawClothing.helmetColor === 'string' ? rawClothing.helmetColor : base.clothing.helmetColor,
      sunglasses: Boolean(rawClothing.sunglasses),
      hairStyle:
        rawClothing.hairStyle === 'buzz' ||
        rawClothing.hairStyle === 'wavy' ||
        rawClothing.hairStyle === 'cap' ||
        rawClothing.hairStyle === 'ponytail'
          ? rawClothing.hairStyle
          : 'fade',
      hairColor:
        typeof rawClothing.hairColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawClothing.hairColor)
          ? rawClothing.hairColor
          : '#181412',
    },
    ownedClothingIds: Array.isArray(obj.ownedClothingIds) ? ownedClothingIds : base.ownedClothingIds,
    ownedHouseIds,
    activeHouseId,
    houseDecorById,
    houseCoopById,
    birdFeedCount: Math.round(clampNumber(obj.birdFeedCount, 0, 999, base.birdFeedCount)),
    garageTheme,
    ownedGarageThemes,
    discoveredZoneIds: uniqueValidIds(obj.discoveredZoneIds, validZoneIds),
    completedChainMissionIds: uniqueValidIds(obj.completedChainMissionIds, validMissionIds),
    bestRaceTimesSec,
    dailyReward: {
      lastClaimDate:
        obj.dailyReward && typeof (obj.dailyReward as { lastClaimDate?: unknown }).lastClaimDate === 'string'
          ? (obj.dailyReward as { lastClaimDate: string }).lastClaimDate
          : null,
      streak: Math.round(
        clampNumber((obj.dailyReward as { streak?: unknown } | undefined)?.streak, 0, 365, 0)
      ),
    },
    dailyTasks: {
      dateKey: today,
      progress: cleanDailyProgress,
      claimedIds: dailySameDay ? uniqueValidIds(rawDaily.claimedIds) : [],
    },
    weeklyGoal: {
      weekKey: thisWeek,
      completedCount: weeklySame ? Math.round(clampNumber(rawWeekly.completedCount, 0, 99, 0)) : 0,
      targetCount: 6,
      claimed: weeklySame ? Boolean(rawWeekly.claimed) : false,
    },
    unlockedAchievementIds: uniqueValidIds(obj.unlockedAchievementIds, validAchIds),
    stats: {
      totalDeliveries: Math.round(clampNumber(rawStats.totalDeliveries, 0, 99999, 0)),
      totalRacesWon: Math.round(clampNumber(rawStats.totalRacesWon, 0, 99999, 0)),
      totalRepairsDone: Math.round(clampNumber(rawStats.totalRepairsDone, 0, 99999, 0)),
      maxSpeedReachedKmh: Math.round(clampNumber(rawStats.maxSpeedReachedKmh, 0, 400, 0)),
      totalWheelieSeconds: Math.round(clampNumber(rawStats.totalWheelieSeconds, 0, 999999, 0)),
      nearMissCount: Math.round(clampNumber(rawStats.nearMissCount, 0, 999999, 0)),
      bestJumpSec: clampNumber(rawStats.bestJumpSec, 0, 60, 0),
      bestWheelieSec: clampNumber(rawStats.bestWheelieSec, 0, 999, 0),
      bestStoppieSec: clampNumber(rawStats.bestStoppieSec, 0, 999, 0),
      totalBonusMoneyEarned: Math.round(clampNumber(rawStats.totalBonusMoneyEarned, 0, 999999999, 0)),
      speedTrapRecords: (() => {
        const clean: Record<string, number> = {};
        if (rawStats.speedTrapRecords && typeof rawStats.speedTrapRecords === 'object') {
          for (const [k, v] of Object.entries(rawStats.speedTrapRecords as Record<string, unknown>)) {
            if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 450) {
              clean[k] = Math.round(v);
            }
          }
        }
        return clean;
      })(),
    },
    totalMissionsCompleted: Math.round(clampNumber(obj.totalMissionsCompleted, 0, 99999, 0)),
    totalDistanceKm: clampNumber(obj.totalDistanceKm, 0, 999999, 0),
    bankBalance: Math.round(clampNumber(obj.bankBalance, 0, 999999999, base.bankBalance)),
    inventory: (() => {
      const validItemIds = new Set(MARKET_ITEMS.map((i) => i.id));
      const clean: Record<string, number> = {};
      if (obj.inventory && typeof obj.inventory === 'object' && !Array.isArray(obj.inventory)) {
        for (const [k, v] of Object.entries(obj.inventory as Record<string, unknown>)) {
          if (validItemIds.has(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
            clean[k] = Math.min(99, Math.floor(v));
          }
        }
        return clean;
      }
      return { ...base.inventory };
    })(),
    acceptedNpcQuestIds: uniqueValidIds(obj.acceptedNpcQuestIds),
    completedNpcQuestIds: uniqueValidIds(obj.completedNpcQuestIds),
    npcQuestFlags: (() => {
      const clean: Record<string, boolean> = {};
      if (obj.npcQuestFlags && typeof obj.npcQuestFlags === 'object' && !Array.isArray(obj.npcQuestFlags)) {
        for (const [k, v] of Object.entries(obj.npcQuestFlags as Record<string, unknown>)) {
          if (v === true) clean[k] = true;
        }
      }
      return clean;
    })(),
    ownedHairStyles: (() => {
      const validHairIds = new Set<string>(BARBER_HAIRSTYLES.map((h) => h.id));
      const out = uniqueValidIds(obj.ownedHairStyles, validHairIds) as HairStyleId[];
      if (!out.includes('fade')) out.unshift('fade');
      if (!out.includes('wavy')) out.push('wavy');
      return out;
    })(),
    dayNumber: Math.max(1, Math.floor(clampNumber(obj.dayNumber, 1, 99999, 1))),
    reputation: Math.round(clampNumber(obj.reputation, 0, 1000, base.reputation ?? 25)),
    health: Math.round(clampNumber(obj.health, 1, 100, base.health ?? 100)),
    characterId: obj.characterId === 'custom' ? 'custom' : 'kara_cemil',
    motoTaxiCompleted: Math.round(clampNumber(obj.motoTaxiCompleted, 0, 99999, 0)),
    courierCompletedCount: Math.round(clampNumber(obj.courierCompletedCount, 0, 99999, 0)),
    heistCompletedCount: Math.round(clampNumber(obj.heistCompletedCount, 0, 99999, 0)),
    heistCooldowns: (() => {
      const clean: Record<string, number> = {};
      if (obj.heistCooldowns && typeof obj.heistCooldowns === 'object' && !Array.isArray(obj.heistCooldowns)) {
        for (const [k, v] of Object.entries(obj.heistCooldowns as Record<string, unknown>)) {
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
            clean[k] = Math.min(86400 * 1000 * 365 * 10, Math.max(0, v));
          }
        }
      }
      return clean;
    })(),
    gangRaidsCompleted: Math.round(clampNumber(obj.gangRaidsCompleted, 0, 99999, 0)),
    gangCooldowns: (() => {
      const clean: Record<string, number> = {};
      if (obj.gangCooldowns && typeof obj.gangCooldowns === 'object' && !Array.isArray(obj.gangCooldowns)) {
        for (const [k, v] of Object.entries(obj.gangCooldowns as Record<string, unknown>)) {
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
            clean[k] = Math.min(86400 * 1000 * 365 * 10, Math.max(0, v));
          }
        }
      }
      return clean;
    })(),
    gangReputation: Math.round(clampNumber(obj.gangReputation, 0, 10000, 0)),
    collectedSecretIds: uniqueValidIds(obj.collectedSecretIds),
    starterQuestStep: Math.round(clampNumber(obj.starterQuestStep, 0, 5, 0)),
    starterQuestRewardedSteps: Array.isArray(obj.starterQuestRewardedSteps)
      ? Array.from(
          new Set(
            obj.starterQuestRewardedSteps
              .filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5)
          )
        )
      : [],
    ownedBusinessIds: uniqueValidIds(obj.ownedBusinessIds, new Set(BUSINESSES.map((b) => b.id))),
    businessLastCollectAt: Math.round(
      clampNumber(obj.businessLastCollectAt, 0, 9_999_999_999_999, Date.now())
    ),
    turfControl: (() => {
      const out: Record<string, TurfDistrictState> = {};
      const src =
        obj.turfControl && typeof obj.turfControl === 'object' && !Array.isArray(obj.turfControl)
          ? (obj.turfControl as Record<string, Partial<TurfDistrictState>>)
          : {};
      for (const dist of TURF_DISTRICTS) {
        const entry = src[dist.id];
        const owner =
          entry?.owner === 'player' || entry?.owner === 'neutral' ? entry.owner : 'rival';
        out[dist.id] = {
          owner,
          influence: Math.round(clampNumber(entry?.influence, 0, 100, owner === 'player' ? 100 : 0)),
          lastClaimedAt: Math.round(clampNumber(entry?.lastClaimedAt, 0, 9_999_999_999_999, 0)),
        };
      }
      return out;
    })(),
    arrestCount: Math.round(clampNumber(obj.arrestCount, 0, 99999, 0)),
    totalHeistLoot: Math.round(clampNumber(obj.totalHeistLoot, 0, 999_999_999, 0)),
    totalBusinessEarned: Math.round(clampNumber(obj.totalBusinessEarned, 0, 999_999_999, 0)),
    gang: ((): PlayerGangState | null => {
      if (!obj.gang || typeof obj.gang !== 'object' || Array.isArray(obj.gang)) return null;
      const g = obj.gang as Partial<PlayerGangState>;
      const name = typeof g.name === 'string' ? g.name.trim().slice(0, 26) : '';
      if (!name) return null;
      const validColors = new Set(GANG_COLORS.map((c) => c.hex));
      return {
        name,
        color: typeof g.color === 'string' && validColors.has(g.color) ? g.color : '#f59e0b',
        motto: typeof g.motto === 'string' ? g.motto.trim().slice(0, 60) : 'Mahallenin Sözü Bizimdir',
        members: Math.round(clampNumber(g.members, 1, GANG_MAX_MEMBERS, 1)),
        hqLevel: Math.round(clampNumber(g.hqLevel, 1, 5, 1)),
        foundedAt: Math.round(clampNumber(g.foundedAt, 0, 9_999_999_999_999, Date.now())),
      };
    })(),
    loan: ((): BankLoanState | null => {
      if (!obj.loan || typeof obj.loan !== 'object' || Array.isArray(obj.loan)) return null;
      const l = obj.loan as Partial<BankLoanState>;
      const remaining = Math.round(clampNumber(l.remaining, 0, 50_000_000, 0));
      if (remaining <= 0) return null;
      return {
        principal: Math.round(clampNumber(l.principal, 100, 50_000_000, remaining)),
        remaining,
        interestRatePct: clampNumber(l.interestRatePct, 0, 60, 12),
        takenAtDay: Math.round(clampNumber(l.takenAtDay, 1, 99999, 1)),
        installmentAmount: Math.round(clampNumber(l.installmentAmount, 50, 50_000_000, Math.ceil(remaining / 5))),
      };
    })(),
    careerPath: ((): CareerPathId => {
      const valid = new Set<string>(CAREER_PATHS.map((c) => c.id));
      return typeof obj.careerPath === 'string' && valid.has(obj.careerPath)
        ? (obj.careerPath as CareerPathId)
        : 'resident';
    })(),
    jobCooldowns: (() => {
      const out: Record<string, number> = {};
      const validJobs = new Set([...JOB_GIGS.map((j) => j.id), 'activity_fish', 'activity_penalty', 'heist_villa_story']);
      if (obj.jobCooldowns && typeof obj.jobCooldowns === 'object' && !Array.isArray(obj.jobCooldowns)) {
        for (const [k, v] of Object.entries(obj.jobCooldowns as Record<string, unknown>)) {
          if (validJobs.has(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
            out[k] = Math.round(v);
          }
        }
      }
      return out;
    })(),
    heistStoryDone: Math.round(clampNumber(obj.heistStoryDone, 0, 999_999, 0)),
    fishCaughtCount: Math.round(clampNumber(obj.fishCaughtCount, 0, 999_999, 0)),
    activitiesWon: Math.round(clampNumber(obj.activitiesWon, 0, 999_999, 0)),
    totalJobsEarned: Math.round(clampNumber(obj.totalJobsEarned, 0, 999_999_999, 0)),
    totalActivitiesEarned: Math.round(clampNumber(obj.totalActivitiesEarned, 0, 999_999_999, 0)),
    defne: (() => {
      const baseD = createInitialDefneState();
      if (!obj.defne || typeof obj.defne !== 'object' || Array.isArray(obj.defne)) return baseD;
      const d = obj.defne as Partial<DefneMemoryState>;
      const score = Math.round(clampNumber(d.score, 0, 100, 0));
      const mood =
        d.mood === 'mutlu' || d.mood === 'merakli' || d.mood === 'ozlemis' || d.mood === 'romantik'
          ? d.mood
          : 'sakin';
      return {
        met: Boolean(d.met),
        score,
        stage: getDefneStageFromScore(score),
        hasPhoneNumber: Boolean(d.hasPhoneNumber) || score >= 22,
        talkCount: Math.round(clampNumber(d.talkCount, 0, 9999, 0)),
        datesCompleted: Math.round(clampNumber(d.datesCompleted, 0, 999, 0)),
        ridesCompleted: Math.round(clampNumber(d.ridesCompleted, 0, 999, 0)),
        lastChoiceId: typeof d.lastChoiceId === 'string' ? d.lastChoiceId : null,
        lastInteractionDay: Math.round(clampNumber(d.lastInteractionDay, 0, 99999, 0)),
        mood,
        activeDateSpotId: typeof d.activeDateSpotId === 'string' ? d.activeDateSpotId : null,
        proactiveMsgCount: Math.round(clampNumber(d.proactiveMsgCount, 0, 999, 0)),
      };
    })(),
    phone: (() => {
      const baseP = createInitialPhoneState();
      if (!obj.phone || typeof obj.phone !== 'object' || Array.isArray(obj.phone)) return baseP;
      const p = obj.phone as Partial<PhoneState>;
      const contactsMap = new Map<string, PhoneContact>();
      for (const c of DEFAULT_PHONE_CONTACTS) contactsMap.set(c.id, { ...c });
      if (Array.isArray(p.contacts)) {
        for (const c of p.contacts) {
          if (c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.number === 'string') {
            contactsMap.set(c.id, {
              id: c.id,
              name: c.name.slice(0, 32),
              role: typeof c.role === 'string' ? c.role.slice(0, 32) : '',
              number: c.number.slice(0, 24),
              avatarColor: typeof c.avatarColor === 'string' ? c.avatarColor : '#059669',
              isDefne: Boolean(c.isDefne),
              isTaxi: Boolean(c.isTaxi),
            });
          }
        }
      }
      const messages: PhoneMessage[] = Array.isArray(p.messages)
        ? p.messages
            .filter((m): m is PhoneMessage => Boolean(m && typeof m.id === 'string' && typeof m.text === 'string' && typeof m.contactId === 'string'))
            .slice(-120)
            .map((m) => ({
              id: m.id,
              contactId: m.contactId,
              sender: m.sender === 'me' ? 'me' : 'them',
              text: m.text.slice(0, 280),
              timeLabel: typeof m.timeLabel === 'string' ? m.timeLabel : '12:00',
              read: Boolean(m.read),
              timestamp: typeof m.timestamp === 'number' && Number.isFinite(m.timestamp) ? m.timestamp : Date.now(),
            }))
        : baseP.messages;
      const gallery: PhoneGalleryItem[] = Array.isArray(p.gallery)
        ? p.gallery
            .filter((g): g is PhoneGalleryItem => Boolean(g && typeof g.id === 'string' && typeof g.dataUrl === 'string' && g.dataUrl.startsWith('data:image/')))
            .slice(-12)
        : [];
      const bankTransactions: BankTransaction[] = Array.isArray(p.bankTransactions)
        ? p.bankTransactions
            .filter((t): t is BankTransaction => Boolean(t && typeof t.id === 'string' && typeof t.amount === 'number' && Number.isFinite(t.amount)))
            .slice(-40)
        : baseP.bankTransactions;
      const notifications: PhoneNotification[] = Array.isArray(p.notifications)
        ? p.notifications
            .filter((n): n is PhoneNotification => Boolean(n && typeof n.id === 'string' && typeof n.title === 'string'))
            .slice(-30)
        : baseP.notifications;
      const recentCalls = Array.isArray(p.recentCalls)
        ? p.recentCalls
            .filter((c) => Boolean(c && typeof c.id === 'string' && typeof c.name === 'string'))
            .slice(-20)
        : [];
      return {
        contacts: Array.from(contactsMap.values()),
        messages,
        gallery,
        bankTransactions,
        notifications,
        recentCalls,
      };
    })(),
    settings: {
      masterVolume: clampNumber(rawSettings.masterVolume, 0, 1, base.settings.masterVolume),
      sfxVolume: clampNumber(rawSettings.sfxVolume, 0, 1, base.settings.sfxVolume),
      engineVolume: clampNumber(rawSettings.engineVolume, 0, 1, base.settings.engineVolume),
      ambientVolume: clampNumber(rawSettings.ambientVolume, 0, 1, base.settings.ambientVolume ?? 0.75),
      musicVolume: clampNumber(rawSettings.musicVolume, 0, 1, base.settings.musicVolume ?? 0.55),
      muted: Boolean(rawSettings.muted),
      trafficDensity:
        rawSettings.trafficDensity === 'low' || rawSettings.trafficDensity === 'high'
          ? rawSettings.trafficDensity
          : 'medium',
      timeMode:
        rawSettings.timeMode === 'day' ||
        rawSettings.timeMode === 'evening' ||
        rawSettings.timeMode === 'night'
          ? rawSettings.timeMode
          : 'auto',
      weatherMode:
        rawSettings.weatherMode === 'clear' ||
        rawSettings.weatherMode === 'cloudy' ||
        rawSettings.weatherMode === 'rain' ||
        rawSettings.weatherMode === 'fog' ||
        rawSettings.weatherMode === 'snow'
          ? rawSettings.weatherMode
          : 'auto',
      seasonMode:
        rawSettings.seasonMode === 'spring' ||
        rawSettings.seasonMode === 'summer' ||
        rawSettings.seasonMode === 'autumn' ||
        rawSettings.seasonMode === 'winter'
          ? rawSettings.seasonMode
          : 'auto',
      graphicsQuality:
        rawSettings.graphicsQuality === 'low' ||
        rawSettings.graphicsQuality === 'high' ||
        rawSettings.graphicsQuality === 'ultra'
          ? rawSettings.graphicsQuality
          : 'medium',
      shadowQuality:
        rawSettings.shadowQuality === 'off' || rawSettings.shadowQuality === 'high'
          ? rawSettings.shadowQuality
          : 'normal',
      viewDistance:
        rawSettings.viewDistance === 'near' || rawSettings.viewDistance === 'far'
          ? rawSettings.viewDistance
          : 'normal',
      targetFps: rawSettings.targetFps === 30 ? 30 : 60,
      steeringSensitivity: clampNumber(rawSettings.steeringSensitivity, 0.5, 1.8, 1.0),
      cameraSensitivity: clampNumber(rawSettings.cameraSensitivity, 0.5, 2.0, 1.0),
      vibrationEnabled: rawSettings.vibrationEnabled !== false,
      showFpsCounter: Boolean(rawSettings.showFpsCounter),
      showSubtitles: rawSettings.showSubtitles !== false,
      suspensionMode:
        rawSettings.suspensionMode === 'soft' || rawSettings.suspensionMode === 'sport'
          ? rawSettings.suspensionMode
          : 'balanced',
      cameraShake: rawSettings.cameraShake !== false,
      steeringControlStyle:
        rawSettings.steeringControlStyle === 'joystick' ? 'joystick' : 'buttons',
      cameraMode: rawSettings.cameraMode === 'first' ? 'first' : 'third',
    },
  };
}

const SAVE_BACKUP_KEY = `${SAVE_STORAGE_KEY}_backup`;

export function loadSaveData(): { data: SaveData; recoveredFromCorrupt: boolean } {
  let primaryFailed = false;
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const data = validateSaveData(parsed);
        // Refresh backup asynchronously if valid
        try {
          localStorage.setItem(SAVE_BACKUP_KEY, JSON.stringify(data));
        } catch {
          // Ignore quota error on backup
        }
        return { data, recoveredFromCorrupt: false };
      }
      primaryFailed = true;
    }
  } catch {
    primaryFailed = true;
  }

  // Try recovering last-known-good backup before resetting to a fresh save
  try {
    const backupRaw = localStorage.getItem(SAVE_BACKUP_KEY);
    if (backupRaw) {
      const backupParsed = JSON.parse(backupRaw);
      if (backupParsed && typeof backupParsed === 'object' && !Array.isArray(backupParsed)) {
        const recovered = validateSaveData(backupParsed);
        writeSaveData(recovered);
        return { data: recovered, recoveredFromCorrupt: true };
      }
    }
  } catch {
    // Fall through to clean initial save
  }

  return { data: createInitialSaveData(), recoveredFromCorrupt: primaryFailed };
}

export function writeSaveData(data: SaveData): boolean {
  try {
    const serialized = JSON.stringify(data);
    localStorage.setItem(SAVE_STORAGE_KEY, serialized);
    try {
      localStorage.setItem(SAVE_BACKUP_KEY, serialized);
    } catch {
      // Ignore backup quota error while primary save succeeded
    }
    return true;
  } catch {
    return false;
  }
}

export const RESUME_STORAGE_KEY = 'mahalle_krali_resume_state';

export interface ResumeSnapshot {
  playerX: number;
  playerY: number;
  playerZ: number;
  playerRotY: number;
  onBike: boolean;
  bikeX: number;
  bikeY: number;
  bikeZ: number;
  bikeRotY: number;
  energy: number;
  hunger: number;
  thirst: number;
  timeOfDay: number;
  dayNumber: number;
  headlightOn: boolean;
  cameraMode: SaveData['settings']['cameraMode'];
  wasPlaying: boolean;
  savedAt: number;
}

export function writeResumeSnapshot(snap: ResumeSnapshot): boolean {
  try {
    localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(snap));
    return true;
  } catch {
    return false;
  }
}

export function loadResumeSnapshot(): ResumeSnapshot | null {
  try {
    const raw = localStorage.getItem(RESUME_STORAGE_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw) as Partial<ResumeSnapshot> | null;
    if (!obj || typeof obj !== 'object') return null;
    const savedAt = typeof obj.savedAt === 'number' ? obj.savedAt : 0;
    // Expire snapshots older than 24 hours so very old sessions spawn cleanly at default start
    if (!savedAt || Date.now() - savedAt > 24 * 60 * 60 * 1000) return null;
    const finite = (v: unknown, fb: number) =>
      typeof v === 'number' && Number.isFinite(v) ? v : fb;
    return {
      playerX: clampNumber(finite(obj.playerX, -4), -396, 396, -4),
      playerY: clampNumber(finite(obj.playerY, 0), -2, 60, 0),
      playerZ: clampNumber(finite(obj.playerZ, -14), -396, 186, -14),
      playerRotY: finite(obj.playerRotY, 0),
      onBike: Boolean(obj.onBike),
      bikeX: clampNumber(finite(obj.bikeX, -2.6), -396, 396, -2.6),
      bikeY: clampNumber(finite(obj.bikeY, 0), -2, 60, 0),
      bikeZ: clampNumber(finite(obj.bikeZ, -14), -396, 186, -14),
      bikeRotY: finite(obj.bikeRotY, 0),
      energy: clampNumber(finite(obj.energy, 100), 5, 100, 100),
      hunger: clampNumber(finite(obj.hunger, 100), 5, 100, 100),
      thirst: clampNumber(finite(obj.thirst, 100), 5, 100, 100),
      timeOfDay: clampNumber(finite(obj.timeOfDay, 0.38), 0, 1, 0.38),
      dayNumber: Math.max(1, Math.floor(finite(obj.dayNumber, 1))),
      headlightOn: obj.headlightOn !== false,
      cameraMode: obj.cameraMode === 'first' ? 'first' : 'third',
      wasPlaying: Boolean(obj.wasPlaying),
      savedAt,
    };
  } catch {
    return null;
  }
}

export function clearResumeSnapshot(): void {
  try {
    localStorage.removeItem(RESUME_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}

export function resetSaveData(): SaveData {
  clearResumeSnapshot();
  const fresh = createInitialSaveData();
  writeSaveData(fresh);
  return fresh;
}
