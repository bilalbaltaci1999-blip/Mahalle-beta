export type GameScreen =
  | 'title'
  | 'playing'
  | 'paused'
  | 'garage'
  | 'modify'
  | 'shop'
  | 'clothes'
  | 'houses'
  | 'petshop'
  | 'market'
  | 'atm'
  | 'barber'
  | 'npc_dialog'
  | 'trash'
  | 'missions'
  | 'progression'
  | 'map'
  | 'empire'
  | 'activities'
  | 'settings';

export type BikeModelId =
  | 'mondial_50_znu'
  | 'kuba_blueberry_50'
  | 'yamaha_ybr_125'
  | 'honda_pcx_125'
  | 'yamaha_nmax_155'
  | 'yamaha_r25'
  | 'ktm_duke_390'
  | 'bmw_s1000rr'
  | 'stealth_450_mx'
  | 'turuncu_450_sxf'
  | 'mavi_wr450f'
  | 'yesil_kx450'
  | 'kirmizi_crf250f';

export type MotorcycleClass = 'starter' | 'scooter' | 'city' | 'naked' | 'muscle' | 'sport' | 'motocross';

export type TurnSignalState = 'off' | 'left' | 'right';
export type GarageCameraPreset = 'three_quarter' | 'front' | 'side' | 'rear' | 'cockpit';

export type ExhaustType = 'stock' | 'dual' | 'titanium' | 'carbon_gp' | 'sc_shorty' | 'pro_race';
export type RimType = 'classic' | 'sport' | 'gold';
export type HeadlightType = 'halogen' | 'xenon';
export type MirrorType = 'round' | 'sport' | 'none';
export type DecalType = 'none' | 'racing' | 'flame';
export type LiveryType = 'factory' | 'stealth_carbon' | 'race_46' | 'neon_street' | 'turkish_special';
export type GuardAccessoryType = 'none' | 'crash_bar' | 'handguards' | 'full_kit';

export type ExhaustSmokeStyle = 'clean' | 'thick' | 'sport_blue' | 'pop_flame' | 'drift_cloud';

export type EngineSoundArchetype =
  | 'moped_50'
  | 'scooter_cvt_50'
  | 'commuter_125'
  | 'scooter_cvt_125'
  | 'scooter_cvt_155'
  | 'inline2_250'
  | 'single_390'
  | 'inline4_1000'
  | 'mx_450_carbon'
  | 'mx_450_sxf'
  | 'mx_450_rally'
  | 'mx_450_race'
  | 'mx_250_classic';

export interface BikeSoundProfile {
  archetype: EngineSoundArchetype;
  cylinders: number;
  idleRpmHz: number;
  peakRpmHz: number;
  harmRatio: number;
  harmLevel: number;
  subLevel: number;
  pulseRate: number;
  pulseDepth: number;
  bodyFreq: number;
  whineFreq: number;
  whineLevel: number;
  limiterRate: number;
  crackFreq: number;
  fundamentalWave: OscillatorType;
  harmonicWave: OscillatorType;
  roughness: number;
}

export interface BikeSpecialModSpec {
  id: string;
  name: string;
  desc: string;
  statLabel: string;
  basePrice: number;
  speedBonusKmh: number;
  accelBonus: number;
  handlingBonus: number;
  gripBonus: number;
  brakeBonus: number;
}

export interface BikeMods {
  paintColor: string;
  seatColor: string;
  rimType: RimType;
  rimColor: string;
  exhaustType: ExhaustType;
  mirrorType: MirrorType;
  headlightType: HeadlightType;
  decalType: DecalType;
  engineLevel: number; // 0..3
  brakeLevel: number; // 0..3
  suspensionLevel: number; // 0..3
  tireLevel: number; // 0..3
  plateText?: string;
  liveryType?: LiveryType;
  guardAccessory?: GuardAccessoryType;
  neonColor?: string;
  underglowEnabled?: boolean;
  exhaustSmokeColor?: string;
  exhaustSmokeStyle?: ExhaustSmokeStyle;
  exhaustFlameColor?: string;
  specialModLevel?: number; // 0..3 per-bike unique upgrade
}

