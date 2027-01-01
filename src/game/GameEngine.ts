import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { MahalleAIManager } from './ai';
import { GameAudioEngine } from './audio';
import {
  recordFreezeEvent,
  recordLiveError,
  setErrorContextScreen,
} from './errorReporter';
import {
  ACHIEVEMENTS,
  CAREER_PATHS,
  DEFAULT_BIKE_MODS,
  DEFAULT_HOUSE_DECOR,
  DEFNE_PROFILE,
  DISCOVERY_ZONES,
  getActiveNeighborhoodEvent,
  HEIST_TARGETS,
  HOUSES,
  MOTO_TAXI_CUSTOMER_NAMES,
  MOTO_TAXI_SPOTS,
  MOTORCYCLES,
  SEASONS,
  SPEED_TRAPS,
  STORY_CHAPTERS,
  xpForNextLevel,
} from './config';
import { GarageShowroom, GarageStageBounds } from './garageShowroom';
import { MissionManager } from './missions';
import { WorldSystemsManager } from './worldSystems';
import { OpenWorldExpansion } from './openWorldExpansion';
import { HeistEvent, HeistScene } from './heistScene';
import {
  buildCharacterModel,
  buildMotorcycleModel,
  CharacterRig,
  MotorcycleRig,
} from './models';
import { attachPlayerModel } from './playerModel';
import {
  BikePhysicsState,
  findNearestSafeRoadPos,
  PlayerPhysicsState,
  resolveCircleAABB,
  stepCharacterPhysics,
  stepMotorcyclePhysics,
} from './physics';
import {
  applyXpGain,
  getTodayKey,
  getWeekKey,
  loadResumeSnapshot,
  writeResumeSnapshot,
  writeSaveData,
} from './storage';
import { NetAnimState } from './netProtocol';
import { createContactShadowTexture, createHeadlightGroundPoolTexture } from './textures';
import {
  BikeMods,
  CameraMode,
  ClothingConfig,
  GameScreen,
  GarageCameraPreset,
  HudSnapshot,
  InputState,
  InteractionPrompt,
  MotoTaxiOffer,
  MotoTaxiState,
  SaveData,
  SeasonId,
  TurnSignalState,
} from './types';
import { buildNeighborhoodWorld, getSurfaceType, groundHeightAt, NeighborhoodWorld } from './world';

// Pre-allocated math helpers for zero-GC render loop
const _camTarget = new THREE.Vector3();
const _camDesiredPos = new THREE.Vector3();
const _skyColor = new THREE.Color();
const _fogColor = new THREE.Color();
const _daySky = new THREE.Color(0x87ceeb);
const _eveSky = new THREE.Color(0xfb923c);
const _nightSky = new THREE.Color(0x0f172a);
const _daySunColor = new THREE.Color(0xfffbeb);
const _eveSunColor = new THREE.Color(0xfdba74);
const _nightSunColor = new THREE.Color(0x64748b);
const _weatherSkyTint = new THREE.Color(0x475569);
const _gripWorldL = new THREE.Vector3();
const _gripWorldR = new THREE.Vector3();
const _gripAxisL = new THREE.Vector3();
const _gripAxisR = new THREE.Vector3();