export interface MotorcycleSpec {
  id: BikeModelId;
  name: string;
  subtitle: string;
  classLabel: string;
  displacementLabel: string;
  bikeClass: MotorcycleClass;
  price: number;
  maxSpeedKmh: number;
  acceleration: number;
  braking: number;
  handling: number;
  weight: number;
  grip: number;
  suspensionStiffness: number;
  throttleResponse: number;
  stability: number;
  engineBasePitch: number;
  defaultColor: string;
  soundProfile?: BikeSoundProfile;
  specialMod?: BikeSpecialModSpec;
}

export type HairStyleId = 'fade' | 'buzz' | 'wavy' | 'cap' | 'ponytail';

export type JacketStyleId = 'reis' | 'kara_cemil' | 'hoodie' | 'leather' | 'vest' | 'tshirt' | 'bomber' | 'track' | 'denim' | 'trench' | 'suit';
export type PantsStyleId = 'classic' | 'slim' | 'cargo' | 'jogger' | 'pleated' | 'leather_pants';
export type ShoeStyleId = 'sneaker' | 'boot' | 'classic' | 'loafer' | 'high_top';

export interface StoryChapterSpec {
  id: string;
  chapterNum: number;
  title: string;
  speaker: string;
  summary: string;
  quote: string;
  missionId: string;
  rewardBadge: string;
}

export interface ClothingConfig {
  jacketStyle: JacketStyleId;
  jacketColor: string;
  innerShirtColor?: string;
  pantsStyle?: PantsStyleId;
  pantsColor: string;
  shoeStyle?: ShoeStyleId;
  shoeColor: string;
  helmetType: 'none' | 'open' | 'full';
  helmetColor: string;
  sunglasses: boolean;
  hairStyle?: HairStyleId;
  hairColor?: string;
}

export interface MarketItemSpec {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  energyRestore: number;
  hungerRestore?: number;
  thirstRestore?: number;
  icon: 'water' | 'simit' | 'ayran' | 'toast' | 'chocolate' | 'energy' | 'medkit';
  consumable: boolean;
}

export interface BarberHairstyleSpec {
  id: HairStyleId;
  name: string;
  subtitle: string;
  price: number;
}

export interface InteractiveNpcSpec {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  rotY: number;
  jacketStyle: ClothingConfig['jacketStyle'];
  jacketColor: string;
  pantsColor: string;
  shoeColor: string;
  hairStyle: HairStyleId;
  hairColor: string;
  skinColor: string;
  faceVariant: number;
  sunglasses?: boolean;
  capColor?: string;
  greeting: string;
  dialogLines: string[];
  shopAction?: {
    label: string;
    screen: 'market' | 'barber' | 'petshop' | 'garage' | 'modify' | 'clothes';
  };
  quest?: {
    id: string;
    title: string;
    description: string;
    flagKey: string;
    hint: string;
    rewardMoney: number;
    rewardXp: number;
  };
}

export interface HouseDecor {
  wallTint: string;
  gardenLights: boolean;
  bikeStand: boolean;
}

export interface BirdSpeciesSpec {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  bodyColor: string;
  wingColor: string;
  neckColor: string;
  tailColor: string;
}

export interface HouseCoopState {
  built: boolean;
  birds: string[]; // BirdSpeciesSpec['id'][]
  lastFedAt: number; // timestamp ms
  totalFedCount: number;
}

export interface HouseSpec {
  id: string;
  name: string;
  description: string;
  price: number;
  requiredLevel: number;
  roofHeight: number;
  position: { x: number; z: number };
  spawnPos: { x: number; z: number; rotY: number };
  garagePos: { x: number; z: number };
}

export type TimeOfDayMode = 'auto' | 'day' | 'evening' | 'night';
export type WeatherMode = 'auto' | 'clear' | 'cloudy' | 'rain' | 'fog' | 'snow';
export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type CareerPathId = 'resident' | 'tradesman' | 'tycoon' | 'racer' | 'gang_leader';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type ShadowQuality = 'off' | 'normal' | 'high';
export type ViewDistanceMode = 'near' | 'normal' | 'far';
export type GarageTheme = 'classic' | 'modern' | 'industrial';
export type SuspensionMode = 'soft' | 'balanced' | 'sport';
export type SteeringControlStyle = 'buttons' | 'joystick';

export interface BusinessSpec {
  id: string;
  name: string;
  category: string;
  price: number;
  incomePerCycle: number;
  cycleSec: number;
  requiredLevel: number;
  x: number;
  z: number;
  description: string;
}

export interface TurfDistrictSpec {
  id: string;
  name: string;
  rivalGang: string;
  incomePerCycle: number;
  claimCost: number;
  reputationGain: number;
  xpGain: number;
  x: number;
  z: number;
  radius: number;
}

export interface TurfDistrictState {
  owner: 'neutral' | 'rival' | 'player';
  influence: number;
  lastClaimedAt: number;
}

export interface HeistTargetSpec {
  id: string;
  name: string;
  kind: 'shop' | 'house';
  difficulty: 'Kolay' | 'Orta' | 'Zor';
  minLoot: number;
  maxLoot: number;
  durationSec: number;
  cooldownSec: number;
  heatStars: 1 | 2 | 3;
  repPenalty: number;
  x: number;
  z: number;
  description: string;
}

export interface PlayerGangState {
  name: string;
  color: string;
  motto: string;
  members: number;
  hqLevel: number;
  foundedAt: number;
}

export interface BankLoanState {
  principal: number;
  remaining: number;
  interestRatePct: number;
  takenAtDay: number;
  installmentAmount: number;
}

export interface CareerPathSpec {
  id: CareerPathId;
  name: string;
  badge: string;
  description: string;
  perkLabel: string;
  businessIncomeMult: number;
  jobRewardMult: number;
  activityRewardMult: number;
  bailDiscountPct: number;
}

export interface JobGigSpec {
  id: string;
  title: string;
  category: string;
  durationSec: number;
  rewardMoney: number;
  rewardXp: number;
  reputationGain: number;
  energyCost: number;
  cooldownSec: number;
  x: number;
  z: number;
  description: string;
}

export interface FishSpec {
  id: string;
  name: string;
  rarity: 'Yaygın' | 'Nadir' | 'Efsane';
  value: number;
  xp: number;
  weightKg: string;
  color: string;
}

export interface NeighborhoodEventInfo {
  id: string;
  title: string;
  description: string;
  bonusLabel: string;
  shopDiscountPct: number;
  jobBonusPct: number;
  fishBonusPct: number;
  businessBonusPct: number;
}

export interface GameSettings {
  masterVolume: number;
  sfxVolume: number;
  engineVolume: number;
  ambientVolume?: number;
  musicVolume?: number;
  muted: boolean;
  trafficDensity: 'low' | 'medium' | 'high';
  timeMode: TimeOfDayMode;
  weatherMode: WeatherMode;
  seasonMode?: 'auto' | SeasonId;
  graphicsQuality: GraphicsQuality;
  shadowQuality?: ShadowQuality;
  viewDistance?: ViewDistanceMode;
  targetFps?: 30 | 60;
  steeringSensitivity: number;
  cameraSensitivity?: number;
  vibrationEnabled?: boolean;
  showFpsCounter?: boolean;
  showSubtitles?: boolean;
  suspensionMode: SuspensionMode;
  cameraShake: boolean;
  steeringControlStyle: SteeringControlStyle;
  cameraMode: CameraMode;
}

export interface MissionObjective {
  id: string;
  title: string;
  description: string;
  giver: string;
  type: 'delivery' | 'timetrial' | 'cleanride' | 'repair_run' | 'race' | 'mechanic' | 'taxi';
  rewardMoney: number;
  rewardXp: number;
  isChain: boolean;
  chainOrder?: number;
  timeLimitSec?: number;
  targetDistanceM?: number;
  waypoints: Array<{ x: number; z: number; label: string }>;
}

export interface DiscoveryZone {
  id: string;
  name: string;
  description: string;
  x: number;
  z: number;
  radius: number;
  rewardMoney: number;
  rewardXp: number;
}

export interface SpeedTrapZone {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  limitKmh: number;
  isHighway: boolean;
}

export interface DailyTaskSpec {
  id: string;
  title: string;
  target: number;
  unit: string;
  rewardMoney: number;
  rewardXp: number;
  metric: 'missions' | 'distance_m' | 'wheelie_s' | 'repairs';
}

export interface AchievementSpec {
  id: string;
  title: string;
  description: string;
  rewardMoney: number;
}

export interface PlayerStats {
  totalDeliveries: number;
  totalRacesWon: number;
  totalRepairsDone: number;
  maxSpeedReachedKmh: number;
  totalWheelieSeconds: number;
  nearMissCount?: number;
  bestJumpSec?: number;
  bestWheelieSec?: number;
  bestStoppieSec?: number;
  totalBonusMoneyEarned?: number;
  speedTrapRecords?: Record<string, number>;
}