interface SmokeParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private frameId = 0;
  private disposed = false;
  private contextLost = false;

  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private sunDisc: THREE.Mesh;
  private sunDiscMat: THREE.MeshBasicMaterial;
  private headlightBeamMesh: THREE.Mesh;
  private headlightBeamMat: THREE.MeshBasicMaterial;
  private headlightPoolMesh: THREE.Mesh;
  private headlightPoolMat: THREE.MeshBasicMaterial;
  private headlightPoolTex: THREE.Texture;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private useBloom = false;
  private lastIsNight = false;
  private contactTex: THREE.Texture;
  private envTex: THREE.Texture | null = null;

  private world: NeighborhoodWorld;
  private ai: MahalleAIManager;
  private missions: MissionManager;
  private worldSystems: WorldSystemsManager;
  private openWorld: OpenWorldExpansion;
  private heistScene!: HeistScene;
  public audio: GameAudioEngine;

  private saveData: SaveData;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onScreenRequest: (screen: GameScreen) => void;
  private onSaveChange: (save: SaveData) => void;
  private lastCharAnimState: NetAnimState = 'idle';

  private screen: GameScreen = 'title';
  private cameraMode: CameraMode = 'third';
  private cameraYaw = 0;
  private freeCamYaw = 0;
  private cameraPitch = 0.32;
  private cameraManualOffset = 0;
  private camTransitionTimer = 0;
  private fpBobPhase = 0;
  private fpBobAmp = 0;
  private camDragPointerId: number | null = null;
  private camDragLastX = 0;
  private camDragLastY = 0;
  private camDragStartX = 0;
  private camDragStartY = 0;
  private camDragStartTime = 0;
  private camIdleTimer = 0;
  private cameraShake = 0;
  private headlightOn = true;
  private turnSignal: TurnSignalState = 'off';
  private signalBlinkTimer = 0;
  private signalPrevLit = false;
  private signalPeakSteer = 0;
  private mountBlendTimer = 0;
  private timeOfDay = 0.38; // 0..1 (0.25=morning, 0.5=noon, 0.75=evening, 0/1=night)
  private dayNumber = 1;
  private energy = 100;
  private hunger = 100;
  private thirst = 100;
  private health = 100;
  private isDead = false;
  private deathCause = '';
  private respawnGraceTimer = 0;
  private whistleCooldown = 0;
  private readonly whistleCooldownDur = 3.5;
  private reputation = 25;
  private lowHealthWarned = false;
  private lowHungerWarned = false;
  private lowThirstWarned = false;
  private isSitting = false;
  private sittingHouseId: string | null = null;
  private sittingBenchId: string | null = null;
  private isSleeping = false;
  private sleepTimer = 0;
  private sleepMidApplied = false;
  private sleepHouseId: string | null = null;
  private lampBlend = 0;
  private activeNpcId: string | null = null;
  private barberPreviewActive = false;
  private barberPreviewYaw = 0;
  private barberSavedCamPos = new THREE.Vector3();
  private barberSavedCamQuat = new THREE.Quaternion();
  private barberSavedFov = 58;
  private clothingPreviewActive = false;
  private clothingPreviewYaw = 0.28;
  private clothingPreviewTargetYaw = 0.28;
  private clothingPreviewDist = 2.7;
  private clothingPreviewTargetDist = 2.7;
  private clothingPreviewFocus: 'full' | 'upper' | 'lower' | 'shoes' | 'head' = 'full';
  private clothingSavedCamPos = new THREE.Vector3();
  private clothingSavedCamQuat = new THREE.Quaternion();
  private clothingSavedFov = 58;
  private clothingStageBounds: GarageStageBounds = {
    centerXRatio: 0.5,
    centerYRatio: 0.48,
    widthRatio: 0.9,
    heightRatio: 0.65,
  };
  private clothingFillLight!: THREE.DirectionalLight;
  private tossAnimTimer = 0;
  private standUpAnimTimer = 0;
  private doorAnimTimer = 0;
  private shopJobCooldowns: Record<string, number> = {};
  private prevPlayerRotY = 0;
  private isSmoking = false;
  private smokeTimeSec = 0;
  private smokeLifeRemainingSec = 0;
  private readonly smokeDurationSec = 95;
  private readonly smokeLightingDur = 1.55;
  private smokeLightingTimer = 0;
  private smokeCharge = 0;
  private smokeExhaleRemaining = 0;
  private smokeRingPulse = 0;
  private smokeAshFlickPulse = 0;
  private smokeRingCooldown = 0;
  private smokeWispTimer = 0;
  private smokeExhaleTimer = 0;
  private smokeWasExhaling = false;
  private smokeWasInhaling = false;
  private cigTipWorld = new THREE.Vector3();
  private mouthWorld = new THREE.Vector3();
  private cigSmokePool: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    baseScale: number;
    growScale: number;
    baseOpacity: number;
    curlPhase: number;
  }> = [];
  private smokeRingPool: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    baseScale: number;
    growScale: number;
    baseOpacity: number;
    wobblePhase: number;
    baseRotY: number;
  }> = [];
  private cigAshPool: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }> = [];
  private transitionFade = 0;
  private transitionTargetApt: { x: number; y: number; z: number; rotY: number; msg: string } | null = null;
  private transitionApplied = false;
  private lowEnergyWarned = false;
  private saveErrorWarned = false;

  private playerRig: CharacterRig;
  private bikeRig: MotorcycleRig;
  private pillionTaxiRig!: CharacterRig;
  private pillionDefneRig!: CharacterRig;
  private pillionAnchor = new THREE.Group();
  private lastRenderMs = 0;
  private inTaxi = false;
  private inCar = false;
  private taxiMissionIndex = 0;
  private motoTaxi: MotoTaxiState | null = null;
  private defneOnBike = false;
  private phoneOpen = false;
  private customWaypoint: { x: number; z: number; label: string } | null = null;
  private onMotoTaxiOfferCb: ((offer: MotoTaxiOffer) => void) | null = null;
  private onDefneTalkCb: (() => void) | null = null;
  private onPhoneToggleCb: (() => void) | null = null;
  private onMotoTaxiCompleteCb: ((fare: number, customerName: string, destLabel: string) => void) | null = null;
  private currentBikeMeshId: string;
  private garageShowroom: GarageShowroom | null = null;

  private playerState: PlayerPhysicsState;
  private bikeState: BikePhysicsState;

  private aeroTuckToggled = false;
  private highBeamMode: 0 | 1 | 2 = 1;
  private photoMode = false;
  private dirtLevel = 0;
  private bonusBadge: { text: string; id: number } | null = null;
  private bonusBadgeTimer = 0;
  private bonusSeq = 1;
  private static readonly MOUNT_ANIM_DURATION = 1.8;
  private mountAnimTimer = 0;
  private mountAnimKind: 'mount' | 'dismount' | null = null;
  private mountFoleyStage = 0;
  private wasOnFootGrounded = true;
  private mountSideSign = -1; // -1 = left side of bike (classic), +1 = right side
  private dismountStartX = 0;
  private dismountStartY = 0;
  private dismountStartZ = 0;
  private wheelieHoldSec = 0;
  private stoppieHoldSec = 0;
  private prevAirborne = false;
  private lastAirtimeSec = 0;
  private driftBonusTimer = 0;
  private input: InputState = {
    moveX: 0,
    moveY: 0,
    throttle: false,
    brake: false,
    drift: false,
    wheelie: false,
    aeroTuck: false,
    jump: false,
    sprint: false,
    interactJustPressed: false,
    toggleMountJustPressed: false,
    headlightJustPressed: false,
    cameraJustPressed: false,
    signalLeftJustPressed: false,
    signalRightJustPressed: false,
    punchJustPressed: false,
    kickJustPressed: false,
  };
  private attackKind: 'punch' | 'kick' | null = null;
  private attackElapsed = 0;
  private attackDuration = 0.32;
  private attackImpactDone = false;
  private attackVariant = 0;
  private punchComboStep = 0;
  private kickComboStep = 0;
  private comboResetTimer = 0;
  private queuedAttack: 'punch' | 'kick' | null = null;
  private hitstopTimer = 0;
  private playerStaggerTimer = 0;
  private playerStaggerDuration = 0.38;
  private playerStaggerVx = 0;
  private playerStaggerVz = 0;
  private comboCount = 0;
  private comboLabel = '';
  private comboHudTimer = 0;
  private keys = new Set<string>();
  private touchInput: Partial<InputState> = {};

  private smokePool: SmokeParticle[] = [];
  private impactRingPool: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private smokeTimer = 0;
  private exhaustSmokeTimer = 0;
  private skidPool: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private skidTimer = 0;
  private skidCursor = 0;
  private prevThrottle = false;
  private prevBurnout = false;
  private prevRevving = false;
  private revLimiterPopTimer = 0;
  private prevGear = 1;
  private lastRpmRatio = 0;
  private backfireFlash = 0;

  private rainPoints: THREE.Points;
  private rainPositions: Float32Array;
  private snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private weatherTimer = 0;
  private currentWeather: 'clear' | 'cloudy' | 'rain' | 'fog' | 'snow' = 'clear';
  private trafficLightTimer = 0;

  private currentFps = 60;
  private fpsAccum = 0;
  private fpsFrames = 0;

  private activeHeist: {
    id: string;
    name: string;
    elapsedSec: number;
    durationSec: number;
    heatStars: 1 | 2 | 3;
    rewardMin: number;
    rewardMax: number;
    cooldownSec: number;
    x: number;
    z: number;
  } | null = null;
  private jailState: {
    remainingSec: number;
    totalSec: number;
    bailAmount: number;
    reason: string;
  } | null = null;

  private dynamicEvent: HudSnapshot['dynamicEvent'] = null;
  private dynamicEventCooldown = 38;
  private wheelieAccumSec = 0;

  private previewActive = false;
  private titleOrbitAngle = 0.4;

  private notification: HudSnapshot['notification'] = null;
  private notificationTimer = 0;
  private notifSeq = 1;
  private hudEmitAccum = 0;
  private lastTimeMs = 0;
  private saveAccum = 0;
  private saveDirty = false;
  private isCheckingAchievements = false;
  private speedTrapCooldowns = new Map<string, number>();
  private lowFpsAccum = 0;
  private fpsAdjustedDown = false;
  private shadowDisabledByFps = false;
  private drawDistanceReducedByFps = false;
  private resolutionReducedByFps = false;
  private tickErrorCount = 0;
  private resizeObserver: ResizeObserver | null = null;
  private resizeTimers: number[] = [];
  private lastViewportW = 0;
  private lastViewportH = 0;
  private lastRenderErrorMs = 0;

  constructor(
    container: HTMLElement,
    initialSave: SaveData,
    callbacks: {
      onHudUpdate: (hud: HudSnapshot) => void;
      onScreenRequest: (screen: GameScreen) => void;
      onSaveChange: (save: SaveData) => void;
    }
  ) {
    this.container = container;
    this.saveData = this.cloneSave(initialSave);
    this.cameraMode = initialSave.settings.cameraMode === 'first' ? 'first' : 'third';
    this.cameraPitch = this.cameraMode === 'first' ? 0.02 : 0.32;
    this.dayNumber = Math.max(1, Math.floor(initialSave.dayNumber ?? 1));
    this.health = Math.max(1, Math.min(100, initialSave.health ?? 100));
    this.reputation = Math.max(0, Math.min(1000, initialSave.reputation ?? 25));
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onScreenRequest = callbacks.onScreenRequest;
    this.onSaveChange = callbacks.onSaveChange;
    this.audio = new GameAudioEngine(initialSave.settings);

    this.isMobile =
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && window.innerWidth < 1200);

    // Detect software WebGL cleanly
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    const maxDpr = this.getTargetMaxDpr(initialSave.settings.graphicsQuality);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr));
    const initSize = this.getViewportSize();
    this.lastViewportW = initSize.w;
    this.lastViewportH = initSize.h;
    this.renderer.setSize(initSize.w, initSize.h, false);
    const initShadowMode = initialSave.settings.shadowQuality ?? 'normal';
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl &&
      initialSave.settings.graphicsQuality !== 'low' &&
      initShadowMode !== 'off';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Scene & Studio Environment IBL
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0x87ceeb, 0.0038);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      this.scene.environmentIntensity = 0.85;
      pmrem.dispose();
    } catch {
      this.envTex = null;
      // Fallback safely to directional + hemisphere outdoor lighting
    }

    const initFar = this.isMobile
      ? (initialSave.settings.viewDistance === 'near' ? 300 : initialSave.settings.viewDistance === 'far' ? 520 : 420)
      : (initialSave.settings.viewDistance === 'near' ? 420 : initialSave.settings.viewDistance === 'far' ? 860 : 640);
    this.camera = new THREE.PerspectiveCamera(
      62,
      initSize.w / Math.max(1, initSize.h),
      0.35,
      initFar
    );

    // Warm/cool 3-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x64748b, 0.84);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.58);
    this.sunLight.position.set(48, 72, 34);
    this.sunLight.castShadow = this.renderer.shadowMap.enabled;
    const shadowRes =
      !this.isMobile &&
      (initialSave.settings.graphicsQuality === 'ultra' || initShadowMode === 'high')
        ? 1024
        : 512;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 155;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cool sky rim light (no shadow map — crisp silhouette separation on bikes & characters)
    this.rimLight = new THREE.DirectionalLight(0xbae6fd, 0.48);
    this.rimLight.position.set(-48, 36, -34);
    this.scene.add(this.rimLight);

    // Lightweight front fill light active only during Barber/Wardrobe 3D previews
    this.clothingFillLight = new THREE.DirectionalLight(0xfff8eb, 1.15);
    this.clothingFillLight.visible = false;
    this.scene.add(this.clothingFillLight);
    this.scene.add(this.clothingFillLight.target);

    // Celestial Sun / Moon Disc
    this.sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: false });
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(7.5, 16, 12), this.sunDiscMat);
    this.scene.add(this.sunDisc);

    // Subtle volumetric additive headlight cone (active at night/rain)
    const beamGeo = new THREE.ConeGeometry(1.45, 9.5, 18, 1, true);
    beamGeo.translate(0, -4.75, 0);
    beamGeo.rotateX(-Math.PI / 2);
    this.headlightBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.headlightBeamMesh = new THREE.Mesh(beamGeo, this.headlightBeamMat);
    this.headlightBeamMesh.position.set(0, 0, 0);
    this.headlightBeamMesh.rotation.x = 0.08;
    this.headlightBeamMesh.visible = false;

    // Ground-projected asphalt headlight pool (bright cool xenon glow at night, zero extra shader light cost)
    this.headlightPoolTex = createHeadlightGroundPoolTexture();
    this.headlightPoolMat = new THREE.MeshBasicMaterial({
      map: this.headlightPoolTex,
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const poolGeo = new THREE.PlaneGeometry(5.6, 11.5);
    poolGeo.rotateX(-Math.PI / 2);
    poolGeo.translate(0, 0, 5.75);
    this.headlightPoolMesh = new THREE.Mesh(poolGeo, this.headlightPoolMat);
    this.headlightPoolMesh.visible = false;
    this.scene.add(this.headlightPoolMesh);

    // Render directly without full-screen bloom post-processing to eliminate GPU stalls and memory spikes
    this.useBloom = false;

    this.contactTex = createContactShadowTexture();
    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    // Build World
    this.world = buildNeighborhoodWorld(maxAniso, initialSave.settings.graphicsQuality, this.contactTex);
    this.scene.add(this.world.group);

    // AI & Missions
    this.ai = new MahalleAIManager(
      this.world.trafficLoops,
      this.world.pedestrianLoops,
      this.world.colliders,
      this.contactTex,
      initialSave.settings.trafficDensity
    );
    this.scene.add(this.ai.root);

    this.missions = new MissionManager();
    this.scene.add(this.missions.beaconGroup);

    this.worldSystems = new WorldSystemsManager(this.world.colliders, this.contactTex);
    this.scene.add(this.worldSystems.root);
    this.scene.add(this.worldSystems.parcelMesh);

    this.openWorld = new OpenWorldExpansion(this.world.colliders);
    // Boş arsa araması için tüm dünya çarpışmaları eklendikten sonra kurulmalı.
    this.heistScene = new HeistScene(
      this.world.colliders,
      (e) => this.handleHeistEvent(e),
      (clothing, look) => buildCharacterModel(clothing, this.contactTex, true, look)
    );
    this.scene.add(this.heistScene.root);
    this.scene.add(this.openWorld.root);

    // Spawn Player & Active Motorcycle near Yıldız Bakkal / Central Ave
    this.playerState = {
      x: -4,
      y: 0,
      z: -14,
      vx: 0,
      vy: 0,
      vz: 0,
      rotY: 0,
      grounded: true,
      onBike: true,
      fallTimer: 0,
    };
    this.bikeState = {
      x: -2.6,
      y: 0,
      z: -14,
      vx: 0,
      vz: 0,
      vy: 0,
      rotY: 0,
      speed: 0,
      steerAngle: 0,
      leanAngle: 0,
      wheelieAngle: 0,
      wheelieVel: 0,
      suspensionOffset: 0,
      suspensionVel: 0,
      frontComp: 0,
      frontCompVel: 0,
      rearComp: 0,
      rearCompVel: 0,
      pitchAngle: 0,
      wheelSpin: 0,
      rearWheelSpin: 0,
      isDrifting: false,
      isBurnout: false,
      driftIntensity: 0,
      grounded: true,
      tippedOver: false,
      tipTimer: 0,
      cleanRideAccumM: 0,
    };

    const spec = this.getActiveBikeSpec();
    const mods = this.getActiveBikeMods();
    this.currentBikeMeshId = spec.id;

    this.playerRig = buildCharacterModel(initialSave.clothing, this.contactTex);
    const playerRig = this.playerRig;
    // Motor gecisinde kok sahneden bir anligina cikabilir; imha kontrolu icin bayrak kullan
    let rigDisposed = false;
    const disposeRig = playerRig.dispose;
    playerRig.dispose = () => {
      rigDisposed = true;
      disposeRig?.();
    };
    attachPlayerModel(playerRig, () => rigDisposed);
    this.bikeRig = buildMotorcycleModel(spec.bikeClass, mods, this.contactTex, !this.isSoftwareGl, spec.id);
    this.scene.add(this.bikeRig.root);
    this.bikeRig.headlightBeamAnchor.add(this.headlightBeamMesh);
    this.bikeRig.riderSeatAnchor.add(this.playerRig.root);
    this.playerRig.root.position.set(0, 0, 0);
    const spot = this.heistScene.vanSpot;
    const van = spot ? this.worldSystems.addHeistVan(spot.x, spot.z, spot.rotY) : null;
    this.heistScene.attach(this.playerRig, van);

    // Pillion passenger anchor seated flush & centered on every motorcycle rear passenger pad
    this.pillionAnchor.position.set(0, 0.035, -0.3);
    this.pillionTaxiRig = buildCharacterModel(
      {
        jacketStyle: 'hoodie',
        jacketColor: '#2563eb',
        pantsColor: '#1f2937',
        shoeColor: '#e2e8f0',
        helmetType: 'none',
        helmetColor: '#111827',
        sunglasses: false,
        hairStyle: 'wavy',
        hairColor: '#3b2416',
      },
      this.contactTex,
      true,
      { faceVariant: 1, hairStyle: 'wavy', hairColor: '#3b2416', skinColor: '#e5b89a' }
    );
    this.pillionTaxiRig.root.visible = false;
    this.pillionAnchor.add(this.pillionTaxiRig.root);

    this.pillionDefneRig = buildCharacterModel(
      {
        jacketStyle: 'trench',
        jacketColor: '#047857',
        innerShirtColor: '#fef3c7',
        pantsStyle: 'slim',
        pantsColor: '#1f2937',
        shoeStyle: 'loafer',
        shoeColor: '#451a03',
        helmetType: 'none',
        helmetColor: '#111827',
        sunglasses: false,
        hairStyle: 'wavy',
        hairColor: '#6b341c',
      },
      this.contactTex,
      true,
      { faceVariant: 3, hairStyle: 'wavy', hairColor: '#6b341c', skinColor: '#f1ccb0', heightScale: 0.96, buildScale: 0.91 }
    );
    const pScarfMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 });
    const pScarf = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.036, 8, 16), pScarfMat);
    pScarf.rotation.x = Math.PI / 2;
    pScarf.position.set(0, 1.43, 0.01);
    this.pillionDefneRig.root.add(pScarf);
    this.pillionDefneRig.root.visible = false;
    this.pillionAnchor.add(this.pillionDefneRig.root);

    this.bikeRig.riderSeatAnchor.add(this.pillionAnchor);

    // Dead outdoor taxiRig removed (Moto-Taksi runs directly on the player's motorcycle)

    // Pooled smoke particles (expanded for thick standing burnout clouds)
    const smokeGeo = new THREE.SphereGeometry(0.22, 6, 6);
    const smokeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.45 });
    for (let i = 0; i < 56; i++) {
      const m = new THREE.Mesh(smokeGeo, smokeMat.clone());
      m.visible = false;
      this.scene.add(m);
      this.smokePool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.9 });
    }

    // Dedicated lightweight rising cigarette wisp & exhale plume pool (zero-GC, soft fade)
    const cigSmokeGeo = new THREE.SphereGeometry(0.055, 6, 5);
    const cigSmokeMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    for (let i = 0; i < 48; i++) {
      const cm = new THREE.Mesh(cigSmokeGeo, cigSmokeMat.clone());
      cm.visible = false;
      this.scene.add(cm);
      this.cigSmokePool.push({
        mesh: cm,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1.6,
        baseScale: 0.22,
        growScale: 1.1,
        baseOpacity: 0.26,
        curlPhase: i * 0.9,
      });
    }

    // Tiny falling cigarette ash fleck pool (triggered on manual/periodic wrist flicks)
    const cigAshGeo = new THREE.BoxGeometry(0.011, 0.008, 0.011);
    const cigAshMat = new THREE.MeshBasicMaterial({
      color: 0x71717a,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 14; i++) {
      const am = new THREE.Mesh(cigAshGeo, cigAshMat.clone());
      am.visible = false;
      this.scene.add(am);
      this.cigAshPool.push({
        mesh: am,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.9,
      });
    }

    // Pooled 3D torus smoke rings (O-rings) blown forward from mouth on U / Çember
    const smokeRingGeo = new THREE.TorusGeometry(0.052, 0.014, 8, 22);
    const smokeRingBaseMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (let i = 0; i < 12; i++) {
      const sr = new THREE.Mesh(smokeRingGeo, smokeRingBaseMat.clone());
      sr.visible = false;
      this.scene.add(sr);
      this.smokeRingPool.push({
        mesh: sr,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 3.1,
        baseScale: 0.55,
        growScale: 2.8,
        baseOpacity: 0.42,
        wobblePhase: i * 1.15,
        baseRotY: 0,
      });
    }

    // Pooled expanding impact shockwave rings for crisp punch/kick contact feedback
    const ringGeo = new THREE.RingGeometry(0.12, 0.28, 18);
    const ringBaseMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < 8; i++) {
      const rm = new THREE.Mesh(ringGeo, ringBaseMat.clone());
      rm.visible = false;
      this.scene.add(rm);
      this.impactRingPool.push({ mesh: rm, life: 0, maxLife: 0.22 });
    }

    // Pooled dark rubber tire skid marks for burnout & drift
    const skidGeo = new THREE.PlaneGeometry(0.24, 0.62);
    skidGeo.rotateX(-Math.PI / 2);
    const skidBaseMat = new THREE.MeshBasicMaterial({
      color: 0x0b0f17,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (let i = 0; i < 48; i++) {
      const sm = new THREE.Mesh(skidGeo, skidBaseMat.clone());
      sm.visible = false;
      this.scene.add(sm);
      this.skidPool.push({ mesh: sm, life: 0, maxLife: 14 });
    }

    // Lightweight pooled rain particle cloud
    const rainCount = 240;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 32;
      this.rainPositions[i * 3 + 1] = Math.random() * 14;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.14,
      transparent: true,
      opacity: 0.62,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    this.scene.add(this.rainPoints);

    // Lightweight pooled snow particle cloud (200 flakes)
    const snowCount = 200;
    this.snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 34;
      this.snowPositions[i * 3 + 1] = Math.random() * 14;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.16,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.visible = false;
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);

    // Sync saved discoveries and house decors
    this.world.syncDiscoveries(initialSave.discoveredZoneIds);
    this.syncAllHouseDecors(initialSave);

    // Restore exact player/bike/needs/time position after auto-update or maintenance reload
    this.restoreResumeSnapshot();
    this.snapCameraImmediate();

    this.bindEvents();
    this.lastTimeMs = performance.now();
    this.tick();
  }

  private getViewportSize(): { w: number; h: number } {
    const rect = this.container.getBoundingClientRect();
    const vv = window.visualViewport;
    const rawW = rect.width > 1 ? rect.width : this.container.clientWidth || vv?.width || window.innerWidth || 1280;
    const rawH = rect.height > 1 ? rect.height : this.container.clientHeight || vv?.height || window.innerHeight || 720;
    return {
      w: Math.max(1, Math.round(rawW)),
      h: Math.max(1, Math.round(rawH)),
    };
  }

  private ensureBloomComposer(): void {
    if (this.composer || this.isSoftwareGl || this.isMobile) return;
    try {
      const { w, h } = this.getViewportSize();
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.28, 0.94);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    } catch {
      this.composer = null;
      this.bloomPass = null;
      this.useBloom = false;
    }
  }

  private getTargetMaxDpr(quality: 'low' | 'medium' | 'high' | 'ultra'): number {
    // Mobile fill-rate is the main GPU bottleneck in this large open world.
    // Keep pixel count bounded even when the device reports a high DPR.
    if (this.isMobile) {
      if (quality === 'low') return 0.82;
      if (quality === 'medium') return 0.9;
      if (quality === 'ultra') return 1.1;
      return 1.0;
    }
    if (quality === 'low') return 1.0;
    if (quality === 'medium') return 1.25;
    if (quality === 'ultra') return 1.75;
    return 1.5;
  }

  private getActiveBikeSpec() {
    return MOTORCYCLES.find((m) => m.id === this.saveData.activeBikeId) ?? MOTORCYCLES[0];
  }

  private getActiveBikeMods(): BikeMods {
    const spec = this.getActiveBikeSpec();
    return this.saveData.bikeModsById[spec.id] ?? DEFAULT_BIKE_MODS(spec.defaultColor);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('pagehide', this.handlePageHide);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.screen === 'playing' && !this.playerState.onBike && !this.isSitting && !this.isSleeping) {
      e.preventDefault();
      this.audio.unlock();
      this.input.kickJustPressed = true;
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.screen !== 'playing' || this.camDragPointerId !== null) return;
    if (e.button === 2 && !this.playerState.onBike && e.pointerType === 'mouse') {
      this.audio.unlock();
      this.input.kickJustPressed = true;
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.camDragPointerId = e.pointerId;
    this.camDragLastX = e.clientX;
    this.camDragLastY = e.clientY;
    this.camDragStartX = e.clientX;
    this.camDragStartY = e.clientY;
    this.camDragStartTime = performance.now();
    this.camIdleTimer = 0;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events lacking pointer capture support
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.camDragPointerId !== e.pointerId) return;
    const dx = e.clientX - this.camDragLastX;
    const dy = e.clientY - this.camDragLastY;
    this.camDragLastX = e.clientX;
    this.camDragLastY = e.clientY;
    this.camIdleTimer = 0;

    const camSens = this.saveData.settings.cameraSensitivity ?? 1.0;
    const sensX = (e.pointerType === 'touch' ? 0.0095 : 0.0068) * camSens;
    const sensY = (e.pointerType === 'touch' ? 0.0065 : 0.005) * camSens;

    if (this.playerState.onBike) {
      this.cameraManualOffset -= dx * sensX;
    } else {
      this.freeCamYaw -= dx * sensX;
    }
    if (this.cameraMode === 'first' && !this.inTaxi) {
      const minPitch = this.playerState.onBike ? -0.25 : -0.78;
      const maxPitch = this.playerState.onBike ? 0.72 : 0.78;
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * sensY, minPitch, maxPitch);
    } else {
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * sensY, -0.08, 0.82);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.camDragPointerId === e.pointerId) {
      const moved = Math.hypot(e.clientX - this.camDragStartX, e.clientY - this.camDragStartY);
      const elapsed = performance.now() - this.camDragStartTime;
      if (
        e.pointerType === 'mouse' &&
        moved < 7 &&
        elapsed < 220 &&
        this.screen === 'playing' &&
        !this.playerState.onBike &&
        !this.isSitting &&
        !this.isSleeping
      ) {
        this.audio.unlock();
        this.input.punchJustPressed = true;
      }
      this.camDragPointerId = null;
      try {
        if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
  };

  private handleOrientationChange = (): void => {
    for (const id of this.resizeTimers) {
      window.clearTimeout(id);
    }
    this.resizeTimers = [];
    this.handleResize();
    for (const delay of [80, 260, 600]) {
      this.resizeTimers.push(window.setTimeout(() => this.handleResize(), delay));
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const { w, h } = this.getViewportSize();
    const nextAspect = w / Math.max(1, h);
    const safeAspect = Number.isFinite(nextAspect) && nextAspect > 0.2 ? nextAspect : 16 / 9;
    this.lastViewportW = w;
    this.lastViewportH = h;
    this.camera.aspect = safeAspect;
    if (!this.clothingPreviewActive && !this.barberPreviewActive && this.camera.view?.enabled) {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.audio.unlock();

    if (!this.keys.has(code)) {
      if (this.phoneOpen) {
        if (code === 'Escape' || code === 'KeyN') {
          this.onPhoneToggleCb?.();
        }
        return;
      }
      if (code === 'KeyN' && this.screen === 'playing' && !this.isDead) {
        this.onPhoneToggleCb?.();
        return;
      }
      if (code === 'KeyE') this.input.interactJustPressed = true;
      if (code === 'KeyF') this.input.toggleMountJustPressed = true;
      if (code === 'KeyL') this.input.headlightJustPressed = true;
      if (code === 'KeyC') this.input.cameraJustPressed = true;
      if (code === 'KeyP' && this.screen === 'playing') {
        this.togglePhotoMode();
      }
      if (code === 'KeyX') {
        if (this.playerState.onBike && !this.inTaxi) {
          this.aeroTuckToggled = !this.aeroTuckToggled;
          this.notify(
            this.aeroTuckToggled ? 'Yatış Modu Açık (+%15 Hız, +%12 İvme)' : 'Yatış Modu Kapalı',
            'info'
          );
        }
      }
      if (code === 'KeyV' && !this.playerState.onBike) {
        this.input.kickJustPressed = true;
      }
      if (code === 'KeyJ' || (code === 'KeyQ' && !this.playerState.onBike)) this.input.punchJustPressed = true;
      if (code === 'KeyK' && !this.playerState.onBike) {
        this.input.kickJustPressed = true;
      }
      if (code === 'KeyT' && this.screen === 'playing' && !this.isSleeping && !this.transitionTargetApt) {
        this.toggleSmoking();
      }
      if (code === 'KeyU' && this.screen === 'playing' && !this.isSleeping && !this.transitionTargetApt) {
        this.triggerSmokeRing();
      }
      if (
        code === 'KeyB' &&
        this.screen === 'playing' &&
        !this.isSleeping &&
        !this.transitionTargetApt &&
        !this.playerState.onBike &&
        this.isSmoking
      ) {
        this.triggerAshFlick();
      }
      if (code === 'KeyR' && this.screen === 'playing' && !this.isSleeping && !this.transitionTargetApt) {
        this.rescuePlayer();
      }
      if (code === 'KeyY' && this.screen === 'playing' && !this.isSleeping && !this.isDead) {
        this.triggerWhistle();
      }
      if (code === 'Escape' && this.screen === 'playing') {
        this.onScreenRequest('paused');
      }
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.touchInput = {};
    this.camDragPointerId = null;
    this.saveSessionNow(true);
  };

  private handlePageHide = (): void => {
    this.saveSessionNow(false);
  };

  private handleVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.keys.clear();
      this.touchInput = {};
      this.camDragPointerId = null;
      this.saveSessionNow(true);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.keys.clear();
    this.touchInput = {};
    this.camDragPointerId = null;
    this.flushSaveState(true);
    recordLiveError('webgl', 'WebGL', 'WebGL görüntü bağlamı kayboldu, yeniden kuruluyor...');
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    try {
      this.handleResize();
    } catch {
      // Ignore transient restore errors
    }
    this.lastTimeMs = performance.now();
  };

  private cloneSave(s: SaveData): SaveData {
    const clonedCoops: SaveData['houseCoopById'] = {};
    for (const [hid, coop] of Object.entries(s.houseCoopById ?? {})) {
      clonedCoops[hid] = {
        ...coop,
        birds: [...coop.birds],
      };
    }
    return {
      ...s,
      ownedBikeIds: [...s.ownedBikeIds],
      bikeModsById: { ...s.bikeModsById },
      bikeFuelById: { ...s.bikeFuelById },
      bikeHealthById: { ...s.bikeHealthById },
      clothing: { ...s.clothing },
      ownedClothingIds: [...s.ownedClothingIds],
      ownedHouseIds: [...s.ownedHouseIds],
      houseDecorById: { ...s.houseDecorById },
      houseCoopById: clonedCoops,
      ownedGarageThemes: [...s.ownedGarageThemes],
      discoveredZoneIds: [...s.discoveredZoneIds],
      completedChainMissionIds: [...s.completedChainMissionIds],
      bestRaceTimesSec: { ...s.bestRaceTimesSec },
      dailyReward: { ...s.dailyReward },
      dailyTasks: {
        dateKey: s.dailyTasks.dateKey,
        progress: { ...s.dailyTasks.progress },
        claimedIds: [...s.dailyTasks.claimedIds],
      },
      weeklyGoal: { ...s.weeklyGoal },
      unlockedAchievementIds: [...s.unlockedAchievementIds],
      stats: { ...s.stats },
      settings: { ...s.settings },
    };
  }

  private ensureCurrentPeriods(): void {
    const today = getTodayKey();
    if (this.saveData.dailyTasks.dateKey !== today) {
      this.saveData.dailyTasks = {
        dateKey: today,
        progress: {},
        claimedIds: [],
      };
      this.saveDirty = true;
    }
    const week = getWeekKey();
    if (this.saveData.weeklyGoal.weekKey !== week) {
      this.saveData.weeklyGoal = {
        weekKey: week,
        completedCount: 0,
        targetCount: 6,
        claimed: false,
      };
      this.saveDirty = true;
    }
  }

  public getSaveData(): SaveData {
    this.ensureCurrentPeriods();
    return this.cloneSave(this.saveData);
  }

  public flushSaveState(notifyReact = true): void {
    if (!this.saveDirty) return;
    this.saveDirty = false;
    this.ensureCurrentPeriods();
    this.saveData.health = Math.max(1, Math.min(100, Math.round(this.health)));
    this.saveData.reputation = Math.max(0, Math.min(1000, Math.round(this.reputation)));
    const snapshot = this.cloneSave(this.saveData);
    this.saveData = snapshot;
    this.persistSave(snapshot);
    if (notifyReact) {
      this.onSaveChange(snapshot);
    }
  }

  public saveSessionNow(notifyReact = false): void {
    this.saveDirty = true;
    this.flushSaveState(notifyReact);
    writeResumeSnapshot({
      playerX: this.playerState.x,
      playerY: this.playerState.y,
      playerZ: this.playerState.z,
      playerRotY: this.playerState.rotY,
      onBike: this.playerState.onBike && !this.inTaxi,
      bikeX: this.bikeState.x,
      bikeY: this.bikeState.y,
      bikeZ: this.bikeState.z,
      bikeRotY: this.bikeState.rotY,
      energy: this.energy,
      hunger: this.hunger,
      thirst: this.thirst,
      timeOfDay: this.timeOfDay,
      dayNumber: this.dayNumber,
      headlightOn: this.headlightOn,
      cameraMode: this.cameraMode,
      wasPlaying: this.screen === 'playing' || this.screen === 'paused',
      savedAt: Date.now(),
    });
  }

  private restoreResumeSnapshot(): void {
    const snap = loadResumeSnapshot();
    if (!snap) return;

    this.energy = snap.energy;
    this.hunger = snap.hunger;
    this.thirst = snap.thirst;
    this.timeOfDay = snap.timeOfDay;
    this.dayNumber = Math.max(snap.dayNumber, this.dayNumber);
    this.headlightOn = snap.headlightOn;
    this.bikeState.x = snap.bikeX;
    this.bikeState.z = snap.bikeZ;
    this.bikeState.y = Math.max(groundHeightAt(snap.bikeX, snap.bikeZ), snap.bikeY);
    this.bikeState.rotY = snap.bikeRotY;
    this.bikeState.speed = 0;
    this.bikeRig.root.position.set(this.bikeState.x, this.bikeState.y, this.bikeState.z);
    this.bikeRig.root.rotation.set(0, this.bikeState.rotY, 0);

    this.playerState.x = snap.playerX;
    this.playerState.z = snap.playerZ;
    this.playerState.y = Math.max(groundHeightAt(snap.playerX, snap.playerZ), snap.playerY);
    this.playerState.rotY = snap.playerRotY;
    this.playerState.vx = 0;
    this.playerState.vy = 0;
    this.playerState.vz = 0;
    this.freeCamYaw = snap.playerRotY;
    this.cameraYaw = snap.onBike ? snap.bikeRotY : snap.playerRotY;

    if (!snap.onBike) {
      this.playerState.onBike = false;
      this.bikeRig.riderSeatAnchor.remove(this.playerRig.root);
      this.scene.add(this.playerRig.root);
      this.playerRig.root.position.set(this.playerState.x, this.playerState.y, this.playerState.z);
      this.playerRig.root.rotation.set(0, this.playerState.rotY, 0);
    }
  }

  private persistSave(next: SaveData): void {
    const ok = writeSaveData(next);
    if (!ok && !this.saveErrorWarned) {
      this.saveErrorWarned = true;
      this.notify('Kayıt tarayıcıya yazılamadı (depolama veya gizli mod sınırı).', 'warn');
    }
  }

  public setTouchInput(partial: Partial<InputState>): void {
    this.audio.unlock();
    Object.assign(this.touchInput, partial);
  }

  public triggerMobileAction(
    action:
      | 'interact'
      | 'mount'
      | 'headlight'
      | 'camera'
      | 'signal_left'
      | 'signal_right'
      | 'punch'
      | 'kick'
      | 'smoke'
      | 'puff'
      | 'smoke_ring'
      | 'ash_flick'
      | 'aero_tuck'
      | 'whistle'
  ): void {
    this.audio.unlock();
    if (this.isDead || this.phoneOpen) return;
    if (action === 'interact') this.input.interactJustPressed = true;
    else if (action === 'mount') this.input.toggleMountJustPressed = true;
    else if (action === 'headlight') this.input.headlightJustPressed = true;
    else if (action === 'camera') this.input.cameraJustPressed = true;
    else if (action === 'signal_left' || action === 'signal_right') {
      // Turn signals removed from HUD/bike screens; keep action signature compatible.
      this.turnSignal = 'off';
    }
    else if (action === 'punch') this.input.punchJustPressed = true;
    else if (action === 'kick') this.input.kickJustPressed = true;
    else if (action === 'whistle') this.triggerWhistle();
    else if (action === 'smoke') this.toggleSmoking();
    else if (action === 'smoke_ring' || action === 'puff') this.triggerSmokeRing();
    else if (action === 'ash_flick') this.triggerAshFlick();
    else if (action === 'aero_tuck' && this.playerState.onBike && !this.inTaxi) {
      this.aeroTuckToggled = !this.aeroToggledSafe();
      this.notify(
        this.aeroTuckToggled ? 'Yatış Modu Açık (+%15 Hız, +%12 İvme)' : 'Yatış Modu Kapalı',
        'info'
      );
    }
  }

  private aeroToggledSafe(): boolean {
    return this.aeroTuckToggled;
  }

  public triggerCarryPulse(_durationSec = 0): void {
    // Carry box gesture removed per user request; keep method as safe no-op.
  }

  public addReputation(delta: number): void {
    if (!Number.isFinite(delta) || delta === 0) return;
    this.reputation = Math.max(0, Math.min(1000, this.reputation + delta));
    this.saveData.reputation = Math.round(this.reputation);
    this.saveDirty = true;
  }

  public adjustHealth(delta: number, cause = 'Ağır yaralandın'): void {
    if (!Number.isFinite(delta) || delta === 0) return;
    if (this.isDead) return;
    if (delta < 0 && this.respawnGraceTimer > 0) return;
    this.health = Math.max(0, Math.min(100, this.health + delta));
    if (this.health > 25) this.lowHealthWarned = false;
    this.saveData.health = Math.max(1, Math.round(this.health));
    this.saveDirty = true;
    if (this.health <= 0) {
      this.triggerDeath(cause);
    }
  }

  private triggerDeath(cause: string): void {
    if (this.isDead) return;
    this.isDead = true;
    this.deathCause = cause;
    this.health = 0;
    this.attackKind = null;
    this.queuedAttack = null;
    this.isSmoking = false;
    this.bikeState.speed = 0;
    this.playerState.vx = 0;
    this.playerState.vz = 0;
    if (this.saveData.settings.cameraShake) {
      this.cameraShake = 0.55;
    }
    this.audio.playDeathThud();
    this.notify(`Bayıldın: ${cause}`, 'error');
  }

  public respawnPlayer(): void {
    if (!this.isDead) return;
    const fee = Math.min(this.saveData.money, 150);
    if (fee > 0) {
      this.saveData = {
        ...this.saveData,
        money: Math.max(0, this.saveData.money - fee),
      };
    }
    this.isDead = false;
    this.deathCause = '';
    this.respawnGraceTimer = 4.0;
    this.health = 100;
    this.hunger = Math.max(this.hunger, 80);
    this.thirst = Math.max(this.thirst, 80);
    this.energy = 100;
    this.lowHealthWarned = false;
    this.lowHungerWarned = false;
    this.lowThirstWarned = false;
    this.playerStaggerTimer = 0;
    this.attackKind = null;
    this.queuedAttack = null;
    this.isSitting = false;
    this.sittingBenchId = null;
    this.sittingHouseId = null;
    this.isSleeping = false;
    this.saveData.health = 100;
    this.saveDirty = true;

    const ownedId = this.saveData.ownedHouseIds[0];
    const ownedHouse = ownedId ? HOUSES.find((h) => h.id === ownedId) : undefined;
    const spawn = ownedHouse ? ownedHouse.spawnPos : { x: 0, z: 12, rotY: Math.PI };

    this.playerState.onBike = false;
    this.playerState.x = spawn.x;
    this.playerState.y = 0.08;
    this.playerState.z = spawn.z;
    this.playerState.vx = 0;
    this.playerState.vy = 0;
    this.playerState.vz = 0;
    this.playerState.rotY = spawn.rotY;
    this.bikeState.x = spawn.x + 2.4;
    this.bikeState.z = spawn.z;
    this.bikeState.speed = 0;
    this.bikeState.wheelieAngle = 0;
    this.bikeState.rotY = spawn.rotY;
    this.playerRig.root.visible = true;
    this.playerRig.animate(0.016, 'idle', 0, 0, 0);
    this.onSaveChange(this.saveData);
    this.notify(
      fee > 0
        ? `Hastaneden taburcu oldun (-${fee} ₺). Kendine dikkat et!`
        : 'Mahalle meydanında yeniden ayağa kalktın!',
      'info'
    );
    this.audio.playBonusChime(1.0);
  }

  public triggerWhistle(): void {
    if (this.screen !== 'playing' || this.isSleeping || this.isDead) return;
    if (this.whistleCooldown > 0) return;
    this.audio.unlock();
    this.whistleCooldown = this.whistleCooldownDur;
    this.audio.playWhistle();
    const px = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
    const pz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
    const launched = this.world.whistleBirds(px, pz);
    if (launched > 0) {
      window.setTimeout(() => this.audio.playWingFlapBurst(), 220);
      this.notify(`${launched} güvercin gökyüzüne havalandı!`, 'success');
    } else {
      this.notify('Islık çaldın — çevrede güvercin yok.', 'info');
    }
  }

  public toggleSmoking(): void {
    if (this.screen !== 'playing' || this.isSleeping) return;
    if (this.playerState.onBike) {
      this.notify('Sigara içmek için önce motordan in.', 'info');
      return;
    }
    if (this.isSmoking) {
      this.stopSmoking(false);
      return;
    }
    this.isSmoking = true;
    this.smokeTimeSec = 0;
    this.smokeLifeRemainingSec = this.smokeDurationSec;
    this.smokeLightingTimer = this.smokeLightingDur;
    this.smokeCharge = 0;
    this.smokeExhaleRemaining = 0;
    this.smokeRingPulse = 0;
    this.smokeAshFlickPulse = 0;
    this.smokeRingCooldown = 0;
    this.smokeWispTimer = 0;
    this.smokeExhaleTimer = 0;
    this.smokeWasExhaling = false;
    this.smokeWasInhaling = false;
    this.playerRig.setSmokingState?.({
      active: true,
      smokingTimeSec: 0,
      burnProgress: 0,
      inhaleHold: false,
      exhaleActive: false,
      lightingActive: true,
      blowRingPulse: 0,
      ashFlickPulse: 0,
      charge: 0,
    });
    this.audio.playLighterFlick();
    this.notify('Sigara yakıldı · Y (Basılı Tut) Çek · U Çember · B Kül', 'info');
  }

  public triggerSmokePuff(): void {
    this.triggerSmokeRing();
  }

  public triggerSmokeRing(): void {
    if (this.screen !== 'playing' || this.isSleeping || this.playerState.onBike) return;
    if (!this.isSmoking) {
      this.toggleSmoking();
      return;
    }
    if (this.smokeLightingTimer > 0.1 || this.smokeRingCooldown > 0) return;

    this.smokeRingCooldown = 0.42;
    this.smokeRingPulse = 1.0;
    const isRich = this.smokeCharge >= 0.18;
    const opacity = isRich ? 0.36 + Math.min(0.2, this.smokeCharge * 0.24) : 0.26;
    const sizeScale = isRich ? 0.62 + this.smokeCharge * 0.22 : 0.5;
    if (this.smokeCharge > 0) {
      this.smokeCharge = Math.max(0, this.smokeCharge - 0.32);
    }
    this.smokeLifeRemainingSec = Math.max(0.5, this.smokeLifeRemainingSec - 0.8);

    this.audio.playSmokeRingPuff();
    if (this.playerRig.getMouthWorld?.(this.mouthWorld)) {
      const fX = Math.sin(this.playerState.rotY);
      const fZ = Math.cos(this.playerState.rotY);
      this.spawnSmokeRing(
        this.mouthWorld.x + fX * 0.08,
        this.mouthWorld.y + 0.012,
        this.mouthWorld.z + fZ * 0.08,
        fX * (0.78 + Math.random() * 0.14),
        0.16 + Math.random() * 0.06,
        fZ * (0.78 + Math.random() * 0.14),
        this.playerState.rotY,
        sizeScale,
        opacity
      );
      // Small delicate air puff accompanying the O-ring
      this.spawnCigSmoke(
        this.mouthWorld.x + fX * 0.05,
        this.mouthWorld.y,
        this.mouthWorld.z + fZ * 0.05,
        fX * 0.36 + (Math.random() - 0.5) * 0.08,
        0.12 + Math.random() * 0.08,
        fZ * 0.36 + (Math.random() - 0.5) * 0.08,
        false
      );
    }
  }

  public triggerAshFlick(): void {
    if (this.screen !== 'playing' || this.isSleeping || this.playerState.onBike || !this.isSmoking) return;
    if (this.smokeLightingTimer > 0.1 || this.smokeAshFlickPulse > 0.15) return;
    this.smokeAshFlickPulse = 1.0;
  }

  private stopSmoking(silent = true): void {
    if (!this.isSmoking) return;
    this.isSmoking = false;
    this.smokeLightingTimer = 0;
    this.smokeCharge = 0;
    this.smokeExhaleRemaining = 0;
    this.smokeRingPulse = 0;
    this.smokeAshFlickPulse = 0;
    this.smokeRingCooldown = 0;
    this.smokeWasExhaling = false;
    this.smokeWasInhaling = false;
    this.playerRig.setSmokingState?.({
      active: false,
      smokingTimeSec: 0,
      burnProgress: 0,
      inhaleHold: false,
      exhaleActive: false,
      lightingActive: false,
      blowRingPulse: 0,
      ashFlickPulse: 0,
      charge: 0,
    });
    if (!silent) {
      this.notify('Sigara söndürüldü.', 'info');
    }
  }

  public setScreen(screen: GameScreen): void {
    const prevScreen = this.screen;
    this.screen = screen;
    setErrorContextScreen(screen);
    if (prevScreen === 'playing' && screen !== 'playing') {
      this.keys.clear();
      this.touchInput = {};
      this.camDragPointerId = null;
      this.attackKind = null;
      this.queuedAttack = null;
      this.attackImpactDone = false;
      this.hitstopTimer = 0;
      this.playerStaggerTimer = 0;
      this.comboCount = 0;
      this.comboHudTimer = 0;
      this.flushSaveState(true);
    }
    if (screen !== 'garage' && screen !== 'modify' && this.previewActive) {
      this.endBikePreview();
    }
    if (screen === 'barber' && !this.barberPreviewActive) {
      this.beginBarberPreview();
    } else if (screen !== 'barber' && this.barberPreviewActive) {
      this.endBarberPreview();
    }
    if (screen === 'clothes' && !this.clothingPreviewActive) {
      this.beginClothingPreview();
    } else if (screen !== 'clothes' && this.clothingPreviewActive) {
      this.endClothingPreview();
    }
    if (screen === 'playing' && prevScreen !== 'playing') {
      this.handleResize();
      if (!this.clothingPreviewActive && !this.barberPreviewActive && this.camera.view?.enabled) {
        this.camera.clearViewOffset();
        this.camera.updateProjectionMatrix();
      }
      if (prevScreen === 'title') {
        this.snapCameraImmediate();
      }
    }
    // Immediately wake loop when switching from idle title/opaque modal to an active 3D screen
    if (!this.disposed && prevScreen !== screen) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.lastTimeMs = performance.now();
      this.scheduleNextTick();
    }
  }

  public getActiveNpcId(): string | null {
    return this.activeNpcId;
  }

  public standUp(): void {
    this.standUpFromSofa();
  }

  public restoreEnergy(amount: number): void {
    this.consumeNeedItems(amount, 0, 0);
  }

  public spendEnergy(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.energy = Math.max(0, this.energy - amount);
  }

  public forceSave(): void {
    this.saveDirty = true;
    this.flushSaveState(true);
    this.notify('Oyun kaydedildi.', 'success');
  }

  private triggerHaptic(ms = 18): void {
    if (this.saveData.settings.vibrationEnabled === false) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // Ignore unsupported vibration APIs
    }
  }

  private getActiveSeasonId(): SeasonId {
    const mode = this.saveData.settings.seasonMode ?? 'auto';
    if (mode !== 'auto') return mode;
    const idx = Math.floor((Math.max(1, this.dayNumber) - 1) / 3) % SEASONS.length;
    return SEASONS[idx].id;
  }

  public startHeist(heistId: string): boolean {
    if (this.jailState) {
      this.notify('Nezarethanedeyken soygun başlatamazsın.', 'warn');
      return false;
    }
    if (this.activeHeist) {
      this.notify(`Zaten aktif bir soygun var: ${this.activeHeist.name}`, 'warn');
      return false;
    }
    const spec = HEIST_TARGETS.find((h) => h.id === heistId);
    if (!spec) return false;
    const lastAt = this.saveData.heistCooldowns?.[spec.id] ?? 0;
    const remainingCd = Math.ceil(spec.cooldownSec - (Date.now() - lastAt) / 1000);
    if (remainingCd > 0) {
      this.notify(`${spec.name} için ${remainingCd} sn beklemen gerekiyor.`, 'warn');
      return false;
    }
    // Menüden başlatılsa bile soygun yalnızca hedefin yanında yapılır.
    const px = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
    const pz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
    if (Math.hypot(px - spec.x, pz - spec.z) > 16) {
      this.setCustomWaypoint({ x: spec.x, z: spec.z, label: spec.name });
      this.notify(`Önce ${spec.name} yanına git, sonra soygunu başlat.`, 'warn');
      return false;
    }

    this.activeHeist = {
      id: spec.id,
      name: spec.name,
      elapsedSec: 0,
      durationSec: spec.durationSec,
      heatStars: spec.heatStars,
      rewardMin: spec.minLoot,
      rewardMax: spec.maxLoot,
      cooldownSec: spec.cooldownSec,
      x: spec.x,
      z: spec.z,
    };
    this.ai.wantedStars = Math.max(this.ai.wantedStars, spec.heatStars);
    this.ai.wantedCooldown = 28;
    this.ai.spawnZabitaSquad(this.playerState.x, this.playerState.z);
    this.audio.playAlarmSiren();
    this.triggerHaptic(35);
    this.setCustomWaypoint({ x: spec.x, z: spec.z, label: spec.name });
    this.notify(`SOYGUN BAŞLADI: ${spec.name}! ${spec.durationSec} sn dayan!`, 'warn');
    return true;
  }

  public cancelHeist(): void {
    if (!this.activeHeist) return;
    const name = this.activeHeist.name;
    this.activeHeist = null;
    this.notify(`${name} iptal edildi.`, 'info');
  }

  private completeActiveHeist(): void {
    const h = this.activeHeist;
    if (!h) return;
    this.activeHeist = null;
    const evt = getActiveNeighborhoodEvent(this.dayNumber);
    const gangBonus = this.saveData.gang ? 1 + (this.saveData.gang.hqLevel - 1) * 0.08 : 1;
    const rawLoot = Math.round(
      (h.rewardMin + Math.random() * (h.rewardMax - h.rewardMin)) * gangBonus * (evt.businessBonusPct > 0 ? 1 + evt.businessBonusPct / 100 : 1)
    );
    const xpGain = 55 + h.heatStars * 35;
    const nextMoney = this.saveData.money + rawLoot;
    const nowTime = `${String(Math.floor(this.timeOfDay * 24)).padStart(2, '0')}:${String(Math.floor(((this.timeOfDay * 24) % 1) * 60)).padStart(2, '0')}`;
    const tx = {
      id: `heist_${Date.now()}`,
      kind: 'heist' as const,
      amount: rawLoot,
      note: `Soygun: ${h.name}`,
      timeLabel: nowTime,
      balanceAfter: this.saveData.bankBalance ?? 0,
    };
    const nextPhone = this.saveData.phone
      ? {
          ...this.saveData.phone,
          bankTransactions: [tx, ...(this.saveData.phone.bankTransactions ?? [])].slice(0, 40),
        }
      : undefined;
    const res = applyXpGain(
      {
        ...this.saveData,
        money: nextMoney,
        totalHeistLoot: (this.saveData.totalHeistLoot ?? 0) + rawLoot,
        heistCooldowns: {
          ...(this.saveData.heistCooldowns ?? {}),
          [h.id]: Date.now(),
        },
        ...(nextPhone ? { phone: nextPhone } : {}),
      },
      xpGain
    );
    this.saveData = res.next;
    this.onSaveChange(this.saveData);
    this.persistSave(this.saveData);
    this.audio.playHeistSuccess();
    this.triggerHaptic(45);
    this.notify(`SOYGUN TAMAMLANDI! +${rawLoot.toLocaleString('tr-TR')} ₺ · +${xpGain} XP`, 'success');
    if (res.leveledUp) {
      this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
    }
  }

  public sendToJail(reason = 'Zabıta tarafından yakalandın', seconds = 30, baseBail = 650): void {
    if (this.jailState) return;
    this.activeHeist = null;
    const career = CAREER_PATHS.find((c) => c.id === this.saveData.careerPath);
    const discountPct = career?.bailDiscountPct ?? 0;
    const bailAmount = Math.max(150, Math.round(baseBail * (1 - discountPct / 100)));
    this.jailState = {
      remainingSec: seconds,
      totalSec: seconds,
      bailAmount,
      reason,
    };
    this.saveData = {
      ...this.saveData,
      arrestCount: (this.saveData.arrestCount ?? 0) + 1,
    };
    this.onSaveChange(this.saveData);
    this.persistSave(this.saveData);
    this.audio.playJailDoor();
    this.triggerHaptic(60);
    this.notify(`NEZARETHANEYE ALINDIN! ${seconds} sn bekle veya kefalet öde.`, 'error');
  }

  public payBail(): void {
    if (!this.jailState) return;
    const bail = this.jailState.bailAmount;
    if (this.saveData.money < bail) {
      this.notify(`Kefalet için yetersiz bakiye (${bail.toLocaleString('tr-TR')} ₺ gerekli).`, 'warn');
      return;
    }
    const nowTime = `${String(Math.floor(this.timeOfDay * 24)).padStart(2, '0')}:${String(Math.floor(((this.timeOfDay * 24) % 1) * 60)).padStart(2, '0')}`;
    const tx = {
      id: `bail_${Date.now()}`,
      kind: 'bail' as const,
      amount: -bail,
      note: 'Kefalet Ödemesi',
      timeLabel: nowTime,
      balanceAfter: this.saveData.bankBalance ?? 0,
    };
    const nextPhone = this.saveData.phone
      ? {
          ...this.saveData.phone,
          bankTransactions: [tx, ...(this.saveData.phone.bankTransactions ?? [])].slice(0, 40),
        }
      : undefined;
    this.saveData = {
      ...this.saveData,
      money: this.saveData.money - bail,
      ...(nextPhone ? { phone: nextPhone } : {}),
    };
    this.onSaveChange(this.saveData);
    this.persistSave(this.saveData);
    this.releaseFromJail(`Kefalet ödendi (-${bail.toLocaleString('tr-TR')} ₺). Serbestsin!`);
  }

  private releaseFromJail(msg = 'Süren doldu, serbest bırakıldın.'): void {
    this.jailState = null;
    this.ai.wantedStars = 0;
    this.ai.wantedCooldown = 0;
    this.audio.playUiClick();
    this.notify(msg, 'success');
  }

  public consumeNeedItems(energy: number, hunger = 0, thirst = 0): void {
    if (Number.isFinite(energy) && energy > 0) {
      this.energy = Math.min(100, this.energy + energy);
      if (this.energy > 12) this.lowEnergyWarned = false;
    }
    if (Number.isFinite(hunger) && hunger > 0) {
      this.hunger = Math.min(100, this.hunger + hunger);
      if (this.hunger > 15) this.lowHungerWarned = false;
    }
    if (Number.isFinite(thirst) && thirst > 0) {
      this.thirst = Math.min(100, this.thirst + thirst);
      if (this.thirst > 15) this.lowThirstWarned = false;
    }
    if ((Number.isFinite(energy) && energy > 0) || (Number.isFinite(hunger) && hunger > 0)) {
      const heal = Math.min(24, Math.max(4, Math.round(((energy || 0) + (hunger || 0)) * 0.22)));
      this.adjustHealth(heal);
    }
  }

  public triggerTrashToss(): void {
    this.tossAnimTimer = 0.65;
    this.audio.playTrashToss();
    this.addReputation(2);
    this.markNpcQuestFlag('rested_or_cleaned');
  }

  public markNpcQuestFlag(flagKey: string): void {
    if (this.saveData.npcQuestFlags?.[flagKey]) return;
    this.saveData = {
      ...this.saveData,
      npcQuestFlags: {
        ...(this.saveData.npcQuestFlags ?? {}),
        [flagKey]: true,
      },
    };
    this.onSaveChange(this.saveData);
    this.persistSave(this.saveData);
  }

  public beginBarberPreview(): void {
    if (this.barberPreviewActive) return;
    this.barberPreviewActive = true;
    this.barberSavedCamPos.copy(this.camera.position);
    this.barberSavedCamQuat.copy(this.camera.quaternion);
    this.barberSavedFov = this.camera.fov;
    if (this.playerState.onBike) {
      this.dismountBike();
    }
    this.barberPreviewYaw = this.playerState.rotY;
    this.playerRig.root.visible = true;
    this.playerRig.head.visible = true;
    // Show hair clearly even if player currently wears a helmet
    this.playerRig.updateClothing({
      ...this.saveData.clothing,
      helmetType: 'none',
    });
  }

  public previewBarberHair(hairStyle: ClothingConfig['hairStyle'], hairColor: string): void {
    this.playerRig.updateClothing({
      ...this.saveData.clothing,
      helmetType: 'none',
      hairStyle,
      hairColor,
    });
  }

  public orbitBarberCamera(deltaX: number): void {
    this.barberPreviewYaw -= deltaX * 0.012;
  }

  public endBarberPreview(): void {
    const wasActive = this.barberPreviewActive;
    this.barberPreviewActive = false;
    this.clothingFillLight.visible = false;
    if (this.camera.view?.enabled) {
      this.camera.clearViewOffset();
    }
    if (!wasActive) {
      this.camera.updateProjectionMatrix();
      return;
    }
    this.playerRig.updateClothing(this.saveData.clothing);
    if (
      Number.isFinite(this.barberSavedCamPos.x) &&
      Number.isFinite(this.barberSavedCamPos.y) &&
      Number.isFinite(this.barberSavedCamPos.z) &&
      Number.isFinite(this.barberSavedFov) &&
      this.barberSavedFov > 10 &&
      this.barberSavedFov < 130
    ) {
      this.camera.position.copy(this.barberSavedCamPos);
      this.camera.quaternion.copy(this.barberSavedCamQuat);
      this.camera.fov = this.barberSavedFov;
      this.camera.updateProjectionMatrix();
    } else {
      this.snapCameraImmediate();
    }
  }

  public beginClothingPreview(): void {
    if (this.clothingPreviewActive) return;
    this.clothingPreviewActive = true;
    this.clothingSavedCamPos.copy(this.camera.position);
    this.clothingSavedCamQuat.copy(this.camera.quaternion);
    this.clothingSavedFov = this.camera.fov;
    if (this.playerState.onBike) {
      this.dismountBike();
    }
    this.clothingPreviewYaw = this.playerState.rotY + 0.28;
    this.clothingPreviewTargetYaw = this.clothingPreviewYaw;
    this.clothingPreviewFocus = 'full';
    this.clothingPreviewDist = 2.85;
    this.clothingPreviewTargetDist = 2.85;
    this.playerRig.root.visible = true;
    this.playerRig.head.visible = true;
    this.clothingFillLight.visible = true;
    this.playerRig.updateClothing(this.saveData.clothing);
  }

  public orbitClothingCamera(deltaX: number): void {
    this.clothingPreviewTargetYaw -= deltaX * 0.01;
  }

  public zoomClothingCamera(delta: number): void {
    this.clothingPreviewTargetDist = THREE.MathUtils.clamp(
      this.clothingPreviewTargetDist + delta,
      1.35,
      3.9
    );
  }

  public setClothingAngle(angle: 'front' | 'side' | 'back'): void {
    const base = this.playerState.rotY;
    if (angle === 'front') this.clothingPreviewTargetYaw = base;
    else if (angle === 'side') this.clothingPreviewTargetYaw = base + Math.PI * 0.5;
    else this.clothingPreviewTargetYaw = base + Math.PI;
  }

  public setClothingFocus(focus: 'full' | 'upper' | 'lower' | 'shoes' | 'head'): void {
    this.clothingPreviewFocus = focus;
    if (focus === 'full') this.clothingPreviewTargetDist = 2.85;
    else if (focus === 'upper') this.clothingPreviewTargetDist = 1.95;
    else if (focus === 'lower') this.clothingPreviewTargetDist = 2.05;
    else if (focus === 'shoes') this.clothingPreviewTargetDist = 1.55;
    else this.clothingPreviewTargetDist = 1.48;
  }

  public setClothingStageBounds(bounds: GarageStageBounds): void {
    this.clothingStageBounds = {
      centerXRatio: THREE.MathUtils.clamp(bounds.centerXRatio, 0.12, 0.9),
      centerYRatio: THREE.MathUtils.clamp(bounds.centerYRatio, 0.12, 0.88),
      widthRatio: THREE.MathUtils.clamp(bounds.widthRatio, 0.18, 1),
      heightRatio: THREE.MathUtils.clamp(bounds.heightRatio, 0.18, 1),
    };
  }

  public endClothingPreview(): void {
    const wasActive = this.clothingPreviewActive;
    this.clothingPreviewActive = false;
    this.clothingFillLight.visible = false;
    if (this.camera.view?.enabled) {
      this.camera.clearViewOffset();
    }
    if (!wasActive) {
      this.camera.updateProjectionMatrix();
      return;
    }
    this.playerRig.updateClothing(this.saveData.clothing);
    if (
      Number.isFinite(this.clothingSavedCamPos.x) &&
      Number.isFinite(this.clothingSavedCamPos.y) &&
      Number.isFinite(this.clothingSavedCamPos.z) &&
      Number.isFinite(this.clothingSavedFov) &&
      this.clothingSavedFov > 10 &&
      this.clothingSavedFov < 130
    ) {
      this.camera.position.copy(this.clothingSavedCamPos);
      this.camera.quaternion.copy(this.clothingSavedCamQuat);
      this.camera.fov = this.clothingSavedFov;
      this.camera.updateProjectionMatrix();
    } else {
      this.snapCameraImmediate();
    }
  }

  public setCameraMode(mode: CameraMode, persist = true): void {
    const nextMode: CameraMode = mode === 'first' ? 'first' : 'third';
    const changed = this.cameraMode !== nextMode;
    this.cameraMode = nextMode;
    if (changed) {
      this.camTransitionTimer = 0.36;
      this.cameraManualOffset = 0;
      if (nextMode === 'first') {
        if (this.playerState.onBike) {
          this.cameraPitch = 0.32;
        } else {
          this.freeCamYaw = this.playerState.rotY;
          this.cameraYaw = this.playerState.rotY;
          this.cameraPitch = 0.02;
        }
      } else {
        this.cameraPitch = 0.32;
        if (!this.playerState.onBike) {
          this.freeCamYaw = this.playerState.rotY;
        }
      }
    }
    if (persist && this.saveData.settings.cameraMode !== nextMode) {
      this.saveData.settings.cameraMode = nextMode;
      this.saveDirty = true;
      this.onSaveChange(this.cloneSave(this.saveData));
    }
  }

  public setSaveData(next: SaveData): void {
    const prevDensity = this.saveData.settings.trafficDensity;
    const prevQuality = this.saveData.settings.graphicsQuality;
    const prevShadow = this.saveData.settings.shadowQuality ?? 'normal';
    const prevViewDist = this.saveData.settings.viewDistance ?? 'normal';
    const prevCameraMode = this.saveData.settings.cameraMode;
    const prevBikeId = this.saveData.activeBikeId;
    const prevTheme = this.saveData.garageTheme;
    this.saveData = this.cloneSave(next);
    if (typeof next.health === 'number' && Number.isFinite(next.health)) {
      this.health = Math.max(1, Math.min(100, next.health));
    }
    if (typeof next.reputation === 'number' && Number.isFinite(next.reputation)) {
      this.reputation = Math.max(0, Math.min(1000, next.reputation));
    }
    this.saveDirty = false;
    this.audio.applySettings(next.settings);
    if (prevCameraMode !== next.settings.cameraMode) {
      this.setCameraMode(next.settings.cameraMode, false);
    }

    const nextShadow = next.settings.shadowQuality ?? 'normal';
    const nextViewDist = next.settings.viewDistance ?? 'normal';
    if (
      prevQuality !== next.settings.graphicsQuality ||
      prevShadow !== nextShadow ||
      prevViewDist !== nextViewDist
    ) {
      this.fpsAdjustedDown = false;
      this.shadowDisabledByFps = false;
      this.drawDistanceReducedByFps = false;
      this.resolutionReducedByFps = false;
      this.lowFpsAccum = 0;
      const targetFar = this.isMobile
        ? (nextViewDist === 'near' ? 300 : nextViewDist === 'far' ? 520 : 420)
        : (nextViewDist === 'near' ? 420 : nextViewDist === 'far' ? 860 : 640);
      if (this.camera.far !== targetFar) {
        this.camera.far = targetFar;
        this.camera.updateProjectionMatrix();
      }
      this.useBloom = false;
      const maxDpr = this.getTargetMaxDpr(next.settings.graphicsQuality);
      if (!this.isSoftwareGl) {
        const nextDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        this.renderer.setPixelRatio(nextDpr);
        this.composer?.setPixelRatio(nextDpr);
      }
      const shadowsOn =
        !this.isSoftwareGl &&
        next.settings.graphicsQuality !== 'low' &&
        nextShadow !== 'off';
      this.renderer.shadowMap.enabled = shadowsOn;
      this.sunLight.castShadow = shadowsOn;
      if (shadowsOn && (prevQuality !== next.settings.graphicsQuality || prevShadow !== nextShadow)) {
        const nextShadowRes =
          !this.isMobile &&
          (next.settings.graphicsQuality === 'ultra' || nextShadow === 'high')
            ? 1024
            : 512;
        if (this.sunLight.shadow.mapSize.x !== nextShadowRes) {
          this.sunLight.shadow.mapSize.set(nextShadowRes, nextShadowRes);
          this.sunLight.shadow.map?.dispose();
          this.sunLight.shadow.map = null;
        }
      }
      this.handleResize();
    }

    if (prevDensity !== next.settings.trafficDensity) {
      this.ai.rebuild(next.settings.trafficDensity);
    }

    this.playerRig.updateClothing(next.clothing);
    this.world.syncDiscoveries(next.discoveredZoneIds);
    this.syncAllHouseDecors(next);

    if (this.garageShowroom && prevTheme !== next.garageTheme) {
      this.garageShowroom.applyTheme(next.garageTheme);
    }

    if (prevBikeId !== next.activeBikeId) {
      this.rebuildActiveBikeMesh(next.activeBikeId, this.getActiveBikeMods());
    } else if (!this.previewActive) {
      this.bikeRig.applyMods(this.getActiveBikeMods());
    }

    if (!this.isCheckingAchievements) {
      this.isCheckingAchievements = true;
      try {
        this.checkAchievementsAndEmit();
      } finally {
        this.isCheckingAchievements = false;
      }
    }
  }

  private syncAllHouseDecors(save: SaveData): void {
    for (const house of HOUSES) {
      const owned = save.ownedHouseIds.includes(house.id);
      if (owned) {
        const decor = save.houseDecorById[house.id] ?? DEFAULT_HOUSE_DECOR;
        this.world.applyHouseDecor(house.id, decor);
      }
      this.world.setHouseCoopVisuals(house.id, save.houseCoopById[house.id], owned);
    }
  }

  public updateClothingPreview(cfg: ClothingConfig): void {
    this.playerRig.updateClothing(cfg);
  }

  public startBikePreview(bikeId: string, mods: BikeMods): void {
    this.previewActive = true;
    const aspect =
      (this.container.clientWidth || window.innerWidth) /
      Math.max(1, this.container.clientHeight || window.innerHeight);

    if (!this.garageShowroom) {
      this.garageShowroom = new GarageShowroom(
        this.renderer,
        this.isSoftwareGl,
        this.contactTex,
        aspect,
        this.saveData,
        bikeId,
        mods,
        this.envTex
      );
    } else {
      this.garageShowroom.setHeroBike(bikeId, mods, this.saveData);
    }
  }

  public updateBikePreviewMods(bikeId: string, mods: BikeMods): void {
    if (this.garageShowroom) {
      this.garageShowroom.setHeroBike(bikeId, mods, this.saveData);
    } else {
      this.startBikePreview(bikeId, mods);
    }
  }

  public dragGarageCamera(dx: number, dy: number): void {
    this.garageShowroom?.dragOrbit(dx, dy);
  }

  public zoomGarage(delta: number): void {
    this.garageShowroom?.zoomBy(delta);
  }

  public setGaragePreset(preset: GarageCameraPreset): void {
    this.audio.playUiClick();
    this.garageShowroom?.setPreset(preset);
  }

  public toggleGarageAutoRotate(): boolean {
    this.audio.playUiClick();
    return this.garageShowroom ? this.garageShowroom.toggleAutoRotate() : false;
  }

  public setGarageStageBounds(bounds: GarageStageBounds): void {
    this.garageShowroom?.setStageBounds(bounds);
  }

  public endBikePreview(): void {
    this.previewActive = false;
    if (this.garageShowroom) {
      this.garageShowroom.dispose();
      this.garageShowroom = null;
    }
    const fpOnFoot =
      this.cameraMode === 'first' &&
      !this.playerState.onBike &&
      !this.inTaxi &&
      !this.clothingPreviewActive &&
      !this.barberPreviewActive;
    this.playerRig.head.visible = !fpOnFoot;
    this.playerRig.root.visible =
      !this.inTaxi && !(this.playerState.onBike && this.cameraMode === 'first');
    const spec = this.getActiveBikeSpec();
    this.rebuildActiveBikeMesh(spec.id, this.getActiveBikeMods());
  }

  private rebuildActiveBikeMesh(bikeId: string, mods: BikeMods): void {
    const spec = MOTORCYCLES.find((m) => m.id === bikeId) ?? MOTORCYCLES[0];
    if (this.currentBikeMeshId !== spec.id) {
      const wasOnBike = this.playerState.onBike;
      this.bikeRig.riderSeatAnchor.remove(this.playerRig.root);
      this.bikeRig.riderSeatAnchor.remove(this.pillionAnchor);
      this.headlightBeamMesh.removeFromParent();
      this.scene.remove(this.bikeRig.root);
      this.bikeRig.dispose();
      // Silence previous motorcycle engine cleanly before building the next model
      this.audio.stopEngineImmediately();

      this.bikeRig = buildMotorcycleModel(spec.bikeClass, mods, this.contactTex, !this.isSoftwareGl, spec.id);
      this.bikeRig.root.visible = !this.inTaxi;
      this.scene.add(this.bikeRig.root);
      this.bikeRig.headlightBeamAnchor.add(this.headlightBeamMesh);
      this.bikeRig.riderSeatAnchor.add(this.pillionAnchor);
      if (wasOnBike) {
        this.bikeRig.riderSeatAnchor.add(this.playerRig.root);
        this.playerRig.root.position.set(0, 0, 0);
        this.audio.playStarter(spec.bikeClass, spec.soundProfile);
      }
      // Preserve active taxi/Defne pillion passenger safely across bike switches
      if (this.motoTaxi && this.motoTaxi.phase === 'dropoff') {
        this.pillionTaxiRig.root.visible = true;
      } else if (this.defneOnBike) {
        this.pillionDefneRig.root.visible = true;
      }
      this.currentBikeMeshId = spec.id;
    } else {
      this.bikeRig.applyMods(mods);
    }
  }

  // --- AŞAMA 3/4/5: MOTORLU TAKSİ, DEFNE & AKILLI TELEFON API ---
  public registerSocialCallbacks(cbs: {
    onMotoTaxiOffer?: (offer: MotoTaxiOffer) => void;
    onDefneTalk?: () => void;
    onPhoneToggle?: () => void;
    onMotoTaxiComplete?: (fare: number, customerName: string, destLabel: string) => void;
  }): void {
    this.onMotoTaxiOfferCb = cbs.onMotoTaxiOffer ?? null;
    this.onDefneTalkCb = cbs.onDefneTalk ?? null;
    this.onPhoneToggleCb = cbs.onPhoneToggle ?? null;
    this.onMotoTaxiCompleteCb = cbs.onMotoTaxiComplete ?? null;
  }

  public setPhoneOpen(open: boolean): void {
    this.phoneOpen = open;
    if (open) {
      this.keys.clear();
      this.touchInput = {};
      this.input.moveX = 0;
      this.input.moveY = 0;
      this.input.throttle = false;
      this.input.brake = false;
      this.input.drift = false;
      this.input.wheelie = false;
      this.input.sprint = false;
      this.input.jump = false;
    }
  }

  public setCustomWaypoint(wp: { x: number; z: number; label: string } | null): void {
    this.customWaypoint = wp;
    if (wp) {
      this.notify(`Harita hedefi işaretlendi: ${wp.label}`, 'info');
    }
  }

  public capturePhonePhoto(): string | null {
    try {
      this.renderFrame();
      const src = this.renderer.domElement;
      if (!src || src.width === 0 || src.height === 0) return null;
      const outW = 480;
      const outH = Math.max(200, Math.round((src.height / src.width) * outW));
      const cv = document.createElement('canvas');
      cv.width = outW;
      cv.height = outH;
      const ctx = cv.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(src, 0, 0, outW, outH);
      return cv.toDataURL('image/jpeg', 0.72);
    } catch {
      return null;
    }
  }

  public generateMotoTaxiOffer(): MotoTaxiOffer {
    const spots = MOTO_TAXI_SPOTS;
    const pickupIdx = Math.floor(Math.random() * spots.length);
    let destIdx = Math.floor(Math.random() * spots.length);
    if (destIdx === pickupIdx) destIdx = (pickupIdx + 1 + Math.floor(Math.random() * 3)) % spots.length;
    const pickup = spots[pickupIdx];
    const dest = spots[destIdx];
    const distanceM = Math.max(85, Math.round(Math.hypot(dest.x - pickup.x, dest.z - pickup.z)));
    const fare = Math.max(180, Math.round(distanceM * 2.15 + 120));
    const etaSec = Math.max(22, Math.round(distanceM / 9.5));
    const customerName =
      MOTO_TAXI_CUSTOMER_NAMES[Math.floor(Math.random() * MOTO_TAXI_CUSTOMER_NAMES.length)];
    return {
      id: `taxi_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      customerName,
      pickupId: pickup.id,
      pickupLabel: pickup.label,
      pickupPos: { x: pickup.x, z: pickup.z },
      destId: dest.id,
      destLabel: dest.label,
      destPos: { x: dest.x, z: dest.z },
      distanceM,
      etaSec,
      fare,
    };
  }

  public acceptMotoTaxiOffer(offer: MotoTaxiOffer): void {
    if (this.motoTaxi) {
      this.notify('Önce mevcut taksi yolculuğunu tamamla veya iptal et.', 'warn');
      return;
    }
    if (this.defneOnBike) {
      this.toggleDefneBikeRide();
    }
    this.motoTaxi = {
      phase: 'pickup',
      offer,
      paid: false,
    };
    this.world.setTaxiCustomerPos(offer.pickupPos.x, offer.pickupPos.z, 0);
    this.world.setTaxiCustomerVisible(true);
    this.world.setTaxiDynamicHotspot('pickup', offer.pickupPos.x, offer.pickupPos.z, offer.customerName, offer.destLabel, offer.fare);
    this.pillionTaxiRig.root.visible = false;
    this.audio.playUiClick();
    this.notify(`Müşteri ${offer.customerName} seni ${offer.pickupLabel} noktasında bekliyor!`, 'success');
  }

  public cancelMotoTaxi(): void {
    if (!this.motoTaxi) return;
    this.motoTaxi = null;
    this.world.setTaxiCustomerVisible(false);
    this.world.setTaxiDynamicHotspot('hidden');
    this.pillionTaxiRig.root.visible = false;
    this.notify('Motorlu taksi işi iptal edildi.', 'info');
  }

  private pickupTaxiCustomer(): void {
    if (!this.motoTaxi || this.motoTaxi.phase !== 'pickup') return;
    if (!this.playerState.onBike || this.inTaxi) {
      this.notify('Müşteriyi almak için motosikletinin üzerinde olmalısın!', 'warn');
      return;
    }
    const { offer } = this.motoTaxi;
    this.motoTaxi.phase = 'dropoff';
    this.world.setTaxiCustomerVisible(false);
    this.pillionTaxiRig.root.visible = true;
    this.world.setTaxiDynamicHotspot('dropoff', offer.destPos.x, offer.destPos.z, offer.customerName, offer.destLabel, offer.fare);
    this.audio.playMountFoley('mount_step');
    this.audio.playCustomerChime('pickup');
    this.notify(`${offer.customerName} arkaya bindi! Hedef: ${offer.destLabel}`, 'success');
  }

  private completeTaxiDropoff(): void {
    if (!this.motoTaxi || this.motoTaxi.phase !== 'dropoff' || this.motoTaxi.paid) return;
    const { offer } = this.motoTaxi;
    const activeX = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
    const activeZ = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
    const distToDest = Math.hypot(offer.destPos.x - activeX, offer.destPos.z - activeZ);
    if (distToDest > 9.0) {
      this.notify(`Henüz varış noktasına ulaşmadın (${Math.round(distToDest)} m kaldı).`, 'warn');
      return;
    }
    this.motoTaxi.paid = true;
    this.pillionTaxiRig.root.visible = false;
    this.world.setTaxiDynamicHotspot('hidden');
    // Drop customer briefly beside bike facing player
    const dropX = this.bikeState.x + Math.cos(this.bikeState.rotY) * 1.15;
    const dropZ = this.bikeState.z - Math.sin(this.bikeState.rotY) * 1.15;
    const facePlayer = Math.atan2(this.bikeState.x - dropX, this.bikeState.z - dropZ);
    this.world.setTaxiCustomerPos(dropX, dropZ, facePlayer);
    this.world.setTaxiCustomerVisible(true);
    window.setTimeout(() => {
      if (!this.motoTaxi) this.world.setTaxiCustomerVisible(false);
    }, 4500);

    const fare = offer.fare;
    this.motoTaxi = null;
    this.addReputation(6);
    this.audio.playCustomerChime('dropoff');
    this.audio.playCashRegister();
    this.notify(`YOLCULUK TAMAMLANDI! Müşteri sana ${fare} TL ödedi.`, 'success');
    this.onMotoTaxiCompleteCb?.(fare, offer.customerName, offer.destLabel);
  }

  public toggleDefneBikeRide(): boolean {
    if (this.motoTaxi) {
      this.notify('Önce taksi müşterisini hedefine bırakmalısın.', 'warn');
      return false;
    }
    if (this.defneOnBike) {
      this.defneOnBike = false;
      this.pillionDefneRig.root.visible = false;
      const sx = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
      const sz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
      this.world.setDefnePosition(sx + 1.2, sz + 0.6, Math.atan2(-1.2, -0.6));
      this.world.setDefneVisible(true);
      this.notify('Defne motordan indi, yanında bekliyor.', 'info');
      return false;
    }
    if (!this.playerState.onBike) {
      this.mountBike();
    }
    this.defneOnBike = true;
    this.world.setDefneVisible(false);
    this.pillionDefneRig.root.visible = true;
    this.audio.playMountFoley('mount_step');
    this.notify('Defne arkana bindi! Beraber keyifli sürüşler.', 'success');
    return true;
  }

  public moveDefneToDateSpot(spotId: string): void {
    const spot = DEFNE_PROFILE.dateSpots.find((s) => s.id === spotId);
    if (!spot) return;
    if (this.defneOnBike) {
      this.defneOnBike = false;
      this.pillionDefneRig.root.visible = false;
    }
    this.world.setDefnePosition(spot.x, spot.z, Math.PI * 0.25);
    this.world.setDefneVisible(true);
    this.customWaypoint = { x: spot.x, z: spot.z, label: `Defne • ${spot.label}` };
    this.notify(`Defne ${spot.label} noktasında seni bekliyor!`, 'success');
  }

  public returnDefneHome(): void {
    this.defneOnBike = false;
    this.pillionDefneRig.root.visible = false;
    this.world.setDefnePosition(DEFNE_PROFILE.homePos.x, DEFNE_PROFILE.homePos.z, DEFNE_PROFILE.homePos.rotY);
    this.world.setDefneVisible(true);
  }

  public startMission(missionId: string): boolean {
    const started = this.missions.startMission(missionId, this.bikeState.cleanRideAccumM);
    if (started) {
      const ch = STORY_CHAPTERS.find((c) => c.missionId === started.id);
      if (ch) {
        this.notify(`Bölüm ${ch.chapterNum}: ${ch.title} — ${ch.quote}`, 'info');
      } else {
        this.notify(`Görev Başladı: ${started.title}`, 'info');
      }
      this.audio.playUiClick();
      return true;
    }
    return false;
  }

  public cancelMission(): void {
    this.missions.cancelMission();
    this.notify('Aktif görev iptal edildi.', 'warn');
  }

  public teleportToHouse(houseSpawn: { x: number; z: number; rotY: number }): void {
    this.isSitting = false;
    this.sittingBenchId = null;
    this.sittingHouseId = null;
    this.isSleeping = false;
    this.sleepHouseId = null;
    this.turnSignal = 'off';
    if (this.inTaxi) {
      this.inTaxi = false;
      this.bikeRig.root.visible = true;
      this.world.setParkedTaxiVisible(true);
    }
    this.bikeState.x = houseSpawn.x;
    this.bikeState.z = houseSpawn.z;
    this.bikeState.y = groundHeightAt(houseSpawn.x, houseSpawn.z);
    this.bikeState.vx = 0;
    this.bikeState.vy = 0;
    this.bikeState.vz = 0;
    this.bikeState.speed = 0;
    this.bikeState.rotY = houseSpawn.rotY;
    this.bikeState.tippedOver = false;
    this.bikeState.tipTimer = 0;
    this.bikeState.leanAngle = 0;
    this.bikeState.wheelieAngle = 0;
    this.bikeState.wheelieVel = 0;
    this.cameraManualOffset = 0;
    this.cameraYaw = houseSpawn.rotY;
    if (!this.playerState.onBike) {
      this.mountBike();
    }
    this.snapCameraImmediate();
    this.notify('Evine ışınlandın.', 'success');
  }

  public goToHouseRoof(houseId: string): void {
    const h = HOUSES.find((item) => item.id === houseId);
    if (!h) return;
    this.isSitting = false;
    this.sittingBenchId = null;
    this.sittingHouseId = null;
    this.isSleeping = false;
    this.sleepHouseId = null;
    this.turnSignal = 'off';
    if (this.inTaxi) {
      this.inTaxi = false;
      this.bikeRig.root.visible = true;
      this.world.setParkedTaxiVisible(true);
    }
    if (this.playerState.onBike) {
      this.bikeState.x = h.spawnPos.x;
      this.bikeState.z = h.spawnPos.z;
      this.bikeState.y = groundHeightAt(h.spawnPos.x, h.spawnPos.z);
      this.bikeState.vx = 0;
      this.bikeState.vy = 0;
      this.bikeState.vz = 0;
      this.bikeState.speed = 0;
      this.bikeState.rotY = h.spawnPos.rotY;
      this.bikeState.tippedOver = false;
      this.bikeState.tipTimer = 0;
      this.bikeState.wheelieAngle = 0;
      this.bikeState.wheelieVel = 0;
      this.dismountBike();
    }
    this.playerState.x = h.position.x - 0.35;
    this.playerState.z = h.position.z + 0.45;
    this.playerState.y = h.roofHeight + 0.38;
    this.playerState.vx = 0;
    this.playerState.vy = 0;
    this.playerState.vz = 0;
    this.playerState.grounded = true;
    this.playerState.rotY = Math.PI * 0.22;
    this.playerRig.root.position.set(this.playerState.x, this.playerState.y, this.playerState.z);
    this.cameraManualOffset = 0;
    this.freeCamYaw = this.playerState.rotY;
    this.cameraYaw = this.playerState.rotY;
    this.snapCameraImmediate();
    this.audio.playUiClick();
    this.notify(`${h.name} çatısına çıktın! Kuşlarına yem verebilirsin.`, 'info');
  }

  public exitHouseRoof(houseId?: string): void {
    const h =
      (houseId ? HOUSES.find((item) => item.id === houseId) : undefined) ??
      HOUSES.slice().sort(
        (a, b) =>
          Math.hypot(a.position.x - this.playerState.x, a.position.z - this.playerState.z) -
          Math.hypot(b.position.x - this.playerState.x, b.position.z - this.playerState.z)
      )[0];
    if (!h) return;
    this.isSitting = false;
    this.sittingBenchId = null;
    this.sittingHouseId = null;
    this.isSleeping = false;
    this.sleepHouseId = null;
    this.playerState.x = h.spawnPos.x;
    this.playerState.z = h.spawnPos.z;
    this.playerState.y = groundHeightAt(h.spawnPos.x, h.spawnPos.z);
    this.playerState.vx = 0;
    this.playerState.vy = 0;
    this.playerState.vz = 0;
    this.playerState.grounded = true;
    this.playerRig.root.position.set(this.playerState.x, this.playerState.y, this.playerState.z);
    this.freeCamYaw = h.spawnPos.rotY;
    this.cameraYaw = h.spawnPos.rotY;
    this.snapCameraImmediate();
    this.audio.playUiClick();
    this.notify('Çatıdan aşağı indin.', 'info');
  }

  public notify(text: string, tone: 'info' | 'success' | 'warn' | 'error' = 'info'): void {
    this.notification = { text, tone, id: this.notifSeq++ };
    this.notificationTimer = 3.6;
  }

  public togglePhotoMode(): void {
    this.photoMode = !this.photoMode;
    this.audio.playUiClick();
    this.notify(
      this.photoMode ? 'Fotoğraf Modu Açık (Çıkmak için P)' : 'Fotoğraf Modu Kapatıldı',
      'info'
    );
  }

  public previewGarageRev(mods: BikeMods): void {
    const spec = this.getActiveBikeSpec();
    this.audio.playGarageRev(spec.engineBasePitch, mods.exhaustType, spec.bikeClass, spec.soundProfile);
    this.garageShowroom?.triggerSmokePreview(
      mods.exhaustSmokeColor ?? '#d1d5db',
      mods.exhaustSmokeStyle ?? 'clean'
    );
  }

  public fastTravelTo(x: number, z: number, label: string): void {
    this.isSitting = false;
    this.sittingBenchId = null;
    this.sittingHouseId = null;
    this.isSleeping = false;
    this.sleepHouseId = null;
    const col = resolveCircleAABB(x, z, this.playerState.onBike ? 0.9 : 0.48, this.world.colliders);
    const tx = Math.max(-332, Math.min(332, col.x));
    const tz = Math.max(-332, Math.min(182, col.z));
    const ty = groundHeightAt(tx, tz);
    if (this.playerState.onBike) {
      this.bikeState.x = tx;
      this.bikeState.z = tz;
      this.bikeState.y = ty;
      this.bikeState.vx = 0;
      this.bikeState.vy = 0;
      this.bikeState.vz = 0;
      this.bikeState.speed = 0;
      this.bikeState.tippedOver = false;
      this.bikeState.tipTimer = 0;
      this.bikeState.leanAngle = 0;
      this.bikeState.wheelieAngle = 0;
      this.bikeState.wheelieVel = 0;
    } else {
      this.playerState.x = tx;
      this.playerState.z = tz;
      this.playerState.y = ty;
      this.playerState.vx = 0;
      this.playerState.vy = 0;
      this.playerState.vz = 0;
      this.playerState.grounded = true;
    }
    this.cameraManualOffset = 0;
    this.snapCameraImmediate();
    this.audio.playUiClick();
    this.notify(`${label} konumuna hızlı gidildi.`, 'success');
  }

  private awardBonus(label: string, money: number, xp: number): void {
    const xpRes = applyXpGain(this.saveData, xp);
    const prevBonus = xpRes.next.stats.totalBonusMoneyEarned ?? 0;
    this.saveData = {
      ...xpRes.next,
      money: xpRes.next.money + money,
      stats: {
        ...xpRes.next.stats,
        totalBonusMoneyEarned: prevBonus + money,
      },
    };
    this.onSaveChange(this.saveData);
    this.persistSave(this.saveData);
    this.bonusBadge = {
      text: `${label} · +${money} ₺`,
      id: this.bonusSeq++,
    };
    this.bonusBadgeTimer = 2.6;
    this.audio.playBonusChime(1.0);
    if (xpRes.leveledUp) {
      this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
    }
  }

  public rescuePlayer(): void {
    this.isSitting = false;
    this.sittingBenchId = null;
    this.sittingHouseId = null;
    this.isSleeping = false;
    this.sleepHouseId = null;
    this.turnSignal = 'off';
    const px = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
    const pz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
    const safe = findNearestSafeRoadPos(px, pz, this.world.colliders);
    this.bikeState.x = safe.x;
    this.bikeState.z = safe.z;
    this.bikeState.y = safe.y;
    this.bikeState.vx = 0;
    this.bikeState.vy = 0;
    this.bikeState.vz = 0;
    this.bikeState.speed = 0;
    this.bikeState.rotY = safe.rotY;
    this.bikeState.tippedOver = false;
    this.bikeState.tipTimer = 0;
    this.bikeState.leanAngle = 0;
    this.bikeState.wheelieAngle = 0;
    this.bikeState.wheelieVel = 0;
    if (!this.playerState.onBike) {
      this.playerState.x = safe.x - Math.cos(safe.rotY) * 1.15;
      this.playerState.z = safe.z + Math.sin(safe.rotY) * 1.15;
      this.playerState.y = groundHeightAt(this.playerState.x, this.playerState.z);
      this.playerState.vx = 0;
      this.playerState.vy = 0;
      this.playerState.vz = 0;
      this.playerState.grounded = true;
    }
    this.cameraManualOffset = 0;
    this.freeCamYaw = safe.rotY;
    this.cameraYaw = safe.rotY;
    this.snapCameraImmediate();
    this.audio.playUiClick();
    this.notify(
      this.inTaxi ? 'Taksi en yakın güvenli yola çıkarıldı.' : 'Motosiklet en yakın güvenli yola çıkarıldı.',
      'info'
    );
  }

  public summonBikeToPlayer(): boolean {
    if (this.playerState.onBike) return false;

    const px = this.playerState.x;
    const pz = this.playerState.z;
    const py = this.playerState.y;
    const heading = this.playerState.rotY;

    // Default to nearest safe road position near player
    const safe = findNearestSafeRoadPos(px, pz, this.world.colliders);
    let targetX = safe.x;
    let targetZ = safe.z;
    let targetRotY = safe.rotY;

    // If player is outdoors near ground level, try placing bike cleanly right beside them first
    if (py < 1.2) {
      const candidates = [
        { dx: Math.cos(heading) * 2.8, dz: -Math.sin(heading) * 2.8 },
        { dx: -Math.cos(heading) * 2.8, dz: Math.sin(heading) * 2.8 },
        { dx: Math.sin(heading) * 3.0, dz: Math.cos(heading) * 3.0 },
        { dx: -Math.sin(heading) * 3.0, dz: -Math.cos(heading) * 3.0 },
      ];
      for (const c of candidates) {
        const cx = px + c.dx;
        const cz = pz + c.dz;
        const test = resolveCircleAABB(cx, cz, 1.05, this.world.colliders, groundHeightAt(cx, cz));
        if (!test.hit && Math.hypot(cx - safe.x, cz - safe.z) < 20) {
          targetX = cx;
          targetZ = cz;
          targetRotY = heading;
          break;
        }
      }
    }

    this.bikeState.x = targetX;
    this.bikeState.z = targetZ;
    this.bikeState.y = groundHeightAt(targetX, targetZ);
    this.bikeState.vx = 0;
    this.bikeState.vy = 0;
    this.bikeState.vz = 0;
    this.bikeState.speed = 0;
    this.bikeState.rotY = targetRotY;
    this.bikeState.steerAngle = 0;
    this.bikeState.leanAngle = 0;
    this.bikeState.wheelieAngle = 0;
    this.bikeState.wheelieVel = 0;
    this.bikeState.suspensionOffset = 0;
    this.bikeState.tippedOver = false;
    this.bikeState.tipTimer = 0;
    this.bikeState.grounded = true;
    this.audio.playStarter();
    this.notify('Motosikletin yanına getirildi.', 'success');
    return true;
  }

  public resetRunState(): void {
    this.missions.cancelMission();
    this.ai.wantedStars = 0;
    this.bikeState.x = -2.6;
    this.bikeState.z = -14;
    this.bikeState.y = groundHeightAt(-2.6, -14);
    this.bikeState.vx = 0;
    this.bikeState.vy = 0;
    this.bikeState.vz = 0;
    this.bikeState.speed = 0;
    this.bikeState.rotY = 0;
    this.bikeState.steerAngle = 0;
    this.bikeState.leanAngle = 0;
    this.bikeState.wheelieAngle = 0;
    this.bikeState.wheelieVel = 0;
    this.bikeState.suspensionOffset = 0;
    this.bikeState.suspensionVel = 0;
    this.bikeState.frontComp = 0;
    this.bikeState.frontCompVel = 0;
    this.bikeState.rearComp = 0;
    this.bikeState.rearCompVel = 0;
    this.bikeState.pitchAngle = 0;
    this.bikeState.isDrifting = false;
    this.bikeState.driftIntensity = 0;
    this.bikeState.tippedOver = false;
    this.bikeState.tipTimer = 0;
    this.bikeState.cleanRideAccumM = 0;
    this.inTaxi = false;
    this.bikeRig.root.visible = true;
    this.world.setParkedTaxiVisible(true);
    this.isSitting = false;
    this.sittingHouseId = null;
    this.isSleeping = false;
    this.sleepTimer = 0;
    this.sleepMidApplied = false;
    this.sleepHouseId = null;
    this.energy = 100;
    this.hunger = 100;
    this.thirst = 100;
    this.lowEnergyWarned = false;
    this.lowHungerWarned = false;
    this.lowThirstWarned = false;
    if (!this.playerState.onBike) {
      this.mountBike();
    }
    this.cameraManualOffset = 0;
    this.freeCamYaw = 0;
    this.cameraYaw = 0;
  }

  private standUpFromSofa(): void {
    if (!this.isSitting) return;
    if (this.sittingBenchId) {
      const bench = this.world.benches.find((b) => b.id === this.sittingBenchId);
      if (bench) {
        this.playerState.x = bench.standX;
        this.playerState.y = groundHeightAt(bench.standX, bench.standZ);
        this.playerState.z = bench.standZ;
      }
      this.sittingBenchId = null;
    } else {
      const h = this.sittingHouseId
        ? HOUSES.find((item) => item.id === this.sittingHouseId)
        : undefined;
      if (h) {
        this.playerState.x = h.position.x - 2.55;
        this.playerState.y = 0.1;
        this.playerState.z = h.position.z + 0.15;
      }
      this.sittingHouseId = null;
    }
    this.playerState.vx = 0;
    this.playerState.vy = 0;
    this.playerState.vz = 0;
    this.playerState.grounded = true;
    this.isSitting = false;
    this.standUpAnimTimer = 0.45;
    this.audio.playUiClick();
  }

  private mountBike(): void {
    this.standUpAnimTimer = 0;
    this.doorAnimTimer = 0;
    // Detect which side the player approached from (default left = -1)
    const rightX = Math.cos(this.bikeState.rotY);
    const rightZ = -Math.sin(this.bikeState.rotY);
    const relX = this.playerState.x - this.bikeState.x;
    const relZ = this.playerState.z - this.bikeState.z;
    const sideDot = relX * rightX + relZ * rightZ;
    this.mountSideSign = sideDot > 0.25 ? 1 : -1;

    this.playerState.onBike = true;
    this.scene.remove(this.playerRig.root);
    this.bikeRig.riderSeatAnchor.add(this.playerRig.root);
    const seatLocalY = this.bikeRig.riderSeatAnchor.position.y || 0.78;
    // Start standing firmly beside the bike at ground level (no floating or tank clipping)
    this.playerRig.root.position.set(this.mountSideSign * 0.72, -seatLocalY, -0.06);
    this.playerRig.root.rotation.set(0, 0, 0);
    this.mountBlendTimer = GameEngine.MOUNT_ANIM_DURATION;
    this.mountAnimKind = 'mount';
    this.mountAnimTimer = GameEngine.MOUNT_ANIM_DURATION;
    this.mountFoleyStage = 0;
    this.bikeState.suspensionVel -= 0.24;
    let diff = this.cameraYaw - this.bikeState.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.cameraManualOffset = diff;
    this.camIdleTimer = 0.8;
    this.audio.playMountFoley('mount_step');
  }

  private dismountBike(): void {
    this.playerState.onBike = false;
    this.aeroTuckToggled = false;
    this.turnSignal = 'off';
    this.signalBlinkTimer = 0;
    this.signalPrevLit = false;

    // Capture exact world position of riderSeatAnchor BEFORE reparenting so frame 0 has zero pop
    this.bikeRig.root.updateMatrixWorld(true);
    const seatWorld = new THREE.Vector3();
    this.bikeRig.riderSeatAnchor.getWorldPosition(seatWorld);
    this.dismountStartX = seatWorld.x;
    this.dismountStartY = seatWorld.y;
    this.dismountStartZ = seatWorld.z;

    this.bikeRig.riderSeatAnchor.remove(this.playerRig.root);
    this.scene.add(this.playerRig.root);

    // Try classic left side first; if blocked by building/wall, step off right side cleanly
    const leftX = -Math.cos(this.bikeState.rotY) * 0.96;
    const leftZ = Math.sin(this.bikeState.rotY) * 0.96;
    let chosenSide = -1;
    let targetX = this.bikeState.x + leftX;
    let targetZ = this.bikeState.z + leftZ;
    let col = resolveCircleAABB(targetX, targetZ, 0.42, this.world.colliders);
    if (col.hit) {
      chosenSide = 1;
      targetX = this.bikeState.x - leftX;
      targetZ = this.bikeState.z - leftZ;
      col = resolveCircleAABB(targetX, targetZ, 0.42, this.world.colliders);
    }
    this.mountSideSign = chosenSide;
    this.playerState.x = col.x;
    this.playerState.z = col.z;
    this.playerState.y = groundHeightAt(this.playerState.x, this.playerState.z);
    this.playerState.vx = 0;
    this.playerState.vy = 0;
    this.playerState.vz = 0;
    this.playerState.rotY = this.bikeState.rotY;
    this.playerRig.root.position.set(this.dismountStartX, this.dismountStartY, this.dismountStartZ);
    this.playerRig.root.rotation.set(0, this.bikeState.rotY, 0);
    this.mountBlendTimer = GameEngine.MOUNT_ANIM_DURATION;
    this.mountAnimKind = 'dismount';
    this.mountAnimTimer = GameEngine.MOUNT_ANIM_DURATION;
    this.mountFoleyStage = 0;
    this.bikeState.suspensionVel += 0.28;
    // Immediately silence motorcycle engine tone on dismount
    this.audio.stopEngineImmediately();
    if (this.motoTaxi && this.motoTaxi.phase === 'dropoff') {
      this.notify('Müşteri motorun arkasında bekliyor — devam etmek için motoruna bin.', 'info');
    } else if (this.defneOnBike) {
      this.notify('Defne motorun üzerinde bekliyor — sürüşe devam etmek için bin.', 'info');
    }
    this.freeCamYaw = this.cameraYaw;
    this.cameraManualOffset = 0;
    this.audio.playMountFoley('dismount_kick');
  }

  private getPlayerFootSurface(): 'asphalt' | 'dirt' | 'offroad' | 'tile' | 'wood' {
    const px = this.playerState.x;
    const py = this.playerState.y;
    const pz = this.playerState.z;
    for (let i = 0; i < this.world.houseZones.length; i++) {
      const z = this.world.houseZones[i];
      if (px >= z.minX && px <= z.maxX && pz >= z.minZ && pz <= z.maxZ) {
        if (py >= z.ceilingY) return 'tile';
        return z.id.startsWith('shop_') ? 'tile' : 'wood';
      }
    }
    return getSurfaceType(px, pz);
  }

  private mergeInputs(): void {
    const kLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? -1 : 0;
    const kRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const kUp = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kDown = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? -1 : 0;

    const kbX = kLeft + kRight;
    const kbY = kUp + kDown;

    const touchX = this.touchInput.moveX ?? 0;
    const touchY = this.touchInput.moveY ?? 0;
    this.input.moveX = Math.abs(touchX) > 0.05 ? touchX : kbX;
    this.input.moveY = Math.abs(touchY) > 0.05 ? touchY : kbY;

    const joyThrottle = touchY > 0.42 && !this.touchInput.brake;
    const joyBrake = touchY < -0.48 && !this.touchInput.throttle;
    this.input.brake = Boolean(this.touchInput.brake) || joyBrake || kDown < 0;
    this.input.throttle = Boolean(this.touchInput.throttle) || joyThrottle || kUp > 0;
    this.input.drift = Boolean(this.touchInput.drift) || this.keys.has('Space');
    this.input.wheelie = Boolean(this.touchInput.wheelie) || (this.playerState.onBike && this.keys.has('KeyQ'));
    this.input.aeroTuck = this.playerState.onBike && !this.inTaxi && this.aeroTuckToggled;
    this.input.burnout = this.playerState.onBike && (Boolean(this.touchInput.burnout) || this.keys.has('KeyB'));
    this.input.rev = Boolean(this.touchInput.rev) || this.keys.has('KeyG');
    this.input.jump = this.keys.has('Space') || Boolean(this.touchInput.jump);
    this.input.sprint = this.keys.has('ShiftLeft') || Boolean(this.touchInput.sprint);
    this.input.slowWalk =
      this.keys.has('ControlLeft') ||
      this.keys.has('AltLeft') ||
      Boolean(this.touchInput.slowWalk);
    this.input.inhale = Boolean(this.touchInput.inhale) || this.keys.has('KeyY');
  }

  private spawnSmoke(
    x: number,
    y: number,
    z: number,
    dark: boolean,
    isBurnout = false,
    tintHex?: number,
    scaleMult = 1,
    opacityMult = 1,
    initialVelocity?: { vx: number; vy: number; vz: number }
  ): void {
    for (const p of this.smokePool) {
      if (p.life <= 0) {
        p.maxLife = (isBurnout ? 1.15 + Math.random() * 0.45 : 0.65) * Math.max(0.7, Math.min(1.5, scaleMult));
        p.life = p.maxLife;
        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar((isBurnout ? 0.85 : 0.6) * scaleMult);
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.color.setHex(tintHex ?? (dark ? 0x64748b : isBurnout ? 0xf8fafc : 0xe2e8f0));
        mat.opacity = Math.min(0.85, (tintHex ? 0.52 : isBurnout ? 0.62 : 0.45) * opacityMult);
        p.mesh.visible = true;
        p.vx = initialVelocity?.vx ?? (Math.random() - 0.5) * (isBurnout ? 1.9 : 1.2);
        p.vy = initialVelocity?.vy ?? (isBurnout ? 1.15 + Math.random() * 0.85 : 0.7 + Math.random() * 0.6);
        p.vz = initialVelocity?.vz ?? (Math.random() - 0.5) * (isBurnout ? 1.9 : 1.2);
        return;
      }
    }
  }

  private spawnCigSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    isExhale: boolean
  ): void {
    for (const p of this.cigSmokePool) {
      if (p.life <= 0) {
        p.maxLife = isExhale ? 2.0 + Math.random() * 0.65 : 1.45 + Math.random() * 0.48;
        p.life = p.maxLife;
        p.baseScale = isExhale ? 0.48 : 0.14;
        p.growScale = isExhale ? 2.75 : 1.15;
        p.baseOpacity = isExhale ? 0.34 : 0.26;
        p.curlPhase = Math.random() * Math.PI * 2;
        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar(p.baseScale);
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.color.setHex(isExhale ? 0xf8fafc : 0xcbd5e1);
        mat.opacity = p.baseOpacity;
        p.mesh.visible = true;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        return;
      }
    }
  }

  private spawnCigAshBurst(x: number, y: number, z: number): void {
    let spawned = 0;
    for (const a of this.cigAshPool) {
      if (a.life <= 0) {
        a.maxLife = 0.72 + Math.random() * 0.36;
        a.life = a.maxLife;
        a.mesh.position.set(
          x + (Math.random() - 0.5) * 0.014,
          y + (Math.random() - 0.5) * 0.01,
          z + (Math.random() - 0.5) * 0.014
        );
        a.mesh.scale.setScalar(0.7 + Math.random() * 0.65);
        const mat = a.mesh.material as THREE.MeshBasicMaterial;
        // Occasional glowing orange cinder fleck mixed with grey ash
        mat.color.setHex(spawned === 0 && Math.random() < 0.65 ? 0xf97316 : 0x9ca3af);
        mat.opacity = 0.92;
        a.mesh.visible = true;
        a.vx = (Math.random() - 0.5) * 0.22;
        a.vy = -0.18 - Math.random() * 0.16;
        a.vz = (Math.random() - 0.5) * 0.22;
        spawned++;
        if (spawned >= 4) return;
      }
    }
  }

  private spawnSmokeRing(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    rotY: number,
    baseScale: number,
    baseOpacity: number
  ): void {
    for (const r of this.smokeRingPool) {
      if (r.life <= 0) {
        r.maxLife = 2.9 + Math.random() * 0.65;
        r.life = r.maxLife;
        r.vx = vx;
        r.vy = vy;
        r.vz = vz;
        r.baseScale = baseScale;
        r.growScale = 2.6 + Math.random() * 0.7;
        r.baseOpacity = baseOpacity;
        r.wobblePhase = Math.random() * Math.PI * 2;
        r.baseRotY = rotY;
        r.mesh.position.set(x, y, z);
        r.mesh.rotation.set(0, rotY, 0);
        r.mesh.scale.setScalar(baseScale);
        const mat = r.mesh.material as THREE.MeshBasicMaterial;
        mat.color.setHex(0xf1f5f9);
        mat.opacity = baseOpacity;
        r.mesh.visible = true;
        return;
      }
    }
  }

  private spawnImpactBurst(x: number, y: number, z: number, isHeavy: boolean): void {
    for (const r of this.impactRingPool) {
      if (r.life <= 0) {
        r.maxLife = isHeavy ? 0.28 : 0.2;
        r.life = r.maxLife;
        r.mesh.position.set(x, y, z);
        r.mesh.lookAt(this.camera.position);
        r.mesh.scale.setScalar(isHeavy ? 1.1 : 0.8);
        const mat = r.mesh.material as THREE.MeshBasicMaterial;
        mat.color.setHex(isHeavy ? 0xfb923c : 0xfef08a);
        mat.opacity = 0.92;
        r.mesh.visible = true;
        break;
      }
    }
    const puffCount = isHeavy ? 7 : 4;
    for (let s = 0; s < puffCount; s++) {
      this.spawnSmoke(
        x + (Math.random() - 0.5) * 0.24,
        y + (Math.random() - 0.5) * 0.18,
        z + (Math.random() - 0.5) * 0.24,
        false,
        false
      );
    }
  }

  private startPlayerAttack(kind: 'punch' | 'kick'): void {
    this.attackKind = kind;
    this.attackElapsed = 0;
    this.attackImpactDone = false;

    if (kind === 'punch') {
      this.attackVariant = this.punchComboStep;
      this.punchComboStep = (this.punchComboStep + 1) % 3;
      this.attackDuration = this.attackVariant === 2 ? 0.4 : 0.31;
    } else {
      this.attackVariant = this.kickComboStep;
      this.kickComboStep = (this.kickComboStep + 1) % 2;
      this.attackDuration = this.attackVariant === 1 ? 0.5 : 0.42;
    }
    this.comboResetTimer = 1.05;

    // Soft target facing assist so punches/kicks snap cleanly toward the nearest pedestrian in front
    const target = this.ai.findNearestMeleeTarget(
      this.playerState.x,
      this.playerState.z,
      this.playerState.rotY,
      3.4
    );
    if (target) {
      this.playerState.rotY = target.yaw;
      // Subtle athletic step forward if slightly out of immediate contact distance
      if (target.dist > 1.35) {
        const lunge = Math.min(0.45, (target.dist - 1.2) * 0.42);
        const lx = this.playerState.x + Math.sin(this.playerState.rotY) * lunge;
        const lz = this.playerState.z + Math.cos(this.playerState.rotY) * lunge;
        const col = resolveCircleAABB(lx, lz, 0.45, this.world.colliders, this.playerState.y);
        this.playerState.x = col.x;
        this.playerState.z = col.z;
      }
    }

    this.audio.playWhoosh(kind === 'kick', this.attackVariant);
    this.energy = Math.max(0, this.energy - (kind === 'kick' ? 2.0 : 1.2));
  }

  private stampSkidMark(x: number, z: number, rotY: number, wide = false): void {
    if (this.skidPool.length === 0) return;
    const item = this.skidPool[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.skidPool.length;
    item.life = item.maxLife;
    item.mesh.position.set(x, groundHeightAt(x, z) + 0.032, z);
    item.mesh.rotation.set(0, rotY, 0);
    item.mesh.scale.set(wide ? 1.35 : 1.0, 1, wide ? 1.18 : 1.0);
    (item.mesh.material as THREE.MeshBasicMaterial).opacity = wide ? 0.62 : 0.46;
    item.mesh.visible = true;
  }

  private updateAtmosphere(dt: number): {
    isNight: boolean;
    timeLabel: string;
    dayPeriodLabel: string;
    weatherLabel: string;
    weatherGripMult: number;
    seasonLabel: string;
    activeEventLabel: string | null;
  } {
    const mode = this.saveData.settings.timeMode;
    if (mode === 'auto') {
      // Calm, realistic pace: 1 full 24h game day = 16 real minutes (40s per game hour)
      const prevTime = this.timeOfDay;
      const nextTime = prevTime + dt * (1 / 960);
      if (nextTime >= 1) {
        this.timeOfDay = nextTime % 1;
        this.dayNumber += 1;
        this.saveData = { ...this.saveData, dayNumber: this.dayNumber };
        this.saveDirty = true;
        this.notify(`Yeni gün başladı · Gün ${this.dayNumber}`, 'info');
      } else {
        this.timeOfDay = nextTime;
      }
    } else if (mode === 'day') {
      this.timeOfDay = 0.42;
    } else if (mode === 'evening') {
      this.timeOfDay = 0.74;
    } else {
      this.timeOfDay = 0.96;
    }

    const seasonId = this.getActiveSeasonId();
    const seasonSpec = SEASONS.find((s) => s.id === seasonId) ?? SEASONS[1];
    const activeEvent = getActiveNeighborhoodEvent(this.dayNumber);

    const wMode = this.saveData.settings.weatherMode;
    if (wMode === 'auto') {
      this.weatherTimer += dt;
      if (this.weatherTimer > 220) {
        this.weatherTimer = 0;
        const pool: Array<'clear' | 'cloudy' | 'rain' | 'fog' | 'snow'> =
          seasonId === 'winter'
            ? ['clear', 'cloudy', 'snow', 'fog']
            : seasonId === 'autumn'
            ? ['clear', 'cloudy', 'rain', 'fog']
            : ['clear', 'cloudy', 'rain'];
        const curIdx = pool.indexOf(this.currentWeather);
        this.currentWeather = pool[(curIdx + 1) % pool.length];
      }
    } else {
      this.currentWeather = wMode;
    }

    let nightFactor = 0;
    let eveningFactor = 0;
    if (this.timeOfDay >= 0.65 && this.timeOfDay < 0.82) {
      const t = (this.timeOfDay - 0.65) / 0.17;
      eveningFactor = Math.sin(t * Math.PI);
      nightFactor = t > 0.5 ? (t - 0.5) * 2 : 0;
    } else if (this.timeOfDay >= 0.82 || this.timeOfDay < 0.2) {
      nightFactor = 1;
    } else if (this.timeOfDay >= 0.2 && this.timeOfDay < 0.28) {
      const t = (this.timeOfDay - 0.2) / 0.08;
      nightFactor = 1 - t;
      eveningFactor = Math.sin(t * Math.PI) * 0.6;
    }

    _skyColor.copy(_daySky).lerp(_eveSky, eveningFactor).lerp(_nightSky, nightFactor);
    if (this.currentWeather !== 'clear') {
      const tintAmt =
        this.currentWeather === 'fog'
          ? 0.68
          : this.currentWeather === 'snow'
          ? 0.52
          : this.currentWeather === 'rain'
          ? 0.55
          : 0.35;
      _skyColor.lerp(_weatherSkyTint, tintAmt);
    }
    _fogColor.copy(_skyColor);
    (this.scene.background as THREE.Color).copy(_skyColor);
    (this.scene.fog as THREE.FogExp2).color.copy(_fogColor);
    (this.scene.fog as THREE.FogExp2).density =
      this.currentWeather === 'fog'
        ? 0.0135
        : this.currentWeather === 'snow'
        ? 0.0086
        : this.currentWeather === 'rain'
        ? 0.0078
        : 0.0038;

    const focusPx = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
    const focusPy = this.playerState.onBike ? this.bikeState.y : this.playerState.y;
    const focusPz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
    this.world.updateAtmosphereVisuals(focusPx, focusPz, _skyColor, nightFactor, dt, focusPy);

    const weatherSunScale =
      this.currentWeather === 'fog'
        ? 0.54
        : this.currentWeather === 'snow'
        ? 0.72
        : this.currentWeather === 'rain'
        ? 0.62
        : this.currentWeather === 'cloudy'
        ? 0.78
        : 1.0;
    this.sunLight.color.copy(_daySunColor).lerp(_eveSunColor, eveningFactor).lerp(_nightSunColor, nightFactor);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.45, 0.32, nightFactor) * weatherSunScale;
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.75, 0.28, nightFactor);

    // Wet/icy asphalt sheen when raining or snowing
    const roadRoughness =
      this.currentWeather === 'rain' ? 0.34 : this.currentWeather === 'snow' ? 0.42 : 0.82;
    this.world.roadMaterial.roughness = roadRoughness;
    this.world.roadMaterialNS.roughness = roadRoughness;

    this.rainPoints.visible = this.currentWeather === 'rain';
    if (this.rainPoints.visible) {
      this.rainPoints.position.set(focusPx, 0, focusPz);
      const posAttr = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let ry = posAttr.getY(i) - dt * 16;
        if (ry < 0) ry = 14;
        posAttr.setY(i, ry);
      }
      posAttr.needsUpdate = true;
    }

    this.snowPoints.visible = this.currentWeather === 'snow';
    if (this.snowPoints.visible) {
      this.snowPoints.position.set(focusPx, 0, focusPz);
      const posAttr = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
      const nowSec = performance.now() * 0.001;
      for (let i = 0; i < posAttr.count; i++) {
        let sx = posAttr.getX(i) + Math.sin(nowSec + i) * dt * 0.65;
        let sy = posAttr.getY(i) - dt * 2.2;
        if (sy < 0) {
          sy = 14;
          sx = (Math.random() - 0.5) * 34;
        }
        posAttr.setX(i, sx);
        posAttr.setY(i, sy);
      }
      posAttr.needsUpdate = true;
    }

    const sunAngle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunY = Math.max(12, Math.sin(sunAngle) * 75);
    const sunX = Math.cos(sunAngle) * 65;
    // Texel-snap directional shadow frustum to reduce shadow shimmer and improve GPU cache locality
    const snapX = Math.round(focusPx / 1.5) * 1.5;
    const snapZ = Math.round(focusPz / 1.5) * 1.5;
    this.sunLight.position.set(snapX + sunX, sunY, snapZ + 30);
    this.sunLight.target.position.set(snapX, 0, snapZ);

    // Opposite cool rim light & celestial Sun/Moon sphere
    this.rimLight.position.set(focusPx - sunX * 0.7, 34, focusPz - 36);
    this.rimLight.intensity = THREE.MathUtils.lerp(0.45, 0.22, nightFactor);

    const discElevation = Math.sin(sunAngle) * 145;
    this.sunDisc.visible = this.currentWeather !== 'rain' && this.currentWeather !== 'fog';
    this.sunDisc.position.set(
      focusPx + Math.cos(sunAngle) * 195,
      nightFactor > 0.5 ? Math.max(48, Math.abs(discElevation) + 32) : Math.max(16, discElevation),
      focusPz + 95
    );
    this.sunDiscMat.color.setHex(
      nightFactor > 0.5 ? 0xe2e8f0 : eveningFactor > 0.3 ? 0xfb923c : 0xfef3c7
    );

    const lampTarget =
      nightFactor > 0.32 ||
      eveningFactor > 0.42 ||
      this.currentWeather === 'rain' ||
      this.currentWeather === 'fog'
        ? 1
        : 0;
    this.lampBlend = THREE.MathUtils.lerp(this.lampBlend, lampTarget, Math.min(1, dt * 1.45));
    const lampOn = this.lampBlend > 0.35;
    this.lastIsNight = lampOn;
    for (const l of this.world.lampLights) {
      l.intensity = 16 * this.lampBlend;
    }
    for (const em of this.world.lampEmissives) {
      em.emissiveIntensity = 2.2 * this.lampBlend;
    }

    const hour = Math.floor(this.timeOfDay * 24);
    const min = Math.floor(((this.timeOfDay * 24) % 1) * 60);
    const timeLabel = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    const dayPeriodLabel =
      hour >= 5 && hour < 12
        ? 'Sabah'
        : hour >= 12 && hour < 17
        ? 'Öğle'
        : hour >= 17 && hour < 21
        ? 'Akşam'
        : 'Gece';
    const weatherLabel =
      this.currentWeather === 'snow'
        ? 'Karlı'
        : this.currentWeather === 'fog'
        ? 'Sisli'
        : this.currentWeather === 'rain'
        ? 'Yağmurlu'
        : this.currentWeather === 'cloudy'
        ? 'Bulutlu'
        : 'Açık';
    const weatherGripMult =
      this.currentWeather === 'snow' ? 0.72 : this.currentWeather === 'rain' ? 0.86 : 1.0;
    return {
      isNight: lampOn,
      timeLabel,
      dayPeriodLabel,
      weatherLabel,
      weatherGripMult,
      seasonLabel: seasonSpec.label,
      activeEventLabel: `${activeEvent.title} · ${activeEvent.bonusLabel}`,
    };
  }

  private handleHeistEvent(e: HeistEvent): void {
    if (e.kind === 'notify') this.notify(e.text, e.tone);
    else if (e.kind === 'waypoint') this.setCustomWaypoint(e.point);
    else if (e.kind === 'wanted') {
      this.ai.addWantedHeat(e.level, e.x, e.z);
      this.ai.spawnZabitaSquad(e.x, e.z);
    } else if (e.kind === 'sound') {
      if (e.name === 'door') this.audio.playDoorSwing(true);
      else if (e.name === 'alarm') this.audio.playAlarmSiren();
      else if (e.name === 'talk') this.audio.playMessagePing();
      else this.audio.playUiClick();
    } else if (e.kind === 'cooldown') {
      this.saveData = {
        ...this.saveData,
        jobCooldowns: { ...(this.saveData.jobCooldowns ?? {}), heist_villa_story: Date.now() },
      };
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
    } else {
      const res = applyXpGain(
        {
          ...this.saveData,
          money: this.saveData.money + e.money,
          totalHeistLoot: (this.saveData.totalHeistLoot ?? 0) + e.money,
          heistStoryDone: (this.saveData.heistStoryDone ?? 0) + 1,
        },
        120
      );
      this.saveData = res.next;
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      this.audio.playHeistSuccess();
      this.notify(`${e.title} tamamlandı! +${e.money} ₺ · +120 XP`, 'success');
    }
  }

  public resolveHeistPick(success: boolean): void {
    if (success) this.audio.playUiClick();
    else this.triggerHaptic(35);
    this.heistScene.resolvePick(success);
  }

  public advanceHeistDialog(accept: boolean): void {
    this.heistScene.advanceDialog(accept);
  }

  public closeHeistDialog(): void {
    this.heistScene.closeDialog();
  }

  private heistCooldownLeft(): number {
    const last = this.saveData.jobCooldowns?.heist_villa_story ?? 0;
    return Math.max(0, Math.ceil(HeistScene.COOLDOWN_SEC - (Date.now() - last) / 1000));
  }

  public cancelHeistPick(): void {
    this.heistScene.cancelPick();
  }

  private findNearestInteraction(): InteractionPrompt | null {
    if (this.isSleeping || this.transitionTargetApt || this.screen !== 'playing') return null;
    if (this.isSitting) {
      if (this.sittingBenchId) {
        const b = this.world.benches.find((item) => item.id === this.sittingBenchId);
        return {
          id: 'hotspot_stand_bench',
          type: 'bench_sit',
          title: b?.name ?? 'Park Bankı',
          subtitle: 'Dinlenirken enerjin yenileniyor',
          actionLabel: 'Ayağa Kalk',
          benchId: this.sittingBenchId,
        };
      }
      return {
        id: 'hotspot_stand_sofa',
        type: 'sit_sofa',
        title: 'Oturma Odası Koltuğu',
        subtitle: 'Dinlenirken enerjin yenileniyor',
        actionLabel: 'Koltuktan Kalk',
        houseId: this.sittingHouseId ?? undefined,
      };
    }

    const px = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
    const py = this.playerState.onBike ? this.bikeState.y : this.playerState.y;
    const pz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;

    const storyPrompt = this.heistScene.findPrompt(
      px, pz, this.playerState.onBike || this.inCar || this.playerState.onBike || this.inTaxi, this.timeOfDay, this.saveData.heistStoryDone ?? 0,
      this.heistCooldownLeft()
    );
    if (storyPrompt) return storyPrompt;

    const wsPrompt = this.worldSystems.findInteraction(px, pz, this.playerState.onBike, this.saveData);
    if (wsPrompt) return wsPrompt;

    const expPrompt = this.openWorld.findInteraction(px, pz, this.saveData);
    if (expPrompt) return expPrompt;

    let bestPrompt: InteractionPrompt | null = null;
    let bestDistSq = Infinity;

    for (const hs of this.world.hotspots) {
      if (hs.enabled === false) continue;
      if (hs.prompt.footOnly && this.playerState.onBike) continue;
      if (Math.abs((hs.y ?? 0.1) - py) > 2.2) continue;
      const dx = hs.x - px;
      const dz = hs.z - pz;
      const dSq = dx * dx + dz * dz;
      if (dSq <= hs.radius * hs.radius && dSq < bestDistSq) {
        bestDistSq = dSq;
        if (hs.prompt.type === 'taxi_stand' && this.inTaxi) {
          bestPrompt = {
            ...hs.prompt,
            title: 'Hasan Dayı Taksi Durağı',
            subtitle: this.missions.activeMission
              ? 'Taksiyi durağa bırakıp motoruna dönebilirsin'
              : 'Sarı taksiyle sıradaki yolcuyu al (+850..1.450 ₺)',
            actionLabel: this.missions.activeMission ? 'Taksiyi Bırak' : 'Yeni Yolcu Al',
          };
        } else if (hs.prompt.type === 'door_toggle' && hs.prompt.doorId) {
          const d = this.world.doors.find((item) => item.id === hs.prompt.doorId);
          bestPrompt = {
            ...hs.prompt,
            actionLabel: d?.isOpen ? 'Kapıyı Kapat' : 'Kapıyı Aç',
            subtitle: d?.isOpen ? 'Kapı şu an açık' : 'Kapı şu an kapalı',
          };
        } else {
          bestPrompt = hs.prompt;
        }
      }
    }
    return bestPrompt;
  }

  private handleInteraction(prompt: InteractionPrompt): void {
    this.audio.playUiClick();
    if (prompt.type === 'garage') {
      this.advanceStarterQuest(1, 150, 40, 'Garajdan motorunu aldın');
      this.onScreenRequest('garage');
    } else if (prompt.type === 'modify') {
      if ((this.saveData.starterQuestStep ?? 0) === 2) {
        this.advanceStarterQuest(3, 200, 50, 'Tamirciye ulaştın');
      }
      this.onScreenRequest('modify');
    } else if (prompt.type === 'clothes') {
      this.onScreenRequest('clothes');
    } else if (prompt.type === 'petshop') {
      this.onScreenRequest('petshop');
    } else if (prompt.type === 'market') {
      this.onScreenRequest('market');
    } else if (prompt.type === 'atm') {
      this.onScreenRequest('atm');
    } else if (prompt.type === 'barber') {
      this.onScreenRequest('barber');
    } else if (prompt.type === 'npc_talk' && prompt.npcId) {
      this.activeNpcId = prompt.npcId;
      this.onScreenRequest('npc_dialog');
    } else if (prompt.type === 'trash_bin') {
      this.onScreenRequest('trash');
    } else if (prompt.type === 'shop_job') {
      if (this.playerState.onBike) {
        this.notify('Dükkan işini yapmak için önce motordan inmelisin.', 'warn');
        return;
      }
      const now = Date.now();
      const jobKey = prompt.jobId ?? prompt.id;
      const readyAt = this.shopJobCooldowns[jobKey] ?? 0;
      if (now < readyAt) {
        const waitSec = Math.ceil((readyAt - now) / 1000);
        this.notify(`Bu görev az önce yapıldı. ${waitSec} sn sonra tekrar çalışabilirsin.`, 'info');
        return;
      }
      const rewardMoney = prompt.rewardMoney ?? 240;
      const rewardXp = prompt.rewardXp ?? 35;
      this.shopJobCooldowns[jobKey] = now + 22000;
      this.doorAnimTimer = 0.55;
      this.audio.playCashRegister();
      const xpRes = applyXpGain(
        {
          ...this.saveData,
          money: this.saveData.money + rewardMoney,
        },
        rewardXp
      );
      this.saveData = xpRes.next;
      this.addReputation(4);
      this.hunger = Math.max(10, this.hunger - 3);
      this.thirst = Math.max(10, this.thirst - 4);
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      this.bonusBadge = {
        text: `+${rewardMoney} ₺ · ${prompt.title}`,
        id: this.bonusSeq++,
      };
      this.bonusBadgeTimer = 2.6;
      this.notify(
        `${prompt.title} tamamlandı! +${rewardMoney} ₺ · +${rewardXp} XP`,
        'success'
      );
      if (xpRes.leveledUp) {
        this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
      }
    } else if (prompt.type === 'bench_sit') {
      if (this.isSitting) {
        this.standUpFromSofa();
        return;
      }
      if (this.playerState.onBike) {
        this.notify('Bankta oturmak için önce motordan inmelisin.', 'warn');
        return;
      }
      const bench = prompt.benchId
        ? this.world.benches.find((b) => b.id === prompt.benchId)
        : undefined;
      if (bench) {
        this.playerState.x = bench.seatX;
        this.playerState.y = bench.seatY;
        this.playerState.z = bench.seatZ;
        this.playerState.rotY = bench.seatRotY;
        this.playerState.vx = 0;
        this.playerState.vy = 0;
        this.playerState.vz = 0;
        this.isSitting = true;
        this.sittingBenchId = bench.id;
        this.sittingHouseId = null;
        this.markNpcQuestFlag('rested_or_cleaned');
        this.notify(`${bench.name} üzerinde dinleniyorsun.`, 'info');
      }
    } else if (prompt.type === 'door_toggle' && prompt.doorId) {
      const toggled = this.world.toggleDoor(prompt.doorId);
      if (toggled) {
        this.doorAnimTimer = 0.48;
        this.audio.playDoorSwing(toggled.isOpen);
        this.notify(
          toggled.isOpen ? `${toggled.label} açıldı.` : `${toggled.label} kapatıldı.`,
          'info'
        );
      }
    } else if (prompt.type === 'doorbell' && prompt.apartmentId) {
      const bell = this.world.pulseDoorbell(prompt.apartmentId);
      this.doorAnimTimer = 0.42;
      this.audio.playDoorbell();
      this.markNpcQuestFlag('visited_apartment');
      const isOwned =
        prompt.houseId && this.saveData.ownedHouseIds.includes(prompt.houseId);
      if (isOwned) {
        this.notify(`${bell?.ownerLabel ?? 'Ev'} ziline basıldı (Kendi evin).`, 'info');
      } else {
        this.notify(`${bell?.ownerLabel ?? 'Apartman'} ziline basıldı — içeriden cevap yok.`, 'info');
      }
    } else if (prompt.type === 'apt_enter' && prompt.apartmentId) {
      if (this.playerState.onBike) {
        this.notify('Apartmana girmek için önce motordan inmelisin.', 'warn');
        return;
      }
      const apt = this.world.apartments.find((a) => a.id === prompt.apartmentId);
      if (apt) {
        this.doorAnimTimer = 0.48;
        this.audio.playDoorSwing(true);
        if (apt.id.startsWith('shop_')) {
          this.audio.playShopBell();
        }
        this.markNpcQuestFlag('visited_apartment');
        this.transitionApplied = false;
        this.transitionTargetApt = {
          x: apt.enterX,
          y: apt.enterY,
          z: apt.enterZ,
          rotY: apt.enterRotY,
          msg: `${apt.name} içine girdin.`,
        };
      }
    } else if (prompt.type === 'apt_exit' && prompt.apartmentId) {
      const apt = this.world.apartments.find((a) => a.id === prompt.apartmentId);
      if (apt) {
        this.doorAnimTimer = 0.48;
        this.audio.playDoorSwing(false);
        if (apt.id.startsWith('shop_')) {
          this.audio.playShopBell();
        }
        this.transitionApplied = false;
        this.transitionTargetApt = {
          x: apt.exitX,
          y: apt.exitY,
          z: apt.exitZ,
          rotY: apt.exitRotY,
          msg: `${apt.name} binasından çıktın.`,
        };
      }
    } else if (prompt.type === 'roof_exit') {
      this.exitHouseRoof(prompt.houseId);
    } else if (prompt.type === 'roof_enter' && prompt.houseId) {
      if (this.saveData.ownedHouseIds.includes(prompt.houseId)) {
        this.goToHouseRoof(prompt.houseId);
      } else {
        this.notify("Bu evin çatısına çıkmak için Emlak'tan tapusunu alabilirsin!", 'warn');
        this.onScreenRequest('houses');
      }
    } else if (prompt.type === 'feed_birds' && prompt.houseId) {
      const houseId = prompt.houseId;
      const coop = this.saveData.houseCoopById[houseId];
      if (!coop?.built) {
        this.notify('Bu evin çatısında henüz kümes yok. Pet Shop’tan kurabilirsin.', 'warn');
        return;
      }
      if (coop.birds.length === 0) {
        this.notify('Kümeste henüz kuş yok! Mahalle Pet Shop’tan güvercin alabilirsin.', 'warn');
        return;
      }
      const now = Date.now();
      const waitSec = Math.ceil((coop.lastFedAt + 45000 - now) / 1000);
      if (waitSec > 0) {
        this.notify(`Kuşlar tok! ${waitSec} sn sonra tekrar yem verebilirsin.`, 'info');
        return;
      }
      if (this.saveData.birdFeedCount <= 0) {
        this.notify('Kuş yemin bitti! Mahalle Pet Shop’tan yem paketi almalısın.', 'error');
        return;
      }
      const moneyBonus = 65 + coop.birds.length * 45;
      const xpBonus = 25 + coop.birds.length * 8;
      const updatedCoop = {
        ...coop,
        lastFedAt: now,
        totalFedCount: coop.totalFedCount + 1,
      };
      const xpRes = applyXpGain(
        {
          ...this.saveData,
          money: this.saveData.money + moneyBonus,
          birdFeedCount: Math.max(0, this.saveData.birdFeedCount - 1),
          houseCoopById: {
            ...this.saveData.houseCoopById,
            [houseId]: updatedCoop,
          },
        },
        xpBonus
      );
      this.saveData = xpRes.next;
      this.addReputation(3);
      this.world.pulseFeedFlock(houseId);
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      this.audio.playBirdChirp();
      this.notify(
        `${coop.birds.length} güvercin beslendi! +${moneyBonus} ₺ · +${xpBonus} XP`,
        'success'
      );
      if (xpRes.leveledUp) {
        this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
      }
    } else if (prompt.type === 'business_job') {
      this.onScreenRequest('missions');
    } else if (prompt.type === 'mechanic_job' && prompt.jobId) {
      this.startMission(prompt.jobId);
    } else if (prompt.type === 'house') {
      this.onScreenRequest('houses');
    } else if (prompt.type === 'fuel') {
      const bikeId = this.saveData.activeBikeId;
      const currentFuel = this.saveData.bikeFuelById[bikeId] ?? 100;
      if (currentFuel >= 98) {
        this.notify('Depon zaten dolu!', 'info');
        return;
      }
      const fuelPrice = 120;
      if (this.saveData.money < fuelPrice) {
        this.notify('Yetersiz bakiye! Yakıt için 120 ₺ gerekli.', 'error');
        return;
      }
      this.saveData = {
        ...this.saveData,
        money: this.saveData.money - fuelPrice,
        bikeFuelById: { ...this.saveData.bikeFuelById, [bikeId]: 100 },
      };
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      this.audio.playCashRegister();
      this.notify('Depo tamamen dolduruldu! (-120 ₺)', 'success');
    } else if (prompt.type === 'repair') {
      const bikeId = this.saveData.activeBikeId;
      const hp = this.saveData.bikeHealthById[bikeId] ?? 100;
      if (hp >= 99) {
        this.notify('Motosikletin durumu zaten mükemmel!', 'info');
        return;
      }
      const repairPrice = 150;
      if (this.saveData.money < repairPrice) {
        this.notify('Yetersiz bakiye! Tamir için 150 ₺ gerekli.', 'error');
        return;
      }
      this.saveData = {
        ...this.saveData,
        money: this.saveData.money - repairPrice,
        bikeHealthById: { ...this.saveData.bikeHealthById, [bikeId]: 100 },
        stats: { ...this.saveData.stats, totalRepairsDone: this.saveData.stats.totalRepairsDone + 1 },
      };
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      this.audio.playCashRegister();
      this.notify('Usta motoru sıfır gibi tamir etti! (-150 ₺)', 'success');
      if ((this.saveData.starterQuestStep ?? 0) === 2) {
        this.advanceStarterQuest(3, 200, 50, 'Tamirciye ulaştın');
      }
    } else if (prompt.type === 'tea_garden') {
      const teaPrice = 40;
      if (this.saveData.money < teaPrice) {
        this.notify('Yetersiz bakiye! Çay & Simit için 40 ₺ gerekli.', 'error');
        return;
      }
      const xpRes = applyXpGain(
        {
          ...this.saveData,
          money: this.saveData.money - teaPrice,
        },
        45
      );
      this.saveData = xpRes.next;
      this.addReputation(1);
      if (this.ai.wantedStars > 0) {
        this.ai.wantedCooldown = Math.min(this.ai.wantedCooldown, 4);
      }
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      this.consumeNeedItems(25, 30, 35);
      this.audio.playCashRegister();
      this.notify('Taze demli çay & simit molası! (+25 Enerji · +30 Yemek · +35 Su)', 'success');
      if (xpRes.leveledUp) {
        this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
      }
    } else if (prompt.type === 'sit_sofa') {
      if (this.isSitting) {
        this.standUpFromSofa();
        return;
      }
      if (this.playerState.onBike) {
        this.notify('Koltuğa oturmak için önce motordan inmelisin.', 'warn');
        return;
      }
      const h = prompt.houseId
        ? HOUSES.find((item) => item.id === prompt.houseId)
        : undefined;
      if (h) {
        this.playerState.x = h.position.x - 4.52;
        this.playerState.y = 0.42;
        this.playerState.z = h.position.z + 0.15;
        this.playerState.rotY = Math.PI / 2;
      }
      this.playerState.vx = 0;
      this.playerState.vy = 0;
      this.playerState.vz = 0;
      this.isSitting = true;
      this.sittingBenchId = null;
      this.sittingHouseId = prompt.houseId ?? null;
      this.notify('Koltuğa oturdun. Dinlenirken enerjin doluyor.', 'info');
    } else if (prompt.type === 'sleep_bed') {
      if (this.playerState.onBike) {
        this.notify('Uyumak için önce motordan inmelisin.', 'warn');
        return;
      }
      const hour = this.timeOfDay * 24;
      const mode = this.saveData.settings.timeMode;
      const isEveningOrNight =
        mode === 'evening' || mode === 'night' || hour >= 18 || hour < 6;
      if (!isEveningOrNight) {
        this.notify('Sadece akşamları (18:00 sonrası) uyuyabilirsin.', 'warn');
        return;
      }
      const h = prompt.houseId
        ? HOUSES.find((item) => item.id === prompt.houseId)
        : undefined;
      if (h) {
        const interiorFrontSign = Math.sign(h.spawnPos.z - h.position.z) || 1;
        this.playerState.x = h.position.x + 4.24;
        this.playerState.y = 0.56;
        this.playerState.z = h.position.z - interiorFrontSign * 0.25;
        this.playerState.rotY = -Math.PI / 2;
      }
      this.playerState.vx = 0;
      this.playerState.vy = 0;
      this.playerState.vz = 0;
      this.isSitting = false;
      this.sittingHouseId = null;
      this.isSleeping = true;
      this.sleepTimer = 2.1;
      this.sleepMidApplied = false;
      this.sleepHouseId = prompt.houseId ?? null;
      this.audio.playSleepChime();
    } else if (prompt.type === 'taxi_stand' || prompt.type === 'moto_taxi_offer') {
      this.inTaxi = false;
      this.bikeRig.root.visible = true;
      if (this.motoTaxi) {
        this.notify('Zaten aktif bir taksi müşterin var! Haritadaki işareti takip et.', 'info');
        return;
      }
      const offer = this.generateMotoTaxiOffer();
      this.audio.playUiClick();
      this.onMotoTaxiOfferCb?.(offer);
    } else if (prompt.type === 'moto_taxi_pickup') {
      this.pickupTaxiCustomer();
    } else if (prompt.type === 'moto_taxi_dropoff') {
      this.completeTaxiDropoff();
    } else if (prompt.type === 'defne_talk') {
      this.audio.playUiClick();
      this.onDefneTalkCb?.();
    } else if (prompt.type === 'courier_hub') {
      if (this.worldSystems.getActiveOrder()) {
        this.worldSystems.cancelCourierOrder();
        this.notify('Kurye siparişi iptal edildi.', 'info');
      } else {
        const res = this.worldSystems.startNextCourierOrder();
        this.notify(res.message, res.ok ? 'success' : 'warn');
        if (res.ok) this.audio.playUiClick();
      }
    } else if (prompt.type === 'courier_pickup') {
      const px = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
      const pz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
      const res = this.worldSystems.handleCourierPickup(px, pz);
      this.notify(res.message, res.ok ? 'success' : 'warn');
      if (res.ok) this.audio.playUiClick();
    } else if (prompt.type === 'courier_deliver') {
      const px = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
      const pz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
      const res = this.worldSystems.handleCourierDeliver(px, pz);
      if (res.ok && res.rewardMoney && res.rewardXp) {
        const xpRes = applyXpGain(
          {
            ...this.saveData,
            money: this.saveData.money + res.rewardMoney,
            courierCompletedCount: (this.saveData.courierCompletedCount ?? 0) + 1,
            stats: {
              ...this.saveData.stats,
              totalDeliveries: this.saveData.stats.totalDeliveries + 1,
            },
          },
          res.rewardXp
        );
        this.saveData = xpRes.next;
        this.addReputation(4);
        this.onSaveChange(this.saveData);
        this.persistSave(this.saveData);
        this.audio.playCashRegister();
        this.notify(res.message, 'success');
        if (xpRes.leveledUp) {
          this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
        }
      } else {
        this.notify(res.message, 'warn');
      }
    } else if (prompt.type === 'heist_story') {
      this.heistScene.interact(prompt.id, this.saveData.heistStoryDone ?? 0);
    } else if (prompt.type === 'heist_target' && prompt.heistId) {
      const res = this.worldSystems.tryStartHeist(prompt.heistId, this.saveData);
      this.notify(res.message, res.ok ? 'warn' : 'info');
      if (res.ok && res.alertPos) {
        this.audio.playZabitaAlert();
        this.ai.addWantedHeat(2, res.alertPos.x, res.alertPos.z);
        this.ai.spawnZabitaSquad(res.alertPos.x, res.alertPos.z);
      }
    } else if (prompt.type === 'gang_raid' && prompt.gangId) {
      const res = this.worldSystems.tryStartGangRaid(prompt.gangId, this.saveData);
      this.notify(res.message, res.ok ? 'warn' : 'info');
      if (res.ok && res.alertPos) {
        this.audio.playUiClick();
        this.ai.addWantedHeat(1, res.alertPos.x, res.alertPos.z);
      }
    } else if (prompt.type === 'car_toggle') {
      const px = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
      const pz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
      const res = this.worldSystems.toggleCar(prompt.carId ?? null, px, pz);
      if (res.entered && res.car) {
        this.inCar = true;
        this.stopSmoking(true);
        this.playerState.onBike = false;
        this.playerState.x = res.car.x;
        this.playerState.y = res.car.y;
        this.playerState.z = res.car.z;
        this.playerState.rotY = res.car.rotY;
        this.cameraManualOffset = 0;
        this.audio.playStarter();
        if (res.message) this.notify(res.message, 'success');
      } else if (res.exited) {
        this.inCar = false;
        if (res.exitPos) {
          this.playerState.x = res.exitPos.x;
          this.playerState.z = res.exitPos.z;
          this.playerState.y = groundHeightAt(res.exitPos.x, res.exitPos.z);
          this.playerState.rotY = res.exitPos.rotY;
          this.freeCamYaw = res.exitPos.rotY;
        }
        if (res.message) this.notify(res.message, 'info');
      } else if (res.message) {
        this.notify(res.message, 'warn');
      }
    } else if (prompt.type === 'secret_crate' && prompt.secretId) {
      const collected = this.saveData.collectedSecretIds ?? [];
      if (collected.includes(prompt.secretId)) {
        this.notify('Bu gizli sandık zaten açılmış.', 'info');
        return;
      }
      const rewardMoney = 350;
      const rewardXp = 85;
      const nextIds = [...collected, prompt.secretId];
      const xpRes = applyXpGain(
        {
          ...this.saveData,
          money: this.saveData.money + rewardMoney,
          collectedSecretIds: nextIds,
          reputation: (this.saveData.reputation ?? 0) + 12,
        },
        rewardXp
      );
      this.saveData = xpRes.next;
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      this.audio.playCashRegister();
      this.notify(
        `${prompt.title} açıldı! +${rewardMoney} ₺ · +${rewardXp} XP (${nextIds.length}/6)`,
        'success'
      );
      if (xpRes.leveledUp) {
        this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
      }
    } else if (prompt.type === 'car_wash') {
      const washPrice = 50;
      if (this.saveData.money < washPrice) {
        this.notify('Yetersiz bakiye! Oto yıkama için 50 ₺ gerekli.', 'error');
        return;
      }
      this.dirtLevel = 0;
      const bikeId = this.saveData.activeBikeId;
      const prevHp = this.saveData.bikeHealthById[bikeId] ?? 100;
      const xpRes = applyXpGain(
        {
          ...this.saveData,
          money: this.saveData.money - washPrice,
          bikeHealthById: {
            ...this.saveData.bikeHealthById,
            [bikeId]: Math.min(100, prevHp + 8),
          },
        },
        25
      );
      this.saveData = xpRes.next;
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      this.audio.playCashRegister();
      this.notify('Araç tertemiz yıkandı ve parlatıldı! (-50 ₺ · +25 XP)', 'success');
      if (xpRes.leveledUp) {
        this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
      }
    } else if (prompt.type === 'village_fountain') {
      this.thirst = 100;
      this.energy = Math.min(100, this.energy + 35);
      this.lowThirstWarned = false;
      this.lowEnergyWarned = false;
      this.notify('Taze köy suyu içtin! Susuzluk doldu, enerjin yenilendi.', 'success');
    }
  }

  private checkAchievementsAndEmit(): void {
    let next = this.saveData;
    let bonus = 0;
    const unlockedNames: string[] = [];

    const check = (id: string, cond: boolean) => {
      if (cond && !next.unlockedAchievementIds.includes(id)) {
        const ach = ACHIEVEMENTS.find((a) => a.id === id);
        if (ach) {
          next = {
            ...next,
            unlockedAchievementIds: [...next.unlockedAchievementIds, id],
            money: next.money + ach.rewardMoney,
          };
          bonus += ach.rewardMoney;
          unlockedNames.push(ach.title);
        }
      }
    };

    check('ach_first_mission', next.totalMissionsCompleted >= 1);
    check('ach_explorer', next.discoveredZoneIds.length >= 4);
    check('ach_collector', next.ownedBikeIds.length >= 2);
    check('ach_homeowner', next.ownedHouseIds.length >= 1);
    check('ach_speed', next.stats.maxSpeedReachedKmh >= 140);

    if (unlockedNames.length > 0) {
      this.saveData = next;
      this.onSaveChange(next);
      this.persistSave(next);
      this.notify(`Başarım Açıldı: ${unlockedNames[0]} (+${bonus} ₺)`, 'success');
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    // Smooth optional 30 FPS limiter to keep low-end/mobile devices cool & stutter-free
    if (
      !this.isSoftwareGl &&
      this.screen === 'playing' &&
      this.saveData.settings.targetFps === 30 &&
      now - this.lastRenderMs < 31.5
    ) {
      this.scheduleNextTick();
      return;
    }
    this.lastRenderMs = now;
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.screen === 'playing' && document.visibilityState === 'visible' && rawDt > 1.4 && rawDt < 15) {
      recordFreezeEvent(rawDt * 1000, this.screen);
    }

    // Pause rendering completely while tab is hidden or behind opaque full-screen TitleMenu
    if (document.visibilityState === 'hidden' || this.screen === 'title') {
      this.audio.updateEngine(false, 0, false, 60, 'stock', 0);
      this.audio.updateAmbient(false, false, 0);
      this.frameId = window.setTimeout(this.tick, this.screen === 'title' ? 220 : 320);
      return;
    }

    try {
      // Zero-cost self-healing viewport check (eliminates stale iOS rotation canvas dimensions)
      const { w: liveW, h: liveH } = this.getViewportSize();
      if (liveW !== this.lastViewportW || liveH !== this.lastViewportH) {
        this.handleResize();
      }

      // Adapt to frame-time pressure in 30 FPS and software-renderer modes too.
      if (this.screen === 'playing') {
        const targetFrameMs = this.saveData.settings.targetFps === 30 ? 0.048 : 0.028;
        if (rawDt > targetFrameMs && rawDt < 1.4) {
          this.lowFpsAccum += rawDt;
          if (!this.fpsAdjustedDown && this.lowFpsAccum > 1.8) {
            this.fpsAdjustedDown = true;
            const currentDpr = this.renderer.getPixelRatio();
            const nextDpr = Math.max(this.isMobile ? 0.68 : 0.8, currentDpr * 0.88);
            if (nextDpr < currentDpr - 0.01) {
              this.renderer.setPixelRatio(nextDpr); this.composer?.setPixelRatio(nextDpr);
              const { w, h } = this.getViewportSize();
              this.renderer.setSize(w, h, false); this.composer?.setSize(w, h); this.bloomPass?.setSize(w, h);
            }
            this.lowFpsAccum = 0;
          } else if (this.fpsAdjustedDown && !this.resolutionReducedByFps && this.lowFpsAccum > 1.8) {
            this.resolutionReducedByFps = true;
            const currentDpr = this.renderer.getPixelRatio();
            const nextDpr = Math.max(this.isMobile ? 0.62 : 0.72, currentDpr * 0.78);
            if (nextDpr < currentDpr - 0.01) {
              this.renderer.setPixelRatio(nextDpr); this.composer?.setPixelRatio(nextDpr);
              const { w, h } = this.getViewportSize();
              this.renderer.setSize(w, h, false); this.composer?.setSize(w, h); this.bloomPass?.setSize(w, h);
            }
            this.lowFpsAccum = 0;
          } else if (this.resolutionReducedByFps && !this.shadowDisabledByFps && this.lowFpsAccum > 2.2) {
            this.shadowDisabledByFps = true;
            this.renderer.shadowMap.enabled = false; this.sunLight.castShadow = false; this.lowFpsAccum = 0;
          } else if (this.shadowDisabledByFps && !this.drawDistanceReducedByFps && this.lowFpsAccum > 2.4) {
            this.drawDistanceReducedByFps = true; this.camera.far = this.isMobile ? 280 : 340;
            this.camera.updateProjectionMatrix(); this.lowFpsAccum = 0;
          }
        } else if (this.lowFpsAccum > 0) this.lowFpsAccum = Math.max(0, this.lowFpsAccum - rawDt * 0.5);
      }

      // Smoothed live FPS readout
      if (rawDt > 0.0005 && rawDt < 1.5) {
        this.fpsAccum += rawDt;
        this.fpsFrames += 1;
        if (this.fpsAccum >= 0.45) {
          this.currentFps = Math.max(1, Math.min(240, Math.round(this.fpsFrames / this.fpsAccum)));
          this.fpsAccum = 0;
          this.fpsFrames = 0;
        }
      }

      const { isNight, timeLabel, dayPeriodLabel, weatherLabel, weatherGripMult, seasonLabel, activeEventLabel } = this.updateAtmosphere(dt);

      // Traffic light 16s cycle (0..7 NS green, 7..8 yellow, 8..15 EW green, 15..16 yellow)
      this.trafficLightTimer = (this.trafficLightTimer + dt) % 16;
      const nsGreen = this.trafficLightTimer < 7;
      const tlYellow =
        (this.trafficLightTimer >= 7 && this.trafficLightTimer < 8) || this.trafficLightTimer >= 15;
      this.world.updateTrafficLights(nsGreen, tlYellow);

      this.runTickBody(dt, isNight, timeLabel, dayPeriodLabel, weatherLabel, weatherGripMult, nsGreen, seasonLabel, activeEventLabel);
      this.tickErrorCount = 0;
    } catch (err) {
      this.tickErrorCount += 1;
      if (this.tickErrorCount <= 8 || this.tickErrorCount % 10 === 0) {
        recordLiveError('error', 'GameEngine.tick', err);
      }
      const backoffMs = Math.min(1000, 250 + Math.max(0, this.tickErrorCount - 1) * 100);
      this.frameId = window.setTimeout(this.tick, backoffMs);
    }
  };

  private runTickBody(
    dt: number,
    isNight: boolean,
    timeLabel: string,
    dayPeriodLabel: string,
    weatherLabel: string,
    weatherGripMult: number,
    nsGreen: boolean,
    seasonLabel: string,
    activeEventLabel: string | null
  ): void {

    // Garage Showroom 3D Stage mode
    if (this.previewActive && this.garageShowroom) {
      this.garageShowroom.update(dt, this.camera.aspect);
      this.audio.updateEngine(false, 0, false, 60, 'stock', 0);
      this.audio.updateAmbient(false, false, 0);
      this.renderFrame();
      this.scheduleNextTick();
      return;
    }

    // Live 3D Barber Preview Camera right on player's head & hair
    if (this.screen === 'barber' && this.barberPreviewActive) {
      const px = this.playerState.x;
      const py = this.playerState.y + 1.56;
      const pz = this.playerState.z;
      const dist = 1.48;
      this.camera.position.set(
        px + Math.sin(this.barberPreviewYaw) * dist,
        py + 0.12,
        pz + Math.cos(this.barberPreviewYaw) * dist
      );
      this.camera.lookAt(px, py - 0.02, pz);
      this.clothingFillLight.visible = true;
      this.clothingFillLight.position.set(
        px + Math.sin(this.barberPreviewYaw + 0.5) * 3.2,
        py + 1.6,
        pz + Math.cos(this.barberPreviewYaw + 0.5) * 3.2
      );
      this.clothingFillLight.target.position.set(px, py - 0.1, pz);
      if (Math.abs(this.camera.fov - 42) > 0.2) {
        this.camera.fov = 42;
        this.camera.updateProjectionMatrix();
      }
      this.playerRig.root.position.set(this.playerState.x, this.playerState.y, this.playerState.z);
      this.playerRig.root.rotation.y = this.playerState.rotY;
      this.playerRig.animate(dt, 'idle', 0, 0, 0);
      this.audio.updateEngine(false, 0, false, 60, 'stock', 0);
      this.audio.updateAmbient(false, false, 0);
      this.renderFrame();
      this.scheduleNextTick();
      return;
    }

    // Live 3D Wardrobe Studio Preview Camera
    if (this.screen === 'clothes' && this.clothingPreviewActive) {
      this.clothingPreviewYaw = THREE.MathUtils.damp(
        this.clothingPreviewYaw,
        this.clothingPreviewTargetYaw,
        9,
        dt
      );
      this.clothingPreviewDist = THREE.MathUtils.damp(
        this.clothingPreviewDist,
        this.clothingPreviewTargetDist,
        9,
        dt
      );
      const px = this.playerState.x;
      const pyBase = this.playerState.y;
      const pz = this.playerState.z;
      const targetYOff =
        this.clothingPreviewFocus === 'head'
          ? 1.56
          : this.clothingPreviewFocus === 'upper'
          ? 1.24
          : this.clothingPreviewFocus === 'lower'
          ? 0.56
          : this.clothingPreviewFocus === 'shoes'
          ? 0.18
          : 0.92;
      const camYOff =
        this.clothingPreviewFocus === 'shoes'
          ? 0.24
          : this.clothingPreviewFocus === 'head'
          ? 0.08
          : 0.14;

      const safeAspect = Math.max(0.42, this.camera.aspect);
      const fullH = 1000;
      const fullW = Math.round(fullH * safeAspect);
      const stageCx = this.clothingStageBounds.centerXRatio * fullW;
      const stageCy = this.clothingStageBounds.centerYRatio * fullH;
      const offsetX = fullW * 0.5 - stageCx;
      const offsetY = fullH * 0.5 - stageCy;
      if (Math.abs(offsetX) > 2 || Math.abs(offsetY) > 2) {
        this.camera.setViewOffset(fullW, fullH, offsetX, offsetY, fullW, fullH);
      } else {
        this.camera.clearViewOffset();
      }
      if (Math.abs(this.camera.fov - 42) > 0.2) {
        this.camera.fov = 42;
      }
      this.camera.updateProjectionMatrix();

      const stageHeightScale =
        this.clothingPreviewFocus === 'full'
          ? THREE.MathUtils.clamp(0.76 / Math.max(0.28, this.clothingStageBounds.heightRatio), 1.0, 2.55)
          : THREE.MathUtils.clamp(0.58 / Math.max(0.28, this.clothingStageBounds.heightRatio), 1.0, 1.85);
      const effDist = this.clothingPreviewDist * stageHeightScale;
      const targetY = pyBase + targetYOff;
      this.camera.position.set(
        px + Math.sin(this.clothingPreviewYaw) * effDist,
        targetY + camYOff,
        pz + Math.cos(this.clothingPreviewYaw) * effDist
      );
      this.camera.lookAt(px, targetY, pz);

      this.clothingFillLight.visible = true;
      this.clothingFillLight.position.set(
        px + Math.sin(this.clothingPreviewYaw + 0.45) * 3.8,
        pyBase + 2.4,
        pz + Math.cos(this.clothingPreviewYaw + 0.45) * 3.8
      );
      this.clothingFillLight.target.position.set(px, pyBase + 0.9, pz);

      this.playerRig.root.position.set(px, pyBase, pz);
      this.playerRig.root.rotation.y = this.playerState.rotY;
      this.playerRig.animate(dt, 'idle', 0, 0, 0);
      this.audio.updateEngine(false, 0, false, 60, 'stock', 0);
      this.audio.updateAmbient(false, false, 0);
      this.renderFrame();
      this.scheduleNextTick();
      return;
    }

    // Keep Kara Cemil visibly talking while NPC dialog is open
    if (this.screen === 'npc_dialog') {
      if (!this.playerState.onBike && !this.isSitting) {
        this.lastCharAnimState = 'talk';
        this.playerRig.animate(dt, 'talk', 0, 0, 0);
      }
      this.audio.updateEngine(false, 0, false, 60, 'stock', 0);
      this.audio.updateAmbient(false, false, 0);
      this.renderFrame();
      this.frameId = window.setTimeout(this.tick, 65);
      return;
    }

    // Paused / Opaque Modal state — stop redundant 3D renders so devices stay cool and snappy
    if (this.screen !== 'playing') {
      this.audio.updateEngine(false, 0, false, 60, 'stock', 0);
      this.audio.updateAmbient(false, false, 0);
      this.frameId = window.setTimeout(this.tick, 180);
      return;
    }

    // --- ACTIVE GAMEPLAY SIMULATION ---
    // Update Jail / Active Empire Heist timers
    if (this.jailState) {
      this.jailState.remainingSec = Math.max(0, this.jailState.remainingSec - dt);
      if (this.jailState.remainingSec <= 0) {
        this.releaseFromJail();
      }
    } else if (this.activeHeist) {
      this.activeHeist.elapsedSec += dt;
      this.ai.wantedCooldown = Math.max(this.ai.wantedCooldown, 8);
      if (this.activeHeist.elapsedSec >= this.activeHeist.durationSec) {
        this.completeActiveHeist();
      }
    }

    this.mergeInputs();
    if (this.isDead || this.phoneOpen || this.jailState) {
      this.input.moveX = 0;
      this.input.moveY = 0;
      this.input.throttle = false;
      this.input.brake = false;
      this.input.drift = false;
      this.input.wheelie = false;
      this.input.burnout = false;
      this.input.rev = false;
      this.input.jump = false;
      this.input.sprint = false;
      this.input.interactJustPressed = false;
      this.input.toggleMountJustPressed = false;
      this.input.headlightJustPressed = false;
      this.input.punchJustPressed = false;
      this.input.kickJustPressed = false;
      if (this.isDead && !this.playerState.onBike) {
        this.playerRig.animate(dt, 'fall', 0, 0, 0);
      }
      if (this.isDead || this.jailState) this.bikeState.speed = 0;
    }

    const bikeId = this.saveData.activeBikeId;
    const spec = this.getActiveBikeSpec();
    const mods = this.getActiveBikeMods();

    if (this.input.headlightJustPressed) {
      this.highBeamMode = this.highBeamMode === 1 ? 2 : this.highBeamMode === 2 ? 0 : 1;
      this.headlightOn = this.highBeamMode > 0;
      this.notify(
        this.highBeamMode === 2 ? 'Uzun Far Açık' : this.highBeamMode === 1 ? 'Kısa Far Açık' : 'Far Kapalı',
        'info'
      );
      this.audio.playUiClick();
    }
    this.turnSignal = 'off';
    if (this.input.cameraJustPressed) {
      if (!this.inTaxi) {
        const nextMode: CameraMode = this.cameraMode === 'third' ? 'first' : 'third';
        this.setCameraMode(nextMode, true);
      } else {
        this.cameraManualOffset = 0;
        this.cameraPitch = 0.32;
      }
      this.audio.playUiClick();
    }

    const distToBike = Math.hypot(this.playerState.x - this.bikeState.x, this.playerState.z - this.bikeState.z);
    const nearBike = !this.playerState.onBike && distToBike < 3.2;

    if (this.input.toggleMountJustPressed) {
      if (this.inCar) {
        const res = this.worldSystems.toggleCar(null, this.playerState.x, this.playerState.z);
        if (res.exited) {
          this.inCar = false;
          if (res.exitPos) {
            this.playerState.x = res.exitPos.x;
            this.playerState.z = res.exitPos.z;
            this.playerState.y = groundHeightAt(res.exitPos.x, res.exitPos.z);
            this.playerState.rotY = res.exitPos.rotY;
            this.freeCamYaw = res.exitPos.rotY;
          }
          if (res.message) this.notify(res.message, 'info');
        } else if (res.message) {
          this.notify(res.message, 'warn');
        }
      } else if (this.inTaxi) {
        if (Math.abs(this.bikeState.speed) < 6.5) {
          this.inTaxi = false;
          this.turnSignal = 'off';
          this.bikeRig.root.visible = true;
          this.world.setParkedTaxiVisible(true);
          this.notify('Taksiyi bıraktın, motoruna döndün.', 'info');
        } else {
          this.notify('Taksiden inmek için biraz yavaşla!', 'warn');
        }
      } else if (this.playerState.onBike) {
        if (Math.abs(this.bikeState.speed) < 6.5) {
          this.dismountBike();
        } else {
          this.notify('İnmek için biraz yavaşla!', 'warn');
        }
      } else if (nearBike) {
        this.mountBike();
      }
    }

    const activeInteraction = this.findNearestInteraction();
    if (this.input.interactJustPressed && activeInteraction) {
      this.handleInteraction(activeInteraction);
    }

    // Step physics
    const currentFuel = this.saveData.bikeFuelById[bikeId] ?? 100;
    const currentHealth = this.saveData.bikeHealthById[bikeId] ?? 100;

    if (this.inTaxi) {
      this.input.wheelie = false;
      this.input.aeroTuck = false;
      this.aeroTuckToggled = false;
    }

    const bikeEvents = this.isSleeping
      ? {
          crashed: false,
          impactSpeed: 0,
          damageTaken: 0,
          fuelUsed: 0,
          distanceDeltaM: 0,
          skidIntensity: 0,
          isBurnout: false,
          isRevving: false,
          isAeroTuck: false,
          isStoppie: false,
          airtimeSec: 0,
          rpmRatio: 0.15,
          gear: 1,
          gearChanged: null,
          decelPop: false,
          surfaceType: 'asphalt' as const,
        }
      : stepMotorcyclePhysics(
          this.bikeState,
          spec,
          mods,
          currentFuel,
          currentHealth,
          this.input,
          this.playerState.onBike,
          this.world.colliders,
          this.saveData.settings.steeringSensitivity,
          dt,
          weatherGripMult,
          this.bikeRig.wheelRadius,
          this.saveData.settings.suspensionMode
        );

    if (this.inTaxi) {
      this.bikeState.leanAngle = 0;
      this.bikeState.wheelieAngle = 0;
      this.bikeState.wheelieVel = 0;
      this.bikeState.tippedOver = false;
      this.bikeState.pitchAngle *= 0.35;
    }

    if (this.isSleeping) {
      this.sleepTimer -= dt;
      this.input.throttle = false;
      this.input.brake = false;
      this.input.moveX = 0;
      this.input.moveY = 0;
      this.input.jump = false;
      this.input.sprint = false;
      if (this.sleepTimer <= 1.05 && !this.sleepMidApplied) {
        this.sleepMidApplied = true;
        this.timeOfDay = 0.3125; // 07:30 morning
        this.dayNumber += 1;
        this.saveData = {
          ...this.saveData,
          dayNumber: this.dayNumber,
          settings:
            this.saveData.settings.timeMode === 'evening' ||
            this.saveData.settings.timeMode === 'night'
              ? { ...this.saveData.settings, timeMode: 'auto' }
              : this.saveData.settings,
        };
        this.onSaveChange(this.saveData);
        this.persistSave(this.saveData);
        this.energy = 100;
        this.health = 100;
        this.lowHealthWarned = false;
        this.hunger = Math.max(55, this.hunger - 12);
        this.thirst = Math.max(55, this.thirst - 15);
        this.lowEnergyWarned = false;
        const h = this.sleepHouseId
          ? HOUSES.find((item) => item.id === this.sleepHouseId)
          : undefined;
        if (h) {
          const interiorFrontSign = Math.sign(h.spawnPos.z - h.position.z) || 1;
          this.playerState.x = h.position.x + 2.8;
          this.playerState.y = 0.1;
          this.playerState.z = h.position.z - interiorFrontSign * 0.25;
          this.playerState.vy = 0;
          this.playerState.grounded = true;
        }
      }
      if (this.sleepTimer <= 0) {
        this.isSleeping = false;
        this.sleepHouseId = null;
        this.notify(`Günaydın! Gün ${this.dayNumber} · enerjin ve sağlığın %100 doldu.`, 'success');
      }
      this.stopSmoking(true);
      this.lastCharAnimState = 'sleep';
      this.playerRig.animate(dt, 'sleep', 0, 0, 0);
    } else if (this.isSitting) {
      this.energy = Math.min(100, this.energy + dt * 8.5);
      this.health = Math.min(100, this.health + dt * 1.5);
      if (this.energy > 12) this.lowEnergyWarned = false;
      this.lastCharAnimState = 'sit';
      this.playerRig.animate(dt, 'sit', 0, 0, 0);
      if (
        Math.abs(this.input.moveX) > 0.45 ||
        Math.abs(this.input.moveY) > 0.45 ||
        this.input.jump
      ) {
        this.standUpFromSofa();
      }
    } else if (this.playerState.onBike) {
      this.stopSmoking(true);
      this.attackKind = null;
      this.queuedAttack = null;
      this.attackImpactDone = false;
      this.playerStaggerTimer = 0;
      this.comboCount = 0;
      this.comboHudTimer = 0;
      this.playerState.x = this.bikeState.x;
      this.playerState.y = this.bikeState.y;
      this.playerState.z = this.bikeState.z;
      this.playerState.rotY = this.bikeState.rotY;
      this.lastCharAnimState = 'ride';
      if (this.mountAnimTimer > 0 && this.mountAnimKind === 'mount') {
        this.mountAnimTimer = Math.max(0, this.mountAnimTimer - dt);
        const mountProgress = Math.max(0, Math.min(1, 1 - this.mountAnimTimer / GameEngine.MOUNT_ANIM_DURATION));
        // Weight-reactive subtle motorcycle roll toward the mounting rider
        const weightDip = Math.sin(mountProgress * Math.PI);
        this.bikeState.leanAngle = this.mountSideSign * weightDip * 0.085;
        if (this.mountFoleyStage < 1 && mountProgress >= 0.72) {
          this.mountFoleyStage = 1;
          this.bikeState.suspensionVel -= 0.48;
          this.audio.playMountFoley('mount_seat');
        }
        if (this.mountFoleyStage < 2 && mountProgress >= 0.85) {
          this.mountFoleyStage = 2;
          this.audio.playStarter();
        }
        this.playerRig.animate(
          dt,
          'mount',
          0,
          0,
          0,
          this.bikeRig.ridePose,
          mountProgress,
          this.mountSideSign < 0 ? 1 : -1
        );
        if (this.mountAnimTimer <= 0) {
          this.mountAnimKind = null;
          this.mountFoleyStage = 0;
        }
      } else {
        this.playerRig.animate(
          dt,
          'ride',
          Math.min(1, Math.abs(this.bikeState.speed) / 42),
          this.bikeState.leanAngle,
          this.bikeState.wheelieAngle,
          this.aeroTuckToggled && !this.inTaxi ? 'tuck' : this.bikeRig.ridePose
        );
      }
      const speedRatio = Math.min(1, Math.abs(this.bikeState.speed) / 30);
      const bikeDrain =
        speedRatio * 0.28 +
        (this.bikeState.wheelieAngle > 0.15 || this.bikeState.isDrifting ? 0.26 : 0);
      this.energy = Math.max(0, this.energy - bikeDrain * dt);
    } else if (this.inCar) {
      // Player position synced from WorldSystemsManager active car controller below
      this.stopSmoking(true);
      this.lastCharAnimState = 'idle';
    } else {
      if (this.energy < 5) {
        this.input.sprint = false;
      }

      if (this.comboResetTimer > 0) {
        this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
        if (this.comboResetTimer === 0 && !this.attackKind) {
          this.punchComboStep = 0;
          this.kickComboStep = 0;
        }
      }
      if (this.comboHudTimer > 0) {
        this.comboHudTimer = Math.max(0, this.comboHudTimer - dt);
        if (this.comboHudTimer === 0) {
          this.comboCount = 0;
          this.comboLabel = '';
        }
      }

      // Brief impact hitstop micro-pause for crisp weighty street combat feel
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      }

      const simDt = this.hitstopTimer > 0 ? dt * 0.18 : dt;

      if (this.playerStaggerTimer > 0) {
        this.playerStaggerTimer = Math.max(0, this.playerStaggerTimer - dt);
        this.playerState.x += this.playerStaggerVx * dt;
        this.playerState.z += this.playerStaggerVz * dt;
        const pDrag = Math.max(0, 1 - dt * 7.5);
        this.playerStaggerVx *= pDrag;
        this.playerStaggerVz *= pDrag;
        const pCol = resolveCircleAABB(
          this.playerState.x,
          this.playerState.z,
          0.45,
          this.world.colliders,
          this.playerState.y
        );
        this.playerState.x = pCol.x;
        this.playerState.z = pCol.z;
        const sProg = 1 - this.playerStaggerTimer / Math.max(0.01, this.playerStaggerDuration);
        this.playerRig.animate(dt, 'stagger', 0, 0, 0, undefined, sProg, 0);
      } else {
        // Complete 3-hit punch combo & 2-hit kick combo state machine
        const requestedAttack: 'punch' | 'kick' | null = this.input.kickJustPressed
          ? 'kick'
          : this.input.punchJustPressed
          ? 'punch'
          : null;

        if (requestedAttack) {
          if (!this.attackKind) {
            this.startPlayerAttack(requestedAttack);
          } else if (this.attackElapsed >= this.attackDuration * 0.34) {
            this.queuedAttack = requestedAttack;
          }
        }

        const carry = this.heistScene.getMoveScale();
        const moveScale = (this.attackKind ? 0.34 : 1) * carry;
        const charInput: InputState =
          moveScale === 1
            ? this.input
            : {
                ...this.input,
                moveX: this.input.moveX * moveScale,
                moveY: this.input.moveY * moveScale,
                sprint: false,
              };

        const charRes = stepCharacterPhysics(
          this.playerState,
          charInput,
          this.cameraYaw,
          this.world.colliders,
          simDt,
          this.world.roofZones
        );

        // Keep on-foot player outside their own parked motorcycle (2-circle oriented capsule push-out)
        if (!this.inTaxi && !this.playerState.onBike && !this.isSitting && this.mountAnimTimer <= 0) {
          const sinR = Math.sin(this.bikeState.rotY);
          const cosR = Math.cos(this.bikeState.rotY);
          const minDist = 0.86;
          if (Math.abs(this.playerState.y - this.bikeState.y) < 1.3) {
            for (const endOff of [-0.52, 0.52] as const) {
              const cx = this.bikeState.x + sinR * endOff;
              const cz = this.bikeState.z + cosR * endOff;
              const dx = this.playerState.x - cx;
              const dz = this.playerState.z - cz;
              const distSq = dx * dx + dz * dz;
              if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq);
                const nx = dist > 0.001 ? dx / dist : cosR;
                const nz = dist > 0.001 ? dz / dist : -sinR;
                const push = minDist - dist;
                this.playerState.x += nx * push;
                this.playerState.z += nz * push;
              }
            }
          }
        }

        if (this.attackKind) {
          this.attackElapsed += simDt;
          const progress = Math.min(1, this.attackElapsed / Math.max(0.01, this.attackDuration));

          // Fire melee strike right at visual fist/foot apex
          if (!this.attackImpactDone && progress >= 0.29) {
            this.attackImpactDone = true;
            const strikeRes = this.ai.applyMeleeStrike(
              this.playerState.x,
              this.playerState.z,
              this.playerState.rotY,
              this.attackKind,
              this.attackVariant
            );
            if (strikeRes.hit) {
              const isKick = this.attackKind === 'kick';
              const isHeavy = strikeRes.isHeavy;
              this.audio.playHitImpact(isKick, isHeavy);
              this.audio.playNpcHurt(strikeRes.isFemale, isHeavy || strikeRes.knockedDown);
              this.hitstopTimer = isHeavy ? 0.048 : 0.028;
              if (this.saveData.settings.cameraShake) {
                this.cameraShake = Math.max(this.cameraShake, isHeavy ? 0.16 : 0.09);
              }
              try {
                navigator.vibrate?.(isHeavy ? 38 : 18);
              } catch {
                // Ignore unsupported vibration API
              }
              this.spawnImpactBurst(strikeRes.hitX, strikeRes.hitY, strikeRes.hitZ, isHeavy);

              this.comboCount += 1;
              this.comboHudTimer = 1.9;
              if (strikeRes.defeated) {
                this.comboLabel = 'ZABITA GELİYOR!';
                this.comboHudTimer = 3.2;
                this.audio.playZabitaAlert();
                this.notify('🚨 ZABITA GELİYOR! Bir vatandaşı yere serdin, hemen uzaklaş!', 'error');
              } else if (isKick && this.attackVariant % 2 === 1) {
                this.comboLabel = 'DÖNER TEKME!';
              } else if (isKick) {
                this.comboLabel = 'TEKME!';
              } else if (this.attackVariant === 2) {
                this.comboLabel = 'KROŞE!';
              } else if (this.comboCount >= 3) {
                this.comboLabel = `${this.comboCount}x KOMBO!`;
              } else {
                this.comboLabel = 'YUMRUK';
              }
            }
          }

          if (this.attackElapsed >= this.attackDuration) {
            if (this.queuedAttack) {
              const nextKind = this.queuedAttack;
              this.queuedAttack = null;
              this.startPlayerAttack(nextKind);
              this.lastCharAnimState = nextKind;
              this.playerRig.animate(dt, nextKind, 0, 0, 0, undefined, 0, this.attackVariant);
            } else {
              this.attackKind = null;
              this.attackImpactDone = false;
              this.lastCharAnimState = charRes.animState;
              this.playerRig.animate(dt, charRes.animState, charRes.speedFactor, 0, 0);
            }
          } else {
            this.lastCharAnimState = this.attackKind;
            this.playerRig.animate(
              dt,
              this.attackKind,
              0,
              0,
              0,
              undefined,
              progress,
              this.attackVariant
            );
          }
        } else if (this.mountAnimTimer > 0 && this.mountAnimKind === 'dismount') {
          this.mountAnimTimer = Math.max(0, this.mountAnimTimer - dt);
          const dismountProgress = Math.max(0, Math.min(1, 1 - this.mountAnimTimer / GameEngine.MOUNT_ANIM_DURATION));
          const weightDip = Math.sin(dismountProgress * Math.PI);
          this.bikeState.leanAngle = this.mountSideSign * weightDip * 0.075;
          if (this.mountFoleyStage < 1 && dismountProgress >= 0.68) {
            this.mountFoleyStage = 1;
            this.bikeState.suspensionVel += 0.36;
            this.audio.playMountFoley('dismount_land');
          }
          this.lastCharAnimState = 'idle';
          this.playerRig.animate(
            dt,
            'dismount',
            0,
            0,
            0,
            this.bikeRig.ridePose,
            dismountProgress,
            this.mountSideSign < 0 ? 1 : -1
          );
          if (this.mountAnimTimer <= 0) {
            this.mountAnimKind = null;
            this.mountFoleyStage = 0;
          }
        } else if (this.tossAnimTimer > 0) {
          this.tossAnimTimer = Math.max(0, this.tossAnimTimer - dt);
          this.lastCharAnimState = 'toss';
          this.playerRig.animate(dt, 'toss', 0, 0, 0, undefined, 1 - this.tossAnimTimer / 0.65);
        } else {
          // Compute signed angular velocity for turning animation
          let yawDelta = this.playerState.rotY - this.prevPlayerRotY;
          while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
          while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
          this.prevPlayerRotY = this.playerState.rotY;
          const horizSpeed = Math.hypot(this.playerState.vx, this.playerState.vz);

          if (this.standUpAnimTimer > 0) {
            this.standUpAnimTimer = Math.max(0, this.standUpAnimTimer - dt);
          }
          if (this.doorAnimTimer > 0) {
            this.doorAnimTimer = Math.max(0, this.doorAnimTimer - dt);
          }

          if (this.standUpAnimTimer > 0) {
            this.lastCharAnimState = 'standup';
            this.playerRig.animate(dt, 'standup', 0, 0, 0, undefined, 1 - this.standUpAnimTimer / 0.45);
          } else if (this.doorAnimTimer > 0) {
            this.lastCharAnimState = 'door';
            this.playerRig.animate(dt, 'door', 0, 0, 0, undefined, 1 - this.doorAnimTimer / 0.48);
          } else if (
            this.playerState.grounded &&
            horizSpeed < 0.45 &&
            Math.abs(yawDelta / Math.max(0.008, dt)) > 1.4
          ) {
            this.lastCharAnimState = 'turn';
            this.playerRig.animate(dt, 'turn', 0, 0, 0, undefined, 0, yawDelta >= 0 ? 1 : -1);
          } else if (this.isDead) {
            this.lastCharAnimState = 'fall';
            this.playerRig.animate(dt, 'fall', 0, 0, 0, undefined, 1.0);
          } else {
            this.lastCharAnimState = charRes.animState;
            this.playerRig.animate(dt, charRes.animState, charRes.speedFactor, 0, 0);
          }

          const footSurface = this.getPlayerFootSurface();
          if (!this.wasOnFootGrounded && this.playerState.grounded) {
            this.audio.playLandingStep(footSurface);
          }
          this.wasOnFootGrounded = this.playerState.grounded;
          if (charRes.animState === 'walk' || charRes.animState === 'run') {
            this.audio.playFootstep(charRes.animState === 'run', footSurface);
            const footDrain = charRes.animState === 'run' ? 0.72 : 0.18;
            this.energy = Math.max(0, this.energy - footDrain * dt);
          }
        }
      }
    }

    // Update manual smoking mode (no auto loop: hold Y to draw, release to exhale, U for smoke rings, B to ash)
    if (this.isSmoking) {
      if (this.playerState.onBike || this.isSleeping || this.attackKind) {
        this.stopSmoking(true);
      } else {
        this.smokeTimeSec += dt;
        this.smokeRingCooldown = Math.max(0, this.smokeRingCooldown - dt);
        this.smokeRingPulse = Math.max(0, this.smokeRingPulse - dt * 1.9);
        this.smokeAshFlickPulse = Math.max(0, this.smokeAshFlickPulse - dt * 2.1);

        const lighting = this.smokeLightingTimer > 0;
        if (lighting) {
          this.smokeLightingTimer = Math.max(0, this.smokeLightingTimer - dt);
        }

        const inhaleHeld = !lighting && Boolean(this.input.inhale);
        const burnMult = inhaleHeld ? 3.6 : lighting ? 1.8 : 1.0;
        this.smokeLifeRemainingSec -= dt * burnMult;

        if (this.smokeLifeRemainingSec <= 0) {
          this.stopSmoking(true);
          this.tossAnimTimer = 0.38;
          this.notify('Sigara bitti.', 'info');
        } else {
          if (inhaleHeld) {
            this.smokeCharge = Math.min(1, this.smokeCharge + dt * 0.72);
            this.smokeExhaleRemaining = 0;
          } else if (this.smokeWasInhaling && this.smokeCharge > 0.08) {
            // Releasing draw button smoothly exhales smoke proportional to drag depth
            this.smokeExhaleRemaining = 0.55 + this.smokeCharge * 1.65;
          }

          const exhaling = !lighting && !inhaleHeld && this.smokeExhaleRemaining > 0;
          if (exhaling) {
            this.smokeExhaleRemaining = Math.max(0, this.smokeExhaleRemaining - dt);
            if (this.smokeExhaleRemaining <= 0.01) {
              this.smokeCharge = 0;
            }
          }

          const burnProgress = 1 - this.smokeLifeRemainingSec / this.smokeDurationSec;
          this.playerRig.setSmokingState?.({
            active: true,
            smokingTimeSec: this.smokeTimeSec,
            burnProgress,
            inhaleHold: inhaleHeld,
            exhaleActive: exhaling,
            lightingActive: lighting,
            blowRingPulse: this.smokeRingPulse,
            ashFlickPulse: this.smokeAshFlickPulse,
            charge: this.smokeCharge,
          });

          // Gentle realistic ember smoke wisp curling upward from cigarette tip (richer while lighting/drawing)
          this.smokeWispTimer -= dt;
          if (this.smokeWispTimer <= 0) {
            this.smokeWispTimer = lighting ? 0.085 : inhaleHeld ? 0.095 : 0.14;
            if (this.playerRig.getCigaretteTipWorld?.(this.cigTipWorld)) {
              this.spawnCigSmoke(
                this.cigTipWorld.x,
                this.cigTipWorld.y,
                this.cigTipWorld.z,
                (Math.random() - 0.5) * 0.075,
                (lighting ? 0.44 : inhaleHeld ? 0.38 : 0.31) + Math.random() * 0.13,
                (Math.random() - 0.5) * 0.075,
                false
              );
            }
          }

          // Subtle air draw sound when beginning manual inhale
          if (inhaleHeld && !this.smokeWasInhaling) {
            this.audio.playSmokeInhale();
          }
          this.smokeWasInhaling = inhaleHeld;

          // Falling ash flecks & crisp tap sound on manual wrist ash-flick (B / Kül button)
          if (this.playerRig.consumeAshFlickEvent?.()) {
            this.audio.playAshTap();
            if (this.playerRig.getCigaretteTipWorld?.(this.cigTipWorld)) {
              this.spawnCigAshBurst(this.cigTipWorld.x, this.cigTipWorld.y, this.cigTipWorld.z);
            }
          }

          // Dense tapered exhale smoke stream scaled by how deeply the player held Y
          if (exhaling && !this.smokeWasExhaling) {
            this.audio.playSmokeExhale();
          }
          this.smokeWasExhaling = exhaling;

          if (exhaling) {
            this.smokeExhaleTimer -= dt;
            if (this.smokeExhaleTimer <= 0) {
              this.smokeExhaleTimer = 0.068;
              if (this.playerRig.getMouthWorld?.(this.mouthWorld)) {
                const fX = Math.sin(this.playerState.rotY);
                const fZ = Math.cos(this.playerState.rotY);
                const speedBoost = 0.42 + this.smokeCharge * 0.34;
                this.spawnCigSmoke(
                  this.mouthWorld.x + fX * 0.045,
                  this.mouthWorld.y,
                  this.mouthWorld.z + fZ * 0.045,
                  fX * (speedBoost + Math.random() * 0.16) + (Math.random() - 0.5) * 0.08,
                  0.17 + Math.random() * 0.14,
                  fZ * (speedBoost + Math.random() * 0.16) + (Math.random() - 0.5) * 0.08,
                  true
                );
              }
            }
          }

          // Mild realistic effect: slight thirst & energy drain
          this.thirst = Math.max(0, this.thirst - (inhaleHeld ? 0.12 : 0.05) * dt);
          this.energy = Math.max(0, this.energy - (inhaleHeld ? 0.04 : 0.018) * dt);
        }
      }
    }

    // Cooldowns & respawn protection
    if (this.whistleCooldown > 0) this.whistleCooldown = Math.max(0, this.whistleCooldown - dt);
    if (this.respawnGraceTimer > 0) this.respawnGraceTimer = Math.max(0, this.respawnGraceTimer - dt);

    // Gentle realistic food & water consumption during active gameplay
    if (!this.isSleeping && !this.isDead) {
      const sprintBonus = !this.playerState.onBike && this.input.sprint ? 0.045 : 0;
      this.hunger = Math.max(0, this.hunger - (0.055 + sprintBonus) * dt);
      this.thirst = Math.max(0, this.thirst - (0.078 + sprintBonus * 1.2) * dt);
      if (this.hunger <= 0 || this.thirst <= 0) {
        this.adjustHealth(-1.35 * dt, 'Açlık ve susuzluktan bayıldın');
      } else if (this.hunger > 45 && this.thirst > 45 && this.health < 100) {
        this.health = Math.min(100, this.health + 0.18 * dt);
      }
    }

    if (this.health <= 25 && !this.lowHealthWarned) {
      this.lowHealthWarned = true;
      this.notify('Sağlığın azaldı! Marketten yemek al veya eve gidip dinlen.', 'warn');
    }
    if (this.energy <= 0 && !this.lowEnergyWarned) {
      this.lowEnergyWarned = true;
      this.notify('Enerjin bitti! Akşam eve gidip yatağında uyu ya da koltukta dinlen.', 'warn');
    }
    if (this.hunger <= 15 && !this.lowHungerWarned) {
      this.lowHungerWarned = true;
      this.notify('Acıktın! Marketten simit veya tost alıp yiyebilirsin.', 'warn');
    }
    if (this.thirst <= 15 && !this.lowThirstWarned) {
      this.lowThirstWarned = true;
      this.notify('Susadın! Marketten su veya ayran alıp içebilirsin.', 'warn');
    }

    const px = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
    const pz = this.playerState.onBike ? this.bikeState.z : this.playerState.z;

    // Smooth apartment enter/exit fade transition
    if (this.transitionTargetApt) {
      if (!this.transitionApplied) {
        this.transitionFade = Math.min(1, this.transitionFade + dt * 3.8);
        if (this.transitionFade >= 1) {
          const t = this.transitionTargetApt;
          this.playerState.x = t.x;
          this.playerState.y = t.y;
          this.playerState.z = t.z;
          this.playerState.vx = 0;
          this.playerState.vy = 0;
          this.playerState.vz = 0;
          this.playerState.rotY = t.rotY;
          this.freeCamYaw = t.rotY;
          this.cameraYaw = t.rotY;
          this.transitionApplied = true;
          this.notify(t.msg, 'info');
        }
      } else {
        this.transitionFade = Math.max(0, this.transitionFade - dt * 3.2);
        if (this.transitionFade <= 0) {
          this.transitionTargetApt = null;
          this.transitionApplied = false;
        }
      }
    }

    // Update animated hinged doors, pulsing doorbells, and stationary neighborhood NPCs
    this.world.updateInteractiveWorld(dt, px, pz);

    // Always animate ambient plaza pigeons AND any built rooftop coops
    this.world.updateRooftopBirds(dt, px, pz);

    // Update modular world systems (courier, heists, gang territories, Defne daily routine, patrolling Zabıta, drivable cars, reactive pigeons)
    const defneEntry = this.world.interactiveNpcs.find((n) => n.id === 'defne_special');
    const wsRes = this.worldSystems.update(
      dt,
      px,
      pz,
      this.timeOfDay,
      this.headlightOn,
      this.input,
      this.saveData,
      this.defneOnBike,
      this.world.setDefnePosition,
      defneEntry?.rig ?? null,
      {
        onNotify: (text, tone) => this.notify(text, tone),
        onHeistComplete: (heistId, title, lootMoney, rewardXp, cooldownSec) => {
          const xpRes = applyXpGain(
            {
              ...this.saveData,
              money: this.saveData.money + lootMoney,
              heistCompletedCount: (this.saveData.heistCompletedCount ?? 0) + 1,
              heistCooldowns: {
                ...(this.saveData.heistCooldowns ?? {}),
                [heistId]: Date.now() + cooldownSec * 1000,
              },
            },
            rewardXp
          );
          this.saveData = xpRes.next;
          this.onSaveChange(this.saveData);
          this.persistSave(this.saveData);
          this.audio.playCashRegister();
          this.notify(`${title} tamamlandı! +${lootMoney} ₺ · +${rewardXp} XP`, 'success');
          if (xpRes.leveledUp) {
            this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
          }
        },
        onHeistCancel: (msg) => this.notify(msg, 'warn'),
        onGangRaidComplete: (gangId, name, rewardMoney, rewardXp, cooldownSec) => {
          const xpRes = applyXpGain(
            {
              ...this.saveData,
              money: this.saveData.money + rewardMoney,
              gangRaidsCompleted: (this.saveData.gangRaidsCompleted ?? 0) + 1,
              gangReputation: (this.saveData.gangReputation ?? 0) + 15,
              gangCooldowns: {
                ...(this.saveData.gangCooldowns ?? {}),
                [gangId]: Date.now() + cooldownSec * 1000,
              },
            },
            rewardXp
          );
          this.saveData = xpRes.next;
          this.addReputation(8);
          this.onSaveChange(this.saveData);
          this.persistSave(this.saveData);
          this.audio.playCashRegister();
          this.notify(`${name} baskını başarılı! +${rewardMoney} ₺ · +15 Çete İtibarı`, 'success');
        },
        onGangRaidCancel: (msg) => this.notify(msg, 'info'),
        onCourierTimeout: () => this.notify('Kurye sipariş süresi doldu!', 'warn'),
      }
    );
    if (wsRes.activeCarPos) {
      this.playerState.x = wsRes.activeCarPos.x;
      this.playerState.y = wsRes.activeCarPos.y;
      this.playerState.z = wsRes.activeCarPos.z;
      this.playerState.rotY = wsRes.activeCarPos.rotY;
    }

    if (this.isDead || this.jailState) this.heistScene.fail();
    else this.heistScene.update(dt, this.playerState.x, this.playerState.z, this.inCar, this.timeOfDay, this.heistCooldownLeft());

    // Update regional LOD streaming & collectible secret crates
    this.openWorld.update(dt, px, pz, this.saveData);

    // Fuel, Health, Distance, Daily Metrics & Max Speed
    this.ensureCurrentPeriods();
    const currentKmh = Math.round(Math.abs(this.bikeState.speed) * 3.6);
    if (currentKmh > this.saveData.stats.maxSpeedReachedKmh) {
      const prevMax = this.saveData.stats.maxSpeedReachedKmh;
      this.saveData.stats.maxSpeedReachedKmh = currentKmh;
      this.saveDirty = true;
      if (prevMax < 140 && currentKmh >= 140) {
        this.checkAchievementsAndEmit();
      }
    }
    if (this.playerState.onBike && this.bikeState.wheelieAngle > 0.16) {
      this.wheelieAccumSec += dt;
      if (this.wheelieAccumSec >= 1) {
        const whole = Math.floor(this.wheelieAccumSec);
        this.wheelieAccumSec -= whole;
        this.saveData.stats.totalWheelieSeconds += whole;
        this.saveData.dailyTasks.progress.wheelie_s =
          (this.saveData.dailyTasks.progress.wheelie_s ?? 0) + whole;
        this.saveDirty = true;
      }
    }
    if (bikeEvents.fuelUsed > 0 || bikeEvents.damageTaken > 0 || bikeEvents.distanceDeltaM > 0) {
      this.saveData.bikeFuelById[bikeId] = Math.max(0, currentFuel - bikeEvents.fuelUsed);
      this.saveData.bikeHealthById[bikeId] = Math.max(15, currentHealth - bikeEvents.damageTaken);
      this.saveData.totalDistanceKm += bikeEvents.distanceDeltaM / 1000;
      this.saveData.dailyTasks.progress.distance_m =
        (this.saveData.dailyTasks.progress.distance_m ?? 0) + bikeEvents.distanceDeltaM;
      this.saveDirty = true;
    }

    if (bikeEvents.crashed) {
      if (this.saveData.settings.cameraShake) {
        this.cameraShake = Math.min(0.65, bikeEvents.impactSpeed * 0.025);
      }
      if (bikeEvents.impactSpeed > 13) {
        this.adjustHealth(
          -Math.min(26, Math.round((bikeEvents.impactSpeed - 12) * 1.15)),
          'Yüksek hızda motosiklet kazası geçirdin'
        );
      }
      this.audio.playCrash(Math.min(1, bikeEvents.impactSpeed / 22));
    }

    // Pedestrians (full combat, stagger, fall, getup, flee, tough guy fight-back)
    this.ai.update(
      this.hitstopTimer > 0 ? dt * 0.18 : dt,
      this.bikeState,
      this.playerState.onBike,
      this.playerState.x,
      this.playerState.z,
      isNight,
      nsGreen,
      (impactSpeed) => {
        if (this.saveData.settings.cameraShake) {
          this.cameraShake = Math.min(0.7, impactSpeed * 0.03);
        }
        this.audio.playCrash(0.85);
        this.bikeState.cleanRideAccumM = 0;
        const hp = this.saveData.bikeHealthById[bikeId] ?? 100;
        this.saveData.bikeHealthById[bikeId] = Math.max(15, hp - 9);
        this.saveDirty = true;
      },
      () => {
        // No car-based police chase; speed traps issue direct radar warnings
      },
      () => {
        this.audio.playKnockdownThud();
      },
      (fromX, fromZ) => {
        if (this.playerState.onBike || this.playerStaggerTimer > 0 || this.isSleeping) return;
        const dx = this.playerState.x - fromX;
        const dz = this.playerState.z - fromZ;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        this.playerStaggerVx = (dx / len) * 5.2;
        this.playerStaggerVz = (dz / len) * 5.2;
        this.playerStaggerTimer = this.playerStaggerDuration;
        this.attackKind = null;
        this.queuedAttack = null;
        this.energy = Math.max(5, this.energy - 6);
        this.adjustHealth(-11, 'Sokak kavgasında ağır darbe aldın');
        this.audio.playHitImpact(false, false);
        if (this.saveData.settings.cameraShake) {
          this.cameraShake = Math.max(this.cameraShake, 0.15);
        }
        this.spawnImpactBurst(
          this.playerState.x,
          this.playerState.y + 1.25,
          this.playerState.z,
          false
        );
      },
      () => {
        // Zabıta caught the player — arrest if high heat or during heist, else municipal fine
        if (this.ai.wantedStars >= 2 || this.activeHeist) {
          const reason = this.activeHeist
            ? `${this.activeHeist.name} sırasında yakalandın`
            : 'Yüksek aranma seviyesinde zabıtaya yakalandın';
          this.sendToJail(reason, 28 + Math.min(20, this.ai.wantedStars * 6), 550 + this.ai.wantedStars * 200);
          return;
        }
        const fine = Math.min(this.saveData.money, 150);
        this.saveData = {
          ...this.saveData,
          money: Math.max(0, this.saveData.money - fine),
        };
        this.saveDirty = true;
        this.onSaveChange(this.saveData);
        this.audio.playZabitaAlert();
        this.notify(
          fine > 0
            ? `Zabıta seni yakaladı! -${fine} ₺ ceza kesildi.`
            : 'Zabıta uyardı! Mahallede kavga etme.',
          'warn'
        );
      }
    );

    // Discovery Zones & Random Dynamic Events
    for (const zone of DISCOVERY_ZONES) {
      if (!this.saveData.discoveredZoneIds.includes(zone.id)) {
        if (Math.hypot(zone.x - px, zone.z - pz) <= zone.radius) {
          const xpRes = applyXpGain(this.saveData, zone.rewardXp);
          this.saveData = {
            ...xpRes.next,
            money: xpRes.next.money + zone.rewardMoney,
            discoveredZoneIds: [...xpRes.next.discoveredZoneIds, zone.id],
          };
          this.world.syncDiscoveries(this.saveData.discoveredZoneIds);
          this.onSaveChange(this.saveData);
          this.persistSave(this.saveData);
          this.audio.playMissionSuccess();
          this.notify(
            `Bölge Keşfedildi: ${zone.name} (+${zone.rewardMoney} ₺ · +${zone.rewardXp} XP)`,
            'success'
          );
          if (xpRes.leveledUp) {
            this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
          }
          this.checkAchievementsAndEmit();
          break;
        }
      }
    }

    // Guided 5-step starter quest progress (strictly one-time rewards)
    const sqStep = this.saveData.starterQuestStep ?? 0;
    if (sqStep === 0 && this.playerState.onBike && Math.hypot(px + 4, pz + 14) >= 12) {
      this.advanceStarterQuest(1, 150, 40, 'Motorunla yola çıktın');
    } else if (sqStep === 1 && Math.hypot(px - 34, pz - 0) <= 14) {
      this.advanceStarterQuest(2, 150, 40, 'Mahalle meydanına ulaştın');
    } else if (sqStep === 2 && Math.hypot(px + 36, pz + 24) <= 12) {
      this.advanceStarterQuest(3, 200, 50, 'Tamirciye ulaştın');
    } else if (
      sqStep === 3 &&
      ((this.saveData.courierCompletedCount ?? 0) >= 1 || this.saveData.completedChainMissionIds.length >= 1)
    ) {
      this.advanceStarterQuest(4, 250, 60, 'İlk teslimatını tamamladın');
    }

    // Radar Speed Traps check (rewards clean speed runs, warns/heats excessive city speeding)
    for (const [tid, cd] of this.speedTrapCooldowns.entries()) {
      if (cd - dt <= 0) this.speedTrapCooldowns.delete(tid);
      else this.speedTrapCooldowns.set(tid, cd - dt);
    }
    if (this.playerState.onBike && currentKmh >= 75) {
      for (const trap of SPEED_TRAPS) {
        if (!this.speedTrapCooldowns.has(trap.id) && Math.hypot(trap.x - px, trap.z - pz) <= trap.radius) {
          this.speedTrapCooldowns.set(trap.id, 18);
          if (trap.isHighway) {
            const bonus = currentKmh >= 150 ? 320 : currentKmh >= 115 ? 200 : 110;
            const xpRes = applyXpGain({ ...this.saveData, money: this.saveData.money + bonus }, 35);
            this.saveData = xpRes.next;
            this.onSaveChange(this.saveData);
            this.persistSave(this.saveData);
            this.audio.playCashRegister();
            this.notify(`${trap.name}: ${currentKmh} km/s! (+${bonus} ₺ · +35 XP)`, 'success');
          } else if (currentKmh > trap.limitKmh + 25) {
            this.ai.addWantedHeat(1, px, pz);
            this.notify(`${trap.name}: ${currentKmh} km/s (Limit ${trap.limitKmh}) — Radara yakalandın!`, 'warn');
          } else {
            const bonus = 140;
            const xpRes = applyXpGain({ ...this.saveData, money: this.saveData.money + bonus }, 25);
            this.saveData = xpRes.next;
            this.onSaveChange(this.saveData);
            this.persistSave(this.saveData);
            this.audio.playUiClick();
            this.notify(`${trap.name}: ${currentKmh} km/s temiz geçiş! (+${bonus} ₺)`, 'info');
          }
          break;
        }
      }
    }

    if (!this.missions.activeMission) {
      if (this.dynamicEvent) {
        this.dynamicEvent = {
          ...this.dynamicEvent,
          expiresInSec: Math.max(0, this.dynamicEvent.expiresInSec - dt),
        };
        if (this.dynamicEvent.expiresInSec <= 0) {
          this.dynamicEvent = null;
          this.dynamicEventCooldown = 70;
        }
      } else {
        this.dynamicEventCooldown -= dt;
        if (this.dynamicEventCooldown <= 0) {
          this.dynamicEvent = {
            title: 'Acil Nöbetçi Sipariş',
            rewardMoney: 980,
            expiresInSec: 25,
            missionId: 'event_eczane_acil',
          };
          this.dynamicEventCooldown = 95;
        }
      }
    } else {
      this.dynamicEvent = null;
    }

    // Missions Update
    const missionRes = this.missions.update(
      dt,
      px,
      pz,
      this.bikeState.cleanRideAccumM,
      bikeEvents.crashed
    );
    if (missionRes.status === 'completed' && missionRes.completedMission) {
      const m = missionRes.completedMission;
      const alreadyChain =
        m.isChain && this.saveData.completedChainMissionIds.includes(m.id);
      const reward = alreadyChain ? Math.round(m.rewardMoney * 0.4) : m.rewardMoney;

      const nextCompletedChain =
        m.isChain && !alreadyChain
          ? [...this.saveData.completedChainMissionIds, m.id]
          : this.saveData.completedChainMissionIds;

      const xpRes = applyXpGain(this.saveData, m.rewardXp);
      let updatedSave: SaveData = {
        ...xpRes.next,
        money: xpRes.next.money + reward,
        completedChainMissionIds: nextCompletedChain,
        totalMissionsCompleted: xpRes.next.totalMissionsCompleted + 1,
        dailyTasks: {
          ...xpRes.next.dailyTasks,
          progress: {
            ...xpRes.next.dailyTasks.progress,
            missions: (xpRes.next.dailyTasks.progress.missions ?? 0) + 1,
          },
        },
        weeklyGoal: {
          ...xpRes.next.weeklyGoal,
          completedCount: xpRes.next.weeklyGoal.completedCount + 1,
        },
        stats: {
          ...xpRes.next.stats,
          totalDeliveries:
            xpRes.next.stats.totalDeliveries + (m.type === 'delivery' ? 1 : 0),
          totalRacesWon:
            xpRes.next.stats.totalRacesWon + (m.type === 'race' || m.type === 'timetrial' ? 1 : 0),
          totalRepairsDone:
            xpRes.next.stats.totalRepairsDone + (m.type === 'mechanic' || m.type === 'repair_run' ? 1 : 0),
        },
      };

      // Best race time tracking
      let recordSuffix = '';
      if ((m.type === 'race' || m.type === 'timetrial') && typeof missionRes.elapsedSec === 'number') {
        const prevBest = updatedSave.bestRaceTimesSec[m.id];
        const secRounded = Math.round(missionRes.elapsedSec * 10) / 10;
        if (prevBest === undefined || secRounded < prevBest) {
          updatedSave = {
            ...updatedSave,
            bestRaceTimesSec: { ...updatedSave.bestRaceTimesSec, [m.id]: secRounded },
          };
          recordSuffix = ` · Yeni Rekor: ${secRounded}sn!`;
        }
      }

      this.saveData = updatedSave;
      this.addReputation(15);
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      this.audio.playMissionSuccess();
      this.notify(
        `Görev Tamamlandı! +${reward.toLocaleString('tr-TR')} ₺ · +${m.rewardXp} XP${recordSuffix}`,
        'success'
      );
      if (xpRes.leveledUp) {
        this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
      }
      this.checkAchievementsAndEmit();
    } else if (missionRes.status === 'failed' && missionRes.failReason) {
      this.notify(missionRes.failReason, 'error');
    }

    const isBurnout = Boolean(bikeEvents.isBurnout);
    const isRevving = Boolean(bikeEvents.isRevving);
    const effectiveThrottle = !isBurnout && !isRevving && (this.input.throttle || (this.input.wheelie && !this.input.brake)) && !this.input.brake;

    // Subtle road dirt buildup (more off asphalt)
    if (this.playerState.onBike && !this.inTaxi) {
      const dirtRate = bikeEvents.surfaceType !== 'asphalt' ? 0.015 : 0.0012;
      if (Math.abs(this.bikeState.speed) > 4) {
        this.dirtLevel = Math.min(1, this.dirtLevel + dt * dirtRate);
      }
    }

    // Stunt, drift, airtime & speed-trap personal records and bonus payouts
    if (this.bonusBadgeTimer > 0) {
      this.bonusBadgeTimer = Math.max(0, this.bonusBadgeTimer - dt);
      if (this.bonusBadgeTimer <= 0) this.bonusBadge = null;
    }
    if (this.playerState.onBike && !this.inTaxi && !this.isSleeping) {
      const absSpeedKmh = Math.abs(this.bikeState.speed) * 3.6;
      const wheelieDeg = THREE.MathUtils.radToDeg(this.bikeState.wheelieAngle);
      if (wheelieDeg > 14 && this.bikeState.grounded) {
        this.wheelieHoldSec += dt;
      } else if (this.wheelieHoldSec > 0) {
        if (this.wheelieHoldSec >= 1.8) {
          const secs = Math.round(this.wheelieHoldSec * 10) / 10;
          const prevBest = this.saveData.stats.bestWheelieSec ?? 0;
          if (secs > prevBest) {
            this.saveData = { ...this.saveData, stats: { ...this.saveData.stats, bestWheelieSec: secs } };
          }
          const reward = Math.min(1800, Math.round(secs * 110));
          this.awardBonus(`Tek Teker ${secs}sn`, reward, Math.round(secs * 18));
        }
        this.wheelieHoldSec = 0;
      }

      if (bikeEvents.isStoppie) {
        this.stoppieHoldSec += dt;
      } else if (this.stoppieHoldSec > 0) {
        if (this.stoppieHoldSec >= 0.85) {
          const secs = Math.round(this.stoppieHoldSec * 10) / 10;
          const prevBest = this.saveData.stats.bestStoppieSec ?? 0;
          if (secs > prevBest) {
            this.saveData = { ...this.saveData, stats: { ...this.saveData.stats, bestStoppieSec: secs } };
          }
          const reward = Math.min(1200, Math.round(secs * 140));
          this.awardBonus(`Ön Teker Fren ${secs}sn`, reward, Math.round(secs * 22));
        }
        this.stoppieHoldSec = 0;
      }

      const airborneNow = !this.bikeState.grounded && bikeEvents.airtimeSec > 0.14;
      if (airborneNow) {
        this.lastAirtimeSec = Math.max(this.lastAirtimeSec, bikeEvents.airtimeSec);
      } else if (this.prevAirborne && this.lastAirtimeSec >= 0.65) {
        const secs = Math.round(this.lastAirtimeSec * 10) / 10;
        const prevBest = this.saveData.stats.bestJumpSec ?? 0;
        if (secs > prevBest) {
          this.saveData = { ...this.saveData, stats: { ...this.saveData.stats, bestJumpSec: secs } };
        }
        const reward = Math.min(1500, Math.round(secs * 180));
        this.awardBonus(`Hava Uçuşu ${secs}sn`, reward, Math.round(secs * 25));
        this.lastAirtimeSec = 0;
      } else if (!airborneNow) {
        this.lastAirtimeSec = 0;
      }
      this.prevAirborne = airborneNow;

      if (this.bikeState.isDrifting && absSpeedKmh > 38) {
        this.driftBonusTimer += dt;
        if (this.driftBonusTimer >= 2.2) {
          this.driftBonusTimer = 0;
          this.awardBonus('Temiz Drift', 220, 28);
        }
      } else {
        this.driftBonusTimer = Math.max(0, this.driftBonusTimer - dt * 0.7);
      }

      // Speed traps on main & coastal boulevards
      const traps = [
        { id: 'merkez_radar', name: 'Merkez Bulvar Radar', x: 0, z: -26, r: 16 },
        { id: 'sahil_radar', name: 'Sahil Yolu Radar', x: 110, z: 168, r: 18 },
        { id: 'kuzey_radar', name: 'Kuzey Çevre Radar', x: -80, z: -248, r: 18 },
      ];
      for (const trap of traps) {
        const cd = (this.speedTrapCooldowns.get(trap.id) ?? 0) - dt;
        this.speedTrapCooldowns.set(trap.id, Math.max(0, cd));
        if (cd <= 0 && absSpeedKmh >= 85) {
          const d = Math.hypot(this.bikeState.x - trap.x, this.bikeState.z - trap.z);
          if (d < trap.r) {
            this.speedTrapCooldowns.set(trap.id, 18);
            const kmh = Math.round(absSpeedKmh);
            const existing = this.saveData.stats.speedTrapRecords ?? {};
            const prevBest = existing[trap.id] ?? 0;
            if (kmh > prevBest) {
              this.saveData = {
                ...this.saveData,
                stats: {
                  ...this.saveData.stats,
                  speedTrapRecords: { ...existing, [trap.id]: kmh },
                },
              };
              this.awardBonus(`${trap.name} Rekoru ${kmh} km/s`, Math.min(2000, kmh * 6), 45);
            }
          }
        }
      }
    }

    // Custom exhaust smoke color & style multipliers
    const smokeStyle = mods.exhaustSmokeStyle ?? 'clean';
    const customSmokeHex = mods.exhaustSmokeColor
      ? Number.parseInt(mods.exhaustSmokeColor.replace('#', ''), 16)
      : smokeStyle === 'sport_blue'
      ? 0x60a5fa
      : undefined;
    const smokeTintValid = typeof customSmokeHex === 'number' && Number.isFinite(customSmokeHex) ? customSmokeHex : undefined;
    const smokeScaleMult =
      smokeStyle === 'drift_cloud' ? 1.75 : smokeStyle === 'thick' ? 1.4 : smokeStyle === 'clean' ? 0.65 : 1.0;
    const smokeOpacityMult =
      smokeStyle === 'drift_cloud' ? 1.3 : smokeStyle === 'thick' ? 1.2 : smokeStyle === 'clean' ? 0.6 : 1.0;

    // Standing Burnout (olduğu yerde teker yakma) & Ara Gaz (neutral kesici) smoke, skid marks & rumble
    this.smokeTimer += dt;
    this.skidTimer += dt;
    this.revLimiterPopTimer = Math.max(0, this.revLimiterPopTimer - dt);
    if (this.playerState.onBike) {
      // Independent exhaust cadence prevents vapor from stuttering with tire-smoke/skid timers.
      this.exhaustSmokeTimer += dt;
      const exhaustInterval = isBurnout || isRevving || effectiveThrottle ? 0.095 : 0.22;
      if (this.exhaustSmokeTimer >= exhaustInterval) {
        this.exhaustSmokeTimer = Math.max(0, this.exhaustSmokeTimer - exhaustInterval);
        const exhaustX = this.bikeState.x - Math.sin(this.bikeState.rotY) * 0.52 + Math.cos(this.bikeState.rotY) * 0.15;
        const exhaustZ = this.bikeState.z - Math.cos(this.bikeState.rotY) * 0.52 - Math.sin(this.bikeState.rotY) * 0.15;
        this.spawnSmoke(
          exhaustX + (Math.random() - 0.5) * 0.035,
          this.bikeState.y + 0.39,
          exhaustZ + (Math.random() - 0.5) * 0.035,
          false,
          false,
          smokeTintValid,
          0.7,
          0.42,
          {
            vx: this.bikeState.vx * 0.48 - Math.sin(this.bikeState.rotY) * 0.24,
            vy: 0.22 + Math.min(0.18, Math.abs(this.bikeState.speed) * 0.003),
            vz: this.bikeState.vz * 0.48 - Math.cos(this.bikeState.rotY) * 0.24,
          }
        );
      }
      const rearX = this.bikeState.x - Math.sin(this.bikeState.rotY) * 0.72;
      const rearZ = this.bikeState.z - Math.cos(this.bikeState.rotY) * 0.72;
      if (isBurnout) {
        if (this.smokeTimer > (smokeStyle === 'drift_cloud' ? 0.018 : 0.025)) {
          this.smokeTimer = 0;
          this.spawnSmoke(
            rearX + (Math.random() - 0.5) * 0.16,
            this.bikeState.y + 0.16,
            rearZ + (Math.random() - 0.5) * 0.16,
            false,
            true,
            smokeTintValid,
            smokeScaleMult,
            smokeOpacityMult
          );
          this.spawnSmoke(
            rearX - Math.sin(this.bikeState.rotY) * 0.25,
            this.bikeState.y + 0.24,
            rearZ - Math.cos(this.bikeState.rotY) * 0.25,
            false,
            true,
            smokeTintValid,
            smokeScaleMult,
            smokeOpacityMult
          );
        }
        if (this.skidTimer > 0.06) {
          this.skidTimer = 0;
          this.stampSkidMark(rearX, rearZ, this.bikeState.rotY, true);
        }
        if (this.saveData.settings.cameraShake) {
          this.cameraShake = Math.max(this.cameraShake, 0.055);
        }
      } else if (isRevving) {
        if (this.smokeTimer > (smokeStyle === 'thick' || smokeStyle === 'drift_cloud' ? 0.032 : 0.045)) {
          this.smokeTimer = 0;
          const exhX = this.bikeState.x - Math.sin(this.bikeState.rotY) * 0.52 + Math.cos(this.bikeState.rotY) * 0.15;
          const exhZ = this.bikeState.z - Math.cos(this.bikeState.rotY) * 0.52 - Math.sin(this.bikeState.rotY) * 0.15;
          this.spawnSmoke(
            exhX + (Math.random() - 0.5) * 0.08,
            this.bikeState.y + 0.3,
            exhZ + (Math.random() - 0.5) * 0.08,
            true,
            false,
            smokeTintValid,
            smokeScaleMult,
            smokeOpacityMult
          );
        }
        if (this.saveData.settings.cameraShake) {
          this.cameraShake = Math.max(this.cameraShake, 0.032);
        }
      } else if (this.smokeTimer > 0.05) {
        this.smokeTimer = 0;
        if (this.bikeState.isDrifting) {
          this.spawnSmoke(rearX, this.bikeState.y + 0.14, rearZ, false, false, smokeTintValid, smokeScaleMult, smokeOpacityMult);
          if (this.skidTimer > 0.05) {
            this.skidTimer = 0;
            this.stampSkidMark(rearX, rearZ, this.bikeState.rotY, false);
          }
        } else if (bikeEvents.surfaceType !== 'asphalt' && Math.abs(this.bikeState.speed) > 5.0) {
          this.spawnSmoke(rearX, this.bikeState.y + 0.16, rearZ, true, false, 0x92673a);
        } else if (effectiveThrottle && (Math.abs(this.bikeState.speed) < 8 || smokeStyle === 'thick' || smokeStyle === 'drift_cloud')) {
          const exhX = this.bikeState.x - Math.sin(this.bikeState.rotY) * 0.52 + Math.cos(this.bikeState.rotY) * 0.15;
          const exhZ = this.bikeState.z - Math.cos(this.bikeState.rotY) * 0.52 - Math.sin(this.bikeState.rotY) * 0.15;
          this.spawnSmoke(exhX, this.bikeState.y + 0.28, exhZ, true, false, smokeTintValid, smokeScaleMult, smokeOpacityMult);
        }
      }
    }
    this.updateParticles(dt);

    // Exhaust backfire pop & custom colored flames on kesici limiter, ara gaz/burnout release, or upshifts
    const isSportExhaust =
      mods.exhaustType === 'titanium' ||
      mods.exhaustType === 'carbon_gp' ||
      mods.exhaustType === 'sc_shorty' ||
      mods.exhaustType === 'pro_race' ||
      smokeStyle === 'pop_flame';
    const limiterHit =
      this.playerState.onBike &&
      (isRevving || isBurnout) &&
      bikeEvents.rpmRatio > (smokeStyle === 'pop_flame' ? 0.88 : 0.935) &&
      this.revLimiterPopTimer <= 0;
    const releasePop =
      this.playerState.onBike &&
      ((this.prevBurnout && !isBurnout) ||
        (this.prevRevving && !isRevving) ||
        bikeEvents.decelPop ||
        (this.prevThrottle && !effectiveThrottle && bikeEvents.rpmRatio > (smokeStyle === 'pop_flame' ? 0.34 : 0.44)) ||
        (isSportExhaust && bikeEvents.gear > this.prevGear && effectiveThrottle));

    if (this.playerState.onBike && bikeEvents.gearChanged) {
      this.audio.playGearShift(bikeEvents.gearChanged === 'up');
    }

    if (limiterHit || releasePop) {
      this.audio.playBackfire(mods.exhaustType, spec.soundProfile?.crackFreq);
      this.revLimiterPopTimer = isRevving ? 0.17 + Math.random() * 0.08 : 0.26 + Math.random() * 0.1;
      this.backfireFlash =
        mods.exhaustType === 'pro_race' || mods.exhaustType === 'sc_shorty' || smokeStyle === 'pop_flame'
          ? releasePop ? 1.25 : 1.05
          : isSportExhaust
          ? releasePop ? 1.1 : 0.92
          : releasePop ? 0.85 : 0.68;
      const rearX = this.bikeState.x - Math.sin(this.bikeState.rotY) * 0.95;
      const rearZ = this.bikeState.z - Math.cos(this.bikeState.rotY) * 0.95;
      this.spawnSmoke(rearX, this.bikeState.y + 0.3, rearZ, true, false, smokeTintValid, smokeScaleMult, smokeOpacityMult);
    }
    this.prevThrottle = effectiveThrottle;
    this.prevBurnout = isBurnout;
    this.prevRevving = isRevving;
    this.prevGear = bikeEvents.gear;
    this.lastRpmRatio = bikeEvents.rpmRatio;
    if (this.backfireFlash > 0) {
      this.backfireFlash = Math.max(0, this.backfireFlash - dt * 6.2);
    }

    // Turn signals disabled cleanly (keep field 'off' for protocol compatibility)
    this.turnSignal = 'off';
    this.signalPrevLit = false;

    // Update Bike & Character 3D Transforms
    this.syncVisualTransforms(dt);

    // Update Audio (Engine with per-bike sound profile + Skid + Ambient Street/Wind/Rain)
    this.audio.updateEngine(
      this.playerState.onBike,
      bikeEvents.rpmRatio,
      effectiveThrottle || isRevving || isBurnout,
      spec.engineBasePitch,
      mods.exhaustType,
      bikeEvents.skidIntensity,
      spec.bikeClass,
      spec.soundProfile
    );
    this.audio.updateAmbient(
      true,
      this.currentWeather === 'rain',
      this.playerState.onBike ? Math.min(1, Math.abs(this.bikeState.speed) / 48) : 0
    );

    // Update Camera
    this.updateCamera(dt);

    // Animate seated pillion passenger cleanly in sync with bike lean/speed using dedicated pillion pose
    const pillionSpeedRatio = Math.min(1, Math.abs(this.bikeState.speed) / 28);
    if (this.pillionTaxiRig.root.visible) {
      this.pillionTaxiRig.animate(dt, 'pillion', pillionSpeedRatio, this.bikeState.leanAngle * 0.85, 0);
    }
    if (this.pillionDefneRig.root.visible) {
      this.pillionDefneRig.animate(dt, 'pillion', pillionSpeedRatio, this.bikeState.leanAngle * 0.9, 0);
    }

    // Clear edge-triggered flags
    this.input.interactJustPressed = false;
    this.input.toggleMountJustPressed = false;
    this.input.headlightJustPressed = false;
    this.input.cameraJustPressed = false;
    this.input.signalLeftJustPressed = false;
    this.input.signalRightJustPressed = false;
    this.input.punchJustPressed = false;
    this.input.kickJustPressed = false;
    this.input.whistleJustPressed = false;

    if (this.notificationTimer > 0) {
      this.notificationTimer -= dt;
      if (this.notificationTimer <= 0) this.notification = null;
    }

    // Periodic synced save (every 3 seconds when dirty)
    this.saveAccum += dt;
    if (this.saveAccum > 3) {
      this.saveAccum = 0;
      this.flushSaveState(true);
    }

    // HUD her yayında tüm arayüzü yeniden çizdirir; 7Hz mobil / 10Hz masaüstü yeterli.
    this.hudEmitAccum += dt;
    const hudInterval = this.isMobile ? 0.14 : 0.1;
    if (this.hudEmitAccum >= hudInterval) {
      this.hudEmitAccum = 0;
      this.onHudUpdate({
        speedKmh: Math.round(Math.abs(this.bikeState.speed) * 3.6),
        rpmRatio: bikeEvents.rpmRatio,
        gear: bikeEvents.gear,
        onBike: this.playerState.onBike,
        inTaxi: this.inTaxi,
        nearBike,
        fuel: Math.round(this.saveData.bikeFuelById[bikeId] ?? 100),
        bikeHealth: Math.round(this.saveData.bikeHealthById[bikeId] ?? 100),
        headlightOn: this.headlightOn,
        turnSignal: 'off',
        wheelieAngleDeg: Math.round(THREE.MathUtils.radToDeg(this.bikeState.wheelieAngle)),
        isDrifting: this.bikeState.isDrifting,
        isBurnout: Boolean(this.bikeState.isBurnout),
        isRevving: Boolean(this.bikeState.isRevving),
        isAeroTuck: bikeEvents.isAeroTuck,
        isStoppie: bikeEvents.isStoppie,
        isAirborne: !this.bikeState.grounded && bikeEvents.airtimeSec > 0.12,
        airtimeSec: bikeEvents.airtimeSec,
        wantedStars: this.ai.wantedStars,
        wantedCooldownPct: Math.max(0, Math.min(100, Math.round((this.ai.wantedCooldown / 24) * 100))),
        zabitaAlert: this.ai.isZabitaAlertActive(),
        zabitaCount: this.ai.getZabitaCount(),
        money: this.saveData.money,
        level: this.saveData.level,
        xp: this.saveData.xp,
        nextLevelXp: xpForNextLevel(this.saveData.level),
        cameraMode: this.cameraMode,
        timeLabel,
        dayNumber: this.dayNumber,
        dayPeriodLabel,
        weatherLabel,
        seasonLabel,
        activeEventLabel,
        fps: this.currentFps,
        showFpsCounter: Boolean(this.saveData.settings.showFpsCounter),
        showSubtitles: this.saveData.settings.showSubtitles !== false,
        activeHeist: this.activeHeist
          ? {
              id: this.activeHeist.id,
              name: this.activeHeist.name,
              progressPct: Math.min(100, Math.round((this.activeHeist.elapsedSec / this.activeHeist.durationSec) * 100)),
              remainingSec: Math.max(0, Math.ceil(this.activeHeist.durationSec - this.activeHeist.elapsedSec)),
              heatStars: this.activeHeist.heatStars,
            }
          : null,
        jail: this.jailState
          ? {
              active: true,
              remainingSec: Math.max(0, Math.ceil(this.jailState.remainingSec)),
              totalSec: this.jailState.totalSec,
              bailAmount: this.jailState.bailAmount,
              reason: this.jailState.reason,
            }
          : null,
        interaction: activeInteraction,
        activeMission: this.missions.activeMission
          ? {
              title: this.missions.activeMission.title,
              objectiveText:
                this.missions.activeMission.type === 'cleanride'
                  ? `Kazasız Sürüş: ${Math.round(missionRes.cleanDistanceM)} / ${
                      this.missions.activeMission.targetDistanceM ?? 450
                    } m`
                  : this.missions.activeMission.waypoints[this.missions.stepIndex]?.label ?? 'Hedef',
              stepIndex: this.missions.stepIndex,
              totalSteps: Math.max(1, this.missions.activeMission.waypoints.length),
              timeRemainingSec:
                this.missions.timeRemainingSec !== null ? Math.ceil(this.missions.timeRemainingSec) : null,
              distanceToTargetM: Math.round(missionRes.distanceToTargetM),
              targetPos: this.missions.getTargetPos(),
              cleanDistanceM: Math.round(missionRes.cleanDistanceM),
              targetDistanceM: this.missions.activeMission.targetDistanceM ?? 0,
            }
          : null,
        dynamicEvent: this.dynamicEvent ? { ...this.dynamicEvent, expiresInSec: Math.ceil(this.dynamicEvent.expiresInSec) } : null,
        notification: this.notification,
        playerPos: { x: px, z: pz, rotY: this.playerState.onBike ? this.bikeState.rotY : this.playerState.rotY },
        bikePos: { x: this.bikeState.x, z: this.bikeState.z },
        discoveredZoneIds: this.saveData.discoveredZoneIds,
        energy: Math.round(this.energy),
        hunger: Math.round(this.hunger),
        thirst: Math.round(this.thirst),
        health: Math.round(this.health),
        isDead: this.isDead,
        deathCause: this.deathCause,
        whistleCooldownPct: Math.round(
          Math.max(0, Math.min(1, 1 - this.whistleCooldown / this.whistleCooldownDur)) * 100
        ),
        reputation: Math.round(this.reputation),
        characterName: this.saveData.playerName || 'Kara Cemil',
        activeGesture: null,
        isSitting: this.isSitting,
        sittingTarget: this.isSitting ? (this.sittingBenchId ? 'bench' : 'sofa') : null,
        isSleeping: this.isSleeping,
        isSmoking: this.isSmoking,
        transitionFade: this.transitionFade,
        comboCount: this.comboCount,
        comboLabel: this.comboLabel,
        highBeamMode: this.highBeamMode,
        photoMode: this.photoMode,
        dirtLevel: this.dirtLevel,
        bonusBadge: this.bonusBadge,
        motoTaxi: this.motoTaxi
          ? (() => {
              const tp =
                this.motoTaxi.phase === 'pickup'
                  ? this.motoTaxi.offer.pickupPos
                  : this.motoTaxi.offer.destPos;
              return {
                phase: this.motoTaxi.phase,
                customerName: this.motoTaxi.offer.customerName,
                pickupLabel: this.motoTaxi.offer.pickupLabel,
                destLabel: this.motoTaxi.offer.destLabel,
                distanceM: Math.round(Math.hypot(tp.x - px, tp.z - pz)),
                fare: this.motoTaxi.offer.fare,
                targetPos: tp,
              };
            })()
          : null,
        defnePos: this.defneOnBike
          ? { x: px, z: pz }
          : this.worldSystems.getDefnePos(),
        defneOnBike: this.defneOnBike,
        defneRoutineLabel: this.defneOnBike ? 'Motorunda' : this.worldSystems.getDefneRoutineLabel(),
        inCar: this.inCar,
        heistStory: this.heistScene.getHud(),
        activeCarLabel: this.worldSystems.getActiveCar()?.name,
        ...this.worldSystems.getHudReadouts(px, pz, this.saveData),
        worldPins: this.worldSystems.getWorldPins(this.saveData),
        customWaypoint: this.customWaypoint,
        starterQuest: this.getStarterQuestHud(),
      });
    }

    this.renderFrame();
    this.scheduleNextTick();
  }

  private advanceStarterQuest(
    completedStep: number,
    rewardMoney: number,
    rewardXp: number,
    label: string
  ): void {
    const curStep = this.saveData.starterQuestStep ?? 0;
    if (curStep >= completedStep) return;
    const rewarded = this.saveData.starterQuestRewardedSteps ?? [];
    if (rewarded.includes(completedStep)) {
      this.saveData = { ...this.saveData, starterQuestStep: completedStep };
      this.onSaveChange(this.saveData);
      this.persistSave(this.saveData);
      return;
    }
    const xpRes = applyXpGain(
      {
        ...this.saveData,
        money: this.saveData.money + rewardMoney,
        starterQuestStep: completedStep,
        starterQuestRewardedSteps: [...rewarded, completedStep],
      },
      rewardXp
    );
    this.saveData = xpRes.next;
    this.onSaveChange(this.saveData);
    this.persistSave(this.saveData);
    this.audio.playMissionSuccess();
    this.notify(`Görev ${completedStep}/5: ${label}! (+${rewardMoney} ₺ · +${rewardXp} XP)`, 'success');
    if (xpRes.leveledUp) {
      this.notify(`Seviye Atladın! Yeni Seviye: ${this.saveData.level}`, 'success');
    }
  }

  private getStarterQuestHud(): HudSnapshot['starterQuest'] {
    const step = this.saveData.starterQuestStep ?? 0;
    if (step >= 5) return null;
    if (step === 0) {
      return { step: 1, total: 5, label: 'Garajdan motorunu al ve yola çık', targetPos: { x: -4, z: -14 }, rewardMoney: 150 };
    }
    if (step === 1) {
      return { step: 2, total: 5, label: 'Mahalle meydanına sür', targetPos: { x: 34, z: 0 }, rewardMoney: 150 };
    }
    if (step === 2) {
      return { step: 3, total: 5, label: 'Tamirciye git', targetPos: { x: -36, z: -24 }, rewardMoney: 200 };
    }
    if (step === 3) {
      return { step: 4, total: 5, label: 'Bir teslimat görevi tamamla', targetPos: null, rewardMoney: 250 };
    }
    return { step: 5, total: 5, label: 'Motoruna bir yükseltme satın al', targetPos: { x: -36, z: -24 }, rewardMoney: 500 };
  }

  private renderFrame(): void {
    if (this.contextLost) return;
    try {
      if (this.previewActive && this.garageShowroom) {
        this.renderer.render(this.garageShowroom.scene, this.garageShowroom.camera);
      } else if (this.composer && this.useBloom) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } catch (err) {
      const nowMs = performance.now();
      if (nowMs - this.lastRenderErrorMs > 5000) {
        this.lastRenderErrorMs = nowMs;
        recordLiveError('error', 'GameEngine.renderFrame', err);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.smokePool) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
        } else {
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          const t = 1 - p.life / p.maxLife;
          p.mesh.scale.setScalar(0.65 + t * (p.maxLife > 0.8 ? 2.65 : 1.9));
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = (p.maxLife > 0.8 ? 0.56 : 0.42) * (1 - t);
        }
      }
    }
    for (const cp of this.cigSmokePool) {
      if (cp.life > 0) {
        cp.life -= dt;
        if (cp.life <= 0) {
          cp.mesh.visible = false;
        } else {
          const t = 1 - cp.life / cp.maxLife;
          // Gentle air drag + subtle curl drift like real drifting smoke
          const drag = Math.max(0, 1 - dt * 1.15);
          cp.vx *= drag;
          cp.vz *= drag;
          const curl = Math.sin(cp.curlPhase + t * 5.2) * 0.14;
          cp.mesh.position.x += (cp.vx + curl) * dt;
          cp.mesh.position.y += cp.vy * dt;
          cp.mesh.position.z += (cp.vz + Math.cos(cp.curlPhase + t * 4.4) * 0.1) * dt;
          cp.mesh.scale.setScalar(cp.baseScale + t * cp.growScale);
          (cp.mesh.material as THREE.MeshBasicMaterial).opacity = cp.baseOpacity * (1 - t * t);
        }
      }
    }
    for (const ca of this.cigAshPool) {
      if (ca.life > 0) {
        ca.life -= dt;
        if (ca.life <= 0) {
          ca.mesh.visible = false;
        } else {
          const t = 1 - ca.life / ca.maxLife;
          ca.vy -= 2.4 * dt;
          ca.mesh.position.x += ca.vx * dt;
          ca.mesh.position.y += ca.vy * dt;
          ca.mesh.position.z += ca.vz * dt;
          ca.mesh.rotation.x += dt * 4.5;
          ca.mesh.rotation.z += dt * 3.8;
          (ca.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.92 * (1 - t * t));
        }
      }
    }
    for (const sr of this.smokeRingPool) {
      if (sr.life > 0) {
        sr.life -= dt;
        if (sr.life <= 0) {
          sr.mesh.visible = false;
        } else {
          const t = 1 - sr.life / sr.maxLife;
          const drag = Math.max(0, 1 - dt * 0.92);
          sr.vx *= drag;
          sr.vz *= drag;
          sr.mesh.position.x += sr.vx * dt;
          sr.mesh.position.y += (sr.vy + t * 0.08) * dt;
          sr.mesh.position.z += sr.vz * dt;
          // Natural subtle ring wobble as it expands and drifts forward
          const wobble = Math.sin(sr.wobblePhase + t * 6.2) * 0.14;
          sr.mesh.rotation.set(wobble * 0.7, sr.baseRotY + wobble, Math.cos(sr.wobblePhase + t * 4.5) * 0.1);
          const s = sr.baseScale + t * sr.growScale;
          sr.mesh.scale.set(s, s * (0.94 + Math.sin(sr.wobblePhase + t * 8) * 0.06), s);
          const fade = t < 0.12 ? t / 0.12 : Math.max(0, 1 - ((t - 0.12) / 0.88) ** 1.4);
          (sr.mesh.material as THREE.MeshBasicMaterial).opacity = sr.baseOpacity * fade;
        }
      }
    }
    for (const r of this.impactRingPool) {
      if (r.life > 0) {
        r.life -= dt;
        if (r.life <= 0) {
          r.mesh.visible = false;
        } else {
          const t = 1 - r.life / r.maxLife;
          r.mesh.lookAt(this.camera.position);
          r.mesh.scale.setScalar(0.8 + t * 2.5);
          (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
        }
      }
    }
    for (const sk of this.skidPool) {
      if (sk.life > 0) {
        sk.life -= dt;
        if (sk.life <= 0) {
          sk.mesh.visible = false;
        } else if (sk.life < 4) {
          (sk.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * (sk.life / 4);
        }
      }
    }
  }

  private syncVisualTransforms(dt: number): void {
    const mods = this.getActiveBikeMods();
    this.bikeRig.root.visible = !this.inTaxi;
    this.bikeRig.root.position.set(this.bikeState.x, this.bikeState.y, this.bikeState.z);
    this.bikeRig.root.rotation.y = this.bikeState.rotY;

    // Keep rear axle pivot strictly grounded so neither rear nor front wheel ever sinks under the road
    const wheelR = this.bikeRig.wheelRadius || 0.3;
    const clampedSusp = Math.max(-0.015, Math.min(0.14, this.bikeState.suspensionOffset));
    this.bikeRig.wheeliePivot.position.y = wheelR;
    this.bikeRig.chassisGroup.position.y = -wheelR + clampedSusp;
    if (this.bikeState.tippedOver) {
      this.bikeRig.wheeliePivot.rotation.x = 0;
      this.bikeRig.chassisGroup.rotation.z = 1.25;
      this.bikeRig.chassisGroup.rotation.x = 0;
    } else {
      const safeWheelie = THREE.MathUtils.clamp(this.bikeState.wheelieAngle, 0, 0.68);
      // Pivot wheelie strictly around rear axle center (0, wheelR, rearZ)
      this.bikeRig.wheeliePivot.rotation.x = -safeWheelie;
      this.bikeRig.chassisGroup.rotation.z = this.bikeState.leanAngle;
      // Only allow gentle braking dive (never nose-diving front wheel underground)
      this.bikeRig.chassisGroup.rotation.x = THREE.MathUtils.clamp(this.bikeState.pitchAngle, -0.06, 0.14);
    }

    this.bikeRig.updateSuspension(this.bikeState.frontComp, this.bikeState.rearComp);
    this.bikeRig.forkGroup.rotation.y = this.bikeState.steerAngle;
    this.bikeRig.frontWheel.rotation.x = this.bikeState.wheelSpin;
    this.bikeRig.rearWheel.rotation.x = this.bikeState.rearWheelSpin ?? this.bikeState.wheelSpin;
    const beamActive = this.headlightOn && this.playerState.onBike;
    this.bikeRig.setLights(
      beamActive,
      this.input.brake && this.playerState.onBike,
      mods.headlightType === 'xenon'
    );
    this.bikeRig.setSignals(false, false);
    const isHighBeam = this.highBeamMode === 2;
    this.headlightBeamMesh.visible =
      beamActive && (this.lastIsNight || isHighBeam) && !(this.cameraMode === 'first' && this.playerState.onBike && !this.inTaxi);
    const isXenon = mods.headlightType === 'xenon';
    this.headlightBeamMesh.scale.set(isHighBeam ? 1.4 : 1, isHighBeam ? 1.25 : 1, isHighBeam ? 1.85 : 1);
    this.headlightBeamMat.color.setHex(isXenon ? 0x60a5fa : 0xfef08a);
    this.headlightBeamMat.opacity = (isXenon ? 0.14 : 0.1) * (isHighBeam ? 1.55 : 1);

    this.headlightPoolMesh.visible = beamActive && (this.lastIsNight || isHighBeam);
    if (this.headlightPoolMesh.visible) {
      const roadYaw = this.bikeState.rotY + this.bikeState.steerAngle * 0.45;
      this.headlightPoolMesh.position.set(
        this.bikeState.x + Math.sin(roadYaw) * (isHighBeam ? 2.4 : 0.65),
        groundHeightAt(this.bikeState.x, this.bikeState.z) + 0.045,
        this.bikeState.z + Math.cos(roadYaw) * (isHighBeam ? 2.4 : 0.65)
      );
      this.headlightPoolMesh.rotation.set(0, roadYaw, 0);
      this.headlightPoolMesh.scale.set(isHighBeam ? 1.45 : 1, 1, isHighBeam ? 1.75 : 1);
      this.headlightPoolMat.color.setHex(isXenon ? 0x7dd3fc : 0xfde68a);
      this.headlightPoolMat.opacity = (isXenon ? 0.48 : 0.36) * (isHighBeam ? 1.25 : 1);
    }
    this.bikeRig.setBackfire(this.backfireFlash);

    const showCockpitHands =
      this.playerState.onBike && this.cameraMode === 'first' && !this.previewActive;
    const visualThrottle = (this.input.throttle || (this.input.wheelie && !this.input.brake)) && !this.input.brake;
    this.bikeRig.setCockpitHands(
      showCockpitHands,
      visualThrottle,
      this.input.brake,
      this.saveData.clothing
    );

    const liveSpeedKmh = Math.abs(this.bikeState.speed) * 3.6;
    const liveFuelPct = this.saveData.bikeFuelById[this.saveData.activeBikeId] ?? 100;
    this.bikeRig.updateDashboard(
      liveSpeedKmh,
      this.playerState.onBike ? Math.max(0.08, this.lastRpmRatio) : 0,
      this.playerState.onBike ? this.prevGear : 0,
      liveFuelPct,
      beamActive,
      false,
      false
    );

    if (this.mountBlendTimer > 0) {
      this.mountBlendTimer = Math.max(0, this.mountBlendTimer - dt);
    }

    const fpOnFoot =
      this.cameraMode === 'first' &&
      !this.playerState.onBike &&
      !this.inTaxi &&
      !this.previewActive &&
      !this.clothingPreviewActive &&
      !this.barberPreviewActive;
    this.playerRig.head.visible = !fpOnFoot;
    this.playerRig.root.visible =
      this.previewActive || this.clothingPreviewActive || this.barberPreviewActive
        ? true
        : this.inTaxi || this.inCar
        ? false
        : !(this.playerState.onBike && this.cameraMode === 'first');

    if (this.worldSystems.parcelMesh.visible) {
      if (this.playerState.onBike) {
        const backX = this.bikeState.x - Math.sin(this.bikeState.rotY) * 0.68;
        const backZ = this.bikeState.z - Math.cos(this.bikeState.rotY) * 0.68;
        this.worldSystems.parcelMesh.position.set(backX, this.bikeState.y + 0.96, backZ);
        this.worldSystems.parcelMesh.rotation.set(0, this.bikeState.rotY, 0);
      } else if (this.inCar) {
        this.worldSystems.parcelMesh.position.set(this.playerState.x, this.playerState.y + 1.55, this.playerState.z);
        this.worldSystems.parcelMesh.rotation.set(0, this.playerState.rotY, 0);
      } else {
        const fx = this.playerState.x + Math.sin(this.playerState.rotY) * 0.42;
        const fz = this.playerState.z + Math.cos(this.playerState.rotY) * 0.42;
        this.worldSystems.parcelMesh.position.set(fx, this.playerState.y + 1.15, fz);
        this.worldSystems.parcelMesh.rotation.set(0, this.playerState.rotY, 0);
      }
    }

    if (this.playerState.onBike) {
      if (this.mountAnimTimer > 0 && this.mountAnimKind === 'mount') {
        const p = Math.max(0, Math.min(1, 1 - this.mountAnimTimer / GameEngine.MOUNT_ANIM_DURATION));
        const sideProgress = THREE.MathUtils.clamp((p - 0.24) / 0.62, 0, 1);
        const sideEase = sideProgress * sideProgress * (3 - 2 * sideProgress);
        // Keep the pelvis at ground level while the leg clears the saddle; lower the
        // root only as the procedural pose bends into the actual seated ride height.
        const seatProgress = THREE.MathUtils.clamp((p - 0.48) / 0.46, 0, 1);
        const seatEase = seatProgress * seatProgress * (3 - 2 * seatProgress);
        const seatLocalY = this.bikeRig.riderSeatAnchor.position.y || 0.78;
        this.playerRig.root.position.set(
          THREE.MathUtils.lerp(this.mountSideSign * 0.72, 0, sideEase),
          THREE.MathUtils.lerp(-seatLocalY, 0, seatEase) + Math.sin(seatEase * Math.PI) * 0.045,
          THREE.MathUtils.lerp(-0.06, 0, sideEase)
        );
        this.playerRig.root.rotation.set(0, 0, 0);
        // Only engage arm-to-grip IK once rider is mostly settled onto the saddle
        if (p >= 0.80 && (this.cameraMode !== 'first' || this.previewActive)) {
          this.bikeRig.root.updateMatrixWorld(true);
          this.bikeRig.leftGripAnchor.getWorldPosition(_gripWorldL);
          this.bikeRig.rightGripAnchor.getWorldPosition(_gripWorldR);
          _gripAxisL.set(1, 0, 0).transformDirection(this.bikeRig.leftGripAnchor.matrixWorld);
          _gripAxisR.set(1, 0, 0).transformDirection(this.bikeRig.rightGripAnchor.matrixWorld);
          this.playerRig.aimArmsToGrips(_gripWorldL, _gripWorldR, _gripAxisL, _gripAxisR);
        }
      } else {
        this.playerRig.root.position.x = THREE.MathUtils.damp(this.playerRig.root.position.x, 0, 22, dt);
        this.playerRig.root.position.y = THREE.MathUtils.damp(this.playerRig.root.position.y, 0, 22, dt);
        this.playerRig.root.position.z = THREE.MathUtils.damp(this.playerRig.root.position.z, 0, 22, dt);
        this.playerRig.root.rotation.z = THREE.MathUtils.damp(this.playerRig.root.rotation.z, 0, 22, dt);
        if (this.cameraMode !== 'first' || this.previewActive) {
          this.bikeRig.root.updateMatrixWorld(true);
          this.bikeRig.leftGripAnchor.getWorldPosition(_gripWorldL);
          this.bikeRig.rightGripAnchor.getWorldPosition(_gripWorldR);
          _gripAxisL.set(1, 0, 0).transformDirection(this.bikeRig.leftGripAnchor.matrixWorld);
          _gripAxisR.set(1, 0, 0).transformDirection(this.bikeRig.rightGripAnchor.matrixWorld);
          this.playerRig.aimArmsToGrips(_gripWorldL, _gripWorldR, _gripAxisL, _gripAxisR);
        }
      }
    } else if (this.mountAnimTimer > 0 && this.mountAnimKind === 'dismount') {
      const raw = Math.max(0, Math.min(1, 1 - this.mountAnimTimer / GameEngine.MOUNT_ANIM_DURATION));
      // Move sideways as the leg clears the saddle, but lower the root only while
      // the hips rise into the standing pose. One shared curve made the rider sink early.
      const sideProgress = THREE.MathUtils.clamp((raw - 0.14) / 0.60, 0, 1);
      const sideEase = sideProgress * sideProgress * (3 - 2 * sideProgress);
      const standProgress = THREE.MathUtils.clamp((raw - 0.42) / 0.42, 0, 1);
      const standEase = standProgress * standProgress * (3 - 2 * standProgress);
      this.playerRig.root.position.set(
        THREE.MathUtils.lerp(this.dismountStartX, this.playerState.x, sideEase),
        THREE.MathUtils.lerp(this.dismountStartY, this.playerState.y, standEase) + Math.sin(standEase * Math.PI) * 0.035,
        THREE.MathUtils.lerp(this.dismountStartZ, this.playerState.z, sideEase)
      );
      this.playerRig.root.rotation.set(0, this.playerState.rotY, 0);
    } else {
      const followRate = this.mountBlendTimer > 0 ? 20 : 60;
      this.playerRig.root.position.x = THREE.MathUtils.damp(this.playerRig.root.position.x, this.playerState.x, followRate, dt);
      this.playerRig.root.position.y = THREE.MathUtils.damp(this.playerRig.root.position.y, this.playerState.y, followRate, dt);
      this.playerRig.root.position.z = THREE.MathUtils.damp(this.playerRig.root.position.z, this.playerState.z, followRate, dt);
      this.playerRig.root.rotation.y = this.playerState.rotY;
      this.playerRig.root.rotation.z = THREE.MathUtils.damp(this.playerRig.root.rotation.z, 0, 20, dt);
    }

    // Pulse visible world hotspot markers subtly
    const pulse = 1 + Math.sin(performance.now() * 0.004) * 0.05;
    for (const hs of this.world.hotspots) {
      if (hs.markerMesh.visible) {
        hs.markerMesh.scale.set(pulse, pulse, 1);
      }
    }
  }

  private snapCameraImmediate(): void {
    if (!Number.isFinite(this.cameraPitch)) this.cameraPitch = this.cameraMode === 'first' ? 0.02 : 0.32;
    if (!Number.isFinite(this.cameraYaw)) this.cameraYaw = this.playerState.onBike ? this.bikeState.rotY : this.playerState.rotY;
    if (!Number.isFinite(this.cameraManualOffset)) this.cameraManualOffset = 0;
    if (!Number.isFinite(this.freeCamYaw)) this.freeCamYaw = this.playerState.rotY;
    if (this.camera.view?.enabled) {
      this.camera.clearViewOffset();
    }
    const targetYaw = this.playerState.onBike ? this.bikeState.rotY + this.cameraManualOffset : this.freeCamYaw;
    this.cameraYaw = targetYaw;
    const focusX = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
    const focusY = this.playerState.onBike
      ? this.bikeState.y + (this.inTaxi ? 1.55 : 1.15)
      : this.isSitting
      ? this.playerState.y + 0.82
      : this.playerState.y + 1.35;
    const focusZ = this.playerState.onBike ? this.bikeState.z : this.playerState.z;
    const baseDist = this.inTaxi ? 6.9 : this.playerState.onBike ? 5.1 : 4.0;
    const camHorizDist = Math.max(2.4, Math.cos(Math.max(0, this.cameraPitch) * 0.6) * baseDist);
    const camHeight =
      Math.sin(this.cameraPitch) * baseDist * 1.15 +
      (this.inTaxi ? 1.05 : this.playerState.onBike ? 0.65 : 0.75);
    const finalX = focusX - Math.sin(this.cameraYaw) * camHorizDist;
    const finalZ = focusZ - Math.cos(this.cameraYaw) * camHorizDist;
    const idealY = Math.max(groundHeightAt(finalX, finalZ) + 0.52, focusY + camHeight);
    this.camera.position.set(finalX, idealY, finalZ);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(focusX, focusY, focusZ);
    this.camera.fov = this.playerState.onBike ? 60 : 58;
    this.camera.near = 0.35;
    this.camera.updateProjectionMatrix();
  }

  private updateCamera(dt: number): void {
    // Hard safeguard: never allow a leaked preview viewOffset or NaN camera state during gameplay
    if (!this.clothingPreviewActive && !this.barberPreviewActive && this.camera.view?.enabled) {
      this.camera.clearViewOffset();
      this.camera.updateProjectionMatrix();
    }
    if (!Number.isFinite(this.cameraPitch)) this.cameraPitch = this.cameraMode === 'first' ? 0.02 : 0.32;
    if (!Number.isFinite(this.cameraManualOffset)) this.cameraManualOffset = 0;
    if (!Number.isFinite(this.freeCamYaw)) this.freeCamYaw = this.playerState.rotY;
    if (!Number.isFinite(this.cameraYaw)) this.cameraYaw = this.playerState.onBike ? this.bikeState.rotY : this.freeCamYaw;
    if (
      !Number.isFinite(this.camera.position.x) ||
      !Number.isFinite(this.camera.position.y) ||
      !Number.isFinite(this.camera.position.z) ||
      !Number.isFinite(this.camera.fov) ||
      !Number.isFinite(this.camera.near)
    ) {
      this.snapCameraImmediate();
    }
    if (this.inCar) {
      const car = this.worldSystems.getActiveCar();
      if (car) {
        if (this.camDragPointerId === null) {
          this.camIdleTimer += dt;
          if (Math.abs(car.speed) > 2.5 && this.camIdleTimer > 1.2 && Math.abs(this.cameraManualOffset) > 0.001) {
            this.cameraManualOffset = THREE.MathUtils.damp(this.cameraManualOffset, 0, 1.8, dt);
          }
        }
        const targetYaw = car.rotY + this.cameraManualOffset;
        let yawDiff = targetYaw - this.cameraYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        this.cameraYaw += yawDiff * (1 - Math.exp(-(this.camDragPointerId !== null ? 24 : 7.5) * dt));
      }
    } else if (this.playerState.onBike) {
      if (this.camDragPointerId === null) {
        this.camIdleTimer += dt;
        while (this.cameraManualOffset > Math.PI) this.cameraManualOffset -= Math.PI * 2;
        while (this.cameraManualOffset < -Math.PI) this.cameraManualOffset += Math.PI * 2;
        // Gently spring manual orbit back behind the bike only after riding at speed
        if (
          Math.abs(this.bikeState.speed) > 5.5 &&
          this.camIdleTimer > 1.35 &&
          Math.abs(this.cameraManualOffset) > 0.001
        ) {
          this.cameraManualOffset = THREE.MathUtils.damp(this.cameraManualOffset, 0, 1.5, dt);
        }
      }
      const targetYaw = this.bikeState.rotY + this.cameraManualOffset;
      let yawDiff = targetYaw - this.cameraYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const yawFollow = this.camDragPointerId !== null ? 24 : 7.5;
      this.cameraYaw += yawDiff * (1 - Math.exp(-yawFollow * dt));
    } else {
      // On foot: completely decoupled free-look camera (zero feedback-loop spinning)
      let yawDiff = this.freeCamYaw - this.cameraYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const yawFollow = this.camDragPointerId !== null ? 28 : 16;
      this.cameraYaw += yawDiff * (1 - Math.exp(-yawFollow * dt));
    }

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    }

    if (this.camTransitionTimer > 0) {
      this.camTransitionTimer = Math.max(0, this.camTransitionTimer - dt);
    }

    if (this.cameraMode === 'first' && this.playerState.onBike && !this.inTaxi) {
      this.bikeRig.root.updateMatrixWorld(true);

      const tuckDrop = this.aeroTuckToggled ? 0.14 : 0;
      const eyeY = this.bikeRig.forkGroup.position.y + 0.42 - tuckDrop;
      const eyeZ =
        Math.min(
          this.bikeRig.riderSeatAnchor.position.z + 0.08,
          this.bikeRig.forkGroup.position.z - 0.56
        ) + (this.aeroTuckToggled ? 0.16 : 0);
      _camDesiredPos.set(0, eyeY, eyeZ);
      this.bikeRig.chassisGroup.localToWorld(_camDesiredPos);
      if (this.camTransitionTimer > 0) {
        this.camera.position.lerp(_camDesiredPos, 1 - Math.exp(-16 * dt));
      } else {
        this.camera.position.copy(_camDesiredPos);
      }

      const lookYaw = this.cameraManualOffset * 0.85;
      const pitchLookOffset = (0.32 - this.cameraPitch) * 9;
      _camTarget.set(
        Math.sin(lookYaw) * 14,
        eyeY - 2.35 + pitchLookOffset,
        eyeZ + Math.cos(lookYaw) * 14
      );
      this.bikeRig.chassisGroup.localToWorld(_camTarget);

      const bank = this.bikeState.tippedOver ? 0 : this.bikeState.leanAngle * 0.25;
      this.camera.up.set(
        Math.cos(this.bikeState.rotY) * Math.sin(-bank),
        Math.cos(bank),
        -Math.sin(this.bikeState.rotY) * Math.sin(-bank)
      );
      this.camera.lookAt(_camTarget);
      const speedFovBoost = this.aeroTuckToggled ? 5 : 0;
      const targetFov =
        (this.camera.aspect < 1
          ? THREE.MathUtils.clamp(82 + (1 - this.camera.aspect) * 14, 78, 92)
          : 78) + speedFovBoost;
      let projDirty = false;
      if (Math.abs(this.camera.near - 0.12) > 0.005) {
        this.camera.near = 0.12;
        projDirty = true;
      }
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        projDirty = true;
      }
      if (projDirty) {
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.cameraMode === 'first' && !this.playerState.onBike && !this.inTaxi) {
      this.camera.up.set(0, 1, 0);

      // Lock body yaw to camera direction when standing/moving so strafing/backpedaling never twists arms behind camera
      if (!this.isSitting && !this.isSleeping && this.playerStaggerTimer <= 0 && !this.attackKind) {
        this.playerState.rotY = this.cameraYaw;
      }

      const horizSpeed = Math.hypot(this.playerState.vx, this.playerState.vz);
      const isMoving = !this.isSitting && !this.isSleeping && this.playerState.grounded && horizSpeed > 0.35;
      const isSprinting = isMoving && horizSpeed > 5.2;
      const targetBobAmp = isSprinting ? 0.036 : isMoving ? 0.02 : this.isSleeping ? 0.0 : 0.006;
      this.fpBobAmp = THREE.MathUtils.damp(this.fpBobAmp, targetBobAmp, 8, dt);
      const bobRate = isSprinting ? 13.5 : isMoving ? 8.8 : 1.75;
      this.fpBobPhase += dt * bobRate;
      const bobY = Math.sin(this.fpBobPhase) * this.fpBobAmp;

      const fwdX = Math.sin(this.cameraYaw);
      const fwdZ = Math.cos(this.cameraYaw);
      const eyeFwdOffset = this.isSitting ? 0.04 : this.isSleeping ? 0.06 : 0.09;
      let eyeY =
        this.playerState.y +
        (this.isSleeping ? 0.92 : this.isSitting ? 1.12 : 1.56) +
        bobY;

      for (let i = 0; i < this.world.houseZones.length; i++) {
        const hz = this.world.houseZones[i];
        if (
          this.playerState.x >= hz.minX &&
          this.playerState.x <= hz.maxX &&
          this.playerState.z >= hz.minZ &&
          this.playerState.z <= hz.maxZ &&
          this.playerState.y < hz.ceilingY - 0.5
        ) {
          eyeY = Math.min(hz.ceilingY - 0.16, eyeY);
          break;
        }
      }

      const shakeAmt = this.saveData.settings.cameraShake ? this.cameraShake : 0;
      _camDesiredPos.set(
        this.playerState.x + fwdX * eyeFwdOffset + (Math.random() - 0.5) * shakeAmt,
        eyeY + (Math.random() - 0.5) * shakeAmt,
        this.playerState.z + fwdZ * eyeFwdOffset + (Math.random() - 0.5) * shakeAmt
      );

      if (this.camTransitionTimer > 0) {
        this.camera.position.lerp(_camDesiredPos, 1 - Math.exp(-16 * dt));
      } else {
        this.camera.position.copy(_camDesiredPos);
      }

      const lookPitch = THREE.MathUtils.clamp(-this.cameraPitch, -0.78, 0.78);
      const cosP = Math.cos(lookPitch);
      _camTarget.set(
        _camDesiredPos.x + fwdX * cosP * 14,
        _camDesiredPos.y + Math.sin(lookPitch) * 14,
        _camDesiredPos.z + fwdZ * cosP * 14
      );
      this.camera.lookAt(_camTarget);

      const baseFov =
        this.camera.aspect < 1
          ? THREE.MathUtils.clamp(78 + (1 - this.camera.aspect) * 12, 74, 86)
          : 72;
      const targetFov = baseFov + (isSprinting ? 4 : 0);
      let fpProjDirty = false;
      if (Math.abs(this.camera.near - 0.06) > 0.004) {
        this.camera.near = 0.06;
        fpProjDirty = true;
      }
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
        fpProjDirty = true;
      }
      if (fpProjDirty) {
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    this.camera.up.set(0, 1, 0);

    // Third-person chase cam with indoor house awareness + multi-step wall/line-of-sight probe
    const focusX = this.playerState.onBike ? this.bikeState.x : this.playerState.x;
    const focusY = this.playerState.onBike
      ? this.bikeState.y + (this.inTaxi ? 1.55 : 1.15)
      : this.isSitting
      ? this.playerState.y + 0.82
      : this.playerState.y + 1.35;
    const focusZ = this.playerState.onBike ? this.bikeState.z : this.playerState.z;

    let insideHouse: (typeof this.world.houseZones)[number] | null = null;
    if (!this.playerState.onBike) {
      for (let i = 0; i < this.world.houseZones.length; i++) {
        const hz = this.world.houseZones[i];
        if (
          focusX >= hz.minX &&
          focusX <= hz.maxX &&
          focusZ >= hz.minZ &&
          focusZ <= hz.maxZ &&
          this.playerState.y < hz.ceilingY - 0.5
        ) {
          insideHouse = hz;
          break;
        }
      }
    }

    const speedAbs = Math.abs(this.bikeState.speed);
    const baseDist = insideHouse
      ? this.isSitting
        ? 2.15
        : 3.45
      : this.inTaxi || this.inCar
      ? 6.9 + Math.min(1.8, speedAbs * 0.04)
      : this.playerState.onBike
      ? 5.1 + Math.min(1.7, speedAbs * 0.04)
      : 4.0;
    const camHorizDist = insideHouse
      ? Math.max(1.5, Math.cos(Math.max(0, this.cameraPitch) * 0.5) * baseDist)
      : Math.max(2.4, Math.cos(Math.max(0, this.cameraPitch) * 0.6) * baseDist);
    const camHeight = insideHouse
      ? Math.sin(Math.max(-0.08, Math.min(0.45, this.cameraPitch))) * baseDist + 0.42
      : Math.sin(this.cameraPitch) * baseDist * 1.15 +
        (this.inTaxi || this.inCar ? 1.15 : this.playerState.onBike ? 0.65 : 0.75);

    const dirX = -Math.sin(this.cameraYaw);
    const dirZ = -Math.cos(this.cameraYaw);
    let safeFrac = 1.0;

    // Sample points along ray from player focus to ideal cam so walls/furniture never obstruct view
    const raySamples = insideHouse ? 10 : 6;
    const minRayFrac = insideHouse ? 0.2 : 0.28;
    const padMargin = insideHouse ? 0.28 : 0.45;
    for (let s = 1; s <= raySamples; s++) {
      const t = s / raySamples;
      const sx = focusX + dirX * camHorizDist * t;
      const sz = focusZ + dirZ * camHorizDist * t;
      const sy = focusY + camHeight * t;
      for (const box of this.world.colliders) {
        if (insideHouse && box.bikeOnly) continue;
        if (focusY - 1.2 >= box.maxY) continue;
        if (
          sx > box.minX - padMargin &&
          sx < box.maxX + padMargin &&
          sz > box.minZ - padMargin &&
          sz < box.maxZ + padMargin &&
          sy < box.maxY + 0.45
        ) {
          safeFrac = Math.min(safeFrac, Math.max(minRayFrac, (s - 1) / raySamples));
          break;
        }
      }
    }

    const finalX = focusX + dirX * camHorizDist * safeFrac;
    const finalZ = focusZ + dirZ * camHorizDist * safeFrac;
    const groundUnderCam = groundHeightAt(finalX, finalZ);
    let idealY = Math.max(groundUnderCam + 0.52, focusY + camHeight * Math.max(insideHouse ? 0.35 : 0.5, safeFrac));
    if (insideHouse) {
      idealY = Math.min(insideHouse.ceilingY - 0.32, idealY);
    }

    const shakeAmt = this.saveData.settings.cameraShake ? this.cameraShake : 0;
    _camDesiredPos.set(
      finalX + (Math.random() - 0.5) * shakeAmt,
      idealY + (Math.random() - 0.5) * shakeAmt,
      finalZ + (Math.random() - 0.5) * shakeAmt
    );

    const posFollow = this.camDragPointerId !== null ? 22 : insideHouse ? 16 : 12;
    const smooth = 1 - Math.exp(-posFollow * dt);
    this.camera.position.lerp(_camDesiredPos, smooth);
    _camTarget.set(focusX, focusY, focusZ);
    this.camera.lookAt(_camTarget);

    const targetFov = insideHouse ? 68 : this.playerState.onBike ? 60 + Math.min(14, speedAbs * 0.35) : 58;
    const targetNear = insideHouse ? 0.16 : 0.35;
    let thirdProjDirty = false;
    if (Math.abs(this.camera.near - targetNear) > 0.005) {
      this.camera.near = targetNear;
      thirdProjDirty = true;
    }
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      thirdProjDirty = true;
    }
    if (thirdProjDirty) {
      this.camera.updateProjectionMatrix();
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    this.frameId = window.setTimeout(cb, this.contextLost ? 140 : 80);
  }

  public dispose(): void {
    this.flushSaveState(false);
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    for (const id of this.resizeTimers) {
      window.clearTimeout(id);
    }
    this.resizeTimers = [];
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('pagehide', this.handlePageHide);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    this.ai.dispose();
    this.missions.dispose();
    this.worldSystems.dispose();
    this.openWorld.dispose();
    this.garageShowroom?.dispose();
    this.garageShowroom = null;
    if (typeof this.playerRig.root.userData.disposeExtra === 'function') {
      this.playerRig.root.userData.disposeExtra();
    }
    this.playerRig.dispose();
    this.pillionTaxiRig.dispose();
    this.pillionDefneRig.dispose();
    this.bikeRig.dispose();
    if (this.smokePool.length > 0) {
      this.smokePool[0].mesh.geometry.dispose();
      for (const p of this.smokePool) {
        (p.mesh.material as THREE.Material).dispose();
      }
    }
    if (this.cigSmokePool.length > 0) {
      this.cigSmokePool[0].mesh.geometry.dispose();
      for (const cp of this.cigSmokePool) {
        (cp.mesh.material as THREE.Material).dispose();
      }
    }
    if (this.cigAshPool.length > 0) {
      this.cigAshPool[0].mesh.geometry.dispose();
      for (const ca of this.cigAshPool) {
        (ca.mesh.material as THREE.Material).dispose();
      }
    }
    if (this.smokeRingPool.length > 0) {
      this.smokeRingPool[0].mesh.geometry.dispose();
      for (const sr of this.smokeRingPool) {
        (sr.mesh.material as THREE.Material).dispose();
      }
    }
    if (this.impactRingPool.length > 0) {
      this.impactRingPool[0].mesh.geometry.dispose();
      for (const r of this.impactRingPool) {
        (r.mesh.material as THREE.Material).dispose();
      }
    }
    if (this.skidPool.length > 0) {
      this.skidPool[0].mesh.geometry.dispose();
      for (const s of this.skidPool) {
        (s.mesh.material as THREE.Material).dispose();
      }
    }
    this.world.dispose();
    this.rainPoints.geometry.dispose();
    (this.rainPoints.material as THREE.Material).dispose();
    this.snowPoints.geometry.dispose();
    (this.snowPoints.material as THREE.Material).dispose();
    this.sunDisc.geometry.dispose();
    this.sunDiscMat.dispose();
    this.headlightBeamMesh.geometry.dispose();
    this.headlightBeamMat.dispose();
    this.headlightPoolMesh.geometry.dispose();
    this.headlightPoolMat.dispose();
    this.headlightPoolTex.dispose();
    this.contactTex.dispose();
    this.envTex?.dispose();
    this.envTex = null;
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