export interface SaveData {
  version: number;
  playerId?: string;
  playerName: string;
  money: number;
  xp: number;
  level: number;
  ownedBikeIds: string[];
  activeBikeId: string;
  bikeModsById: Record<string, BikeMods>;
  bikeFuelById: Record<string, number>; // 0..100
  bikeHealthById: Record<string, number>; // 0..100
  clothing: ClothingConfig;
  ownedClothingIds: string[];
  ownedHouseIds: string[];
  activeHouseId: string | null;
  houseDecorById: Record<string, HouseDecor>;
  houseCoopById: Record<string, HouseCoopState>;
  birdFeedCount: number;
  garageTheme: GarageTheme;
  ownedGarageThemes: GarageTheme[];
  discoveredZoneIds: string[];
  completedChainMissionIds: string[];
  bestRaceTimesSec: Record<string, number>;
  dailyReward: {
    lastClaimDate: string | null;
    streak: number;
  };
  dailyTasks: {
    dateKey: string;
    progress: Record<string, number>;
    claimedIds: string[];
  };
  weeklyGoal: {
    weekKey: string;
    completedCount: number;
    targetCount: number;
    claimed: boolean;
  };
  unlockedAchievementIds: string[];
  stats: PlayerStats;
  totalMissionsCompleted: number;
  totalDistanceKm: number;
  bankBalance: number;
  inventory: Record<string, number>;
  acceptedNpcQuestIds: string[];
  completedNpcQuestIds: string[];
  npcQuestFlags: Record<string, boolean>;
  ownedHairStyles: HairStyleId[];
  dayNumber?: number;
  reputation?: number;
  health?: number;
  characterId?: 'kara_cemil' | 'custom';
  /** Set once the old default outfit has been moved to the Reis look */
  reisLook?: boolean;
  motoTaxiCompleted?: number;
  courierCompletedCount?: number;
  heistCompletedCount?: number;
  heistCooldowns?: Record<string, number>;
  gangRaidsCompleted?: number;
  gangCooldowns?: Record<string, number>;
  gangReputation?: number;
  collectedSecretIds?: string[];
  starterQuestStep?: number;
  starterQuestRewardedSteps?: number[];
  ownedBusinessIds?: string[];
  businessLastCollectAt?: number;
  heistStoryDone?: number;
  turfControl?: Record<string, TurfDistrictState>;
  arrestCount?: number;
  totalHeistLoot?: number;
  totalBusinessEarned?: number;
  gang?: PlayerGangState | null;
  loan?: BankLoanState | null;
  careerPath?: CareerPathId;
  jobCooldowns?: Record<string, number>;
  fishCaughtCount?: number;
  activitiesWon?: number;
  totalJobsEarned?: number;
  totalActivitiesEarned?: number;
  defne?: DefneMemoryState;
  phone?: PhoneState;
  settings: GameSettings;
}

export interface MotoTaxiSpot {
  id: string;
  label: string;
  x: number;
  z: number;
}

export interface MotoTaxiOffer {
  id: string;
  customerName: string;
  pickupId: string;
  pickupLabel: string;
  pickupPos: { x: number; z: number };
  destId: string;
  destLabel: string;
  destPos: { x: number; z: number };
  distanceM: number;
  etaSec: number;
  fare: number;
}

export interface MotoTaxiState {
  phase: 'pickup' | 'dropoff';
  offer: MotoTaxiOffer;
  paid: boolean;
}

export type DefneStage =
  | 'ilk_tanisma'
  | 'arkadaslik'
  | 'yakinlasma'
  | 'ozel_sohbet'
  | 'bulusma'
  | 'sevgili';

export interface DefneDateSpot {
  id: string;
  label: string;
  x: number;
  z: number;
  moodLine: string;
  scoreGain: number;
}

export interface DefneMemoryState {
  met: boolean;
  score: number; // 0..100
  stage: DefneStage;
  hasPhoneNumber: boolean;
  talkCount: number;
  datesCompleted: number;
  ridesCompleted: number;
  lastChoiceId: string | null;
  lastInteractionDay: number;
  mood: 'sakin' | 'mutlu' | 'merakli' | 'ozlemis' | 'romantik';
  activeDateSpotId: string | null;
  proactiveMsgCount: number;
}

export interface PhoneContact {
  id: string;
  name: string;
  role: string;
  number: string;
  avatarColor: string;
  isDefne?: boolean;
  isTaxi?: boolean;
}

export interface PhoneMessage {
  id: string;
  contactId: string;
  sender: 'me' | 'them';
  text: string;
  timeLabel: string;
  read: boolean;
  timestamp: number;
}

export interface PhoneGalleryItem {
  id: string;
  dataUrl: string;
  caption: string;
  timeLabel: string;
  createdAt: number;
}

export interface BankTransaction {
  id: string;
  kind:
    | 'deposit'
    | 'withdraw'
    | 'taxi'
    | 'reward'
    | 'business'
    | 'turf'
    | 'heist'
    | 'bail'
    | 'loan'
    | 'loan_pay'
    | 'job'
    | 'activity'
    | 'gang';
  amount: number;
  note: string;
  timeLabel: string;
  balanceAfter: number;
}

export interface PhoneNotification {
  id: string;
  title: string;
  body: string;
  kind: 'message' | 'call' | 'bank' | 'taxi' | 'defne' | 'system';
  timeLabel: string;
  read: boolean;
}

export interface PhoneState {
  contacts: PhoneContact[];
  messages: PhoneMessage[];
  gallery: PhoneGalleryItem[];
  bankTransactions: BankTransaction[];
  notifications: PhoneNotification[];
  recentCalls: Array<{
    id: string;
    contactId: string;
    name: string;
    direction: 'incoming' | 'outgoing' | 'missed';
    durationSec: number;
    timeLabel: string;
  }>;
}

export type CameraMode = 'third' | 'first';

export interface InteractionPrompt {
  id: string;
  type:
    | 'garage'
    | 'modify'
    | 'fuel'
    | 'repair'
    | 'clothes'
    | 'house'
    | 'petshop'
    | 'feed_birds'
    | 'roof_enter'
    | 'roof_exit'
    | 'business_job'
    | 'mechanic_job'
    | 'bike'
    | 'tea_garden'
    | 'sit_sofa'
    | 'sleep_bed'
    | 'taxi_stand'
    | 'market'
    | 'atm'
    | 'barber'
    | 'bench_sit'
    | 'door_toggle'
    | 'doorbell'
    | 'apt_enter'
    | 'apt_exit'
    | 'npc_talk'
    | 'trash_bin'
    | 'shop_job'
    | 'moto_taxi_offer'
    | 'moto_taxi_pickup'
    | 'moto_taxi_dropoff'
    | 'defne_talk'
    | 'courier_hub'
    | 'courier_pickup'
    | 'courier_deliver'
    | 'heist_target'
    | 'heist_story'
    | 'gang_raid'
    | 'car_toggle'
    | 'secret_crate'
    | 'car_wash'
    | 'village_fountain';
  title: string;
  subtitle: string;
  actionLabel: string;
  houseId?: string;
  jobId?: string;
  benchId?: string;
  doorId?: string;
  apartmentId?: string;
  npcId?: string;
  heistId?: string;
  gangId?: string;
  carId?: string;
  secretId?: string;
  rewardMoney?: number;
  rewardXp?: number;
  footOnly?: boolean;
}

export interface HudSnapshot {
  speedKmh: number;
  rpmRatio: number;
  gear: number;
  onBike: boolean;
  nearBike: boolean;
  fuel: number;
  health?: number;
  isDead?: boolean;
  deathCause?: string;
  whistleCooldownPct?: number;
  reputation?: number;
  characterName?: string;
  activeGesture?: string | null;
  energy: number;
  hunger: number;
  thirst: number;
  isSitting: boolean;
  sittingTarget?: 'sofa' | 'bench' | null;
  isSleeping: boolean;
  isSmoking?: boolean;
  inTaxi: boolean;
  transitionFade?: number;
  bikeHealth: number;
  headlightOn: boolean;
  turnSignal: TurnSignalState;
  wheelieAngleDeg: number;
  isDrifting: boolean;
  isBurnout: boolean;
  isRevving: boolean;
  isAeroTuck?: boolean;
  isAirborne?: boolean;
  airtimeSec?: number;
  isStoppie?: boolean;
  wantedStars: number;
  wantedCooldownPct: number;
  zabitaAlert?: boolean;
  zabitaCount?: number;
  money: number;
  level: number;
  xp: number;
  nextLevelXp: number;
  cameraMode: CameraMode;
  timeLabel: string;
  dayNumber: number;
  dayPeriodLabel: string;
  weatherLabel: string;
  seasonLabel?: string;
  activeEventLabel?: string | null;
  interaction: InteractionPrompt | null;
  activeMission: {
    title: string;
    objectiveText: string;
    stepIndex: number;
    totalSteps: number;
    timeRemainingSec: number | null;
    distanceToTargetM: number;
    targetPos: { x: number; z: number } | null;
    cleanDistanceM: number;
    targetDistanceM: number;
  } | null;
  dynamicEvent: {
    title: string;
    rewardMoney: number;
    expiresInSec: number;
    missionId: string;
  } | null;
  notification: { text: string; tone: 'info' | 'success' | 'warn' | 'error'; id: number } | null;
  playerPos: { x: number; z: number; rotY: number };
  bikePos: { x: number; z: number };
  discoveredZoneIds: string[];
  comboCount?: number;
  comboLabel?: string;
  highBeamMode?: 0 | 1 | 2;
  photoMode?: boolean;
  dirtLevel?: number;
  bonusBadge?: { text: string; id: number } | null;
  motoTaxi?: {
    phase: 'pickup' | 'dropoff';
    customerName: string;
    pickupLabel: string;
    destLabel: string;
    distanceM: number;
    fare: number;
    targetPos: { x: number; z: number };
  } | null;
  defnePos?: { x: number; z: number };
  defneOnBike?: boolean;
  defneRoutineLabel?: string;
  inCar?: boolean;
  activeCarLabel?: string;
  courierState?: {
    phase: 'pickup' | 'deliver';
    itemLabel: string;
    pickupLabel: string;
    destLabel: string;
    distanceM: number;
    timeRemainingSec: number;
    rewardMoney: number;
    targetPos: { x: number; z: number };
  } | null;
  heistState?: {
    heistId: string;
    title: string;
    phase: 'cracking' | 'escape';
    progressPct: number;
    escapeDistM: number;
    escapeRequiredM: number;
    lootMoney: number;
    targetPos: { x: number; z: number };
  } | null;
  gangState?: {
    gangId: string;
    name: string;
    colorHex: string;
    phase: 'inside' | 'raiding';
    progressPct: number;
    rewardMoney: number;
    targetPos: { x: number; z: number };
  } | null;
  heistStory?: import('./heistScene').HeistHud | null;
  worldPins?: Array<{
    id: string;
    kind: 'courier_hub' | 'heist' | 'gang' | 'car';
    label: string;
    x: number;
    z: number;
    color: string;
    radius?: number;
    cooldownSec?: number;
  }>;
  unreadMessages?: number;
  incomingCall?: {
    contactId: string;
    name: string;
    number: string;
    reason: string;
    lines: string[];
  } | null;
  customWaypoint?: { x: number; z: number; label: string } | null;
  starterQuest?: {
    step: number;
    total: number;
    label: string;
    targetPos: { x: number; z: number } | null;
    rewardMoney: number;
  } | null;
  fps?: number;
  showFpsCounter?: boolean;
  showSubtitles?: boolean;
  activeHeist?: {
    id: string;
    name: string;
    progressPct: number;
    remainingSec: number;
    heatStars: 1 | 2 | 3;
  } | null;
  jail?: {
    active: boolean;
    remainingSec: number;
    totalSec: number;
    bailAmount: number;
    reason: string;
  } | null;
}

export interface InputState {
  moveX: number; // -1..1 (joystick/steering)
  moveY: number; // -1..1 (joystick Y for walking)
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  wheelie: boolean;
  burnout?: boolean;
  rev?: boolean;
  aeroTuck?: boolean;
  jump: boolean;
  sprint: boolean;
  slowWalk?: boolean;
  interactJustPressed: boolean;
  toggleMountJustPressed: boolean;
  headlightJustPressed: boolean;
  cameraJustPressed: boolean;
  signalLeftJustPressed: boolean;
  signalRightJustPressed: boolean;
  punchJustPressed?: boolean;
  kickJustPressed?: boolean;
  whistleJustPressed?: boolean;
  inhale?: boolean;
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY: number;
  bikeOnly?: boolean;
  disabled?: boolean;
  tag?: string;
}
