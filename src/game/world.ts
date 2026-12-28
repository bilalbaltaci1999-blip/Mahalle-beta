import { batchStaticMeshes } from './staticBatch';
import {
  collectPoints,
  planStreetShops,
  ShopKind,
  STREET_KEEP_CLEAR,
  STREET_PATROL_LOOPS,
} from './streetShops';
import * as GAME_CONFIG from './config';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  DEFAULT_BIKE_MODS,
  DEFNE_PROFILE,
  DISCOVERY_ZONES,
  HOUSES,
  INTERACTIVE_NPCS,
  MAX_BIRDS_PER_COOP,
  MOTORCYCLES,
  PET_BIRDS,
  ROAD_WIDTH,
  SPEED_TRAPS,
} from './config';
import { buildCharacterModel, buildLoftedBody, buildMotorcycleModel, buildTurkishTaxiModel, CharacterRig } from './models';
import { WalkableRoofZone } from './physics';
import {
  createAsphaltBumpTexture,
  createAsphaltTexture,
  createAwningStripeTexture,
  createBarberPoleTexture,
  createDirtRoadTexture,
  createFacadeBumpTexture,
  createFacadeEmissiveTexture,
  createFacadeTexture,
  createGrassTexture,
  createRoofTileTexture,
  createShopSignTexture,
  createShutterTexture,
  createSidewalkBumpTexture,
  createSidewalkTexture,
  createSkyGradientTexture,
  createStoreInteriorTexture,
  createTerraceTileTexture,
  createTurkishCurbTexture,
  createWoodPlankTexture,
} from './textures';
import { AABB, HouseCoopState, HouseDecor, InteractionPrompt } from './types';

const _whiteTint = new THREE.Color(0xffffff);

export interface WorldHotspot {
  id: string;
  x: number;
  z: number;
  y?: number;
  radius: number;
  prompt: InteractionPrompt;
  markerMesh: THREE.Mesh;
  enabled: boolean;
}

export interface WalkableHouseZone {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ceilingY: number;
  lightY: number;
  centerX: number;
  centerZ: number;
}

export interface InteractiveDoor {
  id: string;
  label: string;
  pivotL: THREE.Group;
  pivotR?: THREE.Group;
  openRotL: number;
  openRotR?: number;
  isOpen: boolean;
  progress: number; // 0 = closed, 1 = open
  collider: AABB;
  x: number;
  z: number;
  autoSwing?: boolean;
}

export interface InteractiveDoorbell {
  id: string;
  ledMat: THREE.MeshStandardMaterial;
  pulseTimer: number;
  ownerLabel: string;
}

export interface InteractiveBench {
  id: string;
  name: string;
  seatX: number;
  seatY: number;
  seatZ: number;
  seatRotY: number;
  standX: number;
  standZ: number;
}

export interface EnterableApartment {
  id: string;
  name: string;
  enterX: number;
  enterY: number;
  enterZ: number;
  enterRotY: number;
  exitX: number;
  exitY: number;
  exitZ: number;
  exitRotY: number;
}

export interface InteractiveNpcInstance {
  id: string;
  name: string;
  x: number;
  z: number;
  baseRotY: number;
  rig: CharacterRig;
}

export interface NeighborhoodWorld {
  group: THREE.Group;
  colliders: AABB[];
  roofZones: WalkableRoofZone[];
  houseZones: WalkableHouseZone[];
  hotspots: WorldHotspot[];
  lampLights: THREE.PointLight[];
  lampEmissives: THREE.MeshStandardMaterial[];
  doors: InteractiveDoor[];
  doorbells: InteractiveDoorbell[];
  benches: InteractiveBench[];
  apartments: EnterableApartment[];
  interactiveNpcs: InteractiveNpcInstance[];
  roadMaterial: THREE.MeshStandardMaterial;
  roadMaterialNS: THREE.MeshStandardMaterial;
  trafficLoops: Array<Array<{ x: number; z: number }>>;
  pedestrianLoops: Array<Array<{ x: number; z: number }>>;
  updateTrafficLights: (nsGreen: boolean, yellow: boolean) => void;
  updateAtmosphereVisuals: (
    playerX: number,
    playerZ: number,
    skyColor: THREE.Color,
    nightFactor: number,
    dt: number,
    playerY?: number
  ) => void;
  updateInteractiveWorld: (dt: number, playerX: number, playerZ: number) => void;
  toggleDoor: (doorId: string) => InteractiveDoor | null;
  pulseDoorbell: (bellId: string) => InteractiveDoorbell | null;
  syncDiscoveries: (discoveredIds: string[]) => void;
  applyHouseDecor: (houseId: string, decor: HouseDecor) => void;
  setHouseCoopVisuals: (houseId: string, coop: HouseCoopState | undefined, owned: boolean) => void;
  updateRooftopBirds: (dt: number, playerX?: number, playerZ?: number) => void;
  pulseFeedFlock: (houseId: string) => void;
  whistleBirds: (playerX: number, playerZ: number) => number;
  setParkedTaxiVisible: (visible: boolean) => void;
  setDefneVisible: (visible: boolean) => void;
  setDefnePosition: (x: number, z: number, rotY?: number) => void;
  setTaxiCustomerVisible: (visible: boolean) => void;
  setTaxiCustomerPos: (x: number, z: number, rotY?: number) => void;
  setTaxiDynamicHotspot: (
    mode: 'hidden' | 'pickup' | 'dropoff',
    x?: number,
    z?: number,
    customerName?: string,
    destLabel?: string,
    fare?: number
  ) => void;
  dispose: () => void;
}

// All road humps and stray street obstacles removed for smooth free riding across the neighborhood
const BUMPS: Array<{ x: number; z: number; axis: 'x' | 'z' }> = [];

export function groundHeightAt(x: number, z: number): number {
  // Two physical driveable stunt ramps in Batı Motor Test Pisti (x: -316..-332)
  if (x >= -319.2 && x <= -312.8 && z >= -36 && z <= -22) {
    const t = Math.max(0, Math.min(1, (-22 - z) / 14));
    return t * 2.4;
  }
  if (x >= -335.2 && x <= -328.8 && z >= 10 && z <= 24) {
    const t = Math.max(0, Math.min(1, (z - 10) / 14));
    return t * 2.2;
  }
  // Keep entire playable neighborhood & outer districts completely flat so bikes never hit invisible bumps
  if (z < 146) {
    const edgeDist = Math.max(Math.abs(x), Math.max(0, -z)) - 386;
    if (edgeDist > 0) {
      return Math.min(20, Math.pow(edgeDist * 0.055, 1.35) * 1.6);
    }
  }
  return 0;
}

export function getSurfaceType(x: number, z: number): 'asphalt' | 'dirt' | 'offroad' {
  // Central main avenues
  const onMainX = Math.abs(x) < ROAD_WIDTH * 0.52 && z >= -396 && z <= 140;
  const onMainZ = Math.abs(z) < ROAD_WIDTH * 0.52 && x >= -396 && x <= 396;
  // Inner ring
  const onInnerRingX = Math.abs(Math.abs(x) - 48) < 5.2 && Math.abs(z) <= 53;
  const onInnerRingZ = Math.abs(Math.abs(z) - 48) < 5.2 && Math.abs(x) <= 53;
  // Outer boulevard ring
  const onNorthBlvd = Math.abs(z + 112) < 6.2 && Math.abs(x) <= 255;
  const onSouthCoast = Math.abs(z - 126) < 7.2 && Math.abs(x) <= 396;
  const onWestIndAve = Math.abs(x + 112) < 6.2 && z >= -255 && z <= 133;
  const onEastRingAve = Math.abs(x - 112) < 6.2 && z >= -255 && z <= 133;
  // Expanded outer ring boulevards (±248, ±390)
  const onMidRingX = Math.abs(Math.abs(x) - 248) < 7.5 && z >= -255 && z <= 133;
  const onMidRingZ = Math.abs(z + 248) < 7.5 && Math.abs(x) <= 255;
  const onOuterRingX = Math.abs(Math.abs(x) - 390) < 7.5 && z >= -396 && z <= 133;
  const onOuterRingZ = Math.abs(z + 390) < 7.5 && Math.abs(x) <= 396;
  // New district asphalt connectors & yards
  const onLogisticsYard = x >= -120 && x <= 120 && z >= -342 && z <= -292;
  const onVillaBlvd = Math.abs(z + 312) < 6.2 && x >= 244 && x <= 394;
  const onWestTestYard = x >= -356 && x <= -274 && z >= -116 && z <= 56;
  const onWestConnector = Math.abs(z + 24) < 6.2 && x >= -394 && x <= -244;
  // Expanded Turkish neighborhood side avenues (ara mahalleler / sokaklar)
  const onFarNorthBlvd = Math.abs(z + 168) < 5.5 && Math.abs(x) <= 255;
  const onFarNorth2 = Math.abs(z + 224) < 5.5 && Math.abs(x) <= 255;
  const onSouthStreet = Math.abs(z - 84) < 5.5 && Math.abs(x) <= 245;
  const onEastSideAve = Math.abs(x - 178) < 5.5 && z >= -235 && z <= 133;
  const onEastFarAve = Math.abs(x - 236) < 5.5 && z >= -235 && z <= 133;
  const onWestSideAve = Math.abs(x + 178) < 5.5 && z >= -235 && z <= 133;
  const onWestFarAve = Math.abs(x + 236) < 5.5 && z >= -235 && z <= 133;
  // Western Training Pad & Industrial Yard connectors
  const onTrainingPad = x >= -172 && x <= -118 && z >= -96 && z <= -48;
  const onIndustrialSpur = Math.abs(z - 22) < 6 && x >= -155 && x <= -112;

  if (
    onMainX ||
    onMainZ ||
    onInnerRingX ||
    onInnerRingZ ||
    onNorthBlvd ||
    onSouthCoast ||
    onWestIndAve ||
    onEastRingAve ||
    onMidRingX ||
    onMidRingZ ||
    onOuterRingX ||
    onOuterRingZ ||
    onLogisticsYard ||
    onVillaBlvd ||
    onWestTestYard ||
    onWestConnector ||
    onFarNorthBlvd ||
    onFarNorth2 ||
    onSouthStreet ||
    onEastSideAve ||
    onEastFarAve ||
    onWestSideAve ||
    onWestFarAve ||
    onTrainingPad ||
    onIndustrialSpur
  ) {
    return 'asphalt';
  }

  // Eastern countryside dirt road loop + Anadolu Köyü dirt spurs + NW Peak trail
  const onEastDirtSpur = Math.abs(z) < 4.8 && x >= 118 && x <= 172;
  const onEastDirtNS = Math.abs(x - 166) < 4.8 && z >= -72 && z <= 48;
  const onEastDirtNorth = Math.abs(z + 68) < 4.8 && x >= 118 && x <= 172;
  const onEastDirtSouth = Math.abs(z - 44) < 4.8 && x >= 118 && x <= 172;
  const onVillageEW = Math.abs(z + 62) < 5.2 && x >= 244 && x <= 394;
  const onVillageNS = Math.abs(x - 318) < 5.2 && z >= -150 && z <= 36;
  const onPeakTrail = Math.abs(z + 316) < 5.5 && x >= -394 && x <= -244;
  if (
    onEastDirtSpur ||
    onEastDirtNS ||
    onEastDirtNorth ||
    onEastDirtSouth ||
    onVillageEW ||
    onVillageNS ||
    onPeakTrail
  ) {
    return 'dirt';
  }

  return 'offroad';
}

export function isOnRoad(x: number, z: number): boolean {
  return getSurfaceType(x, z) === 'asphalt';
}

function scalePlaneUVs(geo: THREE.PlaneGeometry, w: number, d: number, tileMeters: number): THREE.PlaneGeometry {
  const uv = geo.attributes.uv;
  const uRep = Math.max(0.25, w / tileMeters);
  const vRep = Math.max(0.25, d / tileMeters);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uRep, uv.getY(i) * vRep);
  }
  uv.needsUpdate = true;
  return geo;
}

function scaleBoxUVsWorld(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  tileMeters: number
): THREE.BoxGeometry {
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const u = uv.getX(i);
    const v = uv.getY(i);
    if (ny > 0.5) {
      uv.setXY(i, (u * w) / tileMeters, (v * d) / tileMeters);
    } else if (nx > 0.5) {
      uv.setXY(i, (u * d) / tileMeters, (v * h) / tileMeters);
    } else {
      uv.setXY(i, (u * w) / tileMeters, (v * h) / tileMeters);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Generates an accurate rectangular hipped roof ("kırma çatı") matching arbitrary w x d footprints
 * with proper eaves overhang and world-meter tile UVs (replaces distorted square ConeGeometry).
 */
function createHippedRoofGeometry(
  w: number,
  d: number,
  overhang: number,
  height: number
): THREE.BufferGeometry {
  const hw = w * 0.5 + overhang;
  const hd = d * 0.5 + overhang;
  const ridgeHalf = Math.max(0.25, Math.abs(hw - hd));
  const alongX = hw >= hd;

  const r1: [number, number, number] = alongX ? [-ridgeHalf, height, 0] : [0, height, -ridgeHalf];
  const r2: [number, number, number] = alongX ? [ridgeHalf, height, 0] : [0, height, ridgeHalf];

  const cFL: [number, number, number] = [-hw, 0, hd];
  const cFR: [number, number, number] = [hw, 0, hd];
  const cBR: [number, number, number] = [hw, 0, -hd];
  const cBL: [number, number, number] = [-hw, 0, -hd];

  const positions: number[] = [];
  const uvs: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number]
  ) => {
    positions.push(...a, ...b, ...c);
    uvs.push(a[0] * 0.35 + a[2] * 0.15, a[1] * 0.45 + a[2] * 0.35);
    uvs.push(b[0] * 0.35 + b[2] * 0.15, b[1] * 0.45 + b[2] * 0.35);
    uvs.push(c[0] * 0.35 + c[2] * 0.15, c[1] * 0.45 + c[2] * 0.35);
  };

  if (alongX) {
    // Front slope (+Z), Back slope (-Z), Left hip (-X), Right hip (+X)
    pushTri(cFL, cFR, r2);
    pushTri(cFL, r2, r1);
    pushTri(cBR, cBL, r1);
    pushTri(cBR, r1, r2);
    pushTri(cBL, cFL, r1);
    pushTri(cFR, cBR, r2);
  } else {
    // Left slope (-X), Right slope (+X), Front hip (+Z), Back hip (-Z)
    pushTri(cBL, cFL, r2);
    pushTri(cBL, r2, r1);
    pushTri(cFR, cBR, r1);
    pushTri(cFR, r1, r2);
    pushTri(cFL, cFR, r2);
    pushTri(cBR, cBL, r1);
  }

  // Soffit underside cap so upward camera angles never see hollow roof
  pushTri(cFL, cBR, cFR);
  pushTri(cFL, cBL, cBR);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

export function buildNeighborhoodWorld(
  maxAnisotropy: number,
  graphicsQuality: 'low' | 'medium' | 'high' | 'ultra',
  contactTex: THREE.Texture
): NeighborhoodWorld {
  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const roofZones: WalkableRoofZone[] = [];
  const houseZones: WalkableHouseZone[] = [];
  const hotspots: WorldHotspot[] = [];
  const lampLights: THREE.PointLight[] = [];
  const lampEmissives: THREE.MeshStandardMaterial[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Textures + PBR Bump Maps (all 1:1 base tile; scaled per mesh in world meters!)
  const asphaltTex = track(createAsphaltTexture(maxAnisotropy));
  asphaltTex.repeat.set(1, 1);
  const asphaltBump = track(createAsphaltBumpTexture(maxAnisotropy));
  asphaltBump.repeat.set(1, 1);
  const dirtTex = track(createDirtRoadTexture(maxAnisotropy));
  dirtTex.repeat.set(1, 1);
  const sidewalkTex = track(createSidewalkTexture(maxAnisotropy));
  sidewalkTex.repeat.set(1, 1);
  const sidewalkBump = track(createSidewalkBumpTexture(maxAnisotropy));
  sidewalkBump.repeat.set(1, 1);
  const facadeBump = track(createFacadeBumpTexture(maxAnisotropy));
  const grassTex = track(createGrassTexture(maxAnisotropy));
  grassTex.repeat.set(42, 42);
  const roofTex = track(createRoofTileTexture(maxAnisotropy));
  const terraceTex = track(createTerraceTileTexture(maxAnisotropy));
  const woodPlankTex = track(createWoodPlankTexture(maxAnisotropy));
  const skyTex = track(createSkyGradientTexture());

  // Procedural Atmospheric Sky Dome & Drifting Clouds
  const skyDomeMat = track(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      color: 0xffffff,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(560, 24, 16)), skyDomeMat);
  group.add(skyDome);

  // Starry night sky hemisphere (fades in smoothly after dusk)
  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    // Deterministic pseudo-random distribution across upper sky hemisphere
    const s1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
    const s2 = Math.sin(i * 78.233 + 1.618) * 43758.5453;
    const s3 = Math.sin(i * 39.425 + 9.217) * 43758.5453;
    const u = s1 - Math.floor(s1);
    const v = s2 - Math.floor(s2);
    const w = s3 - Math.floor(s3);
    const theta = u * Math.PI * 2;
    const phi = 0.08 + Math.pow(v, 0.72) * (Math.PI * 0.45);
    const radius = 262 + (w - 0.5) * 14;
    starPositions[i * 3] = Math.cos(theta) * Math.cos(phi) * radius;
    starPositions[i * 3 + 1] = Math.max(16, Math.sin(phi) * radius);
    starPositions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * radius;

    const tint = i % 9 === 0 ? [0.78, 0.88, 1.0] : i % 7 === 0 ? [1.0, 0.94, 0.8] : [0.95, 0.97, 1.0];
    const bright = 0.65 + w * 0.35;
    starColors[i * 3] = tint[0] * bright;
    starColors[i * 3 + 1] = tint[1] * bright;
    starColors[i * 3 + 2] = tint[2] * bright;
  }
  const starGeo = track(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = track(
    new THREE.PointsMaterial({
      size: 2.3,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    })
  );
  const starField = new THREE.Points(starGeo, starMat);
  starField.frustumCulled = false;
  starField.visible = false;
  group.add(starField);

  const cloudGroup = new THREE.Group();
  const cloudMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  const cloudPuffGeo = track(new THREE.SphereGeometry(1, 10, 8));
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Group();
    const angle = (i / 16) * Math.PI * 2;
    const rad = 85 + (i % 4) * 35;
    c.position.set(Math.cos(angle) * rad, 64 + (i % 3) * 8, Math.sin(angle) * rad);
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set((p - 1) * 5.2, (p % 2) * 1.4, (p % 2) * 2.2);
      puff.scale.set(7.5 - p, 2.4, 4.8);
      c.add(puff);
    }
    cloudGroup.add(c);
  }
  group.add(cloudGroup);

  // Expanded terrain plane (960m x 960m) cleanly depressed below roads (y=-0.055) and dipping under coastal sea (z>=188)
  const terrainGeo = track(new THREE.PlaneGeometry(960, 960, 56, 56));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    let vy = -0.055;
    if (vz >= 188) {
      // Drop terrain smoothly below seabed so grass never clips through coastal waves
      vy = -0.055 - Math.min(1.6, (vz - 188) * 0.25);
    } else if (vz < 186) {
      const edge = Math.max(Math.abs(vx), Math.max(0, -vz)) - 328;
      if (edge > 0) {
        const hill = Math.min(28, Math.pow(edge * 0.068, 1.42) * 2.5);
        vy += hill;
      }
    }
    posAttr.setY(i, vy);
  }
  terrainGeo.computeVertexNormals();
  grassTex.repeat.set(64, 64);
  const terrainMat = track(new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94, metalness: 0.0 }));
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Southern Coastal Sea Horizon (z > 148) seated cleanly below seawall at y = -0.14
  const seaUniforms = {
    uSeaTime: { value: 0 },
    uNight: { value: 0 },
  };
  const seaMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.12,
      metalness: 0.42,
    })
  );
  seaMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSeaTime = seaUniforms.uSeaTime;
    shader.uniforms.uNight = seaUniforms.uNight;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSeaTime;
        varying vec2 vSeaLocal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSeaLocal = position.xy;
        transformed.z += sin(position.x * 0.12 + uSeaTime * 1.45) * 0.07 + cos(position.y * 0.25 - uSeaTime * 1.15) * 0.05;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSeaTime;
        uniform float uNight;
        varying vec2 vSeaLocal;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float waveBand = 0.5 + 0.5 * sin(vSeaLocal.x * 0.28 + vSeaLocal.y * 0.36 - uSeaTime * 1.8);
        float shoreDist = max(0.0, 87.5 - vSeaLocal.y);
        float foam = smoothstep(4.2, 0.25, shoreDist) * (0.45 + 0.55 * sin(vSeaLocal.x * 0.65 + uSeaTime * 2.2));
        vec3 deepSea = mix(vec3(0.01, 0.36, 0.58), vec3(0.01, 0.12, 0.25), uNight);
        vec3 shallowSea = mix(vec3(0.04, 0.62, 0.78), vec3(0.02, 0.22, 0.36), uNight);
        diffuseColor.rgb = mix(deepSea, shallowSea, waveBand * 0.5 + smoothstep(28.0, 0.0, shoreDist) * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.96, 1.0), clamp(foam * 0.68, 0.0, 0.75));`
      );
  };
  const seaMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(960, 220, 32, 12)), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(0, -0.14, 298);
  group.add(seaMesh);

  // Sidewalk blocks (top at y = +0.085m) with red-white Turkish curbs & richer interlocking stone depth
  const sidewalkMat = track(
    new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      bumpMap: sidewalkBump,
      bumpScale: 0.048,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const curbTex = track(createTurkishCurbTexture(maxAnisotropy));
  const curbMat = track(
    new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.78,
      metalness: 0.04,
    })
  );
  const addBlockPad = (cx: number, cz: number, w: number, d: number) => {
    const curbGeo = track(
      scaleBoxUVsWorld(new THREE.BoxGeometry(w + 0.4, 0.1, d + 0.4), w + 0.4, 0.1, d + 0.4, 3.2)
    );
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(cx, 0.015, cz); // top at 0.065
    curb.receiveShadow = true;

    const padGeo = track(scaleBoxUVsWorld(new THREE.BoxGeometry(w, 0.12, d), w, 0.12, d, 5.2));
    const pad = new THREE.Mesh(padGeo, sidewalkMat);
    pad.position.set(cx, 0.025, cz); // top at 0.085, bottom -0.035 (anchored into terrain)
    pad.receiveShadow = true;
    group.add(curb, pad);
  };

  // 4 inner blocks between x/z [6..43]
  addBlockPad(-24.5, -24.5, 36, 36);
  addBlockPad(24.5, -24.5, 36, 36);
  addBlockPad(-24.5, 24.5, 36, 36);
  addBlockPad(24.5, 24.5, 36, 36);

  // Residential corner pads aligned with HOUSES (cleanly separated from roads & SW Stunt Ramp!)
  addBlockPad(-58, -51, 24, 22); // ev_kose
  addBlockPad(60, -52, 24, 22); // ev_bahce
  addBlockPad(58, 52, 24, 22); // ev_teras
  addBlockPad(-84, 53, 22, 22); // ev_cati (totally clear of ramp at x=-68)
  addBlockPad(84, 109, 22, 22); // ev_sahil (clear of z=126 highway and x=112 ring)
  addBlockPad(138, -55, 22, 20); // ev_kirsal (clear of z=-68 east dirt road)

  // Outer District Sidewalk Plazas: North Commercial, South Coastal Kordon, West Industrial
  addBlockPad(0, -135, 196, 26);
  addBlockPad(0, 141, 278, 16);
  addBlockPad(-146, 24, 44, 42);

  // Expanded Southern Coastal Kordon Plaza + Safety Seawall at z = 188.5
  addBlockPad(0, 181, 660, 14);
  const coastalWallMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82 }));
  const seaWallFooting = new THREE.Mesh(track(new THREE.BoxGeometry(664, 0.38, 2.2)), curbMat);
  seaWallFooting.position.set(0, -0.05, 188.8);
  seaWallFooting.receiveShadow = true;
  const seaWall = new THREE.Mesh(track(new THREE.BoxGeometry(664, 1.15, 1.2)), coastalWallMat);
  seaWall.position.set(0, 0.58, 188.5);
  seaWall.receiveShadow = true;
  group.add(seaWallFooting, seaWall);
  colliders.push({ minX: -332, maxX: 332, minZ: 187.8, maxZ: 189.2, maxY: 1.2, tag: 'seawall' });

  // Asphalt Road Network (layered cleanly with real-meter UVs and richer mineral grain depth)
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      bumpMap: asphaltBump,
      bumpScale: 0.042,
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  const roadMatNS = track(roadMat.clone());
  roadMatNS.polygonOffset = true;
  roadMatNS.polygonOffsetFactor = -1;
  roadMatNS.polygonOffsetUnits = -1;

  const addRoad = (cx: number, cz: number, w: number, d: number, layer: 'ew' | 'ns' | 'pad' = 'ew') => {
    const geo = track(scalePlaneUVs(new THREE.PlaneGeometry(w, d), w, d, 7.5));
    const mesh = new THREE.Mesh(geo, layer === 'ns' ? roadMatNS : roadMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, layer === 'ns' ? 0.016 : layer === 'pad' ? 0.012 : 0.008, cz);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // Main cross avenues + inner ring
  addRoad(0, 6, ROAD_WIDTH, 256, 'ns'); // z=-122..134
  addRoad(-20, 0, 284, ROAD_WIDTH, 'ew'); // x=-162..122
  addRoad(-48, 0, 10, 106, 'ns');
  addRoad(48, 0, 10, 106, 'ns');
  addRoad(0, -48, 106, 10, 'ew');
  addRoad(0, 48, 106, 10, 'ew');

  // Outer Boulevard Ring (North Commercial, South Coastal Highway, West Industrial, East Ring)
  addRoad(0, -112, 260, 12, 'ew');
  addRoad(0, 126, 276, 14, 'ew');
  addRoad(-112, 7, 12, 252, 'ns');
  addRoad(112, 7, 12, 252, 'ns');

  // Western Training Park Asphalt Pad + Industrial Connector
  addRoad(-146, -72, 56, 48, 'pad');
  addRoad(-134, 22, 42, 12, 'ew');

  // Expanded Outer Turkish Neighborhood Boulevard Loop & Coastal Highway (clean, uncluttered)
  addRoad(0, -248, 512, 14, 'ew');
  addRoad(0, 168, 660, 16, 'ew');
  addRoad(-248, -40, 14, 428, 'ns');
  addRoad(248, -40, 14, 428, 'ns');
  addRoad(0, -180, 14, 140, 'ns');
  addRoad(0, 147, 14, 44, 'ns');
  addRoad(-180, 0, 140, 14, 'ew');
  addRoad(180, 0, 140, 14, 'ew');

  // InstancedMesh Outer Turkish Neighborhood Skyline & Cypress Backdrop (textured facades = real windows, 1 draw call!)
  const outerAptGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const outerSkyTex = track(createFacadeTexture('#ebe1cf', true, maxAnisotropy));
  outerSkyTex.repeat.set(2, 3);
  const outerAptMat = track(
    new THREE.MeshStandardMaterial({
      map: outerSkyTex,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.04,
    })
  );
  const aptSpots: Array<{ x: number; z: number; w: number; h: number; d: number; c: number }> = [];
  const aptPalette = [0xf2e8d5, 0xe7d2ba, 0xd8d3c9, 0xead5c8, 0xdbe3e8, 0xf0dfc0];
  for (let i = -3; i <= 3; i++) {
    // North outer skyline row (far behind outer boulevard)
    const nx = i * 68;
    aptSpots.push({ x: nx, z: -282, w: 22, h: 16 + ((Math.abs(i * 7) % 4) * 3.5), d: 14, c: aptPalette[Math.abs(i) % aptPalette.length] });
    // East & West neighborhood blocks (clean spacing, never touching roads)
    if (i < 2) {
      const bz = i * 66 - 62;
      aptSpots.push({ x: -284, z: bz, w: 16, h: 14 + ((Math.abs(i * 5) % 3) * 3), d: 22, c: aptPalette[Math.abs(i + 2) % aptPalette.length] });
      aptSpots.push({ x: 284, z: bz, w: 16, h: 13 + ((Math.abs(i * 3) % 4) * 3), d: 22, c: aptPalette[Math.abs(i + 4) % aptPalette.length] });
    }
  }
  const outerAptInst = new THREE.InstancedMesh(outerAptGeo, outerAptMat, aptSpots.length);
  const outerRoofGeo = track(new THREE.BoxGeometry(1.06, 0.08, 1.06));
  const outerRoofMat = track(new THREE.MeshStandardMaterial({ color: 0xa64b34, roughness: 0.82 }));
  const outerRoofInst = new THREE.InstancedMesh(outerRoofGeo, outerRoofMat, aptSpots.length);
  const _m4 = new THREE.Matrix4();
  const _qId = new THREE.Quaternion();
  const _vPos = new THREE.Vector3();
  const _vScale = new THREE.Vector3();
  const _col = new THREE.Color();
  aptSpots.forEach((a, idx) => {
    _vPos.set(a.x, a.h * 0.5 - 0.05, a.z);
    _vScale.set(a.w, a.h, a.d);
    _m4.compose(_vPos, _qId, _vScale);
    outerAptInst.setMatrixAt(idx, _m4);
    _col.setHex(a.c);
    outerAptInst.setColorAt(idx, _col);

    _vPos.set(a.x, a.h + 0.35, a.z);
    _vScale.set(a.w, 1.2, a.d);
    _m4.compose(_vPos, _qId, _vScale);
    outerRoofInst.setMatrixAt(idx, _m4);
  });
  outerAptInst.instanceMatrix.needsUpdate = true;
  if (outerAptInst.instanceColor) outerAptInst.instanceColor.needsUpdate = true;
  outerAptInst.computeBoundingSphere();
  outerRoofInst.instanceMatrix.needsUpdate = true;
  outerRoofInst.computeBoundingSphere();
  group.add(outerAptInst, outerRoofInst);

  // Mediterranean Cypress / Pine Tree Ring along outer perimeter (InstancedMesh = crisp & lag-free)
  const treeCoords: Array<[number, number, number]> = [];
  for (let x = -236; x <= 236; x += 26) {
    treeCoords.push([x, -264, 0.9 + ((Math.abs(x) % 5) * 0.1)]);
    if (Math.abs(x) > 16) {
      treeCoords.push([x, 154, 0.85 + ((Math.abs(x) % 4) * 0.08)]);
    }
  }
  for (let z = -236; z <= 140; z += 30) {
    treeCoords.push([-264, z, 0.95]);
    treeCoords.push([264, z, 0.95]);
  }
  const cypGeo = track(new THREE.ConeGeometry(1.5, 6.2, 6));
  const cypMat = track(new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.9 }));
  const cypInst = new THREE.InstancedMesh(cypGeo, cypMat, treeCoords.length);
  treeCoords.forEach(([tx, tz, ts], idx) => {
    _vPos.set(tx, 3.0 * ts, tz);
    _vScale.set(ts, ts, ts);
    _m4.compose(_vPos, _qId, _vScale);
    cypInst.setMatrixAt(idx, _m4);
  });
  cypInst.instanceMatrix.needsUpdate = true;
  cypInst.computeBoundingSphere();
  group.add(cypInst);

  // Eastern Countryside Dirt Road Loop (cleanly joins x=118 East Ring edge)
  const dirtMat = track(new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.94, metalness: 0.0 }));
  const dirtMatNS = track(dirtMat.clone());
  dirtMatNS.polygonOffset = true;
  dirtMatNS.polygonOffsetFactor = -1;
  dirtMatNS.polygonOffsetUnits = -1;

  const addDirtRoad = (cx: number, cz: number, w: number, d: number, isNS = false) => {
    const geo = track(scalePlaneUVs(new THREE.PlaneGeometry(w, d), w, d, 8.0));
    const mesh = new THREE.Mesh(geo, isNS ? dirtMatNS : dirtMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, isNS ? 0.005 : 0.002, cz);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  addDirtRoad(145, 0, 54, 9.2, false);
  addDirtRoad(166, -12, 9.2, 122, true);
  addDirtRoad(145, -68, 54, 9.2, false);
  addDirtRoad(145, 44, 54, 9.2, false);

  // Realistic street storm drains / cast-iron manhole covers along avenues (InstancedMesh = 1 draw call)
  const manholeGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 0.016, 14));
  const manholeMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.65 }));
  const manholeCoords: Array<[number, number]> = [
    [-3.2, -26], [3.2, 26], [-28, -3.2], [28, 3.2],
    [-48, -24], [48, 24], [0, -82], [0, 82], [-72, 126], [72, 126],
    [-112, -42], [112, 42],
  ];
  const manholeInst = new THREE.InstancedMesh(manholeGeo, manholeMat, manholeCoords.length);
  manholeInst.receiveShadow = true;
  const markDummy = new THREE.Object3D();
  manholeCoords.forEach(([mx, mz], idx) => {
    markDummy.position.set(mx, 0.018, mz);
    markDummy.rotation.set(0, 0, 0);
    markDummy.scale.set(1, 1, 1);
    markDummy.updateMatrix();
    manholeInst.setMatrixAt(idx, markDummy.matrix);
  });
  manholeInst.instanceMatrix.needsUpdate = true;
  manholeInst.computeBoundingSphere();
  disposables.push(manholeInst);
  group.add(manholeInst);

  // Road markings (center dashed lines + crosswalks + edge lane lines via 2 InstancedMeshes!)
  const lineMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const yellowLineMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const unitPlaneGeo = track(new THREE.PlaneGeometry(1, 1));
  const yellowTransforms: Array<{ x: number; y: number; z: number; w: number; d: number }> = [];
  const whiteTransforms: Array<{ x: number; y: number; z: number; w: number; d: number }> = [];

  for (let i = -114; i <= 122; i += 7) {
    if (Math.abs(i) < 7 || Math.abs(Math.abs(i) - 48) < 6 || Math.abs(i + 112) < 7 || Math.abs(i - 126) < 8) continue;
    yellowTransforms.push({ x: 0, y: 0.032, z: i, w: 0.22, d: 2.8 });
    if (Math.abs(i) <= 106) {
      yellowTransforms.push({ x: i, y: 0.032, z: 0, w: 2.8, d: 0.22 });
    }
  }
  for (let x = -124; x <= 124; x += 8) {
    if (Math.abs(x) < 7 || Math.abs(Math.abs(x) - 112) < 7) continue;
    whiteTransforms.push({ x, y: 0.032, z: 126, w: 3.4, d: 0.24 });
  }
  // Crisp avenue shoulder edge lines along central crossroads & coastal highway
  [-5.7, 5.7].forEach((sx) => {
    whiteTransforms.push({ x: sx, y: 0.028, z: -60, w: 0.14, d: 90 });
    whiteTransforms.push({ x: sx, y: 0.028, z: 66, w: 0.14, d: 96 });
  });
  [-5.7, 5.7].forEach((sz) => {
    whiteTransforms.push({ x: -60, y: 0.028, z: sz, w: 90, d: 0.14 });
    whiteTransforms.push({ x: 60, y: 0.028, z: sz, w: 90, d: 0.14 });
  });
  whiteTransforms.push({ x: 0, y: 0.028, z: 119.6, w: 206, d: 0.16 });
  whiteTransforms.push({ x: 0, y: 0.028, z: 132.4, w: 240, d: 0.16 });

  const pushCrosswalk = (cx: number, cz: number, horizontal: boolean) => {
    for (let s = -4.0; s <= 4.0; s += 1.15) {
      whiteTransforms.push({
        x: horizontal ? cx + s : cx,
        y: 0.032,
        z: horizontal ? cz : cz + s,
        w: horizontal ? 0.52 : 2.2,
        d: horizontal ? 2.2 : 0.52,
      });
    }
  };
  pushCrosswalk(0, -8.5, true);
  pushCrosswalk(0, 8.5, true);
  pushCrosswalk(-8.5, 0, false);
  pushCrosswalk(8.5, 0, false);
  // Inner ring road crosswalks (connects neighborhood blocks cleanly)
  pushCrosswalk(0, -40.5, true);
  pushCrosswalk(0, -55.5, true);
  pushCrosswalk(0, 40.5, true);
  pushCrosswalk(0, 55.5, true);
  pushCrosswalk(-40.5, 0, false);
  pushCrosswalk(-55.5, 0, false);
  pushCrosswalk(40.5, 0, false);
  pushCrosswalk(55.5, 0, false);

  // Crisp right-lane stop bars before central intersection
  whiteTransforms.push({ x: -2.85, y: 0.032, z: -10.4, w: 5.1, d: 0.3 });
  whiteTransforms.push({ x: 2.85, y: 0.032, z: 10.4, w: 5.1, d: 0.3 });
  whiteTransforms.push({ x: -10.4, y: 0.032, z: 2.85, w: 0.3, d: 5.1 });
  whiteTransforms.push({ x: 10.4, y: 0.032, z: -2.85, w: 0.3, d: 5.1 });

  // Outer Boulevard & Side-Street dashed yellow centerlines + clean white shoulder edges (skip junctions!)
  const ewRoadCenters: Array<{ z: number; xMin: number; xMax: number; halfW: number }> = [
    { z: -248, xMin: -246, xMax: 246, halfW: 7.0 },
    { z: -224, xMin: -240, xMax: 240, halfW: 4.75 },
    { z: -168, xMin: -240, xMax: 240, halfW: 4.75 },
    { z: -112, xMin: -124, xMax: 124, halfW: 6.0 },
    { z: -48, xMin: -48, xMax: 48, halfW: 5.0 },
    { z: 48, xMin: -48, xMax: 48, halfW: 5.0 },
    { z: 84, xMin: -234, xMax: 234, halfW: 4.75 },
    { z: 168, xMin: -320, xMax: 320, halfW: 8.0 },
  ];
  const nsRoadCenters: Array<{ x: number; zMin: number; zMax: number; halfW: number }> = [
    { x: -248, zMin: -248, zMax: 168, halfW: 7.0 },
    { x: -236, zMin: -224, zMax: 126, halfW: 4.75 },
    { x: -178, zMin: -224, zMax: 126, halfW: 4.75 },
    { x: -112, zMin: -240, zMax: 126, halfW: 6.0 },
    { x: 112, zMin: -240, zMax: 126, halfW: 6.0 },
    { x: 178, zMin: -224, zMax: 126, halfW: 4.75 },
    { x: 236, zMin: -224, zMax: 126, halfW: 4.75 },
    { x: 248, zMin: -248, zMax: 168, halfW: 7.0 },
    { x: 0, zMin: -246, zMax: -118, halfW: 7.0 },
  ];
  const isNearNsJunction = (x: number) =>
    nsRoadCenters.some((r) => Math.abs(x - r.x) < r.halfW + 3.2) || Math.abs(x) < 9.5 || Math.abs(Math.abs(x) - 48) < 8.5;
  const isNearEwJunction = (z: number) =>
    ewRoadCenters.some((r) => Math.abs(z - r.z) < r.halfW + 3.2) || Math.abs(z) < 9.5 || Math.abs(z - 126) < 9.5;

  ewRoadCenters.forEach((r) => {
    for (let x = r.xMin; x <= r.xMax; x += 9) {
      if (isNearNsJunction(x)) continue;
      yellowTransforms.push({ x, y: 0.032, z: r.z, w: 3.2, d: 0.2 });
    }
    const edgeOff = r.halfW - 0.38;
    for (const dir of [-1, 1] as const) {
      let segStart: number | null = null;
      for (let x = r.xMin; x <= r.xMax; x += 4) {
        const blocked = isNearNsJunction(x);
        if (!blocked && segStart === null) segStart = x;
        if ((blocked || x + 4 > r.xMax) && segStart !== null) {
          const segEnd = blocked ? x - 2 : x;
          if (segEnd - segStart > 4) {
            whiteTransforms.push({
              x: (segStart + segEnd) * 0.5,
              y: 0.031,
              z: r.z + dir * edgeOff,
              w: segEnd - segStart,
              d: 0.14,
            });
          }
          segStart = null;
        }
      }
    }
  });
  nsRoadCenters.forEach((r) => {
    for (let z = r.zMin; z <= r.zMax; z += 9) {
      if (isNearEwJunction(z)) continue;
      yellowTransforms.push({ x: r.x, y: 0.032, z, w: 0.2, d: 3.2 });
    }
    const edgeOff = r.halfW - 0.38;
    for (const dir of [-1, 1] as const) {
      let segStart: number | null = null;
      for (let z = r.zMin; z <= r.zMax; z += 4) {
        const blocked = isNearEwJunction(z);
        if (!blocked && segStart === null) segStart = z;
        if ((blocked || z + 4 > r.zMax) && segStart !== null) {
          const segEnd = blocked ? z - 2 : z;
          if (segEnd - segStart > 4) {
            whiteTransforms.push({
              x: r.x + dir * edgeOff,
              y: 0.031,
              z: (segStart + segEnd) * 0.5,
              w: 0.14,
              d: segEnd - segStart,
            });
          }
          segStart = null;
        }
      }
    }
  });

  // Crosswalks at key outer boulevard intersections
  pushCrosswalk(0, -112 - 9.2, true);
  pushCrosswalk(0, -112 + 9.2, true);
  pushCrosswalk(0, -248 + 9.8, true);
  pushCrosswalk(-112, -112 - 9.0, true);
  pushCrosswalk(112, -112 - 9.0, true);
  pushCrosswalk(-112, 84 - 8.2, true);
  pushCrosswalk(112, 84 - 8.2, true);

  const yellowDashInst = new THREE.InstancedMesh(unitPlaneGeo, yellowLineMat, yellowTransforms.length);
  yellowTransforms.forEach((tr, idx) => {
    markDummy.position.set(tr.x, tr.y, tr.z);
    markDummy.rotation.set(-Math.PI / 2, 0, 0);
    markDummy.scale.set(tr.w, tr.d, 1);
    markDummy.updateMatrix();
    yellowDashInst.setMatrixAt(idx, markDummy.matrix);
  });
  yellowDashInst.instanceMatrix.needsUpdate = true;
  yellowDashInst.computeBoundingSphere();

  const whiteMarkInst = new THREE.InstancedMesh(unitPlaneGeo, lineMat, whiteTransforms.length);
  whiteTransforms.forEach((tr, idx) => {
    markDummy.position.set(tr.x, tr.y, tr.z);
    markDummy.rotation.set(-Math.PI / 2, 0, 0);
    markDummy.scale.set(tr.w, tr.d, 1);
    markDummy.updateMatrix();
    whiteMarkInst.setMatrixAt(idx, markDummy.matrix);
  });
  whiteMarkInst.instanceMatrix.needsUpdate = true;
  whiteMarkInst.computeBoundingSphere();
  disposables.push(yellowDashInst, whiteMarkInst);
  group.add(yellowDashInst, whiteMarkInst);

  // All speed bumps, slalom cones, and stray roadway ramps cleared for clean unobstructed neighborhood driving

  // Helper to construct multi-part Turkish buildings
  const facadeMaterials: Record<string, THREE.MeshStandardMaterial> = {};
  const nightEmissiveMats: THREE.MeshStandardMaterial[] = [];
  const facadeEmissiveMats: THREE.MeshStandardMaterial[] = [];
  const barberPoleMeshes: THREE.Mesh[] = [];
  let facadeSeedIdx = 0;
  const getFacadeMat = (hex: string, lit = true) => {
    const key = `${hex}_${lit}`;
    if (!facadeMaterials[key]) {
      facadeSeedIdx += 1;
      const tex = track(createFacadeTexture(hex, lit, maxAnisotropy));
      const emTex = track(createFacadeEmissiveTexture(lit, maxAnisotropy, facadeSeedIdx * 3));
      const mat = track(
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: emTex,
          emissive: 0xffffff,
          emissiveIntensity: 0,
          bumpMap: facadeBump,
          bumpScale: 0.032,
          roughness: 0.84,
        })
      );
      facadeMaterials[key] = mat;
      facadeEmissiveMats.push(mat);
    }
    return facadeMaterials[key];
  };

  const barberPoleTex = track(createBarberPoleTexture(maxAnisotropy));
  const barberPoleMat = track(
    new THREE.MeshStandardMaterial({ map: barberPoleTex, roughness: 0.25, metalness: 0.15 })
  );
  const shutterTex = track(createShutterTexture(maxAnisotropy));
  const shutterMat = track(
    new THREE.MeshStandardMaterial({ map: shutterTex, roughness: 0.55, metalness: 0.48 })
  );
  const barberWinTex = track(createStoreInteriorTexture('barber', maxAnisotropy));
  const groceryWinTex = track(createStoreInteriorTexture('grocery', maxAnisotropy));
  const cafeWinTex = track(createStoreInteriorTexture('cafe', maxAnisotropy));
  const barberWinMat = track(
    new THREE.MeshStandardMaterial({
      map: barberWinTex,
      emissiveMap: barberWinTex,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.25,
      roughness: 0.18,
    })
  );
  const groceryWinMat = track(
    new THREE.MeshStandardMaterial({
      map: groceryWinTex,
      emissiveMap: groceryWinTex,
      emissive: 0xfde68a,
      emissiveIntensity: 0.25,
      roughness: 0.18,
    })
  );
  const cafeWinMat = track(
    new THREE.MeshStandardMaterial({
      map: cafeWinTex,
      emissiveMap: cafeWinTex,
      emissive: 0xfde68a,
      emissiveIntensity: 0.25,
      roughness: 0.18,
    })
  );
  nightEmissiveMats.push(barberWinMat, groceryWinMat, cafeWinMat);

  const acBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.25 }));
  const acFanMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }));
  const crateWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.88 }));
  const fruitOrangeMat = track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 }));
  const fruitRedMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
  const fruitGreenMat = track(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.58 }));
  const fruitYellowMat = track(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 }));

  const roofMat = track(new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.82 }));
  const terraceTileMat = track(new THREE.MeshStandardMaterial({ map: terraceTex, roughness: 0.86 }));
  const woodPlankMat = track(new THREE.MeshStandardMaterial({ map: woodPlankTex, roughness: 0.84 }));
  const terracottaMat = track(new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.78 }));
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.88 }));
  const copingMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.68, metalness: 0.2 }));
  const darkMetalMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 }));
  const brickMat = track(new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.88 }));
  const shopDoorWoodMat = track(new THREE.MeshStandardMaterial({ map: woodPlankTex, color: 0x5c3419, roughness: 0.65 }));
  const storeGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xfde68a,
      emissiveIntensity: 0.2,
      roughness: 0.14,
      metalness: 0.5,
    })
  );
  const chromeMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.16 }));
  const warmWoodMat = track(new THREE.MeshStandardMaterial({ map: woodPlankTex, color: 0x9a6b41, roughness: 0.72 }));
  const darkWoodMat = track(new THREE.MeshStandardMaterial({ map: woodPlankTex, color: 0x4b301c, roughness: 0.7 }));
  const glassTintMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.3,
      roughness: 0.08,
      metalness: 0.25,
      depthWrite: false,
    })
  );

  // Sabit mahalle parçaları: sahne kurulduktan sonra tek tek değil toplu çizilir
  const staticRoots: THREE.Object3D[] = [];

  // --- Camdan içi görünen dükkan vitrini (ortak geometri + malzeme = ucuz) ---
  const unitBox = track(new THREE.BoxGeometry(1, 1, 1));
  const unitBall = track(new THREE.SphereGeometry(0.5, 7, 5));
  const unitTube = track(new THREE.CylinderGeometry(0.5, 0.5, 1, 8));
  const shopBackMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf5ead6, emissive: 0xfde6b0, emissiveIntensity: 0.25, roughness: 0.9 })
  );
  nightEmissiveMats.push(shopBackMat);
  const shopPaneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbfe3ff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.05,
      metalness: 0.4,
      depthWrite: false,
    })
  );
  const productMats = new Map<number, THREE.MeshStandardMaterial>();
  const productMat = (color: number) => {
    let m = productMats.get(color);
    if (!m) {
      m = track(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.12, roughness: 0.55 }));
      productMats.set(color, m);
    }
    return m;
  };
  const STOCK: Record<ShopKind, { geo: THREE.BufferGeometry; size: [number, number, number]; colors: number[] }> = {
    bakkal: { geo: unitBox, size: [0.22, 0.32, 0.2], colors: [0xdc2626, 0x2563eb, 0xeab308, 0x16a34a] },
    manav: { geo: unitBall, size: [0.24, 0.24, 0.24], colors: [0xf97316, 0xdc2626, 0x65a30d, 0xeab308] },
    firin: { geo: unitBall, size: [0.34, 0.2, 0.22], colors: [0xb45309, 0xd97706, 0x92400e] },
    kasap: { geo: unitBox, size: [0.26, 0.2, 0.22], colors: [0x991b1b, 0xdc2626, 0xfecaca] },
    kirtasiye: { geo: unitBox, size: [0.09, 0.34, 0.22], colors: [0x1d4ed8, 0xdc2626, 0x15803d, 0xf59e0b, 0x7c3aed] },
    eczane: { geo: unitBox, size: [0.16, 0.24, 0.16], colors: [0xf8fafc, 0x10b981, 0x38bdf8] },
    zuccaciye: { geo: unitTube, size: [0.2, 0.26, 0.2], colors: [0xf8fafc, 0x7dd3fc, 0xf472b6, 0xfbbf24] },
    kuruyemis: { geo: unitTube, size: [0.24, 0.3, 0.24], colors: [0xa16207, 0x78350f, 0xfbbf24, 0xfda4af] },
    terzi: { geo: unitBox, size: [0.14, 0.5, 0.22], colors: [0x1e3a8a, 0x7f1d1d, 0x14532d, 0xd6d3d1] },
    cicekci: { geo: unitBall, size: [0.28, 0.3, 0.28], colors: [0xe11d48, 0xf472b6, 0xfacc15, 0x22c55e] },
  };

  const INTERIOR_DEPTH = 1.9;
  const INTERIOR_HEIGHT = 2.75;

  const addPart = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  /** Vitrin yerel koordinatı: z = 0 ön cephe, içeri doğru negatif. */
  const addShopInterior = (parent: THREE.Object3D, openW: number, kind: ShopKind) => {
    const stock = STOCK[kind];
    addPart(parent, unitBox, shopBackMat, openW, INTERIOR_HEIGHT, 0.08, 0, INTERIOR_HEIGHT * 0.5, -INTERIOR_DEPTH + 0.05);
    addPart(parent, unitBox, warmWoodMat, openW, 0.1, INTERIOR_DEPTH, 0, 0.09, -INTERIOR_DEPTH * 0.5);
    const cols = Math.max(4, Math.floor((openW - 0.3) / 0.38));
    const step = (openW - 0.3) / cols;
    [0.72, 1.32, 1.92].forEach((shelfY, row) => {
      addPart(parent, unitBox, darkWoodMat, openW - 0.16, 0.06, 0.42, 0, shelfY, -INTERIOR_DEPTH + 0.3);
      for (let c = 0; c < cols; c++) {
        const [pw, ph, pd] = stock.size;
        const color = stock.colors[(c + row * 2) % stock.colors.length];
        const px = -openW * 0.5 + 0.15 + step * (c + 0.5);
        addPart(parent, stock.geo, productMat(color), pw, ph, pd, px, shelfY + 0.03 + ph * 0.5, -INTERIOR_DEPTH + 0.32);
      }
    });
    // Vitrin önü sergi tezgahı
    addPart(parent, unitBox, warmWoodMat, openW - 0.5, 0.5, 0.55, 0, 0.39, -0.55);
    const front = Math.max(3, Math.floor((openW - 0.7) / 0.5));
    for (let c = 0; c < front; c++) {
      const [pw, ph, pd] = stock.size;
      const color = stock.colors[(c + 1) % stock.colors.length];
      const px = -(openW - 0.7) * 0.5 + ((openW - 0.7) / front) * (c + 0.5);
      addPart(parent, stock.geo, productMat(color), pw, ph, pd, px, 0.64 + ph * 0.5, -0.55);
    }
  };

  const shopKindFromTitle = (title: string): ShopKind => {
    if (title.includes('MANAV') && !title.includes('BAKKAL')) return 'manav';
    if (title.includes('FIRIN') || title.includes('PASTANE')) return 'firin';
    if (title.includes('KASAP')) return 'kasap';
    if (title.includes('KIRTASİYE')) return 'kirtasiye';
    if (title.includes('ECZANE')) return 'eczane';
    if (title.includes('MODA') || title.includes('TERZİ')) return 'terzi';
    if (title.includes('KIRAATHANE') || title.includes('BERBER')) return 'zuccaciye';
    return 'bakkal';
  };

  // Aynı tabela / tente tekrar tekrar doku üretmesin (bellek + birleştirme)
  const signMats = new Map<string, THREE.MeshStandardMaterial>();
  const awningMats = new Map<string, THREE.MeshStandardMaterial>();

  const sharedMats = new Map<string, THREE.MeshStandardMaterial>();
  const sharedMat = (params: THREE.MeshStandardMaterialParameters) => {
    const key = JSON.stringify(params);
    let m = sharedMats.get(key);
    if (!m) {
      m = track(new THREE.MeshStandardMaterial(params));
      sharedMats.set(key, m);
    }
    return m;
  };

  const addBuilding = (opts: {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    colorHex: string;
    roofType?: 'pitched' | 'flat';
    balconySide?: 'south' | 'north' | 'east' | 'west';
    sign?: { title: string; subtitle: string; bg: string; fg: string; face: 'south' | 'north' | 'east' | 'west' };
    tag?: string;
  }) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(opts.x, 0.08, opts.z);

    // Main structure
    const bodyMat = opts.tag?.startsWith('ev_')
      ? track(getFacadeMat(opts.colorHex, true).clone())
      : getFacadeMat(opts.colorHex, true);
    // Dükkanlı binalarda zemin katın ön şeridi boş bırakılır; vitrinden içerisi görünür
    const shopFace = opts.sign?.face;
    const faceAlongX = shopFace === 'south' || shopFace === 'north';
    const faceSign = shopFace === 'south' || shopFace === 'east' ? 1 : -1;
    const frontW = faceAlongX ? opts.w : opts.d;
    const openW = Math.min(frontW * 0.82, 7.5);
    const addBodyBox = (bw: number, bh: number, bd: number, x: number, y: number, z: number) => {
      const part = new THREE.Mesh(track(new THREE.BoxGeometry(bw, bh, bd)), bodyMat);
      part.position.set(x, y, z);
      part.castShadow = true;
      part.receiveShadow = true;
      bGroup.add(part);
    };
    if (!shopFace) {
      addBodyBox(opts.w, opts.h, opts.d, 0, opts.h * 0.5, 0);
    } else {
      const upperH = opts.h - INTERIOR_HEIGHT;
      addBodyBox(opts.w, upperH, opts.d, 0, INTERIOR_HEIGHT + upperH * 0.5, 0);
      const pierW = (frontW - openW) * 0.5;
      const inset = faceSign * INTERIOR_DEPTH * 0.5;
      if (faceAlongX) {
        addBodyBox(opts.w, INTERIOR_HEIGHT, opts.d - INTERIOR_DEPTH, 0, INTERIOR_HEIGHT * 0.5, -inset);
        for (const side of [-1, 1]) {
          addBodyBox(pierW, INTERIOR_HEIGHT, INTERIOR_DEPTH, side * (openW + pierW) * 0.5, INTERIOR_HEIGHT * 0.5, faceSign * (opts.d - INTERIOR_DEPTH) * 0.5);
        }
      } else {
        addBodyBox(opts.w - INTERIOR_DEPTH, INTERIOR_HEIGHT, opts.d, -inset, INTERIOR_HEIGHT * 0.5, 0);
        for (const side of [-1, 1]) {
          addBodyBox(INTERIOR_DEPTH, INTERIOR_HEIGHT, pierW, faceSign * (opts.w - INTERIOR_DEPTH) * 0.5, INTERIOR_HEIGHT * 0.5, side * (openW + pierW) * 0.5);
        }
      }
    }

    // Stone plinth dado band around ground floor (authentic Turkish apartment base)
    const cutX = shopFace && !faceAlongX ? INTERIOR_DEPTH + 0.2 : 0;
    const cutZ = shopFace && faceAlongX ? INTERIOR_DEPTH + 0.2 : 0;
    const shiftX = (-faceSign * cutX) / 2;
    const shiftZ = (-faceSign * cutZ) / 2;
    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.32 - cutX, 0.92, opts.d + 0.32 - cutZ)), copingMat);
    plinth.position.set(shiftX, 0.46, shiftZ);
    plinth.receiveShadow = true;
    bGroup.add(plinth);
    const plinthBase = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.42 - cutX, 0.24, opts.d + 0.42 - cutZ)), concreteMat);
    plinthBase.position.set(shiftX, 0.12, shiftZ);
    bGroup.add(plinthBase);

    // Roof (Zero Z-fighting: pitched hipped roof with overhang+chimney, or crisp flat cornice+terrace+parapet)
    if (opts.roofType === 'pitched') {
      const cornice = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.48, 0.2, opts.d + 0.48)), concreteMat);
      cornice.position.y = opts.h + 0.1;
      bGroup.add(cornice);

      const roofH = Math.min(2.8, Math.max(1.9, Math.min(opts.w, opts.d) * 0.26));
      const roof = new THREE.Mesh(
        track(createHippedRoofGeometry(opts.w, opts.d, 0.48, roofH)),
        roofMat
      );
      roof.position.y = opts.h + 0.2;
      roof.castShadow = true;
      roof.receiveShadow = true;
      bGroup.add(roof);

      const ridgeLen = Math.max(0.5, Math.abs(opts.w - opts.d));
      const ridgeCap = new THREE.Mesh(
        track(new THREE.BoxGeometry(opts.w >= opts.d ? ridgeLen + 0.25 : 0.24, 0.14, opts.w >= opts.d ? 0.24 : ridgeLen + 0.25)),
        terracottaMat
      );
      ridgeCap.position.y = opts.h + 0.2 + roofH + 0.02;
      bGroup.add(ridgeCap);

      const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 1.25, 0.56)), brickMat);
      chimney.position.set(opts.w * 0.22, opts.h + roofH * 0.65 + 0.55, -opts.d * 0.18);
      bGroup.add(chimney);
    } else {
      const roofSlab = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.36, 0.24, opts.d + 0.36)), concreteMat);
      roofSlab.position.y = opts.h + 0.12;
      bGroup.add(roofSlab);

      const deckPad = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w - 0.5, 0.05, opts.d - 0.5)), terraceTileMat);
      deckPad.position.y = opts.h + 0.26;
      deckPad.receiveShadow = true;
      bGroup.add(deckPad);

      const pw = opts.w + 0.2;
      const pd = opts.d + 0.2;
      const pLR = track(new THREE.BoxGeometry(0.24, 0.62, pd));
      const pFB = track(new THREE.BoxGeometry(pw, 0.62, 0.24));
      const pL = new THREE.Mesh(pLR, concreteMat);
      pL.position.set(-pw * 0.5 + 0.12, opts.h + 0.53, 0);
      const pR = new THREE.Mesh(pLR, concreteMat);
      pR.position.set(pw * 0.5 - 0.12, opts.h + 0.53, 0);
      const pF = new THREE.Mesh(pFB, concreteMat);
      pF.position.set(0, opts.h + 0.53, pd * 0.5 - 0.12);
      const pB = new THREE.Mesh(pFB, concreteMat);
      pB.position.set(0, opts.h + 0.53, -pd * 0.5 + 0.12);
      bGroup.add(pL, pR, pF, pB);

      // Rooftop staircase bulkhead, satellite dish & Turkish solar water heater (güneş enerjisi)
      const bulkhead = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 1.35, 2.2)), concreteMat);
      bulkhead.position.set(-opts.w * 0.26, opts.h + 0.9, -opts.d * 0.22);
      bGroup.add(bulkhead);

      const dish = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.1, 0.2, 12)), concreteMat);
      dish.position.set(opts.w * 0.25, opts.h + 0.85, opts.d * 0.2);
      dish.rotation.x = 0.6;
      bGroup.add(dish);

      if (opts.h >= 9) {
        const solarGroup = new THREE.Group();
        solarGroup.position.set(opts.w * 0.18, opts.h + 0.3, -opts.d * 0.14);
        const sTank = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.24, 0.24, 1.65, 10)),
          darkMetalMat
        );
        sTank.rotation.z = Math.PI / 2;
        sTank.position.set(0, 1.15, -0.35);
        const sPanelMat = sharedMat({ color: 0x1e3a8a, roughness: 0.25, metalness: 0.72 });
        const sPanel = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.08, 1.25)), sPanelMat);
        sPanel.position.set(0, 0.62, 0.18);
        sPanel.rotation.x = 0.68;
        const sLeg = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.78, 0.1)), darkMetalMat);
        sLeg.position.set(0, 0.4, -0.25);
        solarGroup.add(sTank, sPanel, sLeg);
        bGroup.add(solarGroup);
      }
    }

    // Real cantilevered Turkish balconies (thin concrete slab + wrought-iron railing & posts!)
    if (opts.balconySide && opts.h >= 7) {
      const floors = Math.floor(opts.h / 3.4);
      const balcW = Math.min(opts.w * 0.46, 5.4);
      const balcD = 1.15;
      const slabGeo = track(new THREE.BoxGeometry(balcW, 0.14, balcD));
      const railFrontGeo = track(new THREE.BoxGeometry(balcW, 0.07, 0.07));
      const railSideGeo = track(new THREE.BoxGeometry(0.07, 0.07, balcD));
      const postGeo = track(new THREE.BoxGeometry(0.06, 0.88, 0.06));
      for (let f = 1; f < floors; f++) {
        const y = f * 3.2 - 0.3;
        const bWrap = new THREE.Group();
        const slab = new THREE.Mesh(slabGeo, concreteMat);
        const topF = new THREE.Mesh(railFrontGeo, darkMetalMat);
        topF.position.set(0, 0.9, balcD * 0.5 - 0.05);
        const midF = new THREE.Mesh(railFrontGeo, darkMetalMat);
        midF.position.set(0, 0.48, balcD * 0.5 - 0.05);
        const sideL = new THREE.Mesh(railSideGeo, darkMetalMat);
        sideL.position.set(-balcW * 0.5 + 0.05, 0.9, 0);
        const sideR = new THREE.Mesh(railSideGeo, darkMetalMat);
        sideR.position.set(balcW * 0.5 - 0.05, 0.9, 0);
        bWrap.add(slab, topF, midF, sideL, sideR);
        const numPosts = 5;
        for (let pi = 0; pi < numPosts; pi++) {
          const px = -balcW * 0.5 + 0.08 + (pi / (numPosts - 1)) * (balcW - 0.16);
          const post = new THREE.Mesh(postGeo, darkMetalMat);
          post.position.set(px, 0.48, balcD * 0.5 - 0.05);
          bWrap.add(post);
        }
        if (opts.balconySide === 'south') bWrap.position.set(0, y, opts.d * 0.5 + balcD * 0.5 - 0.04);
        else if (opts.balconySide === 'north') {
          bWrap.rotation.y = Math.PI;
          bWrap.position.set(0, y, -opts.d * 0.5 - balcD * 0.5 + 0.04);
        } else if (opts.balconySide === 'east') {
          bWrap.rotation.y = Math.PI / 2;
          bWrap.position.set(opts.w * 0.5 + balcD * 0.5 - 0.04, y, 0);
        } else {
          bWrap.rotation.y = -Math.PI / 2;
          bWrap.position.set(-opts.w * 0.5 - balcD * 0.5 + 0.04, y, 0);
        }
        bGroup.add(bWrap);
      }
    }

    // Ground-floor apartment entrance door + canopy on non-shop residential buildings
    if (!opts.sign && !opts.tag?.startsWith('ev_') && opts.balconySide) {
      const entGroup = new THREE.Group();
      const doorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 2.45, 0.18)), darkMetalMat);
      doorFrame.position.set(0, 1.225, 0.06);
      const doorGlass = new THREE.Mesh(track(new THREE.BoxGeometry(1.65, 2.05, 0.22)), barberWinMat);
      doorGlass.position.set(0, 1.22, 0.08);
      const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.12, 1.15)), concreteMat);
      canopy.position.set(0, 2.62, 0.55);
      entGroup.add(doorFrame, doorGlass, canopy);
      if (opts.balconySide === 'south') {
        entGroup.position.set(0, 0, opts.d * 0.5);
      } else if (opts.balconySide === 'north') {
        entGroup.position.set(0, 0, -opts.d * 0.5);
        entGroup.rotation.y = Math.PI;
      } else if (opts.balconySide === 'east') {
        entGroup.position.set(opts.w * 0.5, 0, 0);
        entGroup.rotation.y = Math.PI / 2;
      } else {
        entGroup.position.set(-opts.w * 0.5, 0, 0);
        entGroup.rotation.y = -Math.PI / 2;
      }
      bGroup.add(entGroup);
    }

    // Wall-mounted exterior AC condenser units on multi-story apartments
    if (opts.h >= 9 && !opts.tag?.startsWith('ev_')) {
      const acFloors = opts.h >= 12 ? [4.8, 8.2] : [4.8];
      for (const ay of acFloors) {
        const acGroup = new THREE.Group();
        const acBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.52, 0.34)), acBodyMat);
        const acGrille = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 12)), acFanMat);
        acGrille.rotation.x = Math.PI / 2;
        acGrille.position.set(-0.12, 0, 0.175);
        acGroup.add(acBox, acGrille);
        if (opts.sign?.face === 'west' || opts.balconySide === 'west') {
          acGroup.position.set(-opts.w * 0.5 - 0.17, ay, opts.d * 0.24);
          acGroup.rotation.y = -Math.PI / 2;
        } else if (opts.sign?.face === 'east' || opts.balconySide === 'east') {
          acGroup.position.set(opts.w * 0.5 + 0.17, ay, -opts.d * 0.24);
          acGroup.rotation.y = Math.PI / 2;
        } else {
          acGroup.position.set(opts.w * 0.32, ay, opts.d * 0.5 + 0.17);
        }
        bGroup.add(acGroup);
      }
    }

    // Shop signboard, striped awning, glowing interior storefront & Turkish street props
    if (opts.sign) {
      const signKey = `${opts.sign.title}|${opts.sign.subtitle}|${opts.sign.bg}|${opts.sign.fg}`;
      let signMat = signMats.get(signKey);
      if (!signMat) {
        const signTex = track(
          createShopSignTexture(opts.sign.title, opts.sign.subtitle, opts.sign.bg, opts.sign.fg, maxAnisotropy)
        );
        signMat = track(
          new THREE.MeshStandardMaterial({
            map: signTex,
            emissiveMap: signTex,
            emissive: 0xffffff,
            emissiveIntensity: 0.15,
            roughness: 0.32,
          })
        );
        signMats.set(signKey, signMat);
        nightEmissiveMats.push(signMat);
      }

      const upperTitle = opts.sign.title.toUpperCase();
      const isBarber = upperTitle.includes('BERBER');
      const isGrocery = upperTitle.includes('BAKKAL') || upperTitle.includes('MANAV');
      const isCafe = upperTitle.includes('KIRAATHANE');

      let awningMat = awningMats.get(opts.sign.bg);
      if (!awningMat) {
        const awningTex = track(createAwningStripeTexture(opts.sign.bg, '#f8fafc', maxAnisotropy));
        awningMat = track(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72 }));
        awningMats.set(opts.sign.bg, awningMat);
      }

      const signW = Math.min(opts.w * 0.82, 7.5);
      const storefrontGroup = new THREE.Group();
      const signBoard = new THREE.Mesh(track(new THREE.BoxGeometry(signW, 1.35, 0.2)), signMat);
      signBoard.position.set(0, 3.65, 0.16);

      const awning = new THREE.Mesh(track(new THREE.BoxGeometry(signW + 0.55, 0.18, 1.65)), awningMat);
      awning.position.set(0, 2.75, 0.82);
      awning.rotation.x = 0.26;

      // Crisp scalloped front valence lip on awning
      const awningLip = new THREE.Mesh(track(new THREE.BoxGeometry(signW + 0.55, 0.28, 0.08)), awningMat);
      awningLip.position.set(0, 2.44, 1.6);

      const winMat = isBarber ? barberWinMat : isGrocery ? groceryWinMat : isCafe ? cafeWinMat : storeGlassMat;
      // Camdan içerisi (raflar + ürünler); storefront grubu cephede durur
      addShopInterior(storefrontGroup, openW, shopKindFromTitle(upperTitle));
      const winW = signW * 0.42;
      const winX = -signW * 0.25;
      const addWindow = (cx: number, width: number) => {
        addPart(storefrontGroup, unitBox, shopPaneMat, width, 2.08, 0.04, cx, 1.32, 0.04);
        addPart(storefrontGroup, unitBox, darkMetalMat, width + 0.14, 0.12, 0.14, cx, 0.24, 0.04);
        addPart(storefrontGroup, unitBox, darkMetalMat, width + 0.14, 0.12, 0.14, cx, 2.4, 0.04);
        for (const side of [-1, 1]) {
          addPart(storefrontGroup, unitBox, darkMetalMat, 0.09, 2.28, 0.14, cx + side * (width * 0.5 + 0.03), 1.32, 0.04);
        }
      };
      addWindow(winX, winW);

      // Center: realistic framed glass-and-metal shop entrance door with handle, kickplate & stone step
      const doorW = Math.min(1.38, Math.max(1.08, signW * 0.2));
      const doorX = signW * 0.08;
      const doorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(doorW + 0.18, 2.48, 0.2)), darkMetalMat);
      doorFrame.position.set(doorX, 1.24, 0.05);
      const doorLeaf = new THREE.Mesh(track(new THREE.BoxGeometry(doorW, 2.28, 0.16)), shopDoorWoodMat);
      doorLeaf.position.set(doorX, 1.18, 0.07);
      const doorGlass = new THREE.Mesh(track(new THREE.BoxGeometry(doorW * 0.72, 1.38, 0.19)), winMat);
      doorGlass.position.set(doorX, 1.44, 0.08);
      const doorKick = new THREE.Mesh(track(new THREE.BoxGeometry(doorW * 0.96, 0.28, 0.2)), copingMat);
      doorKick.position.set(doorX, 0.22, 0.08);
      const doorHandle = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.055, 0.38, 0.1)),
        sharedMat({ color: 0xf59e0b, metalness: 0.85, roughness: 0.24 })
      );
      doorHandle.position.set(doorX + doorW * 0.34, 1.12, 0.21);
      const doorStep = new THREE.Mesh(track(new THREE.BoxGeometry(doorW + 0.34, 0.14, 0.56)), concreteMat);
      doorStep.position.set(doorX, 0.05, 0.3);

      // Sağ: ikinci vitrin + toplanmış kepenk
      const shutW = signW * 0.24;
      const shutX = signW * 0.35;
      addWindow(shutX, shutW);
      const shutterLip = new THREE.Mesh(track(new THREE.BoxGeometry(shutW + 0.08, 0.24, 0.22)), shutterMat);
      shutterLip.position.set(shutX, 2.52, 0.1);

      storefrontGroup.add(
        signBoard,
        awning,
        awningLip,
        doorFrame,
        doorLeaf,
        doorGlass,
        doorKick,
        doorHandle,
        doorStep,
        shutterLip
      );

      if (isBarber) {
        // Iconic rotating red-white-blue barber pole + towel/cologne shelf mounted beside storefront
        const poleMount = new THREE.Group();
        poleMount.position.set(-signW * 0.52, 2.05, 0.32);
        const capGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12));
        const topCap = new THREE.Mesh(capGeo, darkMetalMat);
        topCap.position.y = 0.44;
        const botCap = new THREE.Mesh(capGeo, darkMetalMat);
        botCap.position.y = -0.44;
        const cyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.095, 0.82, 16)), barberPoleMat);
        barberPoleMeshes.push(cyl);
        poleMount.add(cyl, topCap, botCap);
        const shelfLedge = new THREE.Mesh(track(new THREE.BoxGeometry(winW * 0.88, 0.1, 0.42)), darkWoodMat);
        shelfLedge.position.set(winX, 0.72, 0.32);
        const cologneMat = sharedMat({ color: 0x38bdf8, roughness: 0.2, metalness: 0.35 });
        const towelStackMat = sharedMat({ color: 0xf8fafc, roughness: 0.9 });
        for (let bi = 0; bi < 3; bi++) {
          const bottle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.075, 0.28, 8)), cologneMat);
          bottle.position.set(winX - 0.58 + bi * 0.28, 0.9, 0.32);
          storefrontGroup.add(bottle);
        }
        for (let ti = 0; ti < 2; ti++) {
          const tw = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.14, 0.28)), towelStackMat);
          tw.position.set(winX + 0.48, 0.84 + ti * 0.15, 0.32);
          storefrontGroup.add(tw);
        }
        storefrontGroup.add(poleMount, shelfLedge);
      } else if (isGrocery || upperTitle.includes('MARKET')) {
        // Rich wooden Turkish manav produce crates with rounded piled produce + stacked water pack pallet
        const fruitMats = [fruitOrangeMat, fruitRedMat, fruitGreenMat, fruitYellowMat];
        const sphereGeo = track(new THREE.SphereGeometry(0.11, 7, 6));
        for (let ci = 0; ci < 3; ci++) {
          const cx = -signW * 0.36 + ci * 1.08;
          const crate = new THREE.Mesh(track(new THREE.BoxGeometry(0.96, 0.5, 0.68)), crateWoodMat);
          crate.position.set(cx, 0.25, 0.62);
          crate.rotation.x = 0.08;
          const fm = fruitMats[ci % fruitMats.length];
          for (let fx = -1; fx <= 1; fx++) {
            for (let fz = -1; fz <= 0; fz++) {
              const fruit = new THREE.Mesh(sphereGeo, fm);
              fruit.position.set(cx + fx * 0.24, 0.56 + (fx === 0 ? 0.06 : 0), 0.56 + fz * -0.18);
              storefrontGroup.add(fruit);
            }
          }
          storefrontGroup.add(crate);
        }
        // Water jug display pack on low sidewalk pallet
        const jugMat = sharedMat({ color: 0x7dd3fc, roughness: 0.18, metalness: 0.1 });
        const pallet = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.1, 0.62)), crateWoodMat);
        pallet.position.set(signW * 0.35, 0.05, 0.58);
        storefrontGroup.add(pallet);
        for (let ji = 0; ji < 3; ji++) {
          const jug = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.12, 0.36, 8)), jugMat);
          jug.position.set(signW * 0.35 - 0.28 + ji * 0.28, 0.28, 0.58);
          storefrontGroup.add(jug);
        }
      } else if (upperTitle.includes('FIRIN') || upperTitle.includes('PASTANE') || upperTitle.includes('BÖREK')) {
        // Wooden bakery rack filled with golden loaves, simit rings & pastry box
        const rackBase = new THREE.Mesh(track(new THREE.BoxGeometry(winW * 0.88, 0.72, 0.54)), warmWoodMat);
        rackBase.position.set(winX, 0.36, 0.44);
        const crustMat = sharedMat({ color: 0xb45309, roughness: 0.78 });
        const goldenMat = sharedMat({ color: 0xd97706, roughness: 0.72 });
        const glassCase = new THREE.Mesh(track(new THREE.BoxGeometry(winW * 0.84, 0.56, 0.48)), glassTintMat);
        glassCase.position.set(winX, 1.0, 0.44);
        storefrontGroup.add(rackBase, glassCase);
        for (let li = 0; li < 4; li++) {
          const loaf = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.1, 0.26, 4, 7)), li % 2 === 0 ? goldenMat : crustMat);
          loaf.rotation.z = Math.PI / 2;
          loaf.position.set(winX - winW * 0.28 + li * (winW * 0.19), 0.86, 0.44);
          storefrontGroup.add(loaf);
        }
        for (let si = 0; si < 3; si++) {
          const simit = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.036, 6, 12)), goldenMat);
          simit.rotation.x = Math.PI / 2;
          simit.position.set(winX - 0.5 + si * 0.36, 1.12, 0.44);
          storefrontGroup.add(simit);
        }
      } else if (upperTitle.includes('MODA') || upperTitle.includes('TEKSTİL') || upperTitle.includes('TERZİ')) {
        // Boutique garment display rack + storefront mannequin torso under awning
        const rackBar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, winW * 0.74, 8)), chromeMat);
        rackBar.rotation.z = Math.PI / 2;
        rackBar.position.set(winX, 1.48, 0.55);
        const legGeo = track(new THREE.BoxGeometry(0.05, 1.48, 0.34));
        const rLegL = new THREE.Mesh(legGeo, chromeMat);
        rLegL.position.set(winX - winW * 0.35, 0.74, 0.55);
        const rLegR = rLegL.clone();
        rLegR.position.x = winX + winW * 0.35;
        const garCols = [0x1d4ed8, 0xdc2626, 0x0f172a, 0xf59e0b];
        for (let gi = 0; gi < 4; gi++) {
          const coat = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.32, 0.76, 0.22)),
            sharedMat({ color: garCols[gi % garCols.length], roughness: 0.72 })
          );
          coat.position.set(winX - winW * 0.24 + gi * (winW * 0.16), 1.04, 0.55);
          storefrontGroup.add(coat);
        }
        const manBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.22, 0.08, 10)), chromeMat);
        manBase.position.set(signW * 0.35, 0.04, 0.55);
        const manTorso = new THREE.Mesh(
          track(new THREE.CapsuleGeometry(0.16, 0.56, 5, 8)),
          sharedMat({ color: 0xe2e8f0, roughness: 0.5 })
        );
        manTorso.position.set(signW * 0.35, 0.92, 0.55);
        const manStand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6)), chromeMat);
        manStand.position.set(signW * 0.35, 0.36, 0.55);
        storefrontGroup.add(rackBar, rLegL, rLegR, manBase, manTorso, manStand);
      } else if (upperTitle.includes('PET SHOP') || upperTitle.includes('KUŞÇU')) {
        // Sidewalk birdcage stand + burlap birdseed sacks
        const cageStand = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.62, 0.56)), darkWoodMat);
        cageStand.position.set(winX - 0.35, 0.31, 0.54);
        const cageWire = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.76, 0.78, 0.48)),
          sharedMat({ color: 0xfbbf24, metalness: 0.65, roughness: 0.3, wireframe: true })
        );
        cageWire.position.set(winX - 0.35, 1.01, 0.54);
        const miniBird = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.12, 8, 8)),
          sharedMat({ color: 0x38bdf8, roughness: 0.45 })
        );
        miniBird.position.set(winX - 0.35, 0.94, 0.54);
        const sackMat = sharedMat({ color: 0xd97706, roughness: 0.9 });
        const sack = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.72, 0.44)), sackMat);
        sack.position.set(winX + 0.55, 0.36, 0.56);
        storefrontGroup.add(cageStand, cageWire, miniBird, sack);
      } else if (upperTitle.includes('GARAJ') || upperTitle.includes('TAMİR') || upperTitle.includes('MODİFİYE')) {
        // Stacked motorcycle/car tires + red steel oil drum + helmet display pedestal
        const tireMat = sharedMat({ color: 0x111827, roughness: 0.92 });
        const tireGeo = track(new THREE.TorusGeometry(0.32, 0.12, 7, 14));
        for (let ti = 0; ti < 3; ti++) {
          const tire = new THREE.Mesh(tireGeo, tireMat);
          tire.rotation.x = Math.PI / 2;
          tire.position.set(winX - 0.45, 0.12 + ti * 0.24, 0.58);
          storefrontGroup.add(tire);
        }
        const drum = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.28, 0.28, 0.86, 12)),
          sharedMat({ color: 0xdc2626, roughness: 0.36, metalness: 0.48 })
        );
        drum.position.set(winX + 0.45, 0.43, 0.58);
        const helmetDisp = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.18, 10, 8)),
          sharedMat({ color: 0xf97316, metalness: 0.55, roughness: 0.2 })
        );
        helmetDisp.position.set(winX + 0.45, 1.04, 0.58);
        storefrontGroup.add(drum, helmetDisp);
      } else if (isCafe) {
        // Authentic Turkish kıraathane sidewalk tea table with two tabure stools & brass tray
        const tTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.08, 0.84)), warmWoodMat);
        tTop.position.set(winX, 0.68, 0.68);
        const tLeg = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.68, 0.12)), darkMetalMat);
        tLeg.position.set(winX, 0.34, 0.68);
        const tray = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.22, 0.18, 0.03, 12)),
          sharedMat({ color: 0xf59e0b, metalness: 0.8, roughness: 0.24 })
        );
        tray.position.set(winX, 0.74, 0.68);
        [-0.65, 0.65].forEach((sx) => {
          const stool = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.42, 0.36)), darkWoodMat);
          stool.position.set(winX + sx, 0.21, 0.68);
          storefrontGroup.add(stool);
        });
        storefrontGroup.add(tTop, tLeg, tray);
      } else {
        // General shop display rack (Eczane, Kasap, Nalbur, Kırtasiye, etc.) with colorful visible stock
        const shelf = new THREE.Mesh(track(new THREE.BoxGeometry(winW * 0.82, 0.76, 0.46)), warmWoodMat);
        shelf.position.set(winX, 0.38, 0.44);
        const packCols = upperTitle.includes('ECZANE')
          ? [0x10b981, 0xf8fafc, 0x38bdf8]
          : upperTitle.includes('KASAP')
          ? [0xdc2626, 0xfef2f2, 0xb91c1c]
          : [0xf59e0b, 0x3b82f6, 0xef4444];
        for (let pi = 0; pi < 3; pi++) {
          const pack = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.42, 0.34, 0.34)),
            sharedMat({ color: packCols[pi % packCols.length], roughness: 0.46 })
          );
          pack.position.set(winX - 0.52 + pi * 0.52, 0.93, 0.44);
          storefrontGroup.add(pack);
        }
        storefrontGroup.add(shelf);
      }

      const f = opts.sign.face;
      if (f === 'south') {
        storefrontGroup.position.set(0, 0, opts.d * 0.5);
      } else if (f === 'north') {
        storefrontGroup.position.set(0, 0, -opts.d * 0.5);
        storefrontGroup.rotation.y = Math.PI;
      } else if (f === 'east') {
        storefrontGroup.position.set(opts.w * 0.5, 0, 0);
        storefrontGroup.rotation.y = Math.PI / 2;
      } else {
        storefrontGroup.position.set(-opts.w * 0.5, 0, 0);
        storefrontGroup.rotation.y = -Math.PI / 2;
      }
      bGroup.add(storefrontGroup);
    }

    group.add(bGroup);
    staticRoots.push(bGroup);
    colliders.push({
      minX: opts.x - opts.w * 0.5,
      maxX: opts.x + opts.w * 0.5,
      minZ: opts.z - opts.d * 0.5,
      maxZ: opts.z + opts.d * 0.5,
      maxY: opts.h,
      tag: opts.tag,
    });
  };

  // --- NW BLOCK: Yıldız Bakkal, Moda Tekstil, Apartments ---
  addBuilding({
    x: -24,
    z: -24,
    w: 11,
    d: 9,
    h: 9.5,
    colorHex: '#e7d3b4',
    balconySide: 'north',
    sign: { title: 'YILDIZ BAKKAL', subtitle: 'GIDA · EKMEK · MANAV', bg: '#b91c1c', fg: '#fef08a', face: 'south' },
    tag: 'bakkal',
  });
  addBuilding({
    x: -14,
    z: -33,
    w: 9,
    d: 9,
    h: 11,
    colorHex: '#cbd5e1',
    balconySide: 'east',
    sign: { title: 'MODA TEKSTİL', subtitle: 'KIYAFET & KASK MAĞAZASI', bg: '#1e3a8a', fg: '#f8fafc', face: 'east' },
    tag: 'clothes',
  });
  addBuilding({
    x: -35,
    z: -24,
    w: 11,
    d: 9,
    h: 8.5,
    colorHex: '#f5e6cf',
    balconySide: 'north',
    sign: { title: 'EKMEK FIRINI', subtitle: 'TAZE EKMEK · SİMİT · BÖREK', bg: '#9a3412', fg: '#fef3c7', face: 'south' },
    tag: 'firin',
  });
  addBuilding({
    x: -24,
    z: -34,
    w: 10.5,
    d: 9,
    h: 12.2,
    colorHex: '#e2dcd2',
    balconySide: 'north',
  });
  addBuilding({
    x: -34,
    z: -34,
    w: 10,
    d: 10,
    h: 13.5,
    colorHex: '#d6ccc2',
    balconySide: 'west',
  });

  // --- NE BLOCK: Çınar Kıraathanesi, Makas Berber, Şifa Eczanesi, Apartments (yan yana) ---
  addBuilding({
    x: 24,
    z: -26,
    w: 12,
    d: 9,
    h: 8,
    colorHex: '#d4c3a3',
    roofType: 'pitched',
    sign: { title: 'ÇINAR KIRAATHANESİ', subtitle: 'TAZE ÇAY · SOHBET · İŞ İLANI', bg: '#14532d', fg: '#fde047', face: 'south' },
    tag: 'kahvehane',
  });
  addBuilding({
    x: 34,
    z: -16,
    w: 8.5,
    d: 8.5,
    h: 10,
    colorHex: '#e2e8f0',
    sign: { title: 'MAKAS BERBER', subtitle: 'ERKEK KUAFÖRÜ', bg: '#0f172a', fg: '#38bdf8', face: 'west' },
  });
  addBuilding({
    x: 34,
    z: -26.25,
    w: 8.5,
    d: 9.2,
    h: 9.2,
    colorHex: '#ecfdf5',
    sign: { title: 'ŞİFA ECZANESİ', subtitle: 'SAĞLIK · İLAÇ · BAKIM', bg: '#047857', fg: '#ecfdf5', face: 'east' },
    tag: 'eczane',
  });
  addBuilding({
    x: 16,
    z: -35,
    w: 9,
    d: 9,
    h: 14,
    colorHex: '#cbd5e1',
    balconySide: 'west',
  });
  addBuilding({
    x: 25,
    z: -35.5,
    w: 9.2,
    d: 9,
    h: 11.5,
    colorHex: '#dfd3c3',
    balconySide: 'north',
  });
  addBuilding({
    x: 34,
    z: -36,
    w: 8.5,
    d: 8.0,
    h: 6.5,
    colorHex: '#fce7f3',
    sign: { title: 'MAHALLE PET SHOP', subtitle: 'KÜMES · GÜVERCİN · YEM', bg: '#be185d', fg: '#fef08a', face: 'east' },
    tag: 'petshop',
  });

  // --- SW BLOCK: Yılmaz Nalbur, Usta Tamirci & Garaj, Mahalle Petrol (yan yana) ---
  addBuilding({
    x: -37.75,
    z: 20,
    w: 8.5,
    d: 9,
    h: 7.5,
    colorHex: '#cbd5e1',
    sign: { title: 'YILMAZ NALBUR', subtitle: 'BOYA · HIRDAVAT · ALET', bg: '#b45309', fg: '#fef3c7', face: 'north' },
    tag: 'nalbur',
  });
  addBuilding({
    x: -28,
    z: 20,
    w: 11,
    d: 9,
    h: 7.5,
    colorHex: '#94a3b8',
    sign: { title: 'USTA GARAJ & MODİFİYE', subtitle: 'MOTOSİKLET SATIŞ · TAMİR', bg: '#ea580c', fg: '#ffffff', face: 'north' },
    tag: 'garage',
  });

  // Gas Station Canopy + Pumps (Mahalle Petrol) at (-22, 34)
  const canopyGroup = new THREE.Group();
  canopyGroup.position.set(-22, 0.08, 34);
  const canopyRoof = new THREE.Mesh(
    track(new THREE.BoxGeometry(11, 0.65, 7)),
    track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }))
  );
  canopyRoof.position.y = 4.2;
  canopyRoof.castShadow = true;
  canopyGroup.add(canopyRoof);

  const canopySignTex = track(
    createShopSignTexture('MAHALLE PETROL', '7/24 AKARYAKIT', '#b91c1c', '#ffffff', maxAnisotropy)
  );
  const canopyTrim = new THREE.Mesh(
    track(new THREE.BoxGeometry(11.1, 0.7, 0.2)),
    track(new THREE.MeshStandardMaterial({ map: canopySignTex, roughness: 0.4 }))
  );
  canopyTrim.position.set(0, 4.2, -3.55);
  canopyGroup.add(canopyTrim);

  [-3.8, 3.8].forEach((px) => {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 4.2, 0.45)), darkMetalMat);
    pillar.position.set(px, 2.1, 0);
    pillar.castShadow = true;
    canopyGroup.add(pillar);
    colliders.push({ minX: -22 + px - 0.34, maxX: -22 + px + 0.34, minZ: 34 - 0.34, maxZ: 34 + 0.34, maxY: 4.2, tag: 'petrol_pillar' });
  });

  [-1.5, 1.5].forEach((px) => {
    const pump = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.75, 1.65, 0.55)),
      track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }))
    );
    pump.position.set(px, 0.82, 0);
    pump.castShadow = true;
    canopyGroup.add(pump);
    colliders.push({ minX: -22 + px - 0.5, maxX: -22 + px + 0.5, minZ: 34 - 0.4, maxZ: 34 + 0.4, maxY: 1.7 });
  });
  group.add(canopyGroup);

  // --- SE BLOCK: Köşe Pastane, Mahalle Market & Lezzet Kasabı (yan yana) ---
  addBuilding({
    x: 13.5,
    z: 18,
    w: 10,
    d: 8.5,
    h: 7.8,
    colorHex: '#fde8e8',
    sign: { title: 'KÖŞE PASTANE', subtitle: 'BÖREK · POĞAÇA · TATLI', bg: '#9d174d', fg: '#fef3c7', face: 'north' },
    tag: 'pastane',
  });
  addBuilding({
    x: 24,
    z: 18,
    w: 11,
    d: 8.5,
    h: 10,
    colorHex: '#f1e3d3',
    balconySide: 'north',
    sign: { title: 'MAHALLE MARKET', subtitle: 'UYGUN FİYAT · TESLİMAT', bg: '#0369a1', fg: '#ffffff', face: 'north' },
    tag: 'market',
  });
  addBuilding({
    x: 34.5,
    z: 18,
    w: 10,
    d: 8.5,
    h: 8.6,
    colorHex: '#fee2e2',
    sign: { title: 'LEZZET KASABI', subtitle: 'GÜNLÜK ET · SUCUK · IZGARA', bg: '#991b1b', fg: '#fef08a', face: 'north' },
    tag: 'kasap',
  });

  // Open plaza space cleared (no fountain or obstacles)

  // --- 6 PURCHASABLE HOUSES (Zero Z-Fighting Rooftops + Solid Parapets + Detailed Coops + Anatomical Pigeons) ---
  const houseColors = ['#fef3c7', '#fde68a', '#e0f2fe', '#fed7aa', '#ede9fe', '#dbeafe'];
  const birdBeakMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 }));
  const birdCereMat = track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 }));
  const birdEyeMat = track(new THREE.MeshBasicMaterial({ color: 0x090d16 }));
  const birdLegMat = track(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.55 }));
  const woodCoopMat = track(new THREE.MeshStandardMaterial({ map: woodPlankTex, color: 0xd97706, roughness: 0.82 }));
  const coopTrimMat = track(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 }));
  const wireMeshMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.45,
      metalness: 0.6,
      transparent: true,
      opacity: 0.52,
    })
  );
  const feedGrainMat = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.88 }));
  const coopDarkInteriorMat = track(new THREE.MeshBasicMaterial({ color: 0x110b07 }));
  const drinkerBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  const drinkerWaterMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.15, metalness: 0.25 }));
  const solarGlassMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.65 })
  );
  const coopLanternMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 1.4, roughness: 0.3 })
  );

  // Shared anatomical pigeon geometries (constructed ONCE for all 48 birds = minimal VRAM & draw setup)
  const birdBodyGeo = track(
    buildLoftedBody(
      [
        { z: -0.155, yCenter: 0.0, rx: 0.032, ry: 0.024, power: 2.2 },
        { z: -0.075, yCenter: 0.015, rx: 0.068, ry: 0.056, power: 2.1, topPinch: 0.85 },
        { z: 0.015, yCenter: 0.022, rx: 0.088, ry: 0.076, power: 2.1, topPinch: 0.88, bottomFlat: 0.72 },
        { z: 0.095, yCenter: 0.038, rx: 0.074, ry: 0.066, power: 2.1, bottomFlat: 0.78 },
        { z: 0.135, yCenter: 0.065, rx: 0.044, ry: 0.044, power: 2.0 },
      ],
      12
    )
  );
  const birdNeckGeo = track(
    buildLoftedBody(
      [
        { z: -0.025, yCenter: -0.01, rx: 0.044, ry: 0.048, power: 2.0 },
        { z: 0.012, yCenter: 0.038, rx: 0.036, ry: 0.038, power: 2.0 },
      ],
      10
    )
  );
  const birdHeadGeo = track(
    buildLoftedBody(
      [
        { z: -0.032, yCenter: 0.0, rx: 0.034, ry: 0.036, power: 2.0 },
        { z: 0.004, yCenter: 0.006, rx: 0.038, ry: 0.04, power: 2.0 },
        { z: 0.036, yCenter: 0.002, rx: 0.024, ry: 0.025, power: 2.0 },
      ],
      10
    )
  );
  const birdBeakGeo = track(new THREE.ConeGeometry(0.011, 0.042, 6));
  const birdCereGeo = track(new THREE.SphereGeometry(0.013, 6, 5));
  const birdEyeGeo = track(new THREE.SphereGeometry(0.0075, 6, 6));
  const birdTailGeo = track(
    buildLoftedBody(
      [
        { z: -0.175, yCenter: -0.012, rx: 0.064, ry: 0.009, power: 2.4 },
        { z: -0.08, yCenter: 0.0, rx: 0.042, ry: 0.011, power: 2.3 },
        { z: 0.0, yCenter: 0.008, rx: 0.026, ry: 0.01, power: 2.2 },
      ],
      8
    )
  );
  // Sculpted aerofoil wings anchored at shoulder X=0 extending outward (-X left, +X right)
  const makeWingGeo = (side: -1 | 1) => {
    const g = new THREE.BoxGeometry(0.24, 0.016, 0.13, 4, 1, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i);
      const spanFrac = Math.min(1, Math.abs(lx + 0.12) / 0.24);
      // Taper chord & camber wingtip backward (-Z) and downward slightly
      p.setX(i, side * (lx + 0.12));
      p.setZ(i, p.getZ(i) * (1 - spanFrac * 0.48) - spanFrac * 0.065);
      p.setY(i, p.getY(i) * (1 - spanFrac * 0.35) + Math.sin(spanFrac * Math.PI) * 0.016);
    }
    g.computeVertexNormals();
    return track(g);
  };
  const birdWingLGeo = makeWingGeo(-1);
  const birdWingRGeo = makeWingGeo(1);
  const birdLegGeo = track(new THREE.CylinderGeometry(0.007, 0.006, 0.095, 6));

  interface BirdSlotRig {
    root: THREE.Group;
    bodyPivot: THREE.Group;
    head: THREE.Group;
    wingL: THREE.Group;
    wingR: THREE.Group;
    legL: THREE.Mesh;
    legR: THREE.Mesh;
    tail: THREE.Mesh;
    bodyMat: THREE.MeshStandardMaterial;
    wingMat: THREE.MeshStandardMaterial;
    neckMat: THREE.MeshStandardMaterial;
    tailMat: THREE.MeshStandardMaterial;
    homeX: number;
    homeZ: number;
    phase: number;
  }

  // Shared procedural Turkish woven rug texture + interior furniture materials/geometries
  const rugTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 172);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, 216, 152);
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.moveTo(128, 36);
    ctx.lineTo(188, 96);
    ctx.lineTo(128, 156);
    ctx.lineTo(68, 96);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(128, 96, 18, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return track(tex);
  })();
  const rugMat = track(new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.92 }));
  const interiorParquetMat = track(
    new THREE.MeshStandardMaterial({ map: woodPlankTex, color: 0xe7c89b, roughness: 0.72 })
  );
  const interiorWallMat = track(new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.9 }));
  const interiorCeilingMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 }));
  const interiorTrimMat = track(new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.78 }));
  const interiorDoorMat = track(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 }));
  const interiorSofaMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }));
  const interiorCushionMat = track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }));
  const interiorCounterMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.52 }));
  const interiorCounterTopMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.2 }));
  const interiorBedSheetMat = track(new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.86 }));
  const interiorBlanketMat = track(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.85 }));
  const interiorTvScreenMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x1d4ed8, emissiveIntensity: 0.45, roughness: 0.2 })
  );
  const interiorBulbMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 2.0, roughness: 0.2 })
  );
  const interiorFrameArtMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 }));
  const doorMatRug = track(new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.92 }));

  const sharedInteriorFloorGeo = track(new THREE.PlaneGeometry(11.4, 9.4));
  const sharedRugGeo = track(new THREE.BoxGeometry(3.4, 0.018, 2.3));
  const sharedSillGeo = track(new THREE.BoxGeometry(2.65, 0.024, 0.68));
  const sharedDoormatGeo = track(new THREE.BoxGeometry(1.45, 0.02, 0.62));
  const sharedDoorLeafGeo = track(new THREE.BoxGeometry(1.36, 2.86, 0.07));
  const sharedDoorHandleGeo = track(new THREE.BoxGeometry(0.14, 0.04, 0.14));

  // Shared materials & geometries for expanded 15.6m x 13.4m realistic organized rooftop terraces
  const roofDeckWoodMat = track(
    new THREE.MeshStandardMaterial({ map: woodPlankTex, color: 0xc28550, roughness: 0.76 })
  );
  const roofGlassRailMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  const roofPlanterMat = track(new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.85 }));
  const roofFoliageMat = track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.88 }));
  const roofFlowerMat = track(new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.7 }));
  const roofAcMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }));
  const roofPennantMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65, side: THREE.DoubleSide })
  );
  const roofLanternMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.8,
      roughness: 0.25,
    })
  );
  lampEmissives.push(roofLanternMat);

  const roofCorniceGeo = track(new THREE.BoxGeometry(15.6, 0.26, 13.4));
  const roofTileFloorGeo = track(scaleBoxUVsWorld(new THREE.BoxGeometry(14.9, 0.04, 12.7), 14.9, 0.04, 12.7, 1.4));
  const roofCorbelGeo = track(new THREE.BoxGeometry(0.28, 0.34, 1.65));
  const roofCorbelSideGeo = track(new THREE.BoxGeometry(1.65, 0.34, 0.28));
  const roofDwarfLRGeo = track(new THREE.BoxGeometry(0.28, 0.42, 12.9));
  const roofDwarfFBGeo = track(new THREE.BoxGeometry(15.1, 0.42, 0.28));
  const roofCopingLRGeo = track(new THREE.BoxGeometry(0.36, 0.06, 12.98));
  const roofCopingFBGeo = track(new THREE.BoxGeometry(15.18, 0.06, 0.36));
  const roofRailGlassLRGeo = track(new THREE.BoxGeometry(0.03, 0.44, 14.5));
  const roofRailGlassFBGeo = track(new THREE.BoxGeometry(14.5, 0.44, 0.03));
  const roofHandrailLRGeo = track(new THREE.BoxGeometry(0.07, 0.05, 14.9));
  const roofHandrailFBGeo = track(new THREE.BoxGeometry(14.9, 0.05, 0.07));
  const roofCornerPillarGeo = track(new THREE.BoxGeometry(0.46, 1.06, 0.46));
  const roofStanchionGeo = track(new THREE.BoxGeometry(0.06, 0.54, 0.06));
  const roofBollardCapGeo = track(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 10));
  const roofBollardGlobeGeo = track(new THREE.SphereGeometry(0.12, 10, 8));
  const roofPlanterBoxGeo = track(new THREE.BoxGeometry(1.3, 0.38, 0.52));
  const roofShrubGeo = track(new THREE.DodecahedronGeometry(0.26, 0));
  const roofFlowerGeo = track(new THREE.SphereGeometry(0.075, 6, 5));

  const doors: InteractiveDoor[] = [];
  const doorbells: InteractiveDoorbell[] = [];
  const benches: InteractiveBench[] = [];
  const apartments: EnterableApartment[] = [];
  const interactiveNpcs: InteractiveNpcInstance[] = [];

  const houseVisuals: Record<
    string,
    {
      x: number;
      z: number;
      bodyMesh: THREE.Mesh;
      lanternGroup: THREE.Group;
      standMesh: THREE.Mesh;
      coopGroup: THREE.Group;
      birdSlots: BirdSlotRig[];
      feedPulseTimer: number;
    }
  > = {};

  HOUSES.forEach((hSpec, idx) => {
    const bodyMat = track(getFacadeMat(houseColors[idx % houseColors.length], true).clone());
    const hbGroup = new THREE.Group();
    const hbBaseY = 0.08;
    hbGroup.position.set(hSpec.position.x, hbBaseY, hSpec.position.z);
    const hHeight = hSpec.roofHeight;
    const faceSouth = hSpec.spawnPos.z > hSpec.position.z;
    const frontSign = faceSouth ? 1 : -1;
    const backSign = -frontSign;

    // --- HOLLOW 4-WALL EXTERIOR SHELL WITH 2.7m WIDE WALK-IN FRONT DOORWAY ---
    const sideWallGeo = track(new THREE.BoxGeometry(0.45, hHeight, 10));
    const backWallGeo = track(new THREE.BoxGeometry(11.1, hHeight, 0.45));
    const frontPierGeo = track(new THREE.BoxGeometry(4.2, hHeight, 0.45));
    const lintelH = Math.max(0.8, hHeight - 2.95);
    const frontLintelGeo = track(new THREE.BoxGeometry(2.7, lintelH, 0.45));

    const wLeft = new THREE.Mesh(sideWallGeo, bodyMat);
    wLeft.position.set(-5.775, hHeight * 0.5, 0);
    wLeft.castShadow = true;
    wLeft.receiveShadow = true;

    const wRight = new THREE.Mesh(sideWallGeo, bodyMat);
    wRight.position.set(5.775, hHeight * 0.5, 0);
    wRight.castShadow = true;
    wRight.receiveShadow = true;

    const wBack = new THREE.Mesh(backWallGeo, bodyMat);
    wBack.position.set(0, hHeight * 0.5, backSign * 4.775);
    wBack.castShadow = true;
    wBack.receiveShadow = true;

    const wFrontL = new THREE.Mesh(frontPierGeo, bodyMat);
    wFrontL.position.set(-3.45, hHeight * 0.5, frontSign * 4.775);
    wFrontL.castShadow = true;
    wFrontL.receiveShadow = true;

    const wFrontR = new THREE.Mesh(frontPierGeo, bodyMat);
    wFrontR.position.set(3.45, hHeight * 0.5, frontSign * 4.775);
    wFrontR.castShadow = true;
    wFrontR.receiveShadow = true;

    const wLintel = new THREE.Mesh(frontLintelGeo, bodyMat);
    wLintel.position.set(0, 2.95 + lintelH * 0.5, frontSign * 4.775);
    wLintel.castShadow = true;
    wLintel.receiveShadow = true;

    hbGroup.add(wLeft, wRight, wBack, wFrontL, wFrontR, wLintel);

    // Split plinth around doorway so player walks straight in cleanly without a step bump
    const plinthLRGeo = track(new THREE.BoxGeometry(0.56, 0.44, 10.28));
    const plinthBackGeo = track(new THREE.BoxGeometry(12.28, 0.44, 0.56));
    const plinthFrontGeo = track(new THREE.BoxGeometry(4.78, 0.44, 0.56));
    const pLBase = new THREE.Mesh(plinthLRGeo, concreteMat);
    pLBase.position.set(-5.86, 0.22, 0);
    const pRBase = new THREE.Mesh(plinthLRGeo, concreteMat);
    pRBase.position.set(5.86, 0.22, 0);
    const pBBase = new THREE.Mesh(plinthBackGeo, concreteMat);
    pBBase.position.set(0, 0.22, backSign * 4.86);
    const pFLBase = new THREE.Mesh(plinthFrontGeo, concreteMat);
    pFLBase.position.set(-3.75, 0.22, frontSign * 4.86);
    const pFRBase = new THREE.Mesh(plinthFrontGeo, concreteMat);
    pFRBase.position.set(3.75, 0.22, frontSign * 4.86);
    const doorSill = new THREE.Mesh(sharedSillGeo, concreteMat);
    doorSill.position.set(0, 0.012, frontSign * 4.775);
    const doorMat = new THREE.Mesh(sharedDoormatGeo, doorMatRug);
    doorMat.position.set(0, 0.022, frontSign * 4.25);

    // Exterior Turkish House Upgrades: Porch Canopy, Warm Wall Lanterns & Flower Boxes (no Z-fighting)
    const canopyRoofMat = track(new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0x9f2c24 : 0x1e4e5f, roughness: 0.72 }));
    const porchCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.14, 1.45)), canopyRoofMat);
    porchCanopy.position.set(0, 3.18, frontSign * 5.65);
    porchCanopy.rotation.x = frontSign * 0.18;
    porchCanopy.castShadow = true;
    const canopyPostGeo = track(new THREE.BoxGeometry(0.11, 3.1, 0.11));
    const canopyPostL = new THREE.Mesh(canopyPostGeo, darkMetalMat);
    canopyPostL.position.set(-1.55, 1.55, frontSign * 6.22);
    const canopyPostR = new THREE.Mesh(canopyPostGeo, darkMetalMat);
    canopyPostR.position.set(1.55, 1.55, frontSign * 6.22);

    const porchLanternMat = track(new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.85, roughness: 0.35 }));
    const lanternGeo = track(new THREE.BoxGeometry(0.22, 0.28, 0.22));
    const lanternL = new THREE.Mesh(lanternGeo, porchLanternMat);
    lanternL.position.set(-1.72, 2.38, frontSign * 5.14);
    const lanternR = new THREE.Mesh(lanternGeo, porchLanternMat);
    lanternR.position.set(1.72, 2.38, frontSign * 5.14);

    // Side decorative stone cornices & window flower boxes
    const flowerBoxMat = track(new THREE.MeshStandardMaterial({ color: 0x7c3f24, roughness: 0.88 }));
    const flowerBloomMat = track(new THREE.MeshStandardMaterial({ color: idx % 3 === 0 ? 0xef4444 : idx % 3 === 1 ? 0xec4899 : 0xfacc15, roughness: 0.8 }));
    [-3.45, 3.45].forEach((fx) => {
      const box = new THREE.Mesh(track(new THREE.BoxGeometry(1.45, 0.22, 0.32)), flowerBoxMat);
      box.position.set(fx, 1.05, frontSign * 5.18);
      const bloom = new THREE.Mesh(track(new THREE.BoxGeometry(1.28, 0.16, 0.24)), flowerBloomMat);
      bloom.position.set(fx, 1.24, frontSign * 5.18);
      const awning = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.1, 0.72)), canopyRoofMat);
      awning.position.set(fx, 2.86, frontSign * 5.3);
      awning.rotation.x = frontSign * 0.28;
      hbGroup.add(box, bloom, awning);
    });

    hbGroup.add(pLBase, pRBase, pBBase, pFLBase, pFRBase, doorSill, doorMat, porchCanopy, canopyPostL, canopyPostR, lanternL, lanternR);

    // --- INTERIOR FINISHES (Parquet Floor, Cream Plaster Walls, Ceiling, Open Wooden Door, Pendant Lamp) ---
    const intFloor = new THREE.Mesh(sharedInteriorFloorGeo, interiorParquetMat);
    intFloor.rotation.x = -Math.PI / 2;
    intFloor.position.set(0, 0.01, 0);
    intFloor.receiveShadow = true;

    const intWallH = hHeight - 0.16;
    const intSideGeo = track(new THREE.BoxGeometry(0.06, intWallH, 9.08));
    const intBackGeo = track(new THREE.BoxGeometry(11.08, intWallH, 0.06));
    const intFrontPierGeo = track(new THREE.BoxGeometry(4.18, intWallH, 0.06));
    const intLintelGeo = track(new THREE.BoxGeometry(2.72, Math.max(0.65, intWallH - 2.95), 0.06));

    const iwL = new THREE.Mesh(intSideGeo, interiorWallMat);
    iwL.position.set(-5.52, intWallH * 0.5, 0);
    const iwR = new THREE.Mesh(intSideGeo, interiorWallMat);
    iwR.position.set(5.52, intWallH * 0.5, 0);
    const iwB = new THREE.Mesh(intBackGeo, interiorWallMat);
    iwB.position.set(0, intWallH * 0.5, backSign * 4.52);
    const iwFL = new THREE.Mesh(intFrontPierGeo, interiorWallMat);
    iwFL.position.set(-3.44, intWallH * 0.5, frontSign * 4.52);
    const iwFR = new THREE.Mesh(intFrontPierGeo, interiorWallMat);
    iwFR.position.set(3.44, intWallH * 0.5, frontSign * 4.52);
    const iwLintel = new THREE.Mesh(intLintelGeo, interiorWallMat);
    iwLintel.position.set(0, 2.95 + Math.max(0.65, intWallH - 2.95) * 0.5, frontSign * 4.52);

    const intCeil = new THREE.Mesh(track(new THREE.BoxGeometry(11.1, 0.12, 9.1)), interiorCeilingMat);
    intCeil.position.set(0, hHeight - 0.06, 0);

    // Baseboard trim along interior walls
    const bbSide = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.16, 9.04)), interiorTrimMat);
    bbSide.position.set(-5.49, 0.08, 0);
    const bbSideR = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.16, 9.04)), interiorTrimMat);
    bbSideR.position.set(5.49, 0.08, 0);
    const bbBack = new THREE.Mesh(track(new THREE.BoxGeometry(11.02, 0.16, 0.08)), interiorTrimMat);
    bbBack.position.set(0, 0.08, backSign * 4.49);

    // Door frame + open wooden entry door leaf swung flat into foyer left pier
    const jambGeo = track(new THREE.BoxGeometry(0.14, 2.98, 0.52));
    const jambL = new THREE.Mesh(jambGeo, interiorTrimMat);
    jambL.position.set(-1.35, 1.49, frontSign * 4.775);
    const jambR = new THREE.Mesh(jambGeo, interiorTrimMat);
    jambR.position.set(1.35, 1.49, frontSign * 4.775);
    const jambTop = new THREE.Mesh(track(new THREE.BoxGeometry(2.86, 0.14, 0.54)), interiorTrimMat);
    jambTop.position.set(0, 2.96, frontSign * 4.775);

    // Interactive double-leaf wooden entry door swung inward smoothly with dynamic collider
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-1.28, 1.45, frontSign * 4.58);
    doorPivot.rotation.y = 0;
    const doorLeaf = new THREE.Mesh(sharedDoorLeafGeo, interiorDoorMat);
    doorLeaf.position.set(0.66, 0, 0);
    const doorHandle = new THREE.Mesh(sharedDoorHandleGeo, copingMat);
    doorHandle.position.set(1.16, -0.05, 0);
    doorPivot.add(doorLeaf, doorHandle);

    const doorPivotR = new THREE.Group();
    doorPivotR.position.set(1.28, 1.45, frontSign * 4.58);
    doorPivotR.rotation.y = 0;
    const doorLeafR = new THREE.Mesh(sharedDoorLeafGeo, interiorDoorMat);
    doorLeafR.position.set(-0.66, 0, 0);
    const doorHandleR = new THREE.Mesh(sharedDoorHandleGeo, copingMat);
    doorHandleR.position.set(-1.16, -0.05, 0);
    doorPivotR.add(doorLeafR, doorHandleR);

    const doorCollider: AABB = {
      minX: hSpec.position.x - 1.34,
      maxX: hSpec.position.x + 1.34,
      minZ: hSpec.position.z + frontSign * 4.58 - 0.24,
      maxZ: hSpec.position.z + frontSign * 4.58 + 0.24,
      maxY: 2.95,
      disabled: false,
      tag: `door_${hSpec.id}`,
    };
    colliders.push(doorCollider);
    doors.push({
      id: `door_${hSpec.id}`,
      label: `${hSpec.name} Kapısı`,
      pivotL: doorPivot,
      pivotR: doorPivotR,
      openRotL: faceSouth ? 1.32 : -1.32,
      openRotR: faceSouth ? -1.32 : 1.32,
      isOpen: false,
      progress: 0,
      collider: doorCollider,
      x: hSpec.position.x,
      z: hSpec.position.z + frontSign * 4.58,
    });

    // Wall-mounted doorbell panel beside right jamb
    const bellPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.24, 0.06)), darkMetalMat);
    bellPlate.position.set(1.62, 1.38, frontSign * 5.02);
    const bellLedMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.55,
        roughness: 0.25,
      })
    );
    const bellBtn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 10)), bellLedMat);
    bellBtn.rotation.x = Math.PI / 2;
    bellBtn.position.set(1.62, 1.38, frontSign * 5.055);
    doorbells.push({
      id: `bell_${hSpec.id}`,
      ledMat: bellLedMat,
      pulseTimer: 0,
      ownerLabel: hSpec.name,
    });

    // Hanging ceiling pendant chandelier + warm exterior porch sconce
    const pendantCord = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.65, 6)), darkMetalMat);
    pendantCord.position.set(0, hHeight - 0.42, 0);
    const pendantShade = new THREE.Mesh(track(new THREE.ConeGeometry(0.38, 0.24, 14, 1, true)), interiorBlanketMat);
    pendantShade.position.set(0, hHeight - 0.72, 0);
    const pendantBulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 10, 8)), interiorBulbMat);
    pendantBulb.position.set(0, hHeight - 0.78, 0);

    const porchLampShade = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.14, 0.2)), darkMetalMat);
    porchLampShade.position.set(0, 3.24, frontSign * 5.08);
    const porchLampBulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, 8, 6)), interiorBulbMat);
    porchLampBulb.position.set(0, 3.15, frontSign * 5.08);

    hbGroup.add(
      intFloor,
      iwL,
      iwR,
      iwB,
      iwFL,
      iwFR,
      iwLintel,
      intCeil,
      bbSide,
      bbSideR,
      bbBack,
      jambL,
      jambR,
      jambTop,
      doorPivot,
      doorPivotR,
      bellPlate,
      bellBtn,
      pendantCord,
      pendantShade,
      pendantBulb,
      porchLampShade,
      porchLampBulb
    );

    // --- FURNISHED INTERIOR LIVING ROOM, KITCHENETTE, BED & ROOFTOP LADDER ---
    const rug = new THREE.Mesh(sharedRugGeo, rugMat);
    rug.position.set(-0.2, 0.019, 0.1);
    hbGroup.add(rug);

    // Sofa + Cushions + Coffee Table against Left Wall (x = -4.65..-3.15)
    const sofaBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.42, 2.55)), interiorSofaMat);
    sofaBase.position.set(-4.65, 0.21, 0.15);
    const sofaBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.56, 2.55)), interiorSofaMat);
    sofaBack.position.set(-5.02, 0.56, 0.15);
    const sofaArmL = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.26, 0.22)), interiorSofaMat);
    sofaArmL.position.set(-4.65, 0.48, -1.02);
    const sofaArmR = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.26, 0.22)), interiorSofaMat);
    sofaArmR.position.set(-4.65, 0.48, 1.32);
    const cush1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.28, 0.44)), interiorCushionMat);
    cush1.position.set(-4.82, 0.54, -0.5);
    cush1.rotation.z = -0.22;
    const cush2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.28, 0.44)), interiorCushionMat);
    cush2.position.set(-4.82, 0.54, 0.8);
    cush2.rotation.z = -0.22;
    const sehpaTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.06, 1.15)), interiorTrimMat);
    sehpaTop.position.set(-3.35, 0.42, 0.15);
    const sehpaBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.38, 0.95)), darkMetalMat);
    sehpaBase.position.set(-3.35, 0.19, 0.15);
    const teaPot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 10)), copingMat);
    teaPot.position.set(-3.35, 0.56, 0.15);
    hbGroup.add(sofaBase, sofaBack, sofaArmL, sofaArmR, cush1, cush2, sehpaTop, sehpaBase, teaPot);

    // Back-Left Wall: Wooden TV Console + Flatscreen TV + Framed Art
    const tvStand = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 0.58, 0.58)), interiorTrimMat);
    tvStand.position.set(-3.35, 0.29, backSign * 4.05);
    const tvFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 0.92, 0.07)), darkMetalMat);
    tvFrame.position.set(-3.35, 1.24, backSign * 4.18);
    const tvScreen = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 0.8, 0.02)), interiorTvScreenMat);
    tvScreen.position.set(-3.35, 1.24, backSign * 4.14);
    const wallArtFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.86, 1.25)), interiorTrimMat);
    wallArtFrame.position.set(-5.45, 1.85, 0.15);
    const wallArtInner = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.72, 1.1)), interiorFrameArtMat);
    wallArtInner.position.set(-5.42, 1.85, 0.15);
    hbGroup.add(tvStand, tvFrame, tvScreen, wallArtFrame, wallArtInner);

    // Back-Right Wall: Kitchenette Counter + Upper Cabinets + Fridge
    const kCounter = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.88, 0.72)), interiorCounterMat);
    kCounter.position.set(1.65, 0.44, backSign * 4.04);
    const kTop = new THREE.Mesh(track(new THREE.BoxGeometry(2.44, 0.06, 0.76)), interiorCounterTopMat);
    kTop.position.set(1.65, 0.91, backSign * 4.04);
    const kUpper = new THREE.Mesh(track(new THREE.BoxGeometry(2.35, 0.75, 0.44)), interiorCounterMat);
    kUpper.position.set(1.65, 2.25, backSign * 4.2);
    const fridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 1.95, 0.78)), concreteMat);
    fridge.position.set(3.45, 0.975, backSign * 4.02);
    hbGroup.add(kCounter, kTop, kUpper, fridge);

    // Right Wall: Cozy Bed + Pillow + Blanket + Nightstand
    const bedFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.34, 1.35)), interiorTrimMat);
    bedFrame.position.set(4.48, 0.17, -frontSign * 0.25);
    const bedHeadboard = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.95, 1.38)), interiorTrimMat);
    bedHeadboard.position.set(5.38, 0.475, -frontSign * 0.25);
    const mattress = new THREE.Mesh(track(new THREE.BoxGeometry(1.78, 0.22, 1.24)), interiorBedSheetMat);
    mattress.position.set(4.44, 0.44, -frontSign * 0.25);
    const blanket = new THREE.Mesh(track(new THREE.BoxGeometry(1.16, 0.24, 1.26)), interiorBlanketMat);
    blanket.position.set(4.12, 0.45, -frontSign * 0.25);
    const pillow = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.14, 0.62)), interiorCushionMat);
    pillow.position.set(5.1, 0.61, -frontSign * 0.25);
    const nightstand = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.52, 0.48)), interiorTrimMat);
    nightstand.position.set(5.18, 0.26, -frontSign * 1.28);
    // Warm bedside lamp on nightstand
    const lampBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.11, 0.08, 10)), darkMetalMat);
    lampBase.position.set(5.18, 0.56, -frontSign * 1.28);
    const lampStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8)), copingMat);
    lampStem.position.set(5.18, 0.69, -frontSign * 1.28);
    const lampShade = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.16, 0.18, 12)), coopLanternMat);
    lampShade.position.set(5.18, 0.85, -frontSign * 1.28);

    // Tall wooden bedroom wardrobe next to bed
    const wardrobe = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 2.08, 1.48)), interiorTrimMat);
    wardrobe.position.set(5.12, 1.04, backSign * 2.55);
    const wardLine = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 1.98, 0.03)), darkMetalMat);
    wardLine.position.set(4.79, 1.04, backSign * 2.55);
    const handleL = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.16, 0.03)), copingMat);
    handleL.position.set(4.77, 1.04, backSign * 2.55 - 0.11);
    const handleR = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.16, 0.03)), copingMat);
    handleR.position.set(4.77, 1.04, backSign * 2.55 + 0.11);

    // Kitchenette stovetop burners & metallic faucet
    const stovePlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.03, 0.5)), darkMetalMat);
    stovePlate.position.set(1.05, 0.955, backSign * 4.04);
    [
      [0.9, -0.11],
      [1.2, -0.11],
      [0.9, 0.11],
      [1.2, 0.11],
    ].forEach(([bx, bz]) => {
      const burner = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.08, 0.02, 10)), copingMat);
      burner.position.set(bx, 0.975, backSign * 4.04 + bz);
      hbGroup.add(burner);
    });
    const sinkBasin = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.04, 0.44)), concreteMat);
    sinkBasin.position.set(2.22, 0.94, backSign * 4.04);
    const faucetStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.022, 0.24, 8)), copingMat);
    faucetStem.position.set(2.22, 1.07, backSign * 4.22);

    // Cozy dining table + 2 wooden chairs + Turkish tulip tea glasses in center-east zone
    const dTableTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.38, 0.06, 0.88)), interiorTrimMat);
    dTableTop.position.set(0.35, 0.76, frontSign * 0.45);
    hbGroup.add(dTableTop);
    [
      [-0.58, -0.35],
      [0.58, -0.35],
      [-0.58, 0.35],
      [0.58, 0.35],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.74, 0.06)), darkMetalMat);
      leg.position.set(0.35 + lx, 0.37, frontSign * 0.45 + lz);
      hbGroup.add(leg);
    });
    [-0.78, 0.78].forEach((cx) => {
      const cSeat = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.05, 0.44)), interiorCushionMat);
      cSeat.position.set(0.35 + cx, 0.46, frontSign * 0.45);
      const cBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.46, 0.44)), interiorTrimMat);
      cBack.position.set(0.35 + cx + Math.sign(cx) * 0.19, 0.7, frontSign * 0.45);
      const cPed = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.44, 0.34)), darkMetalMat);
      cPed.position.set(0.35 + cx, 0.22, frontSign * 0.45);
      hbGroup.add(cSeat, cBack, cPed);
    });
    const teaGlassMat = track(
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0x7f1d1d, emissiveIntensity: 0.12, roughness: 0.25 })
    );
    [-0.22, 0.22].forEach((gx) => {
      const glass = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.026, 0.095, 10)), teaGlassMat);
      glass.position.set(0.35 + gx, 0.84, frontSign * 0.45 + 0.06);
      hbGroup.add(glass);
    });

    // Potted indoor ficus plant near front corner + framed Turkish kilim wall tapestry
    const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 10)), interiorCushionMat);
    pot.position.set(-4.95, 0.18, frontSign * 3.65);
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.05, 0.72, 7)), interiorTrimMat);
    trunk.position.set(-4.95, 0.68, frontSign * 3.65);
    const foliageMat = track(new THREE.MeshStandardMaterial({ color: 0x2d6a36, roughness: 0.86 }));
    const foliage = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.34, 1)), foliageMat);
    foliage.position.set(-4.95, 1.15, frontSign * 3.65);
    const kilimFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 1.05, 0.05)), interiorTrimMat);
    kilimFrame.position.set(2.15, 2.02, frontSign * 4.455);
    const kilimMat = track(new THREE.MeshStandardMaterial({ color: 0x8b2635, roughness: 0.92 }));
    const kilimInner = new THREE.Mesh(track(new THREE.BoxGeometry(1.38, 0.88, 0.03)), kilimMat);
    kilimInner.position.set(2.15, 2.02, frontSign * 4.425);

    // Side window curtains flanking interior wall art
    const curtainMat = track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.95 }));
    [-0.95, 1.25].forEach((cz) => {
      const curtain = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 1.78, 0.38)), curtainMat);
      curtain.position.set(-5.36, 1.65, cz);
      hbGroup.add(curtain);
    });

    hbGroup.add(
      bedFrame,
      bedHeadboard,
      mattress,
      blanket,
      pillow,
      nightstand,
      lampBase,
      lampStem,
      lampShade,
      wardrobe,
      wardLine,
      handleL,
      handleR,
      stovePlate,
      sinkBasin,
      faucetStem,
      pot,
      trunk,
      foliage,
      kilimFrame,
      kilimInner
    );

    // Front-Right Interior Corner: Wooden Ladder up to Overhead Ceiling Hatch ("Çatıya Çık")
    const ladderZ = frontSign * 3.15;
    const ladderH = Math.max(2.6, hHeight - 0.18);
    const railGeo = track(new THREE.BoxGeometry(0.07, ladderH, 0.07));
    const railL = new THREE.Mesh(railGeo, interiorDoorMat);
    railL.position.set(4.35, ladderH * 0.5, ladderZ - 0.28);
    const railR = new THREE.Mesh(railGeo, interiorDoorMat);
    railR.position.set(4.35, ladderH * 0.5, ladderZ + 0.28);
    hbGroup.add(railL, railR);
    const rungGeo = track(new THREE.BoxGeometry(0.06, 0.05, 0.58));
    for (let ry = 0.45; ry < ladderH - 0.25; ry += 0.42) {
      const rung = new THREE.Mesh(rungGeo, interiorDoorMat);
      rung.position.set(4.35, ry, ladderZ);
      hbGroup.add(rung);
    }
    const ceilingHatch = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 0.08, 1.25)), interiorTrimMat);
    ceilingHatch.position.set(4.35, hHeight - 0.13, ladderZ);
    hbGroup.add(ceilingHatch);

    // --- EXPANDED 15.6m x 13.4m CANTILEVERED ARCHITECTURAL ROOFTOP TERRACE ---
    // Structural cantilever cornice slab + under-cornice architectural support corbels
    const roofCornice = new THREE.Mesh(roofCorniceGeo, concreteMat);
    roofCornice.position.y = hHeight + 0.13; // y: hHeight .. hHeight + 0.26
    roofCornice.receiveShadow = true;
    roofCornice.castShadow = true;
    hbGroup.add(roofCornice);

    [-4.8, 0, 4.8].forEach((cx) => {
      const corbelF = new THREE.Mesh(roofCorbelGeo, concreteMat);
      corbelF.position.set(cx, hHeight - 0.17, 5.72);
      const corbelB = new THREE.Mesh(roofCorbelGeo, concreteMat);
      corbelB.position.set(cx, hHeight - 0.17, -5.72);
      hbGroup.add(corbelF, corbelB);
    });
    [-3.8, 0, 3.8].forEach((cz) => {
      const corbelL = new THREE.Mesh(roofCorbelSideGeo, concreteMat);
      corbelL.position.set(-6.72, hHeight - 0.17, cz);
      const corbelR = new THREE.Mesh(roofCorbelSideGeo, concreteMat);
      corbelR.position.set(6.72, hHeight - 0.17, cz);
      hbGroup.add(corbelL, corbelR);
    });

    // Walkable tiled rooftop terrace floor (14.9m x 12.7m = ~80% larger open terrace!)
    const terraceY = hHeight + 0.30;
    const terraceFloor = new THREE.Mesh(roofTileFloorGeo, terraceTileMat);
    terraceFloor.position.y = hHeight + 0.28;
    terraceFloor.receiveShadow = true;
    hbGroup.add(terraceFloor);

    // 4 Perimeter Dwarf Parapet Walls + Tempered Glass & Steel Safety Guardrails + Corner Bollard Lanterns
    const parY = hHeight + 0.26 + 0.21;
    const copY = hHeight + 0.26 + 0.45;
    const railMidY = terraceY + 0.68;
    const railTopY = terraceY + 0.94;

    const pLeft = new THREE.Mesh(roofDwarfLRGeo, concreteMat);
    pLeft.position.set(-7.52, parY, 0);
    const pRight = new THREE.Mesh(roofDwarfLRGeo, concreteMat);
    pRight.position.set(7.52, parY, 0);
    const pFront = new THREE.Mesh(roofDwarfFBGeo, concreteMat);
    pFront.position.set(0, parY, 6.42);
    const pBack = new THREE.Mesh(roofDwarfFBGeo, concreteMat);
    pBack.position.set(0, parY, -6.42);

    const cLeft = new THREE.Mesh(roofCopingLRGeo, copingMat);
    cLeft.position.set(-7.52, copY, 0);
    const cRight = new THREE.Mesh(roofCopingLRGeo, copingMat);
    cRight.position.set(7.52, copY, 0);
    const cFront = new THREE.Mesh(roofCopingFBGeo, copingMat);
    cFront.position.set(0, copY, 6.42);
    const cBack = new THREE.Mesh(roofCopingFBGeo, copingMat);
    cBack.position.set(0, copY, -6.42);
    hbGroup.add(pLeft, pRight, pFront, pBack, cLeft, cRight, cFront, cBack);

    const glassL = new THREE.Mesh(roofRailGlassLRGeo, roofGlassRailMat);
    glassL.scale.set(1, 1, 12.2 / 14.5);
    glassL.position.set(-7.52, railMidY, 0);
    const glassR = new THREE.Mesh(roofRailGlassLRGeo, roofGlassRailMat);
    glassR.scale.set(1, 1, 12.2 / 14.5);
    glassR.position.set(7.52, railMidY, 0);
    const glassF = new THREE.Mesh(roofRailGlassFBGeo, roofGlassRailMat);
    glassF.position.set(0, railMidY, 6.42);
    const glassB = new THREE.Mesh(roofRailGlassFBGeo, roofGlassRailMat);
    glassB.position.set(0, railMidY, -6.42);

    const handL = new THREE.Mesh(roofHandrailLRGeo, darkMetalMat);
    handL.scale.set(1, 1, 12.7 / 14.9);
    handL.position.set(-7.52, railTopY, 0);
    const handR = new THREE.Mesh(roofHandrailLRGeo, darkMetalMat);
    handR.scale.set(1, 1, 12.7 / 14.9);
    handR.position.set(7.52, railTopY, 0);
    const handF = new THREE.Mesh(roofHandrailFBGeo, darkMetalMat);
    handF.position.set(0, railTopY, 6.42);
    const handB = new THREE.Mesh(roofHandrailFBGeo, darkMetalMat);
    handB.position.set(0, railTopY, -6.42);
    hbGroup.add(glassL, glassR, glassF, glassB, handL, handR, handF, handB);

    [-4.8, -2.4, 0, 2.4, 4.8].forEach((sx) => {
      const stF = new THREE.Mesh(roofStanchionGeo, darkMetalMat);
      stF.position.set(sx, railMidY + 0.02, 6.42);
      const stB = new THREE.Mesh(roofStanchionGeo, darkMetalMat);
      stB.position.set(sx, railMidY + 0.02, -6.42);
      hbGroup.add(stF, stB);
    });
    [-3.8, 0, 3.8].forEach((sz) => {
      const stL = new THREE.Mesh(roofStanchionGeo, darkMetalMat);
      stL.position.set(-7.52, railMidY + 0.02, sz);
      const stR = new THREE.Mesh(roofStanchionGeo, darkMetalMat);
      stR.position.set(7.52, railMidY + 0.02, sz);
      hbGroup.add(stL, stR);
    });

    [
      [-7.5, -6.4],
      [7.5, -6.4],
      [-7.5, 6.4],
      [7.5, 6.4],
    ].forEach(([cx, cz]) => {
      const pil = new THREE.Mesh(roofCornerPillarGeo, copingMat);
      pil.position.set(cx, hHeight + 0.26 + 0.53, cz);
      const cap = new THREE.Mesh(roofBollardCapGeo, darkMetalMat);
      cap.position.set(cx, hHeight + 0.26 + 1.12, cz);
      const globe = new THREE.Mesh(roofBollardGlobeGeo, roofLanternMat);
      globe.position.set(cx, hHeight + 0.26 + 1.26, cz);
      hbGroup.add(pil, cap, globe);
    });

    // Rooftop perimeter parapet AABBs (only active when player is up on the roof via minY)
    const roofMinColY = hbBaseY + hHeight + 0.2;
    const roofMaxColY = hbBaseY + hHeight + 2.4;
    colliders.push(
      { minX: hSpec.position.x - 7.72, maxX: hSpec.position.x - 7.32, minZ: hSpec.position.z - 6.55, maxZ: hSpec.position.z + 6.55, minY: roofMinColY, maxY: roofMaxColY, tag: `${hSpec.id}_parL` },
      { minX: hSpec.position.x + 7.32, maxX: hSpec.position.x + 7.72, minZ: hSpec.position.z - 6.55, maxZ: hSpec.position.z + 6.55, minY: roofMinColY, maxY: roofMaxColY, tag: `${hSpec.id}_parR` },
      { minX: hSpec.position.x - 7.65, maxX: hSpec.position.x + 7.65, minZ: hSpec.position.z + 6.22, maxZ: hSpec.position.z + 6.62, minY: roofMinColY, maxY: roofMaxColY, tag: `${hSpec.id}_parF` },
      { minX: hSpec.position.x - 7.65, maxX: hSpec.position.x + 7.65, minZ: hSpec.position.z - 6.62, maxZ: hSpec.position.z - 6.22, minY: roofMinColY, maxY: roofMaxColY, tag: `${hSpec.id}_parB` }
    );

    // ZONE A (Back-Left): Architectural Stairwell Penthouse ("Çatı Çıkış Odası") at (-5.6, terraceY, -4.6)
    const stairHouse = new THREE.Group();
    stairHouse.position.set(-5.6, terraceY, -4.6);
    const shBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 2.25, 2.25)), interiorWallMat);
    shBody.position.y = 1.125;
    shBody.castShadow = true;
    shBody.receiveShadow = true;
    const shCap = new THREE.Mesh(track(new THREE.BoxGeometry(2.45, 0.16, 2.55)), copingMat);
    shCap.position.y = 2.32;
    shCap.rotation.z = -0.06;
    const shDoor = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 1.95, 1.05)), interiorDoorMat);
    shDoor.position.set(1.08, 0.98, 0.1);
    const shDoorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 2.04, 1.18)), interiorTrimMat);
    shDoorFrame.position.set(1.06, 1.02, 0.1);
    const shStep = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.08, 1.2)), copingMat);
    shStep.position.set(1.26, 0.04, 0.1);
    const shLamp = new THREE.Mesh(roofBollardGlobeGeo, roofLanternMat);
    shLamp.scale.setScalar(0.75);
    shLamp.position.set(1.16, 2.12, 0.1);
    stairHouse.add(shBody, shCap, shDoorFrame, shDoor, shStep, shLamp);
    hbGroup.add(stairHouse);
    colliders.push({
      minX: hSpec.position.x - 6.72,
      maxX: hSpec.position.x - 4.45,
      minZ: hSpec.position.z - 5.75,
      maxZ: hSpec.position.z - 3.45,
      minY: roofMinColY,
      maxY: roofMaxColY,
      tag: `${hSpec.id}_stairwell`,
    });

    // ZONE B (Back-Center): Dual-Tank Solar Water Heater ("Günısı") + AC Unit at (-1.2, terraceY, -4.8)
    const solarGroup = new THREE.Group();
    solarGroup.position.set(-1.2, terraceY, -4.85);
    const solarFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 0.78, 1.15)), darkMetalMat);
    solarFrame.position.y = 0.39;
    const solarTank = new THREE.Mesh(track(new THREE.CylinderGeometry(0.25, 0.25, 1.95, 14)), copingMat);
    solarTank.rotation.z = Math.PI / 2;
    solarTank.position.set(0, 1.08, -0.35);
    const solarPanel = new THREE.Mesh(track(new THREE.BoxGeometry(1.85, 0.08, 1.18)), solarGlassMat);
    solarPanel.position.set(0, 0.58, 0.2);
    solarPanel.rotation.x = 0.45;
    const acUnit = new THREE.Mesh(track(new THREE.BoxGeometry(0.78, 0.56, 0.34)), roofAcMat);
    acUnit.position.set(1.55, 0.28, -0.2);
    const acFan = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 12)), darkMetalMat);
    acFan.rotation.x = Math.PI / 2;
    acFan.position.set(1.55, 0.3, -0.02);
    solarGroup.add(solarFrame, solarTank, solarPanel, acUnit, acFan);
    hbGroup.add(solarGroup);
    colliders.push({
      minX: hSpec.position.x - 2.3,
      maxX: hSpec.position.x + 0.85,
      minZ: hSpec.position.z - 5.55,
      maxZ: hSpec.position.z - 4.05,
      minY: roofMinColY,
      maxY: hbBaseY + terraceY + 1.5,
      tag: `${hSpec.id}_solar`,
    });

    // ZONE C (Front-Left): Elevated Cedar Pergola & Outdoor Tea Lounge ("Pergola Çardak") at (-4.3, terraceY, +3.3)
    const pergolaGroup = new THREE.Group();
    pergolaGroup.position.set(-4.3, terraceY, 3.3);
    const deckBase = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 0.07, 4.4)), roofDeckWoodMat);
    deckBase.position.y = 0.035;
    deckBase.receiveShadow = true;
    pergolaGroup.add(deckBase);

    const postGeo = track(new THREE.BoxGeometry(0.15, 2.48, 0.15));
    [
      [-2.2, -2.0],
      [2.2, -2.0],
      [-2.2, 2.0],
      [2.2, 2.0],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(postGeo, interiorDoorMat);
      post.position.set(px, 1.27, pz);
      post.castShadow = true;
      pergolaGroup.add(post);
    });
    const mainBeamGeo = track(new THREE.BoxGeometry(0.14, 0.18, 4.5));
    [-2.2, 2.2].forEach((bx) => {
      const mb = new THREE.Mesh(mainBeamGeo, interiorTrimMat);
      mb.position.set(bx, 2.52, 0);
      pergolaGroup.add(mb);
    });
    const rafterGeo = track(new THREE.BoxGeometry(4.85, 0.12, 0.1));
    for (let rz = -2.05; rz <= 2.06; rz += 0.68) {
      const raf = new THREE.Mesh(rafterGeo, interiorDoorMat);
      raf.position.set(0, 2.63, rz);
      raf.castShadow = true;
      pergolaGroup.add(raf);
    }
    const pergLamp = new THREE.Mesh(roofBollardGlobeGeo, roofLanternMat);
    pergLamp.position.set(0, 2.38, 0);
    pergolaGroup.add(pergLamp);

    // Outdoor Rattan Lounge Sofa + Tea Table + Potted Corner Planters inside Pergola
    const rSofaSeat = new THREE.Mesh(track(new THREE.BoxGeometry(0.88, 0.36, 2.6)), interiorSofaMat);
    rSofaSeat.position.set(-1.42, 0.25, 0.15);
    const rSofaBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 0.5, 2.6)), interiorSofaMat);
    rSofaBack.position.set(-1.76, 0.54, 0.15);
    const rSofaSide = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 0.36, 0.86)), interiorSofaMat);
    rSofaSide.position.set(-0.5, 0.25, 1.32);
    const rCush1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.26, 0.44)), interiorCushionMat);
    rCush1.position.set(-1.56, 0.52, -0.5);
    const rCush2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.26, 0.44)), interiorCushionMat);
    rCush2.position.set(-1.56, 0.52, 0.55);
    const rTable = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 0.42, 1.15)), roofDeckWoodMat);
    rTable.position.set(-0.22, 0.28, -0.05);
    const rPot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 0.2, 10)), copingMat);
    rPot.position.set(-0.22, 0.59, -0.05);
    pergolaGroup.add(rSofaSeat, rSofaBack, rSofaSide, rCush1, rCush2, rTable, rPot);

    // Planter boxes flanking terrace edges
    const addRoofPlanter = (px: number, pz: number, rotY = 0) => {
      const pl = new THREE.Group();
      pl.position.set(px, terraceY, pz);
      pl.rotation.y = rotY;
      const box = new THREE.Mesh(roofPlanterBoxGeo, roofPlanterMat);
      box.position.y = 0.19;
      [-0.36, 0, 0.36].forEach((sx, si) => {
        const sh = new THREE.Mesh(roofShrubGeo, roofFoliageMat);
        sh.position.set(sx, 0.48, 0);
        sh.scale.setScalar(si === 1 ? 1.15 : 0.92);
        const fl = new THREE.Mesh(roofFlowerGeo, roofFlowerMat);
        fl.position.set(sx + 0.08, 0.62, 0.06);
        pl.add(sh, fl);
      });
      pl.add(box);
      hbGroup.add(pl);
    };
    addRoofPlanter(-1.6, 5.65, 0);
    addRoofPlanter(1.6, 5.65, 0);
    addRoofPlanter(6.6, 0.2, Math.PI / 2);

    hbGroup.add(pergolaGroup);
    colliders.push(
      {
        minX: hSpec.position.x - 6.3,
        maxX: hSpec.position.x - 5.05,
        minZ: hSpec.position.z + 2.0,
        maxZ: hSpec.position.z + 5.1,
        minY: roofMinColY,
        maxY: roofMaxColY,
        tag: `${hSpec.id}_pergolaSofa`,
      },
      {
        minX: hSpec.position.x - 5.0,
        maxX: hSpec.position.x - 3.9,
        minZ: hSpec.position.z + 2.6,
        maxZ: hSpec.position.z + 3.9,
        minY: roofMinColY,
        maxY: roofMaxColY,
        tag: `${hSpec.id}_pergolaTable`,
      }
    );

    // ZONE E (Front-Right): Scenic Skyline Mangal Grill & Timber Picnic Bench at (+4.6, terraceY, +4.4)
    const bbqGroup = new THREE.Group();
    bbqGroup.position.set(4.6, terraceY, 4.4);
    const bbqBody = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.4, 0.55)), darkMetalMat);
    bbqBody.position.set(-0.9, 0.72, 0.4);
    const bbqLegs = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 0.56, 0.45)), darkMetalMat);
    bbqLegs.position.set(-0.9, 0.28, 0.4);
    const bbqShelf = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.05, 0.52)), copingMat);
    bbqShelf.position.set(-0.1, 0.84, 0.4);
    const benchTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.07, 0.72)), roofDeckWoodMat);
    benchTop.position.set(0.95, 0.74, -0.2);
    const benchSeat = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.06, 0.34)), roofDeckWoodMat);
    benchSeat.position.set(0.95, 0.44, -0.82);
    const benchLegL = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.74, 0.9)), darkMetalMat);
    benchLegL.position.set(0.25, 0.37, -0.45);
    const benchLegR = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.74, 0.9)), darkMetalMat);
    benchLegR.position.set(1.65, 0.37, -0.45);
    bbqGroup.add(bbqBody, bbqLegs, bbqShelf, benchTop, benchSeat, benchLegL, benchLegR);
    hbGroup.add(bbqGroup);
    colliders.push({
      minX: hSpec.position.x + 3.05,
      maxX: hSpec.position.x + 6.5,
      minZ: hSpec.position.z + 3.2,
      maxZ: hSpec.position.z + 5.15,
      minY: roofMinColY,
      maxY: roofMaxColY,
      tag: `${hSpec.id}_bbqBench`,
    });

    // Register expanded walkable rooftop height zone & indoor walkable zone
    roofZones.push({
      minX: hSpec.position.x - 7.35,
      maxX: hSpec.position.x + 7.35,
      minZ: hSpec.position.z - 6.25,
      maxZ: hSpec.position.z + 6.25,
      y: hbBaseY + terraceY,
    });
    houseZones.push({
      id: hSpec.id,
      minX: hSpec.position.x - 5.65,
      maxX: hSpec.position.x + 5.65,
      minZ: hSpec.position.z - 4.65,
      maxZ: hSpec.position.z + 4.65,
      ceilingY: hbBaseY + hHeight - 0.14,
      lightY: hbBaseY + hHeight - 0.85,
      centerX: hSpec.position.x,
      centerZ: hSpec.position.z,
    });

    const signTex = track(
      createShopSignTexture(
        hSpec.name.toUpperCase(),
        `SATILIK EV · ${hSpec.price.toLocaleString('tr-TR')} ₺`,
        '#0f766e',
        '#fef9c3',
        maxAnisotropy
      )
    );
    const signBoard = new THREE.Mesh(
      track(new THREE.BoxGeometry(7.2, 1.35, 0.18)),
      track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }))
    );
    signBoard.position.set(0, Math.min(hHeight - 0.65, 4.18), frontSign * 5.15);
    if (!faceSouth) signBoard.rotation.y = Math.PI;
    hbGroup.add(signBoard);

    // Garden lanterns (decor)
    const lanternGroup = new THREE.Group();
    const lanternMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.8 })
    );
    [-4.5, 4.5].forEach((lx) => {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 8)), darkMetalMat);
      post.position.set(lx, 0.9, faceSouth ? 6.4 : -6.4);
      const globe = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 10, 8)), lanternMat);
      globe.position.set(lx, 1.88, faceSouth ? 6.4 : -6.4);
      lanternGroup.add(post, globe);
    });
    lanternGroup.visible = false;
    hbGroup.add(lanternGroup);

    // Bike parking pad (decor)
    const standMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.6, 0.08, 3.4)),
      track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }))
    );
    standMesh.position.set(
      hSpec.garagePos.x - hSpec.position.x,
      0.05,
      hSpec.garagePos.z - hSpec.position.z
    );
    hbGroup.add(standMesh);

    // --- ZONE D (Back-Right): EXPANDED WOODEN PIGEON AVIARY & COURTYARD ("Güvercin Kümesi") at (+4.2, terraceY, -3.8) ---
    const coopGroup = new THREE.Group();
    coopGroup.position.set(4.2, terraceY, -3.8);
    coopGroup.visible = false;

    const coopDeck = new THREE.Mesh(track(new THREE.BoxGeometry(3.85, 0.06, 2.5)), roofDeckWoodMat);
    coopDeck.position.set(0, 0.03, 0.15);
    coopDeck.receiveShadow = true;
    coopGroup.add(coopDeck);

    // Timber skid feet raising coop floor above rooftop deck
    [-1.45, 1.45].forEach((fx) => {
      [-0.85, 0.85].forEach((fz) => {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.22, 0.14)), coopTrimMat);
        leg.position.set(fx, 0.14, fz);
        coopGroup.add(leg);
      });
    });

    const coopBox = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 1.48, 2.05)), woodCoopMat);
    coopBox.position.y = 0.98;
    coopBox.castShadow = true;
    coopBox.receiveShadow = true;
    coopGroup.add(coopBox);

    // Corner framing battens & base/top timber trim
    [-1.68, 1.68].forEach((cx) => {
      [-1.0, 1.0].forEach((cz) => {
        const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 1.54, 0.09)), coopTrimMat);
        post.position.set(cx, 1.0, cz);
        coopGroup.add(post);
      });
    });

    // Proper gabled hipped/sloped shingle roof + ridge beam
    const coopSlopeL = new THREE.Mesh(track(new THREE.BoxGeometry(3.85, 0.1, 1.38)), roofMat);
    coopSlopeL.position.set(0, 1.88, -0.6);
    coopSlopeL.rotation.x = -0.32;
    coopSlopeL.castShadow = true;
    const coopSlopeR = new THREE.Mesh(track(new THREE.BoxGeometry(3.85, 0.1, 1.38)), roofMat);
    coopSlopeR.position.set(0, 1.88, 0.6);
    coopSlopeR.rotation.x = 0.32;
    coopSlopeR.castShadow = true;
    const coopRidge = new THREE.Mesh(track(new THREE.BoxGeometry(3.9, 0.1, 0.16)), coopTrimMat);
    coopRidge.position.set(0, 2.08, 0);
    coopGroup.add(coopSlopeL, coopSlopeR, coopRidge);

    // Wire-mesh aviary door + wood frame + 4 pigeon entrance portals + expanded landing board ("Uçurma Tahtası")
    const doorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 1.16, 0.09)), coopTrimMat);
    doorFrame.position.set(-0.92, 0.84, 1.03);
    const doorWire = new THREE.Mesh(track(new THREE.BoxGeometry(1.02, 1.0, 0.04)), wireMeshMat);
    doorWire.position.set(-0.92, 0.84, 1.05);
    coopGroup.add(doorFrame, doorWire);

    for (let h = 0; h < 4; h++) {
      const px = 0.02 + h * 0.44;
      const hole = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.28, 0.06)), coopDarkInteriorMat);
      hole.position.set(px, 1.04, 1.03);
      const hood = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 0.05, 0.12)), coopTrimMat);
      hood.position.set(px, 1.2, 1.07);
      coopGroup.add(hole, hood);
    }

    const landingBoard = new THREE.Mesh(track(new THREE.BoxGeometry(1.95, 0.06, 0.44)), woodCoopMat);
    landingBoard.position.set(0.68, 0.88, 1.24);
    const coopPerch = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 2.75, 8)), coopTrimMat);
    coopPerch.rotation.z = Math.PI / 2;
    coopPerch.position.set(0.35, 1.46, 1.18);
    // Traditional pigeon keeper flight flag pole ("Kuşçu Direği")
    const flagPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.032, 2.65, 8)), darkMetalMat);
    flagPole.position.set(1.65, 1.38, 1.02);
    const flagCloth = new THREE.Mesh(track(new THREE.PlaneGeometry(0.68, 0.36)), roofPennantMat);
    flagCloth.position.set(1.98, 2.48, 1.02);
    coopGroup.add(landingBoard, coopPerch, flagPole, flagCloth);

    const coopLamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.09, 8, 6)), coopLanternMat);
    coopLamp.position.set(-0.92, 1.54, 1.1);
    coopGroup.add(coopLamp);

    // Galvanized Water Drinker ("Suluk") + Wide Grain Feeder Trough ("Yemlik") facing courtyard
    const drinkerBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 12)), drinkerWaterMat);
    drinkerBase.position.set(-1.25, 0.05, 1.95);
    const drinkerCone = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.16, 0.28, 12)), drinkerBodyMat);
    drinkerCone.position.set(-1.25, 0.19, 1.95);
    coopGroup.add(drinkerBase, drinkerCone);

    const feedTray = new THREE.Mesh(track(new THREE.BoxGeometry(1.65, 0.12, 0.68)), coopTrimMat);
    feedTray.position.set(0.35, 0.08, 2.25);
    const feedGrain = new THREE.Mesh(track(new THREE.BoxGeometry(1.46, 0.08, 0.52)), feedGrainMat);
    feedGrain.position.set(0.35, 0.13, 2.25);
    coopGroup.add(feedTray, feedGrain);

    // Solid collider for coop box on rooftop
    colliders.push({
      minX: hSpec.position.x + 4.2 - 1.85,
      maxX: hSpec.position.x + 4.2 + 1.85,
      minZ: hSpec.position.z - 3.8 - 1.15,
      maxZ: hSpec.position.z - 3.8 + 1.15,
      minY: roofMinColY,
      maxY: hbBaseY + terraceY + 2.2,
      tag: `${hSpec.id}_coop`,
    });

    // Build 8 pooled anatomical pigeon rigs per coop sharing global geometries
    const birdSlots: BirdSlotRig[] = [];
    for (let b = 0; b < MAX_BIRDS_PER_COOP; b++) {
      const bRoot = new THREE.Group();
      const bodyPivot = new THREE.Group();
      bodyPivot.position.y = 0.135;
      bRoot.add(bodyPivot);

      const bodyMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.68 }));
      const wingMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 }));
      const neckMat = track(
        new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.32, metalness: 0.42, clearcoat: 0.45 })
      );
      const tailMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.76 }));

      const body = new THREE.Mesh(birdBodyGeo, bodyMat);
      body.castShadow = true;
      bodyPivot.add(body);

      const tail = new THREE.Mesh(birdTailGeo, tailMat);
      tail.position.set(0, -0.005, -0.14);
      tail.rotation.x = 0.24;
      bodyPivot.add(tail);

      // Shoulder-pivoted aerodynamic wings
      const wingL = new THREE.Group();
      wingL.position.set(-0.068, 0.048, 0.03);
      const wingLMesh = new THREE.Mesh(birdWingLGeo, wingMat);
      wingL.add(wingLMesh);

      const wingR = new THREE.Group();
      wingR.position.set(0.068, 0.048, 0.03);
      const wingRMesh = new THREE.Mesh(birdWingRGeo, wingMat);
      wingR.add(wingRMesh);
      bodyPivot.add(wingL, wingR);

      // Neck + Sculpted Head + Dual Dark Eyes + White Cere + Tapered Beak
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.078, 0.118);
      const neck = new THREE.Mesh(birdNeckGeo, neckMat);
      headGroup.add(neck);
      const headMesh = new THREE.Mesh(birdHeadGeo, bodyMat);
      headMesh.position.set(0, 0.062, 0.022);
      headGroup.add(headMesh);
      [-0.026, 0.026].forEach((ex) => {
        const eye = new THREE.Mesh(birdEyeGeo, birdEyeMat);
        eye.position.set(ex, 0.068, 0.032);
        headGroup.add(eye);
      });
      const cere = new THREE.Mesh(birdCereGeo, birdCereMat);
      cere.position.set(0, 0.062, 0.056);
      const beak = new THREE.Mesh(birdBeakGeo, birdBeakMat);
      beak.rotation.x = Math.PI / 2 + 0.12;
      beak.position.set(0, 0.056, 0.074);
      headGroup.add(cere, beak);
      bodyPivot.add(headGroup);

      // Twin slender rose-red legs
      const legL = new THREE.Mesh(birdLegGeo, birdLegMat);
      legL.position.set(-0.034, 0.055, 0.01);
      const legR = new THREE.Mesh(birdLegGeo, birdLegMat);
      legR.position.set(0.034, 0.055, 0.01);
      bRoot.add(legL, legR);

      const homeX = b < 2 ? (b === 0 ? 0.15 : 0.95) : ((b % 3) - 1) * 0.65;
      const homeZ = b < 2 ? 1.16 : 2.85 + Math.floor((b - 2) / 3) * 0.45;
      bRoot.position.set(homeX, b < 2 ? 0.91 : 0, homeZ);
      bRoot.visible = false;
      coopGroup.add(bRoot);

      birdSlots.push({
        root: bRoot,
        bodyPivot,
        head: headGroup,
        wingL,
        wingR,
        legL,
        legR,
        tail,
        bodyMat,
        wingMat,
        neckMat,
        tailMat,
        homeX,
        homeZ,
        phase: b * 1.15 + idx * 0.85,
      });
    }

    hbGroup.add(coopGroup);
    group.add(hbGroup);

    // Exterior wall AABBs (leave 2.7m doorway wide open for player walking!) + bikeOnly doorway gate + low interior furniture bounds
    const hx = hSpec.position.x;
    const hz = hSpec.position.z;
    colliders.push(
      { minX: hx - 6.04, maxX: hx - 5.5, minZ: hz - 5.04, maxZ: hz + 5.04, maxY: hHeight, tag: `${hSpec.id}_wL` },
      { minX: hx + 5.5, maxX: hx + 6.04, minZ: hz - 5.04, maxZ: hz + 5.04, maxY: hHeight, tag: `${hSpec.id}_wR` },
      {
        minX: hx - 6.04,
        maxX: hx + 6.04,
        minZ: hz + backSign * 4.775 - 0.28,
        maxZ: hz + backSign * 4.775 + 0.28,
        maxY: hHeight,
        tag: `${hSpec.id}_wB`,
      },
      {
        minX: hx - 6.04,
        maxX: hx - 1.35,
        minZ: hz + frontSign * 4.775 - 0.28,
        maxZ: hz + frontSign * 4.775 + 0.28,
        maxY: hHeight,
        tag: `${hSpec.id}_wFL`,
      },
      {
        minX: hx + 1.35,
        maxX: hx + 6.04,
        minZ: hz + frontSign * 4.775 - 0.28,
        maxZ: hz + frontSign * 4.775 + 0.28,
        maxY: hHeight,
        tag: `${hSpec.id}_wFR`,
      },
      {
        minX: hx - 1.45,
        maxX: hx + 1.45,
        minZ: hz + frontSign * 4.775 - 0.26,
        maxZ: hz + frontSign * 4.775 + 0.26,
        maxY: hHeight,
        bikeOnly: true,
        tag: `${hSpec.id}_doorBikeGate`,
      },
      // Interior furniture colliders (maxY kept below roof surface so rooftop walking is unaffected)
      { minX: hx - 5.3, maxX: hx - 2.95, minZ: hz - 1.25, maxZ: hz + 1.55, maxY: 1.1, tag: `${hSpec.id}_sofa` },
      {
        minX: hx - 4.5,
        maxX: hx - 2.2,
        minZ: hz + backSign * 4.05 - 0.36,
        maxZ: hz + backSign * 4.05 + 0.36,
        maxY: 1.6,
        tag: `${hSpec.id}_tv`,
      },
      {
        minX: hx + 0.4,
        maxX: hx + 3.95,
        minZ: hz + backSign * 4.04 - 0.45,
        maxZ: hz + backSign * 4.04 + 0.45,
        maxY: 2.0,
        tag: `${hSpec.id}_kitchen`,
      },
      {
        minX: hx + 3.48,
        maxX: hx + 5.45,
        minZ: hz - frontSign * 0.25 - 0.72,
        maxZ: hz - frontSign * 0.25 + 0.72,
        maxY: 1.0,
        tag: `${hSpec.id}_bed`,
      }
    );

    houseVisuals[hSpec.id] = {
      x: hSpec.position.x,
      z: hSpec.position.z,
      bodyMesh: wLeft,
      lanternGroup,
      standMesh,
      coopGroup,
      birdSlots,
      feedPulseTimer: 0,
    };
  });

  // --- GIANT DENSE TURKISH NEIGHBORHOOD: Layered roads, raised 3D curbs, sidewalks, courtyards, trees & parked cars ---
  const addNeighborhoodRoad = (x: number, z: number, len: number, width: number, axis: 'ew' | 'ns') => {
    // Keep Y-layer strictly below lane markings (0.031..0.032) & matched with main avenues
    const geo =
      axis === 'ew'
        ? track(scalePlaneUVs(new THREE.PlaneGeometry(len, width), len, width, 7.5))
        : track(scalePlaneUVs(new THREE.PlaneGeometry(width, len), width, len, 7.5));
    const mesh = new THREE.Mesh(geo, axis === 'ew' ? roadMat : roadMatNS);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, axis === 'ew' ? 0.01 : 0.015, z);
    mesh.receiveShadow = true;
    group.add(mesh);

    // Raised Turkish kilit taşı sidewalk strips flanking each road with red-white painted curbstone lips
    const swW = 2.4;
    const halfOff = width * 0.5 + swW * 0.5;
    ([-1, 1] as const).forEach((side) => {
      const swGeo =
        axis === 'ew'
          ? track(scaleBoxUVsWorld(new THREE.BoxGeometry(len, 0.11, swW), len, 0.11, swW, 4.8))
          : track(scaleBoxUVsWorld(new THREE.BoxGeometry(swW, 0.11, len), swW, 0.11, len, 4.8));
      const sw = new THREE.Mesh(swGeo, sidewalkMat);
      sw.position.set(
        axis === 'ew' ? x : x + side * halfOff,
        0.02,
        axis === 'ew' ? z + side * halfOff : z
      );
      sw.receiveShadow = true;
      group.add(sw);

      const curbGeo =
        axis === 'ew'
          ? track(scaleBoxUVsWorld(new THREE.BoxGeometry(len, 0.125, 0.24), len, 0.125, 0.24, 3.0))
          : track(scaleBoxUVsWorld(new THREE.BoxGeometry(0.24, 0.125, len), 0.24, 0.125, len, 3.0));
      const curb = new THREE.Mesh(curbGeo, curbMat);
      curb.position.set(
        axis === 'ew' ? x : x + side * (width * 0.5 + 0.12),
        0.024,
        axis === 'ew' ? z + side * (width * 0.5 + 0.12) : z
      );
      curb.receiveShadow = true;
      group.add(curb);
    });
  };

  // Expanded cross-streets & outer avenues
  addNeighborhoodRoad(0, -168, 490, 9.5, 'ew');
  addNeighborhoodRoad(0, -224, 490, 9.5, 'ew');
  addNeighborhoodRoad(0, 84, 480, 9.5, 'ew');
  addNeighborhoodRoad(178, -50, 360, 9.5, 'ns');
  addNeighborhoodRoad(236, -50, 360, 9.5, 'ns');
  addNeighborhoodRoad(-178, -50, 360, 9.5, 'ns');
  addNeighborhoodRoad(-236, -50, 360, 9.5, 'ns');
  addNeighborhoodRoad(0, -190, 140, 10, 'ns');
  addNeighborhoodRoad(112, -176, 130, 9.5, 'ns');
  addNeighborhoodRoad(-112, -176, 130, 9.5, 'ns');
  addNeighborhoodRoad(184, -112, 130, 9.5, 'ew');
  addNeighborhoodRoad(-184, -112, 130, 9.5, 'ew');
  addNeighborhoodRoad(184, 126, 130, 9.5, 'ew');
  addNeighborhoodRoad(-184, 126, 130, 9.5, 'ew');
  addNeighborhoodRoad(184, 0, 120, 9.5, 'ew');
  addNeighborhoodRoad(-184, 0, 120, 9.5, 'ew');

  // Authentic warm Turkish apartment palette
  const trPalette = [
    '#e7d3b4', // warm beige
    '#d6ccc2', // stone gray
    '#cbd5e1', // cool slate plaster
    '#f1dfd1', // peach cream
    '#e2e8f0', // crisp white-gray
    '#d4c3a3', // sandstone
    '#f3e5ab', // soft ochre
    '#e5cfc0', // terracotta tint
  ];

  // Inner perimeter residential apartments — authentic Turkish bitişik nizam (side-by-side attached rows!)
  const outerApartments: Array<[number, number, number, number, number, string]> = [
    // West avenue attached rows (north & south of main E-W road)
    [-64, -14, 12, 11.8, 14, '#cbd5e1'],
    [-64, -26, 12, 11.8, 16, '#f1dfd1'],
    [-64, -38, 12, 11.8, 13, '#e7d3b4'],
    [-64, 14, 12, 11.8, 12, '#e7d3b4'],
    [-64, 26, 12, 11.8, 15, '#d6ccc2'],
    [-64, 38, 12, 11.8, 13, '#cbd5e1'],
    // East avenue attached rows (north & south of main E-W road)
    [64, -14, 12, 11.8, 13, '#d6ccc2'],
    [64, -26, 12, 11.8, 15, '#f3e5ab'],
    [64, -38, 12, 11.8, 12, '#e2e8f0'],
    [64, 14, 12, 11.8, 14, '#e2e8f0'],
    [64, 26, 12, 11.8, 12, '#e5cfc0'],
    [64, 38, 12, 11.8, 15, '#d4c3a3'],
    // North avenue attached rows (west & east of main N-S road)
    [-14, -64, 12.8, 10, 14, '#cbd5e1'],
    [-27, -64, 12.8, 10, 12, '#d4c3a3'],
    [-40, -64, 12.8, 10, 15, '#f1dfd1'],
    [14, -64, 12.8, 10, 13, '#e7d3b4'],
    [27, -64, 12.8, 10, 15, '#cbd5e1'],
    [40, -64, 12.8, 10, 12, '#f3e5ab'],
    // South avenue attached rows (west & east of main N-S road)
    [-14, 64, 12.8, 10, 13, '#e7d3b4'],
    [-27, 64, 12.8, 10, 15, '#d6ccc2'],
    [-40, 64, 12.8, 10, 12, '#cbd5e1'],
    [14, 64, 12.8, 10, 15, '#f1dfd1'],
    [27, 64, 12.8, 10, 13, '#e5cfc0'],
    [40, 64, 12.8, 10, 12, '#d4c3a3'],
    // Mid-ring apartment blocks filling open grass fields
    [-86, -64, 16, 12, 16, '#e2e8f0'],
    [-86, -34, 15, 13, 13, '#f3e5ab'],
    [-86, 18, 15, 13, 15, '#e5cfc0'],
    [-86, 64, 16, 12, 14, '#d4c3a3'],
    [86, -64, 16, 12, 15, '#f1dfd1'],
    [86, -34, 15, 13, 14, '#cbd5e1'],
    [86, 18, 15, 13, 16, '#e7d3b4'],
    [86, 64, 16, 12, 12, '#d6ccc2'],
  ];

  // Continuous seamless kilit taşı sidewalk aprons under inner bitişik nizam rows (zero z-fighting)
  const addRowApron = (cx: number, cz: number, w: number, d: number) => {
    const mesh = new THREE.Mesh(
      track(scaleBoxUVsWorld(new THREE.BoxGeometry(w, 0.12, d), w, 0.12, d, 5.0)),
      sidewalkMat
    );
    mesh.position.set(cx, 0.024, cz);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  // Trimmed aprons hug kept apartments cleanly without encroaching on ev_kose, ev_bahce, or ev_teras yards
  addRowApron(-64, -20, 16.4, 27.2);
  addRowApron(-64, 26, 16.4, 39.2);
  addRowApron(64, -20, 16.4, 27.2);
  addRowApron(64, 20, 16.4, 27.2);
  addRowApron(-20.5, -64, 29.2, 14.2);
  addRowApron(27, -64, 42.4, 14.2);
  addRowApron(-27, 64, 42.4, 14.2);
  addRowApron(27, 64, 42.4, 14.2);

  // Dense side-by-side Turkish apartment rows along outer side streets (leaving roads unobstructed)
  let bSeed = 0;
  const pushRow = (xs: number[], zs: number[], w = 13, d = 11, minH = 12, maxH = 20) => {
    for (const bx of xs) {
      for (const bz of zs) {
        // Keep central shops, taxi stand, western industrial yard, eastern dirt farm & roads open
        if (Math.abs(bx) < 62 && bz > -60 && bz < 60) continue;
        if (bx < -118 && bx > -176 && bz > -104 && bz < 48) continue;
        if (bx > 118 && bx < 168 && bz > -40 && bz < 40) continue;
        const h = minH + ((bSeed * 3) % Math.max(1, maxH - minH + 1));
        const col = trPalette[bSeed % trPalette.length];
        outerApartments.push([bx, bz, w, d, h, col]);
        bSeed++;
      }
    }
  };

  // Safety guard so NO building ever overlaps any road asphalt strip
  const isOnAnyRoad = (bx: number, bz: number, bw: number, bd: number): boolean => {
    const hx = bw * 0.5 + 1.8;
    const hz = bd * 0.5 + 1.8;
    const ewHit = ewRoadCenters.some(
      (r) => bz - hz < r.z + r.halfW && bz + hz > r.z - r.halfW && bx + hx > r.xMin && bx - hx < r.xMax
    );
    const nsHit = nsRoadCenters.some(
      (r) => bx - hx < r.x + r.halfW && bx + hx > r.x - r.halfW && bz + hz > r.zMin && bz - hz < r.zMax
    );
    const centralHit =
      (Math.abs(bx) < hx + 7.2 && bz > -124 && bz < 138) ||
      (Math.abs(bz) < hz + 7.2 && bx > -164 && bx < 126);
    return ewHit || nsHit || centralHit;
  };

  // Safety guard so NO outer apartment, courtyard pad, garden wall, or tree ever overlaps any purchasable house lot
  const isOverlappingAnyHouseLot = (bx: number, bz: number, bw: number, bd: number): boolean => {
    const padX = bw * 0.5 + 2.2;
    const padZ = bd * 0.5 + 2.1;
    const bMinX = bx - padX;
    const bMaxX = bx + padX;
    const bMinZ = bz - padZ;
    const bMaxZ = bz + padZ;
    return HOUSES.some((h) => {
      // Protect cantilevered roof/porch footprint, spawn yard, and motorcycle garage pad
      const bodyHit =
        h.position.x - 9.8 < bMaxX &&
        h.position.x + 9.8 > bMinX &&
        h.position.z - 8.8 < bMaxZ &&
        h.position.z + 8.8 > bMinZ;
      const spawnHit =
        h.spawnPos.x - 3.2 < bMaxX &&
        h.spawnPos.x + 3.2 > bMinX &&
        h.spawnPos.z - 3.2 < bMaxZ &&
        h.spawnPos.z + 3.2 > bMinZ;
      const garageHit =
        h.garagePos.x - 3.2 < bMaxX &&
        h.garagePos.x + 3.2 > bMinX &&
        h.garagePos.z - 3.2 < bMaxZ &&
        h.garagePos.z + 3.2 > bMinZ;
      return bodyHit || spawnHit || garageHit;
    });
  };

  // North neighborhood blocks (moved -250 -> -266 so north boulevard -248 stays 100% clear!)
  const northXs = [-206, -148, -84, -56, -28, 28, 56, 84, 148, 206];
  pushRow(northXs, [-140, -196, -266], 16, 13, 13, 21);

  // Far-North inner row flanking Central Plaza
  pushRow([-206, -146, 146, 206], [-86, -60, -34, 34, 60], 15, 13, 11, 18);

  // Outer East & West Mahalle blocks
  pushRow([264, -264], [-200, -148, -96, -48, 28, 66, 108], 15, 13, 11, 19);

  // South neighborhood blocks (between z=64..84 and z=84..126)
  pushRow([-208, -150, -86, -54, -26, 26, 54, 86, 150, 208], [104], 15, 11, 10, 15);

  // Ground-floor esnaf signs on selected outer avenue apartments
  const blockSigns: Array<{ title: string; subtitle: string; bg: string; fg: string }> = [
    { title: 'FIRIN & EKMEK', subtitle: 'SICAK PİDE · SİMİT', bg: '#7c2d12', fg: '#fef08a' },
    { title: 'ECZANE HAYAT', subtitle: 'SAĞLIK & NÖBETÇİ', bg: '#b91c1c', fg: '#ffffff' },
    { title: 'KASAP AHMET', subtitle: 'GÜNLÜK TAZE ET', bg: '#991b1b', fg: '#fde68a' },
    { title: 'MANAV YEŞİL', subtitle: 'TAZE SEBZE & MEYVE', bg: '#15803d', fg: '#fef9c3' },
    { title: 'TERZİ SEDAT', subtitle: 'ONARIM & DİKİŞ', bg: '#1e3a8a', fg: '#e0f2fe' },
    { title: 'PASTANE LALE', subtitle: 'BAKLAVA & TATLI', bg: '#9d174d', fg: '#fce7f3' },
    { title: 'NALBUR USTAM', subtitle: 'BOYA & YAPI MARKET', bg: '#ea580c', fg: '#ffffff' },
    { title: 'KIRTASİYE BİLGİ', subtitle: 'KİTAP & DEFTER', bg: '#0369a1', fg: '#f8fafc' },
  ];

  // Shared neighborhood tree & courtyard wall materials (ultra-fast draw calls!)
  const nWallMat = track(new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.88 }));
  const nTreeTrunkGeo = track(new THREE.CylinderGeometry(0.18, 0.28, 2.8, 7));
  const nTreeTrunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.94 }));
  const nTreeLeafGeo = track(new THREE.IcosahedronGeometry(1.65, 1));
  const nTreeLeafMat = track(new THREE.MeshStandardMaterial({ color: 0x2f6d2e, roughness: 0.82 }));
  const nTreeSpots: Array<{ x: number; z: number; s: number }> = [];

  outerApartments.forEach(([ax, az, aw, ad, ah, acol], idx) => {
    if (isOnAnyRoad(ax, az, aw, ad) || isOverlappingAnyHouseLot(ax, az, aw, ad)) return;
    const isAttachedRow = idx < 24;
    const faceDir: 'south' | 'north' | 'east' | 'west' =
      isAttachedRow && idx < 6
        ? 'east'
        : isAttachedRow && idx < 12
          ? 'west'
          : az < 0
            ? 'south'
            : 'north';
    const hasEsnafSign =
      (isAttachedRow && (idx === 1 || idx === 4 || idx === 7 || idx === 10 || idx === 13 || idx === 16 || idx === 19 || idx === 22)) ||
      (!isAttachedRow && idx % 6 === 0);
    addBuilding({
      x: ax,
      z: az,
      w: aw,
      d: ad,
      h: ah,
      colorHex: acol,
      roofType: idx % 3 === 0 ? 'pitched' : 'flat',
      balconySide: faceDir,
      sign: hasEsnafSign
        ? { ...blockSigns[(isAttachedRow ? idx : (idx / 6) | 0) % blockSigns.length], face: faceDir }
        : undefined,
    });

    if (!isAttachedRow) {
      // Concrete kilit taşı courtyard apron under detached outer apartments (eliminates bare grass box look!)
      const padW = aw + 4.4;
      const padD = ad + 4.2;
      const padMesh = new THREE.Mesh(
        track(scaleBoxUVsWorld(new THREE.BoxGeometry(padW, 0.12, padD), padW, 0.12, padD, 5.0)),
        sidewalkMat
      );
      padMesh.position.set(ax, 0.025, az);
      padMesh.receiveShadow = true;
      group.add(padMesh);

      // Low Turkish garden courtyard wall on alternating residential buildings (with solid colliders!)
      if (idx % 2 === 1 && (faceDir === 'south' || faceDir === 'north')) {
        const wz = faceDir === 'south' ? az + padD * 0.5 - 0.18 : az - padD * 0.5 + 0.18;
        const leftSegW = padW * 0.32;
        const wL = new THREE.Mesh(track(new THREE.BoxGeometry(leftSegW, 0.92, 0.28)), nWallMat);
        wL.position.set(ax - padW * 0.5 + leftSegW * 0.5, 0.46, wz);
        const wR = new THREE.Mesh(track(new THREE.BoxGeometry(leftSegW, 0.92, 0.28)), nWallMat);
        wR.position.set(ax + padW * 0.5 - leftSegW * 0.5, 0.46, wz);
        group.add(wL, wR);
        colliders.push(
          { minX: ax - padW * 0.5, maxX: ax - padW * 0.5 + leftSegW, minZ: wz - 0.2, maxZ: wz + 0.2, maxY: 1.0, tag: 'garden_wall' },
          { minX: ax + padW * 0.5 - leftSegW, maxX: ax + padW * 0.5, minZ: wz - 0.2, maxZ: wz + 0.2, maxY: 1.0, tag: 'garden_wall' }
        );
      }

      // Courtyard Mediterranean street trees tucked safely beside outer apartments (zero overlap with roads/plaza/houses)
      const tx = ax + (idx % 2 === 0 ? aw * 0.5 + 1.6 : -aw * 0.5 - 1.6);
      const tz = az + (faceDir === 'south' ? ad * 0.5 + 1.2 : -ad * 0.5 - 1.2);
      if (
        !isOnAnyRoad(tx, tz, 1.4, 1.4) &&
        !isOverlappingAnyHouseLot(tx, tz, 1.4, 1.4) &&
        (Math.abs(tx) > 52 || Math.abs(tz) > 52)
      ) {
        nTreeSpots.push({ x: tx, z: tz, s: 0.85 + (idx % 4) * 0.12 });
      }
    }
  });

  if (nTreeSpots.length > 0) {
    const trunkInst = new THREE.InstancedMesh(nTreeTrunkGeo, nTreeTrunkMat, nTreeSpots.length);
    const leafInst = new THREE.InstancedMesh(nTreeLeafGeo, nTreeLeafMat, nTreeSpots.length);
    nTreeSpots.forEach((t, ti) => {
      markDummy.position.set(t.x, 1.4 * t.s, t.z);
      markDummy.rotation.set(0, ti * 0.7, 0);
      markDummy.scale.set(t.s, t.s, t.s);
      markDummy.updateMatrix();
      trunkInst.setMatrixAt(ti, markDummy.matrix);

      markDummy.position.set(t.x, 3.25 * t.s, t.z);
      markDummy.scale.set(t.s * 1.08, t.s * 0.92, t.s * 1.08);
      markDummy.updateMatrix();
      leafInst.setMatrixAt(ti, markDummy.matrix);

      colliders.push({
        minX: t.x - 0.34,
        maxX: t.x + 0.34,
        minZ: t.z - 0.34,
        maxZ: t.z + 0.34,
        maxY: 3.2,
        tag: 'tree_trunk',
      });
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    leafInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    leafInst.computeBoundingSphere();
    group.add(trunkInst, leafInst);
  }

  // Parked Turkish neighborhood cars along outer residential side streets (with solid colliders!)
  const pCarCols = [0xf8fafc, 0x1e293b, 0x94a3b8, 0xb91c1c, 0x1d4ed8, 0xd97706];
  const pCarGlassMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.85 }));
  const pCarTireMat = track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 }));
  const pCarWheelGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10));
  pCarWheelGeo.rotateZ(Math.PI / 2);
  const parkedCarSpots: Array<{ x: number; z: number; rotY: number; col: number }> = [
    { x: -64, z: -164.8, rotY: Math.PI / 2, col: 0 },
    { x: 64, z: -164.8, rotY: Math.PI / 2, col: 2 },
    { x: -140, z: -220.8, rotY: Math.PI / 2, col: 3 },
    { x: 140, z: -220.8, rotY: Math.PI / 2, col: 4 },
    { x: -80, z: 80.8, rotY: Math.PI / 2, col: 1 },
    { x: 80, z: 80.8, rotY: Math.PI / 2, col: 5 },
    { x: -181.2, z: -140, rotY: 0, col: 0 },
    { x: 181.2, z: -140, rotY: 0, col: 2 },
  ];
  parkedCarSpots.forEach((pc) => {
    const cg = new THREE.Group();
    cg.position.set(pc.x, 0.04, pc.z);
    cg.rotation.y = pc.rotY;
    const cMat = track(new THREE.MeshStandardMaterial({ color: pCarCols[pc.col], roughness: 0.35, metalness: 0.55 }));
    const lower = new THREE.Mesh(track(new THREE.BoxGeometry(1.72, 0.54, 4.05)), cMat);
    lower.position.y = 0.58;
    lower.castShadow = true;
    const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.5, 1.95)), cMat);
    cabin.position.set(0, 1.08, -0.15);
    const glass = new THREE.Mesh(track(new THREE.BoxGeometry(1.54, 0.36, 1.72)), pCarGlassMat);
    glass.position.set(0, 1.08, -0.15);
    cg.add(lower, cabin, glass);
    ([-0.82, 0.82] as const).forEach((wx) => {
      ([-1.25, 1.25] as const).forEach((wz) => {
        const w = new THREE.Mesh(pCarWheelGeo, pCarTireMat);
        w.position.set(wx, 0.32, wz);
        cg.add(w);
      });
    });
    group.add(cg);
    staticRoots.push(cg);
    const isEW = Math.abs(Math.sin(pc.rotY)) > 0.5;
    const hw = isEW ? 2.08 : 0.92;
    const hd = isEW ? 0.92 : 2.08;
    colliders.push({
      minX: pc.x - hw,
      maxX: pc.x + hw,
      minZ: pc.z - hd,
      maxZ: pc.z + hd,
      maxY: 1.45,
      tag: 'parked_car',
    });
  });

  // --- OUTER DISTRICTS: Kuzey Şehir Merkezi & Çarşı, Büyük Sanayi, Doğu Kırsal ---
  addBuilding({
    x: 16,
    z: -134,
    w: 18,
    d: 12,
    h: 15,
    colorHex: '#e2e8f0',
    balconySide: 'south',
    sign: { title: 'ANADOLU ÇARŞISI', subtitle: 'ŞEHİR MERKEZİ · ALIŞVERİŞ', bg: '#0f172a', fg: '#facc15', face: 'south' },
  });
  addBuilding({
    x: -22,
    z: -135,
    w: 16,
    d: 12,
    h: 19,
    colorHex: '#cbd5e1',
    balconySide: 'south',
    sign: { title: 'MERKEZ PLAZA', subtitle: 'OFİS & KAFE', bg: '#1e3a8a', fg: '#ffffff', face: 'south' },
  });
  addBuilding({
    x: 56,
    z: -135,
    w: 15,
    d: 11,
    h: 16,
    colorHex: '#d6ccc2',
    balconySide: 'south',
    sign: { title: 'BÖREKÇİ MEHMET', subtitle: 'SICAK POĞAÇA & ÇAY', bg: '#991b1b', fg: '#fef08a', face: 'south' },
  });
  addBuilding({
    x: -58,
    z: -135,
    w: 15,
    d: 11,
    h: 14,
    colorHex: '#e7d3b4',
    balconySide: 'south',
  });

  // Western Büyük Sanayi Sitesi Warehouses & Containers
  addBuilding({
    x: -148,
    z: 36,
    w: 20,
    d: 12,
    h: 8.5,
    colorHex: '#94a3b8',
    sign: { title: 'BÜYÜK SANAYİ SİTESİ', subtitle: 'AĞIR BAKIM & YEDEK PARÇA', bg: '#ea580c', fg: '#ffffff', face: 'north' },
  });
  addBuilding({
    x: -158,
    z: 10,
    w: 14,
    d: 10,
    h: 7.5,
    colorHex: '#64748b',
    sign: { title: 'OTOSAN TAMİR', subtitle: 'MOTOR & LASTİK', bg: '#0369a1', fg: '#f8fafc', face: 'east' },
  });
  // Western industrial yard kept completely open (no container obstacles)

  // Eastern Countryside Rustic Village Houses & East Petrol Station #2
  addBuilding({
    x: 146,
    z: -24,
    w: 11,
    d: 9,
    h: 5.8,
    colorHex: '#fef3c7',
    roofType: 'pitched',
    sign: { title: 'ZEYTİNLİK ÇİFTLİĞİ', subtitle: 'DOĞU KIRSAL YOLU', bg: '#15803d', fg: '#fef9c3', face: 'east' },
  });
  addBuilding({
    x: 146,
    z: 28,
    w: 10,
    d: 8.5,
    h: 5.5,
    colorHex: '#fed7aa',
    roofType: 'pitched',
  });

  const eastCanopy = new THREE.Group();
  eastCanopy.position.set(130, 0.08, 16);
  const eRoof = new THREE.Mesh(
    track(new THREE.BoxGeometry(10, 0.6, 6.5)),
    track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }))
  );
  eRoof.position.y = 4.1;
  eRoof.castShadow = true;
  const eTrimTex = track(createShopSignTexture('DOĞU PETROL #2', 'KIRSAL İSTASYON', '#b91c1c', '#ffffff', maxAnisotropy));
  const eTrim = new THREE.Mesh(
    track(new THREE.BoxGeometry(10.1, 0.65, 0.2)),
    track(new THREE.MeshStandardMaterial({ map: eTrimTex, roughness: 0.4 }))
  );
  eTrim.position.set(0, 4.1, -3.3);
  eastCanopy.add(eRoof, eTrim);
  [-3.4, 3.4].forEach((px) => {
    const p = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 4.1, 0.42)), darkMetalMat);
    p.position.set(px, 2.05, 0);
    eastCanopy.add(p);
    colliders.push({ minX: 130 + px - 0.34, maxX: 130 + px + 0.34, minZ: 16 - 0.34, maxZ: 16 + 0.34, maxY: 4.1, tag: 'east_petrol_pillar' });
  });
  [-1.2, 1.2].forEach((px) => {
    const pm = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.7, 1.6, 0.52)),
      track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }))
    );
    pm.position.set(px, 0.8, 0);
    eastCanopy.add(pm);
    colliders.push({ minX: 130 + px - 0.5, maxX: 130 + px + 0.5, minZ: 16 - 0.4, maxZ: 16 + 0.4, maxY: 1.7 });
  });
  group.add(eastCanopy);

  // --- CLEAN OBSTACLE-FREE MAP: All street props, poles, arches, rocks, bushes & trees removed ---
  const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 }));

  // Keep coastal Tea Garden gazebo open-access for tea & energy refill
  const teaGazebo = new THREE.Group();
  teaGazebo.position.set(58, 0.08, 139);
  const deck = new THREE.Mesh(track(new THREE.BoxGeometry(8.5, 0.2, 6.2)), woodMat);
  deck.position.y = 0.1;
  deck.receiveShadow = true;
  const teaRoof = new THREE.Mesh(
    track(new THREE.BoxGeometry(8.8, 0.35, 6.5)),
    track(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 }))
  );
  teaRoof.position.y = 3.25;
  teaRoof.castShadow = true;
  const teaSignTex = track(
    createShopSignTexture('SAHİL ÇAY BAHÇESİ', 'TAZE ÇAY & SİMİT', '#991b1b', '#fef08a', maxAnisotropy)
  );
  const teaSign = new THREE.Mesh(
    track(new THREE.BoxGeometry(4.6, 0.72, 0.16)),
    track(new THREE.MeshStandardMaterial({ map: teaSignTex, roughness: 0.4 }))
  );
  teaSign.position.set(0, 3.35, -3.32);
  teaGazebo.add(deck, teaRoof, teaSign);
  [-3.8, 3.8].forEach((px) => {
    [-2.7, 2.7].forEach((pz) => {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.12, 3.1, 8)), woodMat);
      post.position.set(px, 1.6, pz);
      teaGazebo.add(post);
      colliders.push({ minX: 58 + px - 0.24, maxX: 58 + px + 0.24, minZ: 139 + pz - 0.24, maxZ: 139 + pz + 0.24, maxY: 3.1, tag: 'gazebo_post' });
    });
  });
  group.add(teaGazebo);

  // Optimized sidewalk street lamps (zero road obstruction; shared geometries + emissives + 2 pooled point lights)
  const lampBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xffd27d,
      emissiveIntensity: 0,
      roughness: 0.2,
    })
  );
  lampEmissives.push(lampBulbMat);

  const lampCoords: Array<{ x: number; z: number }> = [
    { x: 7.4, z: 18 },
    { x: -7.4, z: 18 },
    { x: 7.4, z: -18 },
    { x: -7.4, z: -18 },
    { x: 18, z: 7.4 },
    { x: -18, z: 7.4 },
    { x: 18, z: -7.4 },
    { x: -18, z: -7.4 },
    { x: 7.4, z: 34 },
    { x: -7.4, z: 34 },
    { x: 7.4, z: -34 },
    { x: -7.4, z: -34 },
    { x: 34, z: 7.4 },
    { x: -34, z: 7.4 },
    { x: 34, z: -7.4 },
    { x: -34, z: -7.4 },
    { x: 26.2, z: 27.6 },
    { x: 27.8, z: -19.2 },
  ];
  const lampPoleGeo = track(new THREE.CylinderGeometry(0.065, 0.095, 4.4, 8));
  const lampBaseGeo = track(new THREE.CylinderGeometry(0.16, 0.2, 0.35, 8));
  const lampArmGeo = track(new THREE.BoxGeometry(0.75, 0.08, 0.08));
  const lampGlobeGeo = track(new THREE.SphereGeometry(0.22, 10, 8));
  lampCoords.forEach((lc) => {
    const pole = new THREE.Group();
    pole.position.set(lc.x, 0.08, lc.z);
    const base = new THREE.Mesh(lampBaseGeo, darkMetalMat);
    base.position.y = 0.175;
    const shaft = new THREE.Mesh(lampPoleGeo, darkMetalMat);
    shaft.position.y = 2.3;
    const arm = new THREE.Mesh(lampArmGeo, darkMetalMat);
    arm.position.set(lc.x > 0 ? -0.32 : 0.32, 4.45, 0);
    const globe = new THREE.Mesh(lampGlobeGeo, lampBulbMat);
    globe.position.set(lc.x > 0 ? -0.62 : 0.62, 4.28, 0);
    pole.add(base, shaft, arm, globe);
    group.add(pole);
    staticRoots.push(pole);
    colliders.push({
      minX: lc.x - 0.18,
      maxX: lc.x + 0.18,
      minZ: lc.z - 0.18,
      maxZ: lc.z + 0.18,
      maxY: 4.5,
      tag: 'street_lamp',
    });
  });

  const nearestLampLight = graphicsQuality !== 'low' ? new THREE.PointLight(0xffd27d, 0, 28, 1.65) : null;
  if (nearestLampLight) {
    nearestLampLight.position.set(-7.4, 4.6, -18);
    group.add(nearestLampLight);
    lampLights.push(nearestLampLight);
  }
  const secondLampLight =
    graphicsQuality === 'high' || graphicsQuality === 'ultra'
      ? new THREE.PointLight(0xffd27d, 0, 24, 1.65)
      : null;
  if (secondLampLight) {
    secondLampLight.position.set(7.4, 4.6, 18);
    group.add(secondLampLight);
    lampLights.push(secondLampLight);
  }
  const interiorRoomLight = graphicsQuality !== 'low' ? new THREE.PointLight(0xfff7ed, 0, 34, 1.0) : null;
  if (interiorRoomLight) {
    interiorRoomLight.position.set(0, 4.8, 0);
    group.add(interiorRoomLight);
  }
  const interiorFillLight = graphicsQuality !== 'low' ? new THREE.PointLight(0xe0f2fe, 0, 28, 1.1) : null;
  if (interiorFillLight) {
    interiorFillLight.position.set(0, 4.2, 0);
    group.add(interiorFillLight);
  }

  // Coastal harbor pier, lighthouse & boats stay strictly over the sea (zero road/land obstacles)
  const pierGroup = new THREE.Group();
  pierGroup.position.set(0, 0, 148);
  const pierDeck = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 0.34, 24)), woodPlankMat);
  pierDeck.position.set(0, 0.65, 11.5);
  pierDeck.receiveShadow = true;
  pierGroup.add(pierDeck);
  for (let pz = 2; pz <= 22; pz += 5) {
    [-3.1, 3.1].forEach((px) => {
      const piling = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 2.2, 8)), coopTrimMat);
      piling.position.set(px, 0.15, pz);
      pierGroup.add(piling);
    });
  }
  const pierSignTex = track(createShopSignTexture('SAHİL İSKELESİ', 'BALIKÇI BARINAĞI', '#0f172a', '#38bdf8', maxAnisotropy));
  const pierSign = new THREE.Mesh(
    track(new THREE.BoxGeometry(3.8, 0.85, 0.14)),
    track(new THREE.MeshStandardMaterial({ map: pierSignTex, roughness: 0.4 }))
  );
  pierSign.position.set(0, 2.2, 0.5);
  pierGroup.add(pierSign);
  group.add(pierGroup);

  const lhGroup = new THREE.Group();
  lhGroup.position.set(120, 0, 154);
  const lhMole = new THREE.Mesh(track(new THREE.CylinderGeometry(5.2, 6.2, 1.5, 12)), copingMat);
  lhMole.position.y = 0.2;
  const lhBase = new THREE.Mesh(track(new THREE.CylinderGeometry(2.1, 2.6, 5.5, 14)), concreteMat);
  lhBase.position.y = 3.2;
  const lhStripe = new THREE.Mesh(track(new THREE.CylinderGeometry(1.72, 2.08, 4.2, 14)), track(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 })));
  lhStripe.position.y = 8.0;
  const lhTop = new THREE.Mesh(track(new THREE.CylinderGeometry(1.45, 1.72, 3.0, 14)), concreteMat);
  lhTop.position.y = 11.6;
  const lhGallery = new THREE.Mesh(track(new THREE.CylinderGeometry(2.0, 1.9, 0.35, 14)), darkMetalMat);
  lhGallery.position.y = 13.2;
  const lhBeaconMat = track(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 2.2, roughness: 0.1 }));
  const lhLantern = new THREE.Mesh(track(new THREE.CylinderGeometry(1.05, 1.05, 1.45, 12)), lhBeaconMat);
  lhLantern.position.y = 14.1;
  const lhDome = new THREE.Mesh(track(new THREE.ConeGeometry(1.35, 1.1, 12)), darkMetalMat);
  lhDome.position.y = 15.35;
  lhGroup.add(lhMole, lhBase, lhStripe, lhTop, lhGallery, lhLantern, lhDome);
  group.add(lhGroup);

  const boatHullMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }));
  const boatTrimMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 }));
  const boatGroups: Array<{ group: THREE.Group; baseY: number; phase: number }> = [];
  [
    { x: -42, z: 168, rot: 0.35, phase: 0 },
    { x: 26, z: 165, rot: -0.45, phase: 2.1 },
    { x: 76, z: 170, rot: 0.18, phase: 4.2 },
  ].forEach((bSpec) => {
    const bg = new THREE.Group();
    bg.position.set(bSpec.x, 0.1, bSpec.z);
    bg.rotation.y = bSpec.rot;
    const hull = new THREE.Mesh(
      track(
        buildLoftedBody(
          [
            { z: -3.2, yCenter: 0.35, rx: 0.95, ry: 0.45, power: 2.4 },
            { z: 0.0, yCenter: 0.25, rx: 1.45, ry: 0.55, power: 2.2, bottomFlat: 0.6 },
            { z: 3.1, yCenter: 0.48, rx: 0.35, ry: 0.48, power: 2.0 },
          ],
          12
        )
      ),
      boatHullMat
    );
    const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 1.15, 1.85)), boatTrimMat);
    cabin.position.set(0, 1.05, -0.5);
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.07, 2.8, 6)), woodPlankMat);
    mast.position.set(0, 2.35, 0.65);
    bg.add(hull, cabin, mast);
    group.add(bg);
    boatGroups.push({ group: bg, baseY: 0.08, phase: bSpec.phase });
  });

  // --- INTERACTION HOTSPOTS (Clean ring-free storefronts & sidewalks; prompts trigger seamlessly on approach) ---
  const addHotspot = (
    id: string,
    x: number,
    z: number,
    radius: number,
    color: number,
    prompt: InteractionPrompt,
    y = 0.1,
    showRing = false
  ) => {
    const ringGeo = track(new THREE.RingGeometry(radius * 0.72, radius * 0.92, 28));
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    const markerMesh = new THREE.Mesh(ringGeo, ringMat);
    markerMesh.rotation.x = -Math.PI / 2;
    markerMesh.position.set(x, y, z);
    markerMesh.visible = showRing;
    group.add(markerMesh);
    hotspots.push({ id, x, z, y, radius, prompt, markerMesh, enabled: true });
  };

  addHotspot('hotspot_garage', -28, 12.5, 2.4, 0xf97316, {
    id: 'hotspot_garage',
    type: 'apt_enter',
    title: 'Usta Garaj & Bayi',
    subtitle: 'Galeri showroomunun içine gir',
    actionLabel: 'İçeri Gir',
    apartmentId: 'shop_garage',
    footOnly: true,
  });
  addHotspot('hotspot_repair', -22, 12.5, 2.1, 0x38bdf8, {
    id: 'hotspot_repair',
    type: 'apt_enter',
    title: 'Tamirhane & Modifiye',
    subtitle: 'Modifiye atölyesinin içine gir',
    actionLabel: 'İçeri Gir',
    apartmentId: 'shop_modify',
    footOnly: true,
  });
  addHotspot('hotspot_fuel', -22, 30.5, 2.5, 0xfacc15, {
    id: 'hotspot_fuel',
    type: 'fuel',
    title: 'Mahalle Petrol',
    subtitle: 'Depoyu tam doldur (120 ₺)',
    actionLabel: 'Yakıt Al',
  });
  addHotspot('hotspot_clothes', -9.5, -33, 2.2, 0x60a5fa, {
    id: 'hotspot_clothes',
    type: 'apt_enter',
    title: 'Moda Tekstil',
    subtitle: 'Giyim mağazasının içine gir',
    actionLabel: 'İçeri Gir',
    apartmentId: 'shop_clothes',
    footOnly: true,
  });
  addHotspot('hotspot_petshop', 39.8, -36, 2.3, 0xec4899, {
    id: 'hotspot_petshop',
    type: 'apt_enter',
    title: 'Mahalle Pet Shop',
    subtitle: 'Kuşçu dükkanının içine gir',
    actionLabel: 'İçeri Gir',
    apartmentId: 'shop_petshop',
    footOnly: true,
  });
  addHotspot('hotspot_bakkal_job', -24, -17.5, 2.1, 0x22c55e, {
    id: 'hotspot_bakkal_job',
    type: 'business_job',
    title: 'Yıldız Bakkal İşleri',
    subtitle: 'Aktif görevleri ve mahalle işlerini görüntüle',
    actionLabel: 'Görevlere Bak',
  });
  addHotspot('hotspot_kahve_job', 24, -19.5, 2.1, 0x22c55e, {
    id: 'hotspot_kahve_job',
    type: 'business_job',
    title: 'Çınar Kıraathanesi',
    subtitle: 'Çay servisi ve mahalle iş ilanları',
    actionLabel: 'İş İlanları',
  });

  addHotspot('hotspot_mechanic_job', -22, 17, 2.1, 0x38bdf8, {
    id: 'hotspot_mechanic_job',
    type: 'mechanic_job',
    title: 'Tamirci İş İlanı',
    subtitle: 'Acil motor bakım işi al (+820 ₺)',
    actionLabel: 'Tamir İşi Al',
    jobId: 'job_tamirci_musteri',
  });
  addHotspot('hotspot_repair_west', -128, 12, 2.4, 0x38bdf8, {
    id: 'hotspot_repair_west',
    type: 'repair',
    title: 'Büyük Sanayi Tamir',
    subtitle: 'Hasarlı motosikleti tamir ettir (150 ₺)',
    actionLabel: 'Tamir Et',
  });
  addHotspot('hotspot_fuel_east', 124, 14, 2.6, 0xfacc15, {
    id: 'hotspot_fuel_east',
    type: 'fuel',
    title: 'Doğu Petrol #2',
    subtitle: 'Kırsal istasyon · Depoyu tam doldur (120 ₺)',
    actionLabel: 'Yakıt Al',
  });
  addHotspot('hotspot_tea_garden', 58, 133, 2.5, 0xf87171, {
    id: 'hotspot_tea_garden',
    type: 'tea_garden',
    title: 'Sahil Çay Bahçesi',
    subtitle: 'Demli Çay & Simit molası (+45 XP, +25 Enerji) (40 ₺)',
    actionLabel: 'Çay & Simit Al',
  });

  // --- WALKABLE 3D STOREFRONTS: Pressing enter takes you INSIDE the furnished 3D shop ---
  addHotspot('hotspot_market_main', 24, 11.4, 2.35, 0x10b981, {
    id: 'hotspot_market_main',
    type: 'apt_enter',
    title: 'Mahalle Market',
    subtitle: 'Marketin içine gir',
    actionLabel: 'İçeri Gir',
    apartmentId: 'shop_market',
    footOnly: true,
  });
  addHotspot('hotspot_market_bakkal', -19.8, -17.5, 2.0, 0x10b981, {
    id: 'hotspot_market_bakkal',
    type: 'apt_enter',
    title: 'Yıldız Bakkal',
    subtitle: 'Bakkalın içine gir',
    actionLabel: 'İçeri Gir',
    apartmentId: 'shop_market',
    footOnly: true,
  });
  addHotspot('hotspot_barber_main', 28.5, -16, 2.3, 0x38bdf8, {
    id: 'hotspot_barber_main',
    type: 'apt_enter',
    title: 'Makas Berber',
    subtitle: 'Berber dükkanının içine gir',
    actionLabel: 'İçeri Gir',
    apartmentId: 'shop_barber',
    footOnly: true,
  });

  // --- NEW: MAHALLE BANK ATM KIOSK (Sidewalk beside Market) ---
  const atmGroup = new THREE.Group();
  atmGroup.position.set(14.2, 0.08, 13.6);
  const atmBodyMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.45 }));
  const atmAccentMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.25 }));
  const atmScreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.15,
    })
  );
  nightEmissiveMats.push(atmScreenMat);
  const atmBody = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 2.25, 0.92)), atmBodyMat);
  atmBody.position.y = 1.125;
  atmBody.castShadow = true;
  const atmTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 0.48, 1.08)), atmAccentMat);
  atmTop.position.set(0, 2.28, -0.06);
  const atmSignTex = track(createShopSignTexture('MAHALLE BANK', '7/24 ATM', '#0c4a6e', '#7dd3fc', maxAnisotropy));
  const atmSign = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.34, 0.36, 0.08)),
    track(new THREE.MeshStandardMaterial({ map: atmSignTex, roughness: 0.35 }))
  );
  atmSign.position.set(0, 2.28, -0.61);
  const atmScreen = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.5, 0.04)), atmScreenMat);
  atmScreen.position.set(0, 1.48, -0.47);
  const atmKeypad = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.1, 0.22)), darkMetalMat);
  atmKeypad.position.set(0, 1.08, -0.5);
  atmKeypad.rotation.x = -0.35;
  const atmSlot = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.05, 0.05)), atmScreenMat);
  atmSlot.position.set(0.32, 1.24, -0.47);
  atmGroup.add(atmBody, atmTop, atmSign, atmScreen, atmKeypad, atmSlot);
  group.add(atmGroup);
  colliders.push({ minX: 13.45, maxX: 14.95, minZ: 13.05, maxZ: 14.15, maxY: 2.5, tag: 'atm' });
  addHotspot('hotspot_atm_main', 14.2, 11.4, 2.1, 0x38bdf8, {
    id: 'hotspot_atm_main',
    type: 'atm',
    title: 'Mahalle Bank ATM',
    subtitle: 'Nakit yatır, çek ve banka bakiyeni yönet',
    actionLabel: 'ATM Kullan',
  });

  // --- NEW: 6 PARK & SIDEWALK BENCHES (Proper Seat Height + Facing + Otur / Ayağa Kalk) ---
  const benchWoodMat = track(new THREE.MeshStandardMaterial({ map: woodPlankTex, color: 0x9a5b2d, roughness: 0.78 }));
  const benchSeatGeo = track(new THREE.BoxGeometry(1.9, 0.08, 0.54));
  const benchBackGeo = track(new THREE.BoxGeometry(1.9, 0.44, 0.07));
  const benchLegGeo = track(new THREE.BoxGeometry(0.08, 0.42, 0.5));
  const benchDefs: Array<{ id: string; name: string; x: number; z: number; rotY: number }> = [
    { id: 'bench_park_1', name: 'Çınarlı Park Bankı', x: 28.0, z: 31.2, rotY: 0 },
    { id: 'bench_park_2', name: 'Çınarlı Park Bankı', x: 28.0, z: 36.2, rotY: Math.PI },
    { id: 'bench_market', name: 'Market Önü Bankı', x: 27.6, z: 10.6, rotY: Math.PI },
    { id: 'bench_kahve', name: 'Kıraathane Bankı', x: 21.0, z: -18.8, rotY: 0 },
    { id: 'bench_sahil_1', name: 'Sahil Kordon Bankı', x: -10.0, z: 141.5, rotY: 0 },
    { id: 'bench_sahil_2', name: 'Sahil Kordon Bankı', x: 10.0, z: 141.5, rotY: 0 },
  ];
  benchDefs.forEach((bd) => {
    const bg = new THREE.Group();
    bg.position.set(bd.x, 0.08, bd.z);
    bg.rotation.y = bd.rotY;
    const seat = new THREE.Mesh(benchSeatGeo, benchWoodMat);
    seat.position.set(0, 0.42, 0);
    seat.castShadow = true;
    seat.receiveShadow = true;
    const back = new THREE.Mesh(benchBackGeo, benchWoodMat);
    back.position.set(0, 0.72, -0.24);
    back.rotation.x = -0.14;
    back.castShadow = true;
    const legL = new THREE.Mesh(benchLegGeo, darkMetalMat);
    legL.position.set(-0.78, 0.21, 0);
    const legR = new THREE.Mesh(benchLegGeo, darkMetalMat);
    legR.position.set(0.78, 0.21, 0);
    bg.add(seat, back, legL, legR);
    group.add(bg);

    const fwdX = Math.sin(bd.rotY);
    const fwdZ = Math.cos(bd.rotY);
    benches.push({
      id: bd.id,
      name: bd.name,
      seatX: bd.x + fwdX * 0.05,
      seatY: 0.48,
      seatZ: bd.z + fwdZ * 0.05,
      seatRotY: bd.rotY,
      standX: bd.x + fwdX * 1.15,
      standZ: bd.z + fwdZ * 1.15,
    });
    colliders.push({
      minX: bd.x - 0.92,
      maxX: bd.x + 0.92,
      minZ: bd.z - 0.34,
      maxZ: bd.z + 0.34,
      maxY: 0.92,
      tag: bd.id,
    });
    addHotspot(`hotspot_${bd.id}`, bd.x + fwdX * 0.95, bd.z + fwdZ * 0.95, 1.55, 0x38bdf8, {
      id: `hotspot_${bd.id}`,
      type: 'bench_sit',
      title: bd.name,
      subtitle: 'Oturup dinlenirken enerjin yenilenir',
      actionLabel: 'Otur',
      benchId: bd.id,
      footOnly: true,
    });
  });

  // --- NEW: 6 TURKISH STREET TRASH BINS ---
  const binBodyMat = track(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.6, metalness: 0.25 }));
  const binLidMat = track(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.55, metalness: 0.3 }));
  const binBodyGeo = track(new THREE.CylinderGeometry(0.28, 0.23, 0.82, 12));
  const binLidGeo = track(new THREE.CylinderGeometry(0.31, 0.29, 0.1, 12));
  const binCoords: Array<{ id: string; x: number; z: number; label: string }> = [
    { id: 'trash_market', x: 29.8, z: 12.2, label: 'Market Çöp Kutusu' },
    { id: 'trash_bakkal', x: -18.2, z: -18.4, label: 'Bakkal Çöp Kutusu' },
    { id: 'trash_berber', x: 29.2, z: -19.2, label: 'Berber Çöp Kutusu' },
    { id: 'trash_kahve', x: 17.8, z: -20.6, label: 'Kıraathane Çöp Kutusu' },
    { id: 'trash_park', x: 31.6, z: 31.2, label: 'Park Çöp Kutusu' },
    { id: 'trash_apt', x: 33.0, z: 20.4, label: 'Apartman Çöp Kutusu' },
  ];
  binCoords.forEach((tb) => {
    const tbg = new THREE.Group();
    tbg.position.set(tb.x, 0.08, tb.z);
    const body = new THREE.Mesh(binBodyGeo, binBodyMat);
    body.position.y = 0.41;
    body.castShadow = true;
    const lid = new THREE.Mesh(binLidGeo, binLidMat);
    lid.position.y = 0.86;
    const rim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10)), darkMetalMat);
    rim.position.y = 0.92;
    tbg.add(body, lid, rim);
    group.add(tbg);
    colliders.push({ minX: tb.x - 0.3, maxX: tb.x + 0.3, minZ: tb.z - 0.3, maxZ: tb.z + 0.3, maxY: 1.0, tag: tb.id });
    addHotspot(`hotspot_${tb.id}`, tb.x, tb.z, 1.85, 0x22c55e, {
      id: `hotspot_${tb.id}`,
      type: 'trash_bin',
      title: tb.label,
      subtitle: 'Çantandaki eşyayı onayla at veya çöp bırak',
      actionLabel: 'Etkileşim',
      footOnly: true,
    });
  });

  // --- NEW: ENTERABLE CENTRAL APARTMENT ("Çınar Apartmanı") + SECLUDED FURNISHED LOBBY ---
  const aptX = 36.2;
  const aptZ = 15.2;
  const aptW = 7.2;
  const aptD = 7.6;
  const aptH = 12.2;
  const aptGroup = new THREE.Group();
  aptGroup.position.set(aptX, 0.08, aptZ);
  const aptWallMat = track(getFacadeMat('#e6d5c3', true).clone());
  const aptShell = new THREE.Mesh(track(new THREE.BoxGeometry(aptW, aptH, aptD)), aptWallMat);
  aptShell.position.y = aptH * 0.5;
  aptShell.castShadow = true;
  aptShell.receiveShadow = true;
  const aptRoof = new THREE.Mesh(track(new THREE.BoxGeometry(aptW + 0.3, 0.35, aptD + 0.3)), copingMat);
  aptRoof.position.y = aptH + 0.16;
  const aptSignTex = track(createShopSignTexture('ÇINAR APARTMANI', 'NO: 12 · GİRİŞ', '#334155', '#fde047', maxAnisotropy));
  const aptSign = new THREE.Mesh(
    track(new THREE.BoxGeometry(4.0, 0.85, 0.14)),
    track(new THREE.MeshStandardMaterial({ map: aptSignTex, roughness: 0.4 }))
  );
  aptSign.position.set(0, 3.6, aptD * 0.5 + 0.08);
  const aptCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.18, 1.35)), darkMetalMat);
  aptCanopy.position.set(0, 3.05, aptD * 0.5 + 0.65);
  const aptDoorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 2.8, 0.16)), darkMetalMat);
  aptDoorFrame.position.set(0, 1.4, aptD * 0.5 + 0.04);
  const aptDoorGlass = new THREE.Mesh(track(new THREE.BoxGeometry(1.88, 2.52, 0.06)), storeGlassMat);
  aptDoorGlass.position.set(0, 1.35, aptD * 0.5 + 0.11);
  const aptBellPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.34, 0.06)), darkMetalMat);
  aptBellPlate.position.set(1.38, 1.38, aptD * 0.5 + 0.08);
  const aptBellLedMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.65, roughness: 0.25 })
  );
  const aptBellBtn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 10)), aptBellLedMat);
  aptBellBtn.rotation.x = Math.PI / 2;
  aptBellBtn.position.set(1.38, 1.38, aptD * 0.5 + 0.115);
  aptGroup.add(aptShell, aptRoof, aptSign, aptCanopy, aptDoorFrame, aptDoorGlass, aptBellPlate, aptBellBtn);
  group.add(aptGroup);
  colliders.push({
    minX: aptX - aptW * 0.5,
    maxX: aptX + aptW * 0.5,
    minZ: aptZ - aptD * 0.5,
    maxZ: aptZ + aptD * 0.5,
    maxY: aptH,
    tag: 'cinar_apartmani',
  });
  doorbells.push({
    id: 'bell_cinar_apt',
    ledMat: aptBellLedMat,
    pulseTimer: 0,
    ownerLabel: 'Çınar Apartmanı',
  });

  // --- Procedural floor texture generator for realistic, varied shop interiors ---
  const makeShopFloorTex = (
    bg: string,
    tileA: string,
    tileB: string,
    grout: string,
    gridN: number,
    repeatX: number,
    repeatZ: number,
    checker = false,
    speckle = false
  ) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);
    const cell = 256 / gridN;
    for (let r = 0; r < gridN; r++) {
      for (let col = 0; col < gridN; col++) {
        ctx.fillStyle = checker
          ? (r + col) % 2 === 0
            ? tileA
            : tileB
          : (r * 3 + col * 5) % 2 === 0
            ? tileA
            : tileB;
        ctx.fillRect(col * cell + 2, r * cell + 2, cell - 4, cell - 4);
      }
    }
    ctx.strokeStyle = grout;
    ctx.lineWidth = 3;
    for (let i = 0; i <= gridN; i++) {
      const p = i * cell;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(256, p);
      ctx.stroke();
    }
    if (speckle) {
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(((i * 73) % 256), ((i * 139) % 256), 2, 2);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatZ);
    tex.anisotropy = maxAnisotropy;
    return track(tex);
  };

  const makeShopPosterTex = (title: string, subtitle: string, bg: string, fg: string, accent: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 256, 14);
    ctx.fillRect(0, 146, 256, 14);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 22, 236, 116);
    ctx.fillStyle = fg;
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 128, 66);
    ctx.fillStyle = accent;
    ctx.font = '600 15px sans-serif';
    ctx.fillText(subtitle, 128, 104);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return track(tex);
  };

  const shopPlantPotMat = track(new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.8 }));
  const shopLeafMat = track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 }));
  const exitGlowMat = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const ledStripMat = track(new THREE.MeshBasicMaterial({ color: 0xfffdf7 }));
  const lowCeilMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, emissive: 0xe2e8f0, emissiveIntensity: 0.22, roughness: 0.88 })
  );

  const addPottedPlant = (
    parent: THREE.Group,
    cx: number,
    cz: number,
    lx: number,
    lz: number,
    scale = 1
  ) => {
    const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28 * scale, 0.21 * scale, 0.52 * scale, 10)), shopPlantPotMat);
    pot.position.set(lx, 0.26 * scale, lz);
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05 * scale, 0.07 * scale, 0.72 * scale, 8)), interiorDoorMat);
    stem.position.set(lx, 0.76 * scale, lz);
    const crownA = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.38 * scale, 0)), shopLeafMat);
    crownA.position.set(lx, 1.25 * scale, lz);
    const crownB = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.26 * scale, 0)), shopLeafMat);
    crownB.position.set(lx + 0.14 * scale, 1.48 * scale, lz - 0.1 * scale);
    parent.add(pot, stem, crownA, crownB);
    colliders.push({
      minX: cx + lx - 0.32 * scale,
      maxX: cx + lx + 0.32 * scale,
      minZ: cz + lz - 0.32 * scale,
      maxZ: cz + lz + 0.32 * scale,
      maxY: 1.6 * scale,
    });
  };

  // --- ENLARGED, REALISTIC ÇINAR APARTMANI LOBBY at (-126, -308) ---
  const lobX = -126;
  const lobZ = -308;
  const lobW = 14;
  const lobD = 12;
  const lobH = 4.6;
  const lobGroup = new THREE.Group();
  lobGroup.position.set(lobX, 0, lobZ);
  const lobFloorTex = makeShopFloorTex('#cbd5e1', '#e2e8f0', '#d6dde6', '#94a3b8', 4, 4, 4, true, false);
  const lobFloorMat = track(new THREE.MeshStandardMaterial({ map: lobFloorTex, roughness: 0.35, metalness: 0.08 }));
  const lobWallMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf5efe6, emissive: 0xf5efe6, emissiveIntensity: 0.14, roughness: 0.88 })
  );
  const lobFloor = new THREE.Mesh(track(new THREE.PlaneGeometry(lobW, lobD)), lobFloorMat);
  lobFloor.rotation.x = -Math.PI / 2;
  lobFloor.position.y = 0.02;
  lobFloor.receiveShadow = true;
  const lobCeil = new THREE.Mesh(track(new THREE.BoxGeometry(lobW + 0.4, 0.2, lobD + 0.4)), lowCeilMat);
  lobCeil.position.y = lobH;
  const lobWallL = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, lobH, lobD)), lobWallMat);
  lobWallL.position.set(-lobW * 0.5, lobH * 0.5, 0);
  const lobWallR = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, lobH, lobD)), lobWallMat);
  lobWallR.position.set(lobW * 0.5, lobH * 0.5, 0);
  const lobWallB = new THREE.Mesh(track(new THREE.BoxGeometry(lobW, lobH, 0.28)), lobWallMat);
  lobWallB.position.set(0, lobH * 0.5, -lobD * 0.5);
  const lobWallF = new THREE.Mesh(track(new THREE.BoxGeometry(lobW, lobH, 0.28)), lobWallMat);
  lobWallF.position.set(0, lobH * 0.5, lobD * 0.5);
  const lobWainscot = track(new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.72 }));
  const lobBaseL = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 1.1, lobD - 0.1)), lobWainscot);
  lobBaseL.position.set(-lobW * 0.5 + 0.12, 0.55, 0);
  const lobBaseR = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 1.1, lobD - 0.1)), lobWainscot);
  lobBaseR.position.set(lobW * 0.5 - 0.12, 0.55, 0);
  const lobBaseB = new THREE.Mesh(track(new THREE.BoxGeometry(lobW - 0.1, 1.1, 0.32)), lobWainscot);
  lobBaseB.position.set(0, 0.55, -lobD * 0.5 + 0.12);
  const lobRug = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 0.03, 6.2)), doorMatRug);
  lobRug.position.set(0, 0.035, 1.0);
  // Wall-mounted steel mailbox bank + wooden notice board
  const mailboxBank = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 1.65, 0.36)), darkMetalMat);
  mailboxBank.position.set(-4.1, 1.62, -lobD * 0.5 + 0.34);
  const noticeBoard = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.0, 1.25, 0.1)),
    track(new THREE.MeshStandardMaterial({ map: makeShopPosterTex('ÇINAR APT.', 'AİDAT · DUYURULAR', '#1e293b', '#f8fafc', '#f59e0b'), roughness: 0.45 }))
  );
  noticeBoard.position.set(-lobW * 0.5 + 0.24, 1.9, -0.4);
  noticeBoard.rotation.y = Math.PI / 2;
  // Multi-step marble staircase with steel handrail
  const stairGroup = new THREE.Group();
  for (let si = 0; si < 7; si++) {
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.3, 0.48)), concreteMat);
    step.position.set(4.3, 0.15 + si * 0.28, -2.0 - si * 0.46);
    stairGroup.add(step);
  }
  const railPostA = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 8)), chromeMat);
  railPostA.position.set(2.75, 0.65, -2.1);
  const railPostB = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 8)), chromeMat);
  railPostB.position.set(2.75, 2.35, -4.8);
  const stairRail = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.07, 3.35)), chromeMat);
  stairRail.position.set(2.75, 1.92, -3.45);
  stairRail.rotation.x = 0.56;
  stairGroup.add(railPostA, railPostB, stairRail);
  // Elevator doors on back wall
  const elevFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 2.95, 0.26)), darkMetalMat);
  elevFrame.position.set(0, 1.475, -lobD * 0.5 + 0.24);
  const elevDoorL = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 2.68, 0.12)), chromeMat);
  elevDoorL.position.set(-0.56, 1.34, -lobD * 0.5 + 0.34);
  const elevDoorR = elevDoorL.clone();
  elevDoorR.position.x = 0.56;
  // Waiting wooden bench
  const lobBench = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.52, 0.72)), warmWoodMat);
  lobBench.position.set(-4.6, 0.26, 2.6);
  const lobBenchBack = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.56, 0.14)), darkWoodMat);
  lobBenchBack.position.set(-4.9, 0.78, 2.6);
  lobBenchBack.rotation.y = Math.PI / 2;
  lobBench.rotation.y = Math.PI / 2;
  const lobExitDoor = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 2.8, 0.18)), interiorDoorMat);
  lobExitDoor.position.set(0, 1.4, lobD * 0.5 - 0.18);
  const lobExitSign = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.26, 0.08)), exitGlowMat);
  lobExitSign.position.set(0, 3.05, lobD * 0.5 - 0.22);
  const lobLedA = new THREE.Mesh(track(new THREE.BoxGeometry(5.5, 0.08, 0.55)), ledStripMat);
  lobLedA.position.set(0, lobH - 0.14, -2.5);
  const lobLedB = lobLedA.clone();
  lobLedB.position.z = 2.5;
  lobGroup.add(
    lobFloor, lobCeil, lobWallL, lobWallR, lobWallB, lobWallF,
    lobBaseL, lobBaseR, lobBaseB, lobRug, mailboxBank, noticeBoard,
    stairGroup, elevFrame, elevDoorL, elevDoorR, lobBench, lobBenchBack,
    lobExitDoor, lobExitSign, lobLedA, lobLedB
  );
  addPottedPlant(lobGroup, lobX, lobZ, -5.8, -4.6, 1.15);
  addPottedPlant(lobGroup, lobX, lobZ, 5.8, 4.6, 1.1);
  group.add(lobGroup);

  houseZones.push({
    id: 'apt_cinar_lobby',
    minX: lobX - lobW * 0.48,
    maxX: lobX + lobW * 0.48,
    minZ: lobZ - lobD * 0.48,
    maxZ: lobZ + lobD * 0.48,
    ceilingY: lobH,
    lightY: lobH - 0.6,
    centerX: lobX,
    centerZ: lobZ,
  });
  colliders.push(
    { minX: lobX - lobW * 0.5 - 0.35, maxX: lobX - lobW * 0.5 + 0.32, minZ: lobZ - lobD * 0.5, maxZ: lobZ + lobD * 0.5, maxY: lobH },
    { minX: lobX + lobW * 0.5 - 0.32, maxX: lobX + lobW * 0.5 + 0.35, minZ: lobZ - lobD * 0.5, maxZ: lobZ + lobD * 0.5, maxY: lobH },
    { minX: lobX - lobW * 0.5, maxX: lobX + lobW * 0.5, minZ: lobZ - lobD * 0.5 - 0.35, maxZ: lobZ - lobD * 0.5 + 0.32, maxY: lobH },
    { minX: lobX - lobW * 0.5, maxX: lobX + lobW * 0.5, minZ: lobZ + lobD * 0.5 - 0.32, maxZ: lobZ + lobD * 0.5 + 0.35, maxY: lobH },
    // Solid staircase, mailbox bank & waiting bench colliders
    { minX: lobX + 2.55, maxX: lobX + 6.2, minZ: lobZ - 5.6, maxZ: lobZ - 1.7, maxY: 2.3 },
    { minX: lobX - 5.9, maxX: lobX - 2.3, minZ: lobZ - 6.0, maxZ: lobZ - 5.2, maxY: 2.4 },
    { minX: lobX - 5.1, maxX: lobX - 4.1, minZ: lobZ + 1.25, maxZ: lobZ + 3.95, maxY: 1.0 }
  );

  apartments.push({
    id: 'apt_cinar',
    name: 'Çınar Apartmanı',
    enterX: lobX,
    enterY: 0.08,
    enterZ: lobZ + lobD * 0.5 - 2.3,
    enterRotY: Math.PI,
    exitX: aptX,
    exitY: 0.08,
    exitZ: aptZ + aptD * 0.5 + 1.8,
    exitRotY: 0,
  });
  addHotspot('hotspot_apt_enter_cinar', aptX, aptZ + aptD * 0.5 + 1.45, 1.8, 0x14b8a6, {
    id: 'hotspot_apt_enter_cinar',
    type: 'apt_enter',
    title: 'Çınar Apartmanı',
    subtitle: 'Apartman lobisine giriş yap',
    actionLabel: 'İçeri Gir',
    apartmentId: 'apt_cinar',
    footOnly: true,
  });
  addHotspot('hotspot_bell_cinar_apt', aptX + 1.6, aptZ + aptD * 0.5 + 0.85, 1.25, 0xf59e0b, {
    id: 'hotspot_bell_cinar_apt',
    type: 'doorbell',
    title: 'Çınar Apartmanı Zili',
    subtitle: 'Kapı ziline bas (No: 12)',
    actionLabel: 'Zili Çal',
    apartmentId: 'bell_cinar_apt',
    footOnly: true,
  });
  addHotspot('hotspot_apt_exit_cinar', lobX, lobZ + lobD * 0.5 - 1.15, 1.85, 0x14b8a6, {
    id: 'hotspot_apt_exit_cinar',
    type: 'apt_exit',
    title: 'Çınar Apartmanı Çıkışı',
    subtitle: 'Sokağa geri çık',
    actionLabel: 'Dışarı Çık',
    apartmentId: 'apt_cinar',
    footOnly: true,
  });

  // --- 6 ENLARGED, REALISTIC WALK-IN 3D SHOP INTERIORS WITH 100% SOLID FURNITURE COLLIDERS ---
  interface ShopBuildHelpers {
    addSolidBox: (
      lx: number,
      ly: number,
      lz: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      opts?: { castShadow?: boolean; pad?: number }
    ) => THREE.Mesh;
    addLocalCollider: (lx: number, lz: number, halfW: number, halfD: number, maxY: number, tag?: string) => void;
    addPoster: (
      lx: number,
      ly: number,
      lz: number,
      rotY: number,
      pw: number,
      ph: number,
      title: string,
      sub: string,
      bg: string,
      fg: string,
      accent: string
    ) => void;
    addPlant: (lx: number, lz: number, scale?: number) => void;
  }

  const buildWalkInShop = (opts: {
    id: string;
    name: string;
    cx: number;
    cz: number;
    w: number;
    d: number;
    h: number;
    exitX: number;
    exitZ: number;
    exitRotY: number;
    floorTex: THREE.Texture;
    floorRough?: number;
    floorMetal?: number;
    wallHex: number;
    wainscotHex: number;
    accentHex: number;
    signTitle: string;
    signSub: string;
    signBg: string;
    signFg: string;
    counterPrompt: InteractionPrompt;
    jobStation?: { lx: number; lz: number; style?: string; prompt: InteractionPrompt };
    extraJobStations?: Array<{ lx: number; lz: number; style?: string; prompt: InteractionPrompt }>;
    decorate?: (g: THREE.Group, h: ShopBuildHelpers) => void;
  }) => {
    const sg = new THREE.Group();
    sg.position.set(opts.cx, 0, opts.cz);

    const floorMat = track(
      new THREE.MeshStandardMaterial({
        map: opts.floorTex,
        roughness: opts.floorRough ?? 0.52,
        metalness: opts.floorMetal ?? 0.06,
      })
    );
    const wallMat = track(
      new THREE.MeshStandardMaterial({
        color: opts.wallHex,
        emissive: opts.wallHex,
        emissiveIntensity: 0.14,
        roughness: 0.86,
      })
    );
    const wainscotMat = track(new THREE.MeshStandardMaterial({ color: opts.wainscotHex, roughness: 0.68 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: opts.accentHex, roughness: 0.38, metalness: 0.12 }));

    const fl = new THREE.Mesh(track(new THREE.PlaneGeometry(opts.w, opts.d)), floorMat);
    fl.rotation.x = -Math.PI / 2;
    fl.position.y = 0.02;
    fl.receiveShadow = true;
    const ceil = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.5, 0.22, opts.d + 0.5)), lowCeilMat);
    ceil.position.y = opts.h;

    const wL = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, opts.h, opts.d)), wallMat);
    wL.position.set(-opts.w * 0.5, opts.h * 0.5, 0);
    const wR = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, opts.h, opts.d)), wallMat);
    wR.position.set(opts.w * 0.5, opts.h * 0.5, 0);
    const wB = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w, opts.h, 0.3)), wallMat);
    wB.position.set(0, opts.h * 0.5, -opts.d * 0.5);
    const wF = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w, opts.h, 0.3)), wallMat);
    wF.position.set(0, opts.h * 0.5, opts.d * 0.5);

    // Lower wainscoting wall trim + upper accent cornice band
    const wsH = 1.08;
    const wsL = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, wsH, opts.d - 0.1)), wainscotMat);
    wsL.position.set(-opts.w * 0.5 + 0.14, wsH * 0.5, 0);
    const wsR = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, wsH, opts.d - 0.1)), wainscotMat);
    wsR.position.set(opts.w * 0.5 - 0.14, wsH * 0.5, 0);
    const wsB = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w - 0.1, wsH, 0.34)), wainscotMat);
    wsB.position.set(0, wsH * 0.5, -opts.d * 0.5 + 0.14);
    const corniceB = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w - 0.1, 0.14, 0.36)), accentMat);
    corniceB.position.set(0, opts.h - 0.28, -opts.d * 0.5 + 0.16);
    const corniceL = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.14, opts.d - 0.1)), accentMat);
    corniceL.position.set(-opts.w * 0.5 + 0.16, opts.h - 0.28, 0);
    const corniceR = corniceL.clone();
    corniceR.position.x = opts.w * 0.5 - 0.16;

    // Wide crisp back-wall shop sign
    const signTex = track(createShopSignTexture(opts.signTitle, opts.signSub, opts.signBg, opts.signFg, maxAnisotropy));
    const signBoard = new THREE.Mesh(
      track(new THREE.BoxGeometry(Math.min(opts.w - 4.2, 6.8), 1.18, 0.16)),
      track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.32 }))
    );
    signBoard.position.set(0, opts.h - 1.05, -opts.d * 0.5 + 0.26);

    // Full L-shaped reception / checkout counter positioned safely behind cashier lane
    const counterZ = -opts.d * 0.5 + 3.2;
    const counterW = 5.2;
    const counter = new THREE.Mesh(track(new THREE.BoxGeometry(counterW, 1.04, 1.06)), accentMat);
    counter.position.set(0, 0.52, counterZ);
    counter.castShadow = true;
    const counterTop = new THREE.Mesh(track(new THREE.BoxGeometry(counterW + 0.2, 0.11, 1.24)), concreteMat);
    counterTop.position.set(0, 1.09, counterZ);
    const counterKick = new THREE.Mesh(track(new THREE.BoxGeometry(counterW - 0.1, 0.14, 1.12)), darkMetalMat);
    counterKick.position.set(0, 0.07, counterZ);
    // Cash register dual-screen POS + card terminal + impulse stand
    const regBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.24, 0.44)), darkMetalMat);
    regBase.position.set(-1.15, 1.26, counterZ);
    const regScreen = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.54, 0.36, 0.05)),
      track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
    );
    regScreen.position.set(-1.15, 1.54, counterZ - 0.12);
    regScreen.rotation.x = -0.22;
    const cardTerm = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.12, 0.3)), darkMetalMat);
    cardTerm.position.set(0.75, 1.2, counterZ + 0.2);
    const cardScreen = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.16, 0.02, 0.12)),
      track(new THREE.MeshBasicMaterial({ color: 0x4ade80 }))
    );
    cardScreen.position.set(0.75, 1.27, counterZ + 0.2);
    const sideWing = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 1.04, 1.45)), accentMat);
    sideWing.position.set(counterW * 0.5 - 0.475, 0.52, counterZ - 0.72);
    const sideWingTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.08, 0.11, 1.52)), concreteMat);
    sideWingTop.position.set(counterW * 0.5 - 0.475, 1.09, counterZ - 0.72);

    // Hinged double glass-trimmed automatic swinging exit doors + brass entry bell + illuminated ÇIKIŞ sign
    const exitDoorZ = opts.d * 0.5 - 0.18;
    const exitDoorFrameL = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 2.9, 0.28)), darkMetalMat);
    exitDoorFrameL.position.set(-1.32, 1.45, exitDoorZ);
    const exitDoorFrameR = exitDoorFrameL.clone();
    exitDoorFrameR.position.x = 1.32;
    const exitDoorFrameTop = new THREE.Mesh(track(new THREE.BoxGeometry(2.82, 0.2, 0.28)), darkMetalMat);
    exitDoorFrameTop.position.set(0, 2.86, exitDoorZ);

    const shopBrassMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.82, roughness: 0.26 }));
    const shopKickMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 }));

    const shopPivotL = new THREE.Group();
    shopPivotL.position.set(-1.22, 1.35, exitDoorZ);
    const leafL = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 2.66, 0.1)), interiorDoorMat);
    leafL.position.set(0.59, 0, 0);
    const leafGlassL = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 1.62, 0.12)), glassTintMat);
    leafGlassL.position.set(0.59, 0.22, 0);
    const kickL = new THREE.Mesh(track(new THREE.BoxGeometry(1.16, 0.26, 0.12)), shopKickMat);
    kickL.position.set(0.59, -1.16, 0);
    const pushBarL = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.06, 0.14)), chromeMat);
    pushBarL.position.set(0.59, -0.22, -0.09);
    const handleL = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.38, 0.1)), shopBrassMat);
    handleL.position.set(1.04, -0.15, -0.09);
    shopPivotL.add(leafL, leafGlassL, kickL, pushBarL, handleL);

    const shopPivotR = new THREE.Group();
    shopPivotR.position.set(1.22, 1.35, exitDoorZ);
    const leafR = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 2.66, 0.1)), interiorDoorMat);
    leafR.position.set(-0.59, 0, 0);
    const leafGlassR = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 1.62, 0.12)), glassTintMat);
    leafGlassR.position.set(-0.59, 0.22, 0);
    const kickR = new THREE.Mesh(track(new THREE.BoxGeometry(1.16, 0.26, 0.12)), shopKickMat);
    kickR.position.set(-0.59, -1.16, 0);
    const pushBarR = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.06, 0.14)), chromeMat);
    pushBarR.position.set(-0.59, -0.22, -0.09);
    const handleR = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.38, 0.1)), shopBrassMat);
    handleR.position.set(-1.04, -0.15, -0.09);
    shopPivotR.add(leafR, leafGlassR, kickR, pushBarR, handleR);

    // Classic overhead Turkish corner-shop brass entry bell
    const bellBracket = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.18, 0.16)), darkMetalMat);
    bellBracket.position.set(0.32, 2.74, exitDoorZ - 0.18);
    const bellCup = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65)), shopBrassMat);
    bellCup.position.set(0.32, 2.62, exitDoorZ - 0.22);

    const exitSignBox = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 0.28, 0.1)), exitGlowMat);
    exitSignBox.position.set(0, 3.12, opts.d * 0.5 - 0.24);
    const matWelcome = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 0.032, 1.4)), accentMat);
    matWelcome.position.set(0, 0.03, opts.d * 0.5 - 1.15);

    const shopDoorCollider: AABB = {
      minX: opts.cx - 1.24,
      maxX: opts.cx + 1.24,
      minZ: opts.cz + exitDoorZ - 0.18,
      maxZ: opts.cz + exitDoorZ + 0.18,
      maxY: 2.8,
      disabled: true,
    };
    doors.push({
      id: `door_exit_${opts.id}`,
      label: `${opts.name} Kapısı`,
      pivotL: shopPivotL,
      pivotR: shopPivotR,
      openRotL: -1.32,
      openRotR: 1.32,
      isOpen: false,
      progress: 0,
      collider: shopDoorCollider,
      x: opts.cx,
      z: opts.cz + exitDoorZ,
      autoSwing: true,
    });

    // Subtle floor baseboard trim + pendant drop lamps over counter for layered interior realism
    const baseTrimL = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.16, opts.d - 0.3)), darkMetalMat);
    baseTrimL.position.set(-opts.w * 0.5 + 0.18, 0.08, 0);
    const baseTrimR = baseTrimL.clone();
    baseTrimR.position.x = opts.w * 0.5 - 0.18;
    const baseTrimB = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w - 0.3, 0.16, 0.1)), darkMetalMat);
    baseTrimB.position.set(0, 0.08, -opts.d * 0.5 + 0.18);
    sg.add(baseTrimL, baseTrimR, baseTrimB);

    [-1.4, 1.4].forEach((px) => {
      const cord = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.95, 6)), darkMetalMat);
      cord.position.set(px, opts.h - 0.56, counterZ);
      const shade = new THREE.Mesh(track(new THREE.ConeGeometry(0.28, 0.24, 12, 1, true)), darkMetalMat);
      shade.position.set(px, opts.h - 1.08, counterZ);
      const bulb = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.08, 8, 8)),
        track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }))
      );
      bulb.position.set(px, opts.h - 1.15, counterZ);
      sg.add(cord, shade, bulb);
    });

    // Full ceiling grid of bright linear LED light fixtures (4 bars across large shop)
    const ledGeo = track(new THREE.BoxGeometry(Math.min(opts.w * 0.36, 5.8), 0.09, 0.46));
    [-opts.w * 0.24, opts.w * 0.24].forEach((lx) => {
      [-opts.d * 0.22, opts.d * 0.18].forEach((lz) => {
        const panel = new THREE.Mesh(ledGeo, ledStripMat);
        panel.position.set(lx, opts.h - 0.16, lz);
        sg.add(panel);
      });
    });

    sg.add(
      fl, ceil, wL, wR, wB, wF, wsL, wsR, wsB, corniceB, corniceL, corniceR,
      signBoard, counter, counterTop, counterKick, sideWing, sideWingTop,
      regBase, regScreen, cardTerm, cardScreen,
      exitDoorFrameL, exitDoorFrameR, exitDoorFrameTop,
      shopPivotL, shopPivotR, bellBracket, bellCup, exitSignBox, matWelcome
    );

    const helpers: ShopBuildHelpers = {
      addLocalCollider: (lx, lz, halfW, halfD, maxY, tag) => {
        colliders.push({
          minX: opts.cx + lx - halfW,
          maxX: opts.cx + lx + halfW,
          minZ: opts.cz + lz - halfD,
          maxZ: opts.cz + lz + halfD,
          maxY,
          tag,
        });
      },
      addSolidBox: (lx, ly, lz, w, h, d, mat, bOpts) => {
        const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
        m.position.set(lx, ly, lz);
        if (bOpts?.castShadow) m.castShadow = true;
        sg.add(m);
        const pad = bOpts?.pad ?? 0.04;
        colliders.push({
          minX: opts.cx + lx - w * 0.5 - pad,
          maxX: opts.cx + lx + w * 0.5 + pad,
          minZ: opts.cz + lz - d * 0.5 - pad,
          maxZ: opts.cz + lz + d * 0.5 + pad,
          maxY: ly + h * 0.5,
        });
        return m;
      },
      addPoster: (lx, ly, lz, rotY, pw, ph, title, sub, bg, fg, accent) => {
        const pTex = makeShopPosterTex(title, sub, bg, fg, accent);
        const frame = new THREE.Mesh(track(new THREE.BoxGeometry(pw + 0.14, ph + 0.14, 0.06)), darkMetalMat);
        const face = new THREE.Mesh(
          track(new THREE.BoxGeometry(pw, ph, 0.08)),
          track(new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.42 }))
        );
        const pg = new THREE.Group();
        pg.position.set(lx, ly, lz);
        pg.rotation.y = rotY;
        pg.add(frame, face);
        sg.add(pg);
      },
      addPlant: (lx, lz, scale = 1) => addPottedPlant(sg, opts.cx, opts.cz, lx, lz, scale),
    };

    opts.decorate?.(sg, helpers);
    group.add(sg);

    houseZones.push({
      id: `${opts.id}_zone`,
      minX: opts.cx - opts.w * 0.48,
      maxX: opts.cx + opts.w * 0.48,
      minZ: opts.cz - opts.d * 0.48,
      maxZ: opts.cz + opts.d * 0.48,
      ceilingY: opts.h,
      lightY: opts.h - 0.65,
      centerX: opts.cx,
      centerZ: opts.cz,
    });

    // Solid interior walls + full L-shaped counter colliders
    colliders.push(
      { minX: opts.cx - opts.w * 0.5 - 0.35, maxX: opts.cx - opts.w * 0.5 + 0.32, minZ: opts.cz - opts.d * 0.5, maxZ: opts.cz + opts.d * 0.5, maxY: opts.h },
      { minX: opts.cx + opts.w * 0.5 - 0.32, maxX: opts.cx + opts.w * 0.5 + 0.35, minZ: opts.cz - opts.d * 0.5, maxZ: opts.cz + opts.d * 0.5, maxY: opts.h },
      { minX: opts.cx - opts.w * 0.5, maxX: opts.cx + opts.w * 0.5, minZ: opts.cz - opts.d * 0.5 - 0.35, maxZ: opts.cz - opts.d * 0.5 + 0.32, maxY: opts.h },
      { minX: opts.cx - opts.w * 0.5, maxX: opts.cx + opts.w * 0.5, minZ: opts.cz + opts.d * 0.5 - 0.32, maxZ: opts.cz + opts.d * 0.5 + 0.35, maxY: opts.h },
      { minX: opts.cx - counterW * 0.5 - 0.12, maxX: opts.cx + counterW * 0.5 + 0.12, minZ: opts.cz + counterZ - 0.65, maxZ: opts.cz + counterZ + 0.65, maxY: 1.35 },
      { minX: opts.cx + counterW * 0.5 - 1.05, maxX: opts.cx + counterW * 0.5 + 0.12, minZ: opts.cz + counterZ - 1.55, maxZ: opts.cz + counterZ + 0.65, maxY: 1.35 }
    );

    apartments.push({
      id: opts.id,
      name: opts.name,
      enterX: opts.cx,
      enterY: 0.08,
      enterZ: opts.cz + opts.d * 0.5 - 2.35,
      enterRotY: Math.PI,
      exitX: opts.exitX,
      exitY: 0.08,
      exitZ: opts.exitZ,
      exitRotY: opts.exitRotY,
    });

    // Direct counter action hotspot on right side (cashier talk sits on left side!)
    addHotspot(`hotspot_in_${opts.id}`, opts.cx + 1.75, opts.cz + counterZ + 1.7, 1.65, opts.accentHex, {
      ...opts.counterPrompt,
      footOnly: true,
    });
    // Interactive themed in-shop work stations (realistic shop furniture + solid colliders + zero ground rings)
    const addJobStation = (lx: number, lz: number, style: string | undefined, jobPrompt: InteractionPrompt) => {
      const stGroup = new THREE.Group();
      stGroup.position.set(lx, 0, lz);
      const stBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.78, 0.76)), warmWoodMat);
      stBase.position.y = 0.39;
      stBase.castShadow = true;
      const stTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.24, 0.07, 0.84)), accentMat);
      stTop.position.y = 0.81;
      stGroup.add(stBase, stTop);
      if (style === 'market_crates' || style === 'market_produce') {
        const boxA = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.28, 0.44)), crateWoodMat);
        boxA.position.set(-0.26, 0.99, 0);
        const item = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.11, 7, 6)),
          style === 'market_produce' ? fruitOrangeMat : fruitRedMat
        );
        item.position.set(-0.26, 1.18, 0);
        const boxB = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.26, 0.4)), fruitGreenMat);
        boxB.position.set(0.28, 0.98, 0);
        stGroup.add(boxA, item, boxB);
      } else if (style === 'barber_towel' || style === 'barber_sweep') {
        const towelMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }));
        const bottleMat = track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.35 }));
        const tw1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.14, 0.34)), towelMat);
        tw1.position.set(-0.24, 0.92, 0);
        const tw2 = tw1.clone();
        tw2.position.y = 1.07;
        const bt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10)), bottleMat);
        bt.position.set(0.32, 0.99, 0);
        stGroup.add(tw1, tw2, bt);
      } else if (style === 'pet_feed' || style === 'pet_aquarium') {
        const sack = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.48, 0.34, 0.38)),
          track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 }))
        );
        sack.position.set(-0.26, 1.01, 0);
        const bowl = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.2, 0.16, 0.12, 12)),
          track(new THREE.MeshStandardMaterial({ color: style === 'pet_aquarium' ? 0x0ea5e9 : 0xf97316, roughness: 0.35 }))
        );
        bowl.position.set(0.3, 0.91, 0);
        stGroup.add(sack, bowl);
      } else if (style === 'garage_polish' || style === 'garage_tire' || style === 'modify_tools' || style === 'modify_oil') {
        const chest = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.56, 0.36, 0.42)),
          track(new THREE.MeshStandardMaterial({ color: style === 'modify_oil' ? 0xf59e0b : 0xdc2626, roughness: 0.35, metalness: 0.45 }))
        );
        chest.position.set(-0.22, 1.02, 0);
        const can = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 10)),
          chromeMat
        );
        can.position.set(0.34, 0.99, 0);
        stGroup.add(chest, can);
      } else {
        // Boutique clothes folding / steam press table
        const stackA = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.46, 0.16, 0.38)),
          track(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.78 }))
        );
        stackA.position.set(-0.24, 0.93, 0);
        const stackB = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.46, 0.16, 0.38)),
          track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.78 }))
        );
        stackB.position.set(-0.24, 1.09, 0);
        const iron = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.16, 0.22)), chromeMat);
        iron.position.set(0.3, 0.93, 0);
        stGroup.add(stackA, stackB, iron);
      }
      // Subtle warm task indicator LED strip embedded neatly on front bevel
      const ledStrip = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.56, 0.04, 0.04)),
        track(new THREE.MeshBasicMaterial({ color: 0x22c55e }))
      );
      ledStrip.position.set(0, 0.81, 0.43);
      stGroup.add(ledStrip);
      sg.add(stGroup);
      colliders.push({
        minX: opts.cx + lx - 0.66,
        maxX: opts.cx + lx + 0.66,
        minZ: opts.cz + lz - 0.48,
        maxZ: opts.cz + lz + 0.48,
        maxY: 1.15,
        tag: `shop_job_station_${jobPrompt.jobId || opts.id}`,
      });
      addHotspot(jobPrompt.id, opts.cx + lx, opts.cz + lz, 2.05, 0x22c55e, {
        ...jobPrompt,
        footOnly: true,
      });
    };
    if (opts.jobStation) {
      addJobStation(opts.jobStation.lx, opts.jobStation.lz, opts.jobStation.style, opts.jobStation.prompt);
    }
    if (opts.extraJobStations) {
      for (const es of opts.extraJobStations) {
        addJobStation(es.lx, es.lz, es.style, es.prompt);
      }
    }
    // Exit door hotspot
    addHotspot(`hotspot_exit_${opts.id}`, opts.cx, opts.cz + opts.d * 0.5 - 1.15, 1.85, 0x14b8a6, {
      id: `hotspot_exit_${opts.id}`,
      type: 'apt_exit',
      title: `${opts.name} Çıkışı`,
      subtitle: 'Dışarı sokağa çık',
      actionLabel: 'Dışarı Çık',
      apartmentId: opts.id,
      footOnly: true,
    });
  };

  // 1) Mahalle Market (22 × 18m, h = 5.5m) — spacious Turkish neighborhood supermarket
  buildWalkInShop({
    id: 'shop_market',
    name: 'Mahalle Market',
    cx: -82,
    cz: -308,
    w: 22,
    d: 18,
    h: 5.5,
    exitX: 24,
    exitZ: 10.6,
    exitRotY: Math.PI,
    floorTex: makeShopFloorTex('#cbd5e1', '#f1f5f9', '#e2e8f0', '#94a3b8', 6, 6, 5, false, false),
    floorRough: 0.34,
    wallHex: 0xf8fafc,
    wainscotHex: 0x065f46,
    accentHex: 0x10b981,
    signTitle: 'MAHALLE MARKET',
    signSub: 'SU · SİMİT · AYRAN · MANAV · ATİŞTIRMALIK',
    signBg: '#065f46',
    signFg: '#ecfdf5',
    counterPrompt: {
      id: 'hotspot_in_shop_market',
      type: 'market',
      title: 'Market Kasası',
      subtitle: 'Ürünleri seç ve satın al',
      actionLabel: 'Alışveriş Yap',
    },
    jobStation: {
      lx: -1.45,
      lz: 1.8,
      style: 'market_crates',
      prompt: {
        id: 'hotspot_job_market',
        type: 'shop_job',
        jobId: 'job_market_shelf',
        title: 'Raf Dizme İşi',
        subtitle: 'Kolileri raflara yerleştir (+220 ₺, +35 XP)',
        actionLabel: 'Raf Diz',
        rewardMoney: 220,
        rewardXp: 35,
      },
    },
    extraJobStations: [
      {
        lx: 1.55,
        lz: 4.9,
        style: 'market_produce',
        prompt: {
          id: 'hotspot_job_market_produce',
          type: 'shop_job',
          jobId: 'job_market_produce',
          title: 'Manav Kasası Diz',
          subtitle: 'Taze meyve ve sebzeleri düzenle (+200 ₺, +32 XP)',
          actionLabel: 'Kasa Diz',
          rewardMoney: 200,
          rewardXp: 32,
        },
      },
    ],
    decorate: (g, h) => {
      const shelfMetal = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.3 }));
      const boardMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
      const fridgeGlow = track(new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.48, roughness: 0.14 }));
      const prodCols = [0xef4444, 0xf59e0b, 0x3b82f6, 0x22c55e, 0xeab308, 0xa855f7, 0xf97316];
      // Two tall wall shelving banks (solid) + packed colorful products on 3 levels
      [-8.25, 8.25].forEach((sx, si) => {
        h.addSolidBox(sx, 1.35, 0.3, 0.9, 2.7, 9.6, shelfMetal, { castShadow: true });
        for (let lv = 0; lv < 3; lv++) {
          const plank = new THREE.Mesh(track(new THREE.BoxGeometry(0.96, 0.06, 9.6)), boardMat);
          plank.position.set(sx + (sx > 0 ? -0.25 : 0.25), 0.72 + lv * 0.76, 0.3);
          g.add(plank);
          for (let bi = 0; bi < 8; bi++) {
            const box = new THREE.Mesh(
              track(new THREE.BoxGeometry(0.46, 0.44, 0.76)),
              track(new THREE.MeshStandardMaterial({ color: prodCols[(bi + lv * 2 + si * 3) % prodCols.length], roughness: 0.48 }))
            );
            box.position.set(sx + (sx > 0 ? -0.35 : 0.35), 0.98 + lv * 0.76, -3.5 + bi * 1.05);
            g.add(box);
          }
        }
      });
      // Two central double-sided gondola aisles (leaving wide 3.2m center walkway!)
      [-3.95, 3.95].forEach((gx, gi) => {
        h.addSolidBox(gx, 0.98, 0.9, 1.28, 1.96, 5.8, shelfMetal, { castShadow: true });
        for (let lv = 0; lv < 2; lv++) {
          for (let bi = 0; bi < 5; bi++) {
            const c = prodCols[(bi + gi * 2 + lv) % prodCols.length];
            const itemMat = track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.44 }));
            const pL = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.42, 0.78)), itemMat);
            pL.position.set(gx - 0.56, 0.78 + lv * 0.68, -1.3 + bi * 1.1);
            const pR = pL.clone();
            pR.position.x = gx + 0.56;
            g.add(pL, pR);
          }
        }
      });
      // Triple illuminated cold-beverage glass fridge along back-right wall
      h.addSolidBox(6.1, 1.5, -6.75, 4.6, 3.0, 1.05, darkMetalMat, { castShadow: true });
      [-1.4, 0, 1.4].forEach((dx) => {
        const doorGlass = new THREE.Mesh(track(new THREE.BoxGeometry(1.22, 2.35, 0.08)), fridgeGlow);
        doorGlass.position.set(6.1 + dx, 1.52, -6.2);
        const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.72, 0.08)), chromeMat);
        handle.position.set(6.1 + dx + 0.48, 1.55, -6.12);
        g.add(doorGlass, handle);
      });
      // Turkish bakery / simit glass showcase counter on back-left wall
      h.addSolidBox(-6.2, 0.62, -6.45, 3.4, 1.24, 1.15, warmWoodMat, { castShadow: true });
      const bakGlass = new THREE.Mesh(track(new THREE.BoxGeometry(3.25, 0.68, 0.92)), glassTintMat);
      bakGlass.position.set(-6.2, 1.58, -6.45);
      g.add(bakGlass);
      for (let s = 0; s < 4; s++) {
        const simit = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.18, 0.06, 8, 16)),
          track(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 }))
        );
        simit.rotation.x = Math.PI / 2;
        simit.position.set(-7.15 + s * 0.62, 1.32, -6.42);
        g.add(simit);
      }
      // Manav (produce crate stand) near front-left entrance
      const crates: Array<{ lx: number; color: number }> = [
        { lx: -5.4, color: 0xf97316 },
        { lx: -3.7, color: 0xdc2626 },
      ];
      crates.forEach(({ lx, color }) => {
        h.addSolidBox(lx, 0.42, 5.2, 1.45, 0.84, 1.25, crateWoodMat, { castShadow: true });
        const produce = new THREE.Mesh(
          track(new THREE.BoxGeometry(1.22, 0.2, 1.02)),
          track(new THREE.MeshStandardMaterial({ color, roughness: 0.62 }))
        );
        produce.position.set(lx, 0.92, 5.2);
        g.add(produce);
      });
      // Shopping basket stack near front-right entrance
      h.addSolidBox(5.2, 0.48, 5.3, 0.95, 0.96, 0.95, track(new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.45 })));
      // Weighing scale on manav stand + hanging aisle category boards
      const scaleBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.14, 0.38)), chromeMat);
      scaleBase.position.set(-4.55, 0.92, 5.2);
      const scaleTray = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.18, 0.05, 12)), chromeMat);
      scaleTray.position.set(-4.55, 1.04, 5.2);
      const aisleSignA = new THREE.Mesh(
        track(new THREE.BoxGeometry(2.2, 0.42, 0.08)),
        track(new THREE.MeshStandardMaterial({ map: makeShopPosterTex('TEMEL GIDA', 'MAKARNA · YAĞ · ÇAY', '#065f46', '#ecfdf5', '#facc15'), roughness: 0.4 }))
      );
      aisleSignA.position.set(-3.95, 3.35, 0.9);
      const aisleSignB = new THREE.Mesh(
        track(new THREE.BoxGeometry(2.2, 0.42, 0.08)),
        track(new THREE.MeshStandardMaterial({ map: makeShopPosterTex('ATİŞTIRMALIK', 'BİSKÜVİ · CİPS · SU', '#0c4a6e', '#e0f2fe', '#38bdf8'), roughness: 0.4 }))
      );
      aisleSignB.position.set(3.95, 3.35, 0.9);
      g.add(scaleBase, scaleTray, aisleSignA, aisleSignB);
      h.addPoster(-10.76, 3.3, -1.2, Math.PI / 2, 2.2, 1.25, 'TAZE MANAV', 'GÜNLÜK MEYVE & SEBZE', '#064e3b', '#ecfdf5', '#facc15');
      h.addPoster(10.76, 3.3, -1.2, -Math.PI / 2, 2.2, 1.25, 'SOĞUK İÇECEK', 'AYRAN · SU · GAZOZ', '#0c4a6e', '#e0f2fe', '#38bdf8');
      h.addPlant(7.8, 6.2, 1.05);
    },
  });

  // 2) Makas Berber (21 × 17m, h = 5.3m) — classic upscale Turkish barbershop
  buildWalkInShop({
    id: 'shop_barber',
    name: 'Makas Berber',
    cx: -38,
    cz: -308,
    w: 21,
    d: 17,
    h: 5.3,
    exitX: 28.5,
    exitZ: -14.8,
    exitRotY: 0,
    floorTex: makeShopFloorTex('#94a3b8', '#f8fafc', '#1e293b', '#64748b', 6, 5, 4, true, false),
    floorRough: 0.28,
    floorMetal: 0.08,
    wallHex: 0xf1f5f9,
    wainscotHex: 0x3b2416,
    accentHex: 0x0284c7,
    signTitle: 'MAKAS BERBER',
    signSub: 'SAÇ KESİM · SAKAL · BUHARLI BAKIM',
    signBg: '#0c4a6e',
    signFg: '#e0f2fe',
    counterPrompt: {
      id: 'hotspot_in_shop_barber',
      type: 'barber',
      title: 'Berber Koltuğu',
      subtitle: 'Saç modelini ve rengini değiştir',
      actionLabel: 'Saç Kesimi',
    },
    jobStation: {
      lx: -2.4,
      lz: 0.4,
      style: 'barber_towel',
      prompt: {
        id: 'hotspot_job_barber',
        type: 'shop_job',
        jobId: 'job_barber_towel',
        title: 'Havlu & Koltuk Düzeni',
        subtitle: 'Sıcak havluları katla, koltukları temizle (+240 ₺, +38 XP)',
        actionLabel: 'Düzenle',
        rewardMoney: 240,
        rewardXp: 38,
      },
    },
    extraJobStations: [
      {
        lx: 2.3,
        lz: 0.9,
        style: 'barber_sweep',
        prompt: {
          id: 'hotspot_job_barber_sweep',
          type: 'shop_job',
          jobId: 'job_barber_sweep',
          title: 'Zemin & Ayna Bakımı',
          subtitle: 'Koltuk çevresini ve aynaları parlat (+210 ₺, +34 XP)',
          actionLabel: 'Temizle',
          rewardMoney: 210,
          rewardXp: 34,
        },
      },
    ],
    decorate: (g, h) => {
      const chairLeather = track(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.36 }));
      const mirrorMat = track(new THREE.MeshStandardMaterial({ color: 0xcbe9ff, metalness: 0.9, roughness: 0.06 }));
      const sofaLeather = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42 }));
      // 4 hydraulic barber stations (2 left, 2 right) with solid colliders
      [-5.6, 5.6].forEach((sideX) => {
        const wallX = sideX > 0 ? 10.12 : -10.12;
        const faceSign = sideX > 0 ? -1 : 1;
        [-1.3, 2.2].forEach((cz) => {
          // Vanity cabinet & mirror against side wall
          h.addSolidBox(wallX - faceSign * 0.22, 0.46, cz, 0.65, 0.92, 2.2, darkWoodMat, { castShadow: true });
          const mirrorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 1.95, 1.75)), darkMetalMat);
          mirrorFrame.position.set(wallX - faceSign * 0.02, 1.92, cz);
          const mirror = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 1.72, 1.52)), mirrorMat);
          mirror.position.set(wallX - faceSign * 0.04, 1.92, cz);
          // Hydraulic barber chair
          const ped = new THREE.Mesh(track(new THREE.CylinderGeometry(0.5, 0.54, 0.28, 16)), chromeMat);
          ped.position.set(sideX, 0.14, cz);
          const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.44, 0.95)), chairLeather);
          seat.position.set(sideX, 0.58, cz);
          const back = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.92, 0.9)), chairLeather);
          back.position.set(sideX - faceSign * 0.4, 1.12, cz);
          const armL = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.1, 0.14)), chromeMat);
          armL.position.set(sideX, 0.86, cz - 0.46);
          const armR = armL.clone();
          armR.position.z = cz + 0.46;
          g.add(mirrorFrame, mirror, ped, seat, back, armL, armR);
          h.addLocalCollider(sideX, cz, 0.62, 0.62, 1.65);
        });
      });
      // Towel warmer & product display shelf on back-left wall
      h.addSolidBox(-6.3, 1.15, -6.3, 2.2, 2.3, 0.72, darkWoodMat, { castShadow: true });
      h.addSolidBox(6.3, 1.0, -6.3, 1.9, 2.0, 0.72, darkWoodMat, { castShadow: true });
      // Spinning red-white-blue barber poles flanking back counter
      [-3.5, 3.5].forEach((px) => {
        const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 1.35, 14)), barberPoleMat);
        pole.position.set(px, 2.15, -6.2);
        barberPoleMeshes.push(pole);
        g.add(pole);
      });
      // Waiting lounge sofa + marble coffee table near front-right
      h.addSolidBox(4.3, 0.32, 5.15, 3.2, 0.64, 1.05, sofaLeather, { castShadow: true });
      const sofaBack = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.62, 0.24)), sofaLeather);
      sofaBack.position.set(4.3, 0.85, 5.58);
      g.add(sofaBack);
      h.addSolidBox(-4.4, 0.28, 5.1, 2.1, 0.56, 1.05, warmWoodMat, { castShadow: true });
      // Folded warm white towel stacks + cologne bottles + wall clock
      const towelMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }));
      const bottleMat = track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.35 }));
      for (let ti = 0; ti < 3; ti++) {
        const tw = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.14, 0.38)), towelMat);
        tw.position.set(-6.3, 2.36 + ti * 0.15, -6.3);
        g.add(tw);
      }
      [-5.9, -6.3, -6.7].forEach((bx) => {
        const bt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8)), bottleMat);
        bt.position.set(bx, 1.05, -6.3);
        g.add(bt);
      });
      const clockFace = new THREE.Mesh(track(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 18)), track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })));
      clockFace.rotation.x = Math.PI / 2;
      clockFace.position.set(0, 3.1, -8.32);
      const clockRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.37, 0.04, 8, 18)), darkMetalMat);
      clockRim.position.set(0, 3.1, -8.3);
      g.add(clockFace, clockRim);
      h.addPoster(0, 3.3, 8.32, Math.PI, 2.6, 1.25, 'MAKAS SALON', 'SAÇ · SAKAL · CİLT BAKIMI', '#0f172a', '#f8fafc', '#38bdf8');
      h.addPlant(-7.2, 5.8, 1.15);
      h.addPlant(7.2, 5.8, 1.1);
    },
  });

  // 3) Mahalle Pet Shop / Kuşçu (21 × 17.5m, h = 5.3m)
  buildWalkInShop({
    id: 'shop_petshop',
    name: 'Mahalle Pet Shop',
    cx: 6,
    cz: -308,
    w: 21,
    d: 17.5,
    h: 5.3,
    exitX: 39.8,
    exitZ: -34.2,
    exitRotY: 0,
    floorTex: makeShopFloorTex('#b48a5a', '#d7b88c', '#c9a878', '#8d663c', 4, 5, 5, false, false),
    floorRough: 0.6,
    wallHex: 0xfef9e7,
    wainscotHex: 0x7c2d12,
    accentHex: 0xec4899,
    signTitle: 'MAHALLE PET SHOP',
    signSub: 'GÜVERCİN · KAFES · AKVARYUM · KUŞ YEMİ',
    signBg: '#831843',
    signFg: '#fdf2f8',
    counterPrompt: {
      id: 'hotspot_in_shop_petshop',
      type: 'petshop',
      title: 'Kuşçu Tezgahı',
      subtitle: 'Kuş ve yem satın al',
      actionLabel: 'Pet Shop Aç',
    },
    jobStation: {
      lx: 0.4,
      lz: 1.6,
      style: 'pet_feed',
      prompt: {
        id: 'hotspot_job_petshop',
        type: 'shop_job',
        jobId: 'job_petshop_feed',
        title: 'Kafes & Yem Bakımı',
        subtitle: 'Yemlikleri doldur ve kafesleri düzenle (+250 ₺, +40 XP)',
        actionLabel: 'Bakım Yap',
        rewardMoney: 250,
        rewardXp: 40,
      },
    },
    extraJobStations: [
      {
        lx: -4.2,
        lz: -2.4,
        style: 'pet_aquarium',
        prompt: {
          id: 'hotspot_job_petshop_aquarium',
          type: 'shop_job',
          jobId: 'job_petshop_aquarium',
          title: 'Akvaryum Temizliği',
          subtitle: 'Camları sil, filtreyi kontrol et (+260 ₺, +42 XP)',
          actionLabel: 'Temizle',
          rewardMoney: 260,
          rewardXp: 42,
        },
      },
    ],
    decorate: (g, h) => {
      const cageMat = track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.68, roughness: 0.28, wireframe: true }));
      const waterMat = track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.12 }));
      const birdCols = [0x38bdf8, 0xfacc15, 0xf87171, 0x4ade80, 0xf8fafc, 0xc084fc, 0xfb923c, 0x2dd4bf];
      // Two large solid wooden birdcage towers along left and right walls (8 cages!)
      [-6.8, 6.8].forEach((sx, si) => {
        h.addSolidBox(sx, 0.42, 0.6, 1.55, 0.84, 7.6, darkWoodMat, { castShadow: true });
        for (let ci = 0; ci < 4; ci++) {
          const cz = -2.35 + ci * 1.95;
          const cage = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 1.48, 1.38)), cageMat);
          cage.position.set(sx, 1.58, cz);
          const bird = new THREE.Mesh(
            track(new THREE.SphereGeometry(0.19, 10, 10)),
            track(new THREE.MeshStandardMaterial({ color: birdCols[(si * 4 + ci) % birdCols.length], roughness: 0.45 }))
          );
          bird.position.set(sx, 1.45, cz);
          const perch = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 6)), warmWoodMat);
          perch.rotation.z = Math.PI / 2;
          perch.position.set(sx, 1.32, cz);
          g.add(cage, bird, perch);
        }
        h.addLocalCollider(sx, 0.6, 0.9, 3.9, 2.35);
      });
      // Giant glowing turquoise wall aquarium on back-left wall
      h.addSolidBox(-5.6, 0.58, -6.45, 4.2, 1.16, 1.05, darkMetalMat, { castShadow: true });
      const aqTank = new THREE.Mesh(track(new THREE.BoxGeometry(3.92, 1.42, 0.84)), waterMat);
      aqTank.position.set(-5.6, 1.88, -6.45);
      const aqHood = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.22, 1.0)), darkMetalMat);
      aqHood.position.set(-5.6, 2.68, -6.45);
      g.add(aqTank, aqHood);
      h.addLocalCollider(-5.6, -6.45, 2.2, 0.6, 2.8);
      // Kibble & burlap birdseed sacks stack on back-right wall
      const sackMat = track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.92 }));
      const sackMat2 = track(new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.85 }));
      h.addSolidBox(5.6, 0.56, -6.15, 1.15, 1.12, 0.95, sackMat, { castShadow: true });
      h.addSolidBox(4.3, 0.48, -6.15, 1.15, 0.96, 0.95, sackMat2, { castShadow: true });
      h.addSolidBox(6.8, 0.62, -6.15, 1.15, 1.24, 0.95, sackMat, { castShadow: true });
      // Central cat-tree tower & pet bed display island
      h.addSolidBox(-2.8, 0.36, 1.5, 1.65, 0.72, 1.65, track(new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.86 })));
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 1.45, 10)), sackMat);
      post.position.set(-2.8, 1.42, 1.5);
      const topPad = new THREE.Mesh(track(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 14)), track(new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.8 })));
      topPad.position.set(-2.8, 2.18, 1.5);
      g.add(post, topPad);
      h.addLocalCollider(-2.8, 1.5, 0.95, 0.95, 2.3);
      h.addSolidBox(3.1, 0.52, 2.2, 2.1, 1.04, 1.2, warmWoodMat, { castShadow: true });
      // Feeding bowls row & hanging bird toy rings
      [0.6, 1.3, 2.0].forEach((bx, bi) => {
        const bowl = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.18, 0.14, 0.1, 12)),
          track(new THREE.MeshStandardMaterial({ color: bi % 2 === 0 ? 0xf97316 : 0x38bdf8, roughness: 0.35 }))
        );
        bowl.position.set(2.45 + bx * 0.45, 1.09, 2.2);
        g.add(bowl);
      });
      h.addPoster(-10.26, 3.25, -1.0, Math.PI / 2, 2.2, 1.25, 'TAKLACI KUŞLAR', 'KÜMES & ÖZEL YEMLER', '#831843', '#fdf2f8', '#facc15');
      h.addPoster(10.26, 3.25, -1.0, -Math.PI / 2, 2.2, 1.25, 'AKVARYUM', 'BALIK · FİLTRE · DEKOR', '#0c4a6e', '#e0f2fe', '#38bdf8');
      h.addPlant(-6.6, 5.6, 1.15);
      h.addPlant(6.6, 5.6, 1.15);
    },
  });

  // 4) Usta Garaj & Galeri (24 × 20m, h = 5.9m) — flagship motorcycle showroom
  buildWalkInShop({
    id: 'shop_garage',
    name: 'Usta Garaj & Galeri',
    cx: 52,
    cz: -308,
    w: 24,
    d: 20,
    h: 5.9,
    exitX: -28,
    exitZ: 11.4,
    exitRotY: Math.PI,
    floorTex: makeShopFloorTex('#0f172a', '#334155', '#273449', '#475569', 6, 7, 6, false, true),
    floorRough: 0.24,
    floorMetal: 0.28,
    wallHex: 0x1e293b,
    wainscotHex: 0x0f172a,
    accentHex: 0xf97316,
    signTitle: 'USTA GARAJ & GALERİ',
    signSub: 'MOTOSİKLET SATIŞ · TEST · FİLO SHOWROOM',
    signBg: '#7c2d12',
    signFg: '#ffedd5',
    counterPrompt: {
      id: 'hotspot_in_shop_garage',
      type: 'garage',
      title: 'Galeri Masası',
      subtitle: 'Motosiklet satın al veya seç',
      actionLabel: 'Garajı Aç',
    },
    jobStation: {
      lx: -2.8,
      lz: 4.8,
      style: 'garage_polish',
      prompt: {
        id: 'hotspot_job_garage',
        type: 'shop_job',
        jobId: 'job_garage_polish',
        title: 'Motosiklet Cilalama',
        subtitle: 'Showroom motorlarını parlat (+320 ₺, +50 XP)',
        actionLabel: 'Cilala',
        rewardMoney: 320,
        rewardXp: 50,
      },
    },
    extraJobStations: [
      {
        lx: 3.4,
        lz: 4.8,
        style: 'garage_tire',
        prompt: {
          id: 'hotspot_job_garage_tire',
          type: 'shop_job',
          jobId: 'job_garage_tire',
          title: 'Lastik Basınç Kontrolü',
          subtitle: 'Sergideki motorların havasını ayarla (+290 ₺, +46 XP)',
          actionLabel: 'Kontrol Et',
          rewardMoney: 290,
          rewardXp: 46,
        },
      },
    ],
    decorate: (g, h) => {
      const padMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.55 }));
      const rimGlow = track(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      // 3 illuminated circular showroom podiums with real 3D motorcycles + solid colliders
      const showcaseBikes: Array<{
        id: 'turuncu_450_sxf' | 'bmw_s1000rr' | 'yamaha_r25';
        px: number;
        pz: number;
        ry: number;
      }> = [
        { id: 'turuncu_450_sxf', px: -6.2, pz: 0.2, ry: 0.65 },
        { id: 'bmw_s1000rr', px: 0, pz: 1.4, ry: 0.15 },
        { id: 'yamaha_r25', px: 6.2, pz: 0.2, ry: -0.65 },
      ];
      showcaseBikes.forEach(({ id, px, pz, ry }) => {
        const pad = new THREE.Mesh(track(new THREE.CylinderGeometry(2.05, 2.22, 0.2, 24)), padMat);
        pad.position.set(px, 0.1, pz);
        const ring = new THREE.Mesh(track(new THREE.TorusGeometry(2.12, 0.06, 8, 32)), rimGlow);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(px, 0.21, pz);
        g.add(pad, ring);
        const spec = MOTORCYCLES.find((m) => m.id === id);
        if (spec) {
          const dispRig = buildMotorcycleModel(
            spec.bikeClass,
            DEFAULT_BIKE_MODS(spec.defaultColor),
            contactTex,
            false,
            spec.id
          );
          dispRig.root.position.set(px, 0.2, pz);
          dispRig.root.rotation.y = ry;
          dispRig.setLights(true, false, true);
          g.add(dispRig.root);
          disposables.push(dispRig);
        }
        h.addLocalCollider(px, pz, 1.9, 1.9, 1.65, `garage_podium_${id}`);
      });
      // Red rolling tool chest + glass helmet showcase on back walls
      h.addSolidBox(7.8, 0.72, -7.4, 2.6, 1.44, 0.9, track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.5 })), { castShadow: true });
      h.addSolidBox(-7.8, 1.05, -7.4, 2.6, 2.1, 0.85, darkMetalMat, { castShadow: true });
      const helmCols = [0xf97316, 0x38bdf8, 0xeab308, 0xef4444];
      helmCols.forEach((hc, idx) => {
        const helm = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.22, 12, 10)),
          track(new THREE.MeshStandardMaterial({ color: hc, metalness: 0.55, roughness: 0.2 }))
        );
        helm.position.set(-8.65 + idx * 0.56, 2.34, -7.4);
        g.add(helm);
      });
      // Client lounge leather sofa + coffee table near front-left corner
      h.addSolidBox(-6.9, 0.35, 6.2, 3.3, 0.7, 1.08, track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 })), { castShadow: true });
      h.addSolidBox(-6.9, 0.25, 4.45, 1.8, 0.5, 0.88, darkWoodMat);
      // Chrome showroom stanchion posts flanking centerpiece podium + spec plaque stand
      [-2.35, 2.35].forEach((sx) => {
        const postBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 12)), chromeMat);
        postBase.position.set(sx, 0.04, 3.2);
        const postRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 0.92, 10)), chromeMat);
        postRod.position.set(sx, 0.5, 3.2);
        g.add(postBase, postRod);
      });
      const plaqueStand = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.96, 0.08)), darkMetalMat);
      plaqueStand.position.set(3.2, 0.48, 2.6);
      plaqueStand.rotation.x = -0.22;
      g.add(plaqueStand);
      h.addPoster(-11.76, 3.55, -1.6, Math.PI / 2, 2.8, 1.5, 'SUPERBIKE', '0% PEŞİN · TAKAS İMKANI', '#7c2d12', '#ffedd5', '#f97316');
      h.addPoster(11.76, 3.55, -1.6, -Math.PI / 2, 2.8, 1.5, 'ENDURO FİLO', 'YENİ MODEL MOTOCROSS', '#0f172a', '#f8fafc', '#f97316');
      h.addPlant(8.8, 6.8, 1.25);
    },
  });

  // 5) Tamirhane & Modifiye (24 × 19m, h = 5.7m) — heavy-duty performance workshop
  buildWalkInShop({
    id: 'shop_modify',
    name: 'Tamirhane & Modifiye',
    cx: 98,
    cz: -308,
    w: 24,
    d: 19,
    h: 5.7,
    exitX: -22,
    exitZ: 11.4,
    exitRotY: Math.PI,
    floorTex: makeShopFloorTex('#18181b', '#3f3f46', '#33333a', '#52525b', 5, 6, 5, false, true),
    floorRough: 0.48,
    floorMetal: 0.16,
    wallHex: 0x27272a,
    wainscotHex: 0x18181b,
    accentHex: 0x38bdf8,
    signTitle: 'TAMİRHANE & MODİFİYE',
    signSub: 'EGZOZ · TURBO · BOYAMA · DYNO AYAR',
    signBg: '#0c4a6e',
    signFg: '#bae6fd',
    counterPrompt: {
      id: 'hotspot_in_shop_modify',
      type: 'modify',
      title: 'Modifiye Tezgahı',
      subtitle: 'Motoru güçlendir, boya ve egzoz değiştir',
      actionLabel: 'Modifiye Et',
    },
    jobStation: {
      lx: 0,
      lz: 2.3,
      style: 'modify_tools',
      prompt: {
        id: 'hotspot_job_modify',
        type: 'shop_job',
        jobId: 'job_modify_parts',
        title: 'Parça & Lastik Hazırlık',
        subtitle: 'Takım ve yedek parçaları hazırla (+340 ₺, +55 XP)',
        actionLabel: 'Hazırla',
        rewardMoney: 340,
        rewardXp: 55,
      },
    },
    extraJobStations: [
      {
        lx: -5.4,
        lz: -3.2,
        style: 'modify_oil',
        prompt: {
          id: 'hotspot_job_modify_oil',
          type: 'shop_job',
          jobId: 'job_modify_oil',
          title: 'Yağ & Zincir Bakımı',
          subtitle: 'Motor yağı ve zincir gerginliğini kontrol et (+360 ₺, +58 XP)',
          actionLabel: 'Bakım Yap',
          rewardMoney: 360,
          rewardXp: 58,
        },
      },
    ],
    decorate: (g, h) => {
      const liftMat = track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.55, roughness: 0.3 }));
      const hazardMat = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }));
      const redToolMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.45 }));
      // 2 full hydraulic motorcycle lifts with real 3D bikes + solid colliders
      const lifts: Array<{ id: 'mavi_wr450f' | 'ktm_duke_390'; lx: number; lz: number; ry: number }> = [
        { id: 'mavi_wr450f', lx: -4.2, lz: 0.9, ry: 0.18 },
        { id: 'ktm_duke_390', lx: 4.2, lz: 0.9, ry: -0.18 },
      ];
      lifts.forEach(({ id, lx, lz, ry }) => {
        const border = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.04, 4.4)), hazardMat);
        border.position.set(lx, 0.03, lz);
        const deck = new THREE.Mesh(track(new THREE.BoxGeometry(2.75, 0.28, 3.9)), liftMat);
        deck.position.set(lx, 0.16, lz);
        const ramp = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.14, 1.0)), darkMetalMat);
        ramp.position.set(lx, 0.08, lz + 2.4);
        ramp.rotation.x = 0.24;
        g.add(border, deck, ramp);
        const spec = MOTORCYCLES.find((m) => m.id === id);
        if (spec) {
          const liftBike = buildMotorcycleModel(
            spec.bikeClass,
            DEFAULT_BIKE_MODS(spec.defaultColor),
            contactTex,
            false,
            spec.id
          );
          liftBike.root.position.set(lx, 0.3, lz);
          liftBike.root.rotation.y = ry;
          liftBike.setLights(true, false, true);
          g.add(liftBike.root);
          disposables.push(liftBike);
        }
        h.addLocalCollider(lx, lz, 1.55, 2.05, 1.75, `modify_lift_${id}`);
      });
      // Stacked sport tire racks on both side walls (solid)
      const tireMat = track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92 }));
      [-8.75, 8.75].forEach((tx) => {
        for (let st = 0; st < 2; st++) {
          const stackZ = -1.6 + st * 3.4;
          for (let i = 0; i < 4; i++) {
            const tire = new THREE.Mesh(track(new THREE.TorusGeometry(0.46, 0.18, 8, 18)), tireMat);
            tire.rotation.x = Math.PI / 2;
            tire.position.set(tx, 0.2 + i * 0.36, stackZ);
            g.add(tire);
          }
          h.addLocalCollider(tx, stackZ, 0.72, 0.72, 1.65);
        }
      });
      // Oil drums (back-left) & steel mechanic workbenches + red tool cabinets (back-right)
      const drumColors = [0xf59e0b, 0x0284c7, 0x16a34a];
      drumColors.forEach((dc, idx) => {
        const dx = -7.9 + idx * 1.15;
        const drum = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.42, 0.42, 1.18, 14)),
          track(new THREE.MeshStandardMaterial({ color: dc, roughness: 0.38, metalness: 0.5 }))
        );
        drum.position.set(dx, 0.59, -6.5);
        g.add(drum);
        h.addLocalCollider(dx, -6.5, 0.48, 0.48, 1.25);
      });
      h.addSolidBox(6.8, 0.55, -6.9, 4.2, 1.1, 1.0, darkMetalMat, { castShadow: true });
      h.addSolidBox(6.8, 0.76, -5.2, 1.8, 1.52, 0.72, redToolMat, { castShadow: true });
      // Diagnostic monitor on workbench
      const mon = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.95, 0.58, 0.06)),
        track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
      );
      mon.position.set(6.8, 1.56, -7.1);
      g.add(mon);
      // Exposed ceiling steel I-beams
      [-3.5, 0, 3.5].forEach((bz) => {
        const beam = new THREE.Mesh(track(new THREE.BoxGeometry(23.6, 0.24, 0.26)), darkMetalMat);
        beam.position.set(0, 5.42, bz);
        g.add(beam);
      });
      // Blue workshop air compressor tank on back-left wall + wrench pegboard
      h.addSolidBox(-5.2, 0.65, -6.9, 1.35, 1.3, 0.65, track(new THREE.MeshStandardMaterial({ color: 0x0369a1, metalness: 0.55, roughness: 0.35 })), { castShadow: true });
      const pegBoard = new THREE.Mesh(
        track(new THREE.BoxGeometry(3.4, 1.2, 0.08)),
        track(new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.65, metalness: 0.35 }))
      );
      pegBoard.position.set(6.8, 2.25, -9.32);
      g.add(pegBoard);
      h.addPoster(-11.76, 3.35, -1.8, Math.PI / 2, 2.5, 1.4, 'PERFORMANS', 'EGZOZ & YAZILIM AYARI', '#0c4a6e', '#e0f2fe', '#38bdf8');
      h.addPoster(11.76, 3.35, -1.8, -Math.PI / 2, 2.5, 1.4, 'DİNO TEST', 'HP & TORK ÖLÇÜMÜ', '#18181b', '#f8fafc', '#facc15');
    },
  });

  // 6) Moda Tekstil (22 × 18m, h = 5.5m) — bright modern fashion & riding gear boutique
  buildWalkInShop({
    id: 'shop_clothes',
    name: 'Moda Tekstil',
    cx: 142,
    cz: -308,
    w: 22,
    d: 18,
    h: 5.5,
    exitX: -9.5,
    exitZ: -31.8,
    exitRotY: 0,
    floorTex: makeShopFloorTex('#d6cfc4', '#f4efe8', '#ebe4d8', '#c8beb0', 6, 5, 5, false, false),
    floorRough: 0.32,
    wallHex: 0xfafaf9,
    wainscotHex: 0x1e3a8a,
    accentHex: 0x60a5fa,
    signTitle: 'MODA TEKSTİL',
    signSub: 'CEKET · PANTOLON · KASK · ELDİVEN',
    signBg: '#1e3a8a',
    signFg: '#eff6ff',
    counterPrompt: {
      id: 'hotspot_in_shop_clothes',
      type: 'clothes',
      title: 'Giyim Reyonu',
      subtitle: 'Kıyafet ve kask seçeneklerini aç',
      actionLabel: 'Giyim Aç',
    },
    jobStation: {
      lx: -1.85,
      lz: -1.7,
      style: 'clothes_rack',
      prompt: {
        id: 'hotspot_job_clothes',
        type: 'shop_job',
        jobId: 'job_clothes_rack',
        title: 'Askı & Reyon Düzeni',
        subtitle: 'Kıyafetleri katla, askıları düzenle (+260 ₺, +42 XP)',
        actionLabel: 'Reyon Diz',
        rewardMoney: 260,
        rewardXp: 42,
      },
    },
    extraJobStations: [
      {
        lx: 2.35,
        lz: -1.7,
        style: 'clothes_press',
        prompt: {
          id: 'hotspot_job_clothes_press',
          type: 'shop_job',
          jobId: 'job_clothes_press',
          title: 'Ütü & Paketleme İşi',
          subtitle: 'Yeni ürünleri buharla ütüle ve paketle (+275 ₺, +44 XP)',
          actionLabel: 'Ütüle',
          rewardMoney: 275,
          rewardXp: 44,
        },
      },
    ],
    decorate: (g, h) => {
      const clothCols = [0x1e293b, 0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x9333ea];
      // 4 brushed-steel garment racks (2 left, 2 right) with solid colliders
      [-6.8, 6.8].forEach((rx, ri) => {
        [-1.8, 2.5].forEach((rz, zi) => {
          const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 3.6, 8)), chromeMat);
          bar.rotation.x = Math.PI / 2;
          bar.position.set(rx, 1.65, rz);
          const legA = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 1.65, 0.65)), chromeMat);
          legA.position.set(rx, 0.825, rz - 1.75);
          const legB = legA.clone();
          legB.position.z = rz + 1.75;
          g.add(bar, legA, legB);
          for (let ci = 0; ci < 5; ci++) {
            const jkt = new THREE.Mesh(
              track(new THREE.BoxGeometry(0.5, 0.98, 0.48)),
              track(new THREE.MeshStandardMaterial({ color: clothCols[(ci + ri * 2 + zi) % clothCols.length], roughness: 0.7 }))
            );
            jkt.position.set(rx, 1.14, rz - 1.2 + ci * 0.6);
            g.add(jkt);
          }
          h.addLocalCollider(rx, rz, 0.52, 1.9, 1.7);
        });
      });
      // Central folded-clothing display tables + plush velvet ottoman bench
      [-3.1, 3.1].forEach((tx, ti) => {
        h.addSolidBox(tx, 0.44, 0.5, 2.0, 0.88, 1.45, warmWoodMat, { castShadow: true });
        for (let st = 0; st < 3; st++) {
          const stack = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.65, 0.16, 0.5)),
            track(new THREE.MeshStandardMaterial({ color: clothCols[(st + ti * 2) % clothCols.length], roughness: 0.78 }))
          );
          stack.position.set(tx - 0.48 + st * 0.48, 0.96, 0.5);
          g.add(stack);
        }
      });
      // Plush navy central ottoman seating
      h.addSolidBox(0, 0.28, 3.3, 2.4, 0.56, 1.05, track(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.82 })));
      // Two real framed fitting room booths on back-left wall with hanging curtains
      const curtainMat = track(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.88 }));
      [-6.8, -4.4].forEach((fx) => {
        h.addSolidBox(fx - 1.08, 1.35, -6.2, 0.14, 2.7, 2.1, warmWoodMat);
        const curtain = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 2.45, 0.12)), curtainMat);
        curtain.position.set(fx, 1.225, -5.18);
        g.add(curtain);
        h.addLocalCollider(fx, -6.2, 1.05, 1.05, 2.7);
      });
      // Full-length framed dressing mirrors + helmet tower on back-right wall
      h.addSolidBox(6.6, 1.05, -6.6, 2.6, 2.1, 0.85, darkWoodMat, { castShadow: true });
      [0xef4444, 0x2563eb, 0xf8fafc, 0x0f172a].forEach((hc, hi) => {
        const helm = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.22, 12, 10)),
          track(new THREE.MeshStandardMaterial({ color: hc, metalness: 0.45, roughness: 0.22 }))
        );
        helm.position.set(5.75 + hi * 0.56, 2.34, -6.6);
        g.add(helm);
      });
      const mirrorMat = track(new THREE.MeshStandardMaterial({ color: 0xcbe9ff, metalness: 0.9, roughness: 0.06 }));
      const mirrorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.38, 2.4, 0.1)), track(new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.65, roughness: 0.3 })));
      mirrorFrame.position.set(4.5, 1.35, -8.78);
      const mirrorGlass = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 2.2, 0.12)), mirrorMat);
      mirrorGlass.position.set(4.5, 1.35, -8.78);
      g.add(mirrorFrame, mirrorGlass);
      // Display mannequin beside right clothing table + boutique shoe riser
      const manBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.3, 0.08, 12)), chromeMat);
      manBase.position.set(4.5, 0.04, 4.1);
      const manTorso = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.22, 0.72, 6, 10)),
        track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 }))
      );
      manTorso.position.set(4.5, 1.15, 4.1);
      const manStand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8)), chromeMat);
      manStand.position.set(4.5, 0.45, 4.1);
      g.add(manBase, manTorso, manStand);
      h.addLocalCollider(4.5, 4.1, 0.4, 0.4, 1.75);
      h.addPoster(-10.76, 3.35, -1.2, Math.PI / 2, 2.3, 1.25, 'YENİ SEZON', 'DERİ CEKET & HOODIE', '#1e3a8a', '#eff6ff', '#facc15');
      h.addPoster(10.76, 3.35, -1.2, -Math.PI / 2, 2.3, 1.25, 'KASK KOLEKSİYON', 'GÜVENLİ SÜRÜŞ STİLİ', '#0f172a', '#f8fafc', '#60a5fa');
      h.addPlant(-7.8, 6.2, 1.15);
      h.addPlant(7.8, 6.2, 1.15);
    },
  });

  // --- INTERACTIVE NEIGHBORHOOD NPCs (Distinct outfits, idle + head-turn, zero overlap) ---
  INTERACTIVE_NPCS.forEach((npcSpec) => {
    const npcRig = buildCharacterModel(
      {
        jacketStyle: npcSpec.jacketStyle,
        jacketColor: npcSpec.jacketColor,
        pantsColor: npcSpec.pantsColor,
        shoeColor: npcSpec.shoeColor,
        helmetType: 'none',
        helmetColor: '#111827',
        sunglasses: Boolean(npcSpec.sunglasses),
        hairStyle: npcSpec.hairStyle,
        hairColor: npcSpec.hairColor,
      },
      contactTex,
      true,
      {
        faceVariant: npcSpec.faceVariant,
        hairStyle: npcSpec.hairStyle,
        hairColor: npcSpec.hairColor,
        skinColor: npcSpec.skinColor,
        sunglasses: npcSpec.sunglasses,
        capColor: npcSpec.capColor,
      }
    );
    npcRig.root.position.set(npcSpec.x, 0.08, npcSpec.z);
    npcRig.root.rotation.y = npcSpec.rotY;
    group.add(npcRig.root);
    disposables.push({ dispose: () => npcRig.dispose() });
    interactiveNpcs.push({
      id: npcSpec.id,
      name: npcSpec.name,
      x: npcSpec.x,
      z: npcSpec.z,
      baseRotY: npcSpec.rotY,
      rig: npcRig,
    });
    colliders.push({
      minX: npcSpec.x - 0.36,
      maxX: npcSpec.x + 0.36,
      minZ: npcSpec.z - 0.36,
      maxZ: npcSpec.z + 0.36,
      maxY: 1.85,
      tag: npcSpec.id,
    });
    const isCashier = npcSpec.id.startsWith('cashier_');
    addHotspot(
      `hotspot_${npcSpec.id}`,
      isCashier ? npcSpec.x - 1.55 : npcSpec.x,
      isCashier ? npcSpec.z + 3.15 : npcSpec.z,
      isCashier ? 1.85 : 2.25,
      0xa855f7,
      {
        id: `hotspot_${npcSpec.id}`,
        type: 'npc_talk',
        title: `${npcSpec.name}`,
        subtitle: isCashier
          ? `${npcSpec.role} · Konuş ve alışveriş yap`
          : `${npcSpec.role} · Sohbet ve görev`,
        actionLabel: 'Konuş',
        npcId: npcSpec.id,
        footOnly: true,
      }
    );
  });

  // --- HASAN DAYI TAKSİ DURAĞI (Exact brick-wall + red/white striped awning + yellow sign + seated Hasan Dayı + rug + radio table + crates/barrels + wide-open parked taxi) ---
  const txX = 14.2;
  const txZ = 31.5;
  const taxiStandGroup = new THREE.Group();
  taxiStandGroup.position.set(txX, 0.08, txZ);
  taxiStandGroup.rotation.y = -Math.PI / 2; // Front (+Z) faces West (-X) straight toward Main NS Avenue (x = 0)

  // Procedural Red-Brick Wall Texture matching reference photo
  const brickCanvas = document.createElement('canvas');
  brickCanvas.width = 512;
  brickCanvas.height = 256;
  const bCtx = brickCanvas.getContext('2d')!;
  bCtx.fillStyle = '#5c4b40';
  bCtx.fillRect(0, 0, 512, 256);
  const brickRows = 12;
  const brickCols = 10;
  const bh = 256 / brickRows;
  const bw = 512 / brickCols;
  const brickPalette = ['#9e3b24', '#8f331e', '#b0482b', '#7c2d19', '#a64126', '#6e2817'];
  for (let r = 0; r < brickRows; r++) {
    const offset = r % 2 === 0 ? 0 : bw * 0.5;
    for (let c = -1; c <= brickCols; c++) {
      const idx = Math.abs(r * 17 + c * 31) % brickPalette.length;
      bCtx.fillStyle = brickPalette[idx];
      const bx = c * bw + offset + 2;
      const by = r * bh + 2;
      bCtx.fillRect(bx, by, bw - 4, bh - 4);
      // Subtle top highlight for mortar depth
      bCtx.fillStyle = 'rgba(255,220,190,0.08)';
      bCtx.fillRect(bx, by, bw - 4, 3);
      bCtx.fillStyle = 'rgba(20,10,5,0.18)';
      bCtx.fillRect(bx, by + bh - 7, bw - 4, 3);
    }
  }
  const brickTex = track(new THREE.CanvasTexture(brickCanvas));
  brickTex.colorSpace = THREE.SRGBColorSpace;
  brickTex.wrapS = THREE.RepeatWrapping;
  brickTex.wrapT = THREE.RepeatWrapping;
  brickTex.repeat.set(2.2, 1.5);
  brickTex.anisotropy = maxAnisotropy;

  // Procedural Yellow "HASAN DAYI / TAKSİ" Signboard Texture
  const nuriCanvas = document.createElement('canvas');
  nuriCanvas.width = 512;
  nuriCanvas.height = 256;
  const nCtx = nuriCanvas.getContext('2d')!;
  nCtx.fillStyle = '#fde047';
  nCtx.fillRect(0, 0, 512, 256);
  nCtx.strokeStyle = '#ca8a04';
  nCtx.lineWidth = 8;
  nCtx.strokeRect(6, 6, 500, 244);
  nCtx.fillStyle = '#3b2f1e';
  nCtx.textAlign = 'center';
  nCtx.textBaseline = 'middle';
  nCtx.font = 'bold 46px system-ui, Arial, sans-serif';
  nCtx.fillText('HASAN DAYI', 256, 78);
  nCtx.font = '900 112px system-ui, Arial, sans-serif';
  nCtx.fillText('TAKSİ', 256, 174);
  const nuriSignTex = track(new THREE.CanvasTexture(nuriCanvas));
  nuriSignTex.colorSpace = THREE.SRGBColorSpace;
  nuriSignTex.anisotropy = maxAnisotropy;

  const taxiBrickMat = track(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9 }));
  const nuriSignMat = track(
    new THREE.MeshStandardMaterial({
      map: nuriSignTex,
      emissive: 0xfde047,
      emissiveMap: nuriSignTex,
      emissiveIntensity: 0.25,
      roughness: 0.35,
    })
  );
  const awningStripeTex = track(createAwningStripeTexture('#dc2626', '#f8fafc', maxAnisotropy));
  awningStripeTex.repeat.set(2.5, 1);
  const awningMat = track(new THREE.MeshStandardMaterial({ map: awningStripeTex, roughness: 0.65 }));
  const poleDarkMat = track(new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.55, metalness: 0.65 }));
  const redCarpetMat = track(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.95 }));
  const txWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 }));
  const armchairFabricMat = track(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.88 }));
  const whiteTableMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  const blueCrateMat = track(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6 }));
  const barrelDarkMat = track(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.65 }));

  // 1) Red-brick back wall behind the stand
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 4.1, 0.44)), taxiBrickMat);
  backWall.position.set(0, 2.05, -1.68);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  taxiStandGroup.add(backWall);
  // Wall coping cap
  const wallCap = new THREE.Mesh(track(new THREE.BoxGeometry(7.35, 0.14, 0.56)), copingMat);
  wallCap.position.set(0, 4.14, -1.68);
  taxiStandGroup.add(wallCap);
  // Thin back wall collider only (wide open front, left, right & taxi area)
  colliders.push({
    minX: txX + 1.44,
    maxX: txX + 1.94,
    minZ: txZ - 3.65,
    maxZ: txZ + 3.65,
    maxY: 4.2,
    tag: 'taxi_wall',
  });

  // 2) Burgundy woven carpet under Hasan Dayı
  const carpet = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.03, 2.15)), redCarpetMat);
  carpet.position.set(0, 0.015, -0.35);
  carpet.receiveShadow = true;
  taxiStandGroup.add(carpet);

  // 3) Four thin dark metal awning poles + slanted red-and-white striped awning
  const poleGeoA = track(new THREE.CylinderGeometry(0.038, 0.042, 2.45, 8));
  [
    [-1.95, 0.92, 2.3],
    [1.95, 0.92, 2.3],
    [-1.95, -1.25, 2.65],
    [1.95, -1.25, 2.65],
  ].forEach(([px, pz, ph]) => {
    const p = new THREE.Mesh(poleGeoA, poleDarkMat);
    p.scale.y = ph / 2.45;
    p.position.set(px, ph * 0.5, pz);
    p.castShadow = true;
    taxiStandGroup.add(p);
  });

  const awningCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.16, 2.45)), awningMat);
  awningCanopy.position.set(0, 2.48, -0.15);
  awningCanopy.rotation.x = 0.16;
  awningCanopy.castShadow = true;
  taxiStandGroup.add(awningCanopy);
  const awningValance = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.28, 0.08)), awningMat);
  awningValance.position.set(0, 2.26, 1.05);
  taxiStandGroup.add(awningValance);

  // 4) Iconic Yellow "HASAN DAYI / TAKSİ" sign perched centered above awning
  const nuriSignBoard = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 0.95, 0.12)), nuriSignMat);
  nuriSignBoard.position.set(0, 3.06, 0.12);
  nuriSignBoard.castShadow = true;
  taxiStandGroup.add(nuriSignBoard);

  // 5) Vintage wooden armchair centered on the carpet
  const armChair = new THREE.Group();
  armChair.position.set(0, 0.03, -0.68);
  const acSeat = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.16, 0.68)), armchairFabricMat);
  acSeat.position.set(0, 0.36, 0);
  acSeat.castShadow = true;
  const acBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.62, 0.16)), armchairFabricMat);
  acBack.position.set(0, 0.72, -0.28);
  acBack.castShadow = true;
  const acArmL = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.22, 0.64)), txWoodMat);
  acArmL.position.set(-0.4, 0.56, -0.02);
  const acArmR = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.22, 0.64)), txWoodMat);
  acArmR.position.set(0.4, 0.56, -0.02);
  const acLegGeo = track(new THREE.BoxGeometry(0.08, 0.32, 0.08));
  [
    [-0.36, -0.28],
    [0.36, -0.28],
    [-0.36, 0.28],
    [0.36, 0.28],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(acLegGeo, txWoodMat);
    leg.position.set(lx, 0.16, lz);
    armChair.add(leg);
  });
  armChair.add(acSeat, acBack, acArmL, acArmR);
  taxiStandGroup.add(armChair);

  // 6) Seated "Hasan Dayı" (light blue shirt, brown vest, dark trousers, gray mustache, flat cap kasket!)
  const amcaRig = buildCharacterModel(
    {
      jacketStyle: 'vest',
      jacketColor: '#7c4a21',
      pantsColor: '#1f2937',
      shoeColor: '#111827',
      helmetType: 'none',
      helmetColor: '#3f3f46',
      sunglasses: false,
    },
    contactTex,
    true
  );
  // Light blue sleeves / shirt collar accent to match reference photo
  const shirtAccent = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.24, 0.36, 0.22)),
    track(new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.78 }))
  );
  shirtAccent.position.set(0, 0.1, 0.08);
  amcaRig.torso.add(shirtAccent);

  // Classic Turkish flat cap ("kasket") + gray mustache
  const capMat = track(new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85 }));
  const capCrown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.155, 0.09, 12)), capMat);
  capCrown.position.set(0, 0.255, 0.01);
  const capBrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.028, 0.13)), capMat);
  capBrim.position.set(0, 0.225, 0.14);
  capBrim.rotation.x = 0.12;
  const stache = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.13, 0.032, 0.032)),
    track(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 }))
  );
  stache.position.set(0, 0.12, 0.135);
  amcaRig.head.add(capCrown, capBrim, stache);
  // Seat height = 0.03 carpet + 0.36 + 0.08 seat top = 0.47
  amcaRig.root.position.set(0, 0.47, -0.68);
  amcaRig.animate(0.016, 'sit', 0, 0, 0);
  taxiStandGroup.add(amcaRig.root);
  disposables.push(amcaRig);

  // 7) Left side: round white pedestal table + black vintage radio with antenna + tea glass
  const sideTable = new THREE.Group();
  sideTable.position.set(-0.98, 0.03, -0.22);
  const stBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.28, 0.04, 12)), poleDarkMat);
  stBase.position.y = 0.02;
  const stStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.04, 0.54, 8)), poleDarkMat);
  stStem.position.y = 0.29;
  const stTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.38, 0.38, 0.045, 16)), whiteTableMat);
  stTop.position.y = 0.58;
  stTop.castShadow = true;
  // Black vintage radio + thin antenna on table
  const radioBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.18, 0.14)), barrelDarkMat);
  radioBody.position.set(-0.08, 0.69, -0.02);
  radioBody.rotation.y = 0.35;
  const radioDial = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.11, 0.06, 0.02)),
    track(new THREE.MeshBasicMaterial({ color: 0xfde68a }))
  );
  radioDial.position.set(-0.04, 0.71, 0.055);
  radioDial.rotation.y = 0.35;
  const radioAnt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.008, 0.58, 6)), poleDarkMat);
  radioAnt.position.set(-0.18, 1.0, -0.05);
  radioAnt.rotation.z = 0.14;
  // Classic red Turkish tulip tea glass
  const teaGlass = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.036, 0.026, 0.085, 8)),
    track(new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0x7f1d1d, emissiveIntensity: 0.25, roughness: 0.2 }))
  );
  teaGlass.position.set(0.18, 0.645, 0.1);
  sideTable.add(stBase, stStem, stTop, radioBody, radioDial, radioAnt, teaGlass);
  taxiStandGroup.add(sideTable);

  // 8) Background crates & dark barrels matching reference photo
  const blueBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.66, 0.56)), blueCrateMat);
  blueBox.position.set(-1.38, 0.33, -1.02);
  blueBox.castShadow = true;
  const barrelLeft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.28, 0.96, 12)), barrelDarkMat);
  barrelLeft.position.set(-1.18, 0.48, -1.32);
  barrelLeft.castShadow = true;
  const barrelRight = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.98, 12)), barrelDarkMat);
  barrelRight.position.set(1.18, 0.49, -1.16);
  barrelRight.castShadow = true;
  taxiStandGroup.add(blueBox, barrelLeft, barrelRight);
  // Solid colliders for taxi stand rear crates/barrels/armchair block (in world coords: rotation.y = -PI/2 -> local z maps to -world x)
  colliders.push({
    minX: txX + 0.15,
    maxX: txX + 1.75,
    minZ: txZ - 1.85,
    maxZ: txZ + 1.85,
    maxY: 1.35,
    tag: 'taxi_stand_props',
  });

  // 9) Right side: small wooden stool (tabure)
  const stoolGroup = new THREE.Group();
  stoolGroup.position.set(1.06, 0.03, -0.26);
  const sTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.05, 0.36)), txWoodMat);
  sTop.position.y = 0.36;
  const sLegGeo = track(new THREE.BoxGeometry(0.05, 0.36, 0.05));
  [
    [-0.16, -0.13],
    [0.16, -0.13],
    [-0.16, 0.13],
    [0.16, 0.13],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(sLegGeo, txWoodMat);
    leg.position.set(lx, 0.18, lz);
    stoolGroup.add(leg);
  });
  stoolGroup.add(sTop);
  taxiStandGroup.add(stoolGroup);

  // Warm soft glow under awning at night
  const awningGlow = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.08, 8, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }))
  );
  awningGlow.position.set(0, 2.34, -0.35);
  taxiStandGroup.add(awningGlow);

  group.add(taxiStandGroup);

  // Parked Yellow Turkish Taxi sedan in completely open unobstructed space beside Main NS Avenue
  const parkedTaxiRig = buildTurkishTaxiModel(contactTex);
  parkedTaxiRig.root.position.set(8.8, 0.06, 24.5);
  parkedTaxiRig.root.rotation.y = 0; // Facing South straight down the wide open avenue
  parkedTaxiRig.setLights(true, false);
  group.add(parkedTaxiRig.root);
  disposables.push(parkedTaxiRig);
  const parkedTaxiCollider: AABB = {
    minX: 8.8 - 1.0,
    maxX: 8.8 + 1.0,
    minZ: 24.5 - 2.2,
    maxZ: 24.5 + 2.2,
    maxY: 1.65,
    tag: 'parked_taxi',
  };
  colliders.push(parkedTaxiCollider);
  const setParkedTaxiVisible = (visible: boolean) => {
    parkedTaxiRig.root.visible = visible;
    parkedTaxiCollider.disabled = !visible;
  };

  addHotspot('hotspot_taxi_stand', 10.6, 31.5, 3.0, 0xfacc15, {
    id: 'hotspot_taxi_stand',
    type: 'taxi_stand',
    title: 'Hasan Dayı Taksi Durağı',
    subtitle: 'Sarı taksiye bin ve mahallede yolcu taşı (+850..1.450 ₺)',
    actionLabel: 'Taksiye Bin',
  });

  // --- AŞAMA 3: ŞOFÖR AHMET (MOTORLU TAKSİCİLİK DİSPETÇERİ) ---
  const ahmetX = 9.4;
  const ahmetZ = 33.4;
  const ahmetRig = buildCharacterModel(
    {
      jacketStyle: 'vest',
      jacketColor: '#eab308',
      pantsColor: '#1e293b',
      shoeColor: '#0f172a',
      helmetType: 'none',
      helmetColor: '#111827',
      sunglasses: false,
      hairStyle: 'fade',
      hairColor: '#292524',
    },
    contactTex,
    true,
    {
      faceVariant: 2,
      hairStyle: 'fade',
      hairColor: '#292524',
      skinColor: '#dba886',
      heightScale: 1.0,
      buildScale: 1.04,
    }
  );
  ahmetRig.root.position.set(ahmetX, 0.08, ahmetZ);
  ahmetRig.root.rotation.y = Math.PI * 0.72;
  group.add(ahmetRig.root);
  disposables.push({ dispose: () => ahmetRig.dispose() });
  interactiveNpcs.push({
    id: 'sofor_ahmet_npc',
    name: 'Şoför Ahmet',
    x: ahmetX,
    z: ahmetZ,
    baseRotY: Math.PI * 0.72,
    rig: ahmetRig,
  });
  colliders.push({
    minX: ahmetX - 0.36,
    maxX: ahmetX + 0.36,
    minZ: ahmetZ - 0.36,
    maxZ: ahmetZ + 0.36,
    maxY: 1.85,
    tag: 'sofor_ahmet_npc',
  });
  addHotspot('hotspot_moto_taxi_offer', ahmetX - 1.15, ahmetZ + 0.85, 2.9, 0xf59e0b, {
    id: 'hotspot_moto_taxi_offer',
    type: 'moto_taxi_offer',
    title: 'Şoför Ahmet • Motorlu Taksi',
    subtitle: 'Müşteri teklifi al, arkana bindirip hedefine ulaştır',
    actionLabel: 'Taksi İşi Al',
  });

  // Dynamic single active moto-taxi customer NPC (hidden until job accepted)
  const taxiCustomerRig = buildCharacterModel(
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
    contactTex,
    true,
    {
      faceVariant: 1,
      hairStyle: 'wavy',
      hairColor: '#3b2416',
      skinColor: '#e5b89a',
    }
  );
  taxiCustomerRig.root.visible = false;
  taxiCustomerRig.root.position.set(0, 0.08, 0);
  group.add(taxiCustomerRig.root);
  disposables.push({ dispose: () => taxiCustomerRig.dispose() });

  const taxiDynHotspotRing = new THREE.Mesh(
    new THREE.RingGeometry(1.4, 1.95, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  taxiDynHotspotRing.rotation.x = -Math.PI / 2;
  taxiDynHotspotRing.position.set(0, 0.09, 0);
  taxiDynHotspotRing.visible = false;
  group.add(taxiDynHotspotRing);

  const taxiDynHotspot: WorldHotspot = {
    id: 'hotspot_moto_taxi_dyn',
    x: -9999,
    z: -9999,
    radius: 4.5,
    prompt: {
      id: 'hotspot_moto_taxi_dyn',
      type: 'moto_taxi_pickup',
      title: 'Taksi Müşterisi',
      subtitle: '',
      actionLabel: 'Müşteriyi Al',
    },
    markerMesh: taxiDynHotspotRing,
    enabled: false,
  };
  hotspots.push(taxiDynHotspot);

  const setTaxiCustomerVisible = (visible: boolean) => {
    taxiCustomerRig.root.visible = visible;
  };
  const setTaxiCustomerPos = (x: number, z: number, rotY = 0) => {
    taxiCustomerRig.root.position.set(x, 0.08, z);
    taxiCustomerRig.root.rotation.y = rotY;
  };
  const setTaxiDynamicHotspot = (
    mode: 'hidden' | 'pickup' | 'dropoff',
    x = -9999,
    z = -9999,
    customerName = 'Müşteri',
    destLabel = 'Hedef',
    fare = 0
  ) => {
    if (mode === 'hidden') {
      taxiDynHotspot.x = -9999;
      taxiDynHotspot.z = -9999;
      taxiDynHotspot.enabled = false;
      taxiDynHotspotRing.visible = false;
      return;
    }
    taxiDynHotspot.x = x;
    taxiDynHotspot.z = z;
    taxiDynHotspot.enabled = true;
    taxiDynHotspotRing.position.set(x, 0.09, z);
    taxiDynHotspotRing.visible = true;
    const mat = taxiDynHotspotRing.material as THREE.MeshBasicMaterial;
    if (mode === 'pickup') {
      mat.color.setHex(0xfacc15);
      taxiDynHotspot.radius = 4.6;
      taxiDynHotspot.prompt = {
        id: 'hotspot_moto_taxi_dyn',
        type: 'moto_taxi_pickup',
        title: `Müşteri: ${customerName}`,
        subtitle: `Hedef: ${destLabel} • Ücret: ${fare} TL`,
        actionLabel: 'Müşteriyi Bindir',
      };
    } else {
      mat.color.setHex(0x22c55e);
      taxiDynHotspot.radius = 5.4;
      taxiDynHotspot.prompt = {
        id: 'hotspot_moto_taxi_dyn',
        type: 'moto_taxi_dropoff',
        title: `Varış: ${destLabel}`,
        subtitle: `${customerName} inecek • +${fare} TL`,
        actionLabel: 'Müşteriyi İndir',
      };
    }
  };

  // --- AŞAMA 4: ÖZEL KARAKTER — DEFNE (Sahaf & Çiçekçi, zümrüt palto, hardal atkı, dalgalı kestane saç) ---
  const defneHome = DEFNE_PROFILE.homePos;
  const defneRig = buildCharacterModel(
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
    contactTex,
    true,
    {
      faceVariant: 3,
      hairStyle: 'wavy',
      hairColor: '#6b341c',
      skinColor: '#f1ccb0',
      heightScale: 0.96,
      buildScale: 0.91,
    }
  );
  // Signature Defne details: warm amber knitted scarf & cream shoulder book-tote
  const defneScarfMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85, metalness: 0.0 });
  const defneScarf = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.036, 8, 16), defneScarfMat);
  defneScarf.rotation.x = Math.PI / 2;
  defneScarf.position.set(0, 1.43, 0.01);
  defneRig.root.add(defneScarf);
  const defneScarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.24, 0.03), defneScarfMat);
  defneScarfTail.position.set(0.065, 1.31, 0.11);
  defneScarfTail.rotation.z = -0.14;
  defneRig.root.add(defneScarfTail);
  const defneBag = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.26, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 })
  );
  defneBag.position.set(0.24, 0.94, 0.02);
  defneRig.root.add(defneBag);
  defneRig.root.position.set(defneHome.x, 0.08, defneHome.z);
  defneRig.root.rotation.y = defneHome.rotY;
  group.add(defneRig.root);
  disposables.push({ dispose: () => defneRig.dispose() });

  const defneCollider: AABB = {
    minX: defneHome.x - 0.34,
    maxX: defneHome.x + 0.34,
    minZ: defneHome.z - 0.34,
    maxZ: defneHome.z + 0.34,
    maxY: 1.8,
    tag: 'defne_npc',
  };
  colliders.push(defneCollider);

  const defneHotspotRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.25, 24),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  defneHotspotRing.rotation.x = -Math.PI / 2;
  defneHotspotRing.position.set(defneHome.x, 0.09, defneHome.z);
  group.add(defneHotspotRing);

  const defneHotspot: WorldHotspot = {
    id: 'hotspot_defne',
    x: defneHome.x,
    z: defneHome.z,
    radius: 3.1,
    prompt: {
      id: 'hotspot_defne',
      type: 'defne_talk',
      title: 'Defne',
      subtitle: 'Sahaf & Çiçekçi • Sohbet et, buluşma planla',
      actionLabel: 'Konuş',
    },
    markerMesh: defneHotspotRing,
    enabled: true,
  };
  hotspots.push(defneHotspot);

  const defneNpcEntry: InteractiveNpcInstance = {
    id: 'defne_special',
    name: 'Defne',
    x: defneHome.x,
    z: defneHome.z,
    baseRotY: defneHome.rotY,
    rig: defneRig,
  };
  interactiveNpcs.push(defneNpcEntry);

  const setDefneVisible = (visible: boolean) => {
    defneRig.root.visible = visible;
    defneCollider.disabled = !visible;
    defneHotspotRing.visible = visible;
    defneHotspot.enabled = visible;
    if (!visible) {
      defneHotspot.x = -9999;
      defneHotspot.z = -9999;
    } else {
      defneHotspot.x = defneNpcEntry.x;
      defneHotspot.z = defneNpcEntry.z;
      defneHotspotRing.position.set(defneNpcEntry.x, 0.09, defneNpcEntry.z);
    }
  };
  const setDefnePosition = (x: number, z: number, rotY = 0) => {
    defneNpcEntry.x = x;
    defneNpcEntry.z = z;
    defneNpcEntry.baseRotY = rotY;
    defneRig.root.position.set(x, 0.08, z);
    defneRig.root.rotation.y = rotY;
    defneCollider.minX = x - 0.34;
    defneCollider.maxX = x + 0.34;
    defneCollider.minZ = z - 0.34;
    defneCollider.maxZ = z + 0.34;
    if (defneRig.root.visible) {
      defneHotspot.x = x;
      defneHotspot.z = z;
      defneHotspotRing.position.set(x, 0.09, z);
    }
  };

  // --- AŞAMA 1: TÜRKÇE SOKAK TABELALARI, YÖN İŞARETLERİ VE KALDIRIM BABALARI ---
  const streetPoleMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 }));
  const makeStreetSignTex = (text: string, bg = '#166534', fg = '#f8fafc', border = '#86efac') => {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 64;
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 64);
      ctx.strokeStyle = border;
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, 248, 56);
      ctx.fillStyle = fg;
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 34);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(tex);
    return tex;
  };
  const streetSigns: Array<{ x: number; z: number; rotY: number; label: string; bg?: string; border?: string }> = [
    { x: 6.4, z: -6.4, rotY: 0, label: 'MEYDAN CADDESİ' },
    { x: -6.4, z: 6.4, rotY: Math.PI, label: 'ÇINAR SOKAĞI' },
    { x: 6.4, z: 42.2, rotY: Math.PI * 0.5, label: 'TAKSİ DURAĞI', bg: '#854d0e', border: '#fde047' },
    { x: 42.2, z: -6.4, rotY: 0, label: 'ATATÜRK BULVARI' },
    { x: -42.2, z: 6.4, rotY: 0, label: 'SANAYİ YOLU' },
    { x: 6.4, z: 119.5, rotY: 0, label: 'SAHİL KORDONU', bg: '#1e3a8a', border: '#93c5fd' },
    { x: 6.4, z: -105.5, rotY: 0, label: 'KUZEY BULVARI' },
    { x: -105.5, z: 6.4, rotY: Math.PI * 0.5, label: 'EĞİTİM PİSTİ →', bg: '#3730a3', border: '#c7d2fe' },
    { x: 105.5, z: -42.0, rotY: Math.PI * 0.5, label: 'ZEYTİNLİK CAD.' },
    { x: 14.5, z: -24.5, rotY: Math.PI * 0.25, label: 'DEFNE SAHAF', bg: '#065f46', border: '#6ee7b7' },
  ];
  const poleGeo = track(new THREE.CylinderGeometry(0.045, 0.055, 3.1, 8));
  const boardGeo = track(new THREE.BoxGeometry(1.55, 0.38, 0.04));
  for (const s of streetSigns) {
    const sg = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, streetPoleMat);
    pole.position.y = 1.55;
    sg.add(pole);
    const tex = makeStreetSignTex(s.label, s.bg, '#f8fafc', s.border);
    const faceMat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.1 }));
    const board = new THREE.Mesh(boardGeo, faceMat);
    board.position.y = 2.85;
    sg.add(board);
    sg.position.set(s.x, 0.05, s.z);
    sg.rotation.y = s.rotY;
    group.add(sg);
  }
  // Central intersection bollards and bulky plaza display motorcycles removed for clean unobstructed neighborhood driving & higher FPS

  const roofFeedHotspots = new Map<string, WorldHotspot>();
  HOUSES.forEach((h) => {
    addHotspot(`hotspot_${h.id}`, h.spawnPos.x, h.spawnPos.z, 2.3, 0x14b8a6, {
      id: `hotspot_${h.id}`,
      type: 'house',
      title: h.name,
      subtitle: `${h.price.toLocaleString('tr-TR')} ₺ · Ev, Çatı Kümesi & Garaj`,
      actionLabel: 'Evi İncele',
      houseId: h.id,
    });

    const roofY = h.roofHeight + 0.40;
    addHotspot(
      `hotspot_feed_${h.id}`,
      h.position.x + 4.2,
      h.position.z - 1.1,
      2.5,
      0xf59e0b,
      {
        id: `hotspot_feed_${h.id}`,
        type: 'feed_birds',
        title: `${h.name} · Çatı Kümesi`,
        subtitle: 'Güvercinlere yem ver ve ödül kazan',
        actionLabel: 'Kuşları Besle',
        houseId: h.id,
      },
      roofY
    );
    const feedHs = hotspots[hotspots.length - 1];
    feedHs.markerMesh.visible = false;
    feedHs.enabled = false;
    roofFeedHotspots.set(h.id, feedHs);

    addHotspot(
      `hotspot_exit_${h.id}`,
      h.position.x - 3.6,
      h.position.z - 4.2,
      2.0,
      0x38bdf8,
      {
        id: `hotspot_exit_${h.id}`,
        type: 'roof_exit',
        title: 'Çatı Çıkış Kapısı (Aşağı İn)',
        subtitle: 'Evin önüne ve motosikletinin yanına dön',
        actionLabel: 'Aşağı İn',
        houseId: h.id,
      },
      roofY
    );

    const interiorFrontSign = h.spawnPos.z > h.position.z ? 1 : -1;
    // Welcome stepping path & warm front-door porch light for cohesive Turkish neighborhood feel
    const walkway = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.04, 3.8)), concreteMat);
    walkway.position.set(h.position.x, 0.095, h.position.z + interiorFrontSign * 6.45);
    walkway.receiveShadow = true;
    const porchGlow = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.42, 0.14, 0.16)),
      track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 1.5 }))
    );
    porchGlow.position.set(h.position.x + 1.05, 2.72, h.position.z + interiorFrontSign * 5.06);
    group.add(walkway, porchGlow);

    addHotspot(
      `hotspot_roof_enter_${h.id}`,
      h.position.x + 3.9,
      h.position.z + interiorFrontSign * 3.15,
      1.85,
      0x14b8a6,
      {
        id: `hotspot_roof_enter_${h.id}`,
        type: 'roof_enter',
        title: `${h.name} · Çatı Merdiveni`,
        subtitle: 'Çatı terasına ve kuş kümesine çık',
        actionLabel: 'Çatıya Çık',
        houseId: h.id,
      },
      0.11
    );

    // Living Room Sofa Sit Hotspot (on open rug right in front of sofa — NOT inside collider!)
    addHotspot(
      `hotspot_sofa_${h.id}`,
      h.position.x - 2.45,
      h.position.z + 0.15,
      1.85,
      0x38bdf8,
      {
        id: `hotspot_sofa_${h.id}`,
        type: 'sit_sofa',
        title: 'Oturma Odası Koltuğu',
        subtitle: 'Oturup dinlen ve enerjini topla',
        actionLabel: 'Koltuğa Otur',
        houseId: h.id,
      },
      0.11
    );

    // Bedroom Sleep Hotspot (accessible floor right beside bed edge — strictly evening/night sleep)
    addHotspot(
      `hotspot_bed_${h.id}`,
      h.position.x + 2.85,
      h.position.z - interiorFrontSign * 0.25,
      1.95,
      0xa855f7,
      {
        id: `hotspot_bed_${h.id}`,
        type: 'sleep_bed',
        title: 'Yatak Odası',
        subtitle: 'Akşamları (18:00+) uyu ve enerjini %100 doldur',
        actionLabel: 'Yatağa Yat & Uyu',
        houseId: h.id,
      },
      0.11
    );

    // Interactive hinged front door toggle (independent per house, blocks passage when closed)
    addHotspot(
      `hotspot_door_${h.id}`,
      h.position.x,
      h.position.z + interiorFrontSign * 4.7,
      1.65,
      0xf97316,
      {
        id: `hotspot_door_${h.id}`,
        type: 'door_toggle',
        title: `${h.name} Kapısı`,
        subtitle: 'Kapıyı aç veya kapat',
        actionLabel: 'Aç / Kapat',
        doorId: `door_${h.id}`,
        houseId: h.id,
        footOnly: true,
      },
      0.11
    );

    // Doorbell panel outside right jamb
    addHotspot(
      `hotspot_bell_${h.id}`,
      h.position.x + 1.65,
      h.position.z + interiorFrontSign * 5.65,
      1.15,
      0xf59e0b,
      {
        id: `hotspot_bell_${h.id}`,
        type: 'doorbell',
        title: `${h.name} Zili`,
        subtitle: 'Kapı ziline bas',
        actionLabel: 'Zili Çal',
        apartmentId: `bell_${h.id}`,
        houseId: h.id,
        footOnly: true,
      },
      0.11
    );
  });

  // --- 3D TRAFFIC LIGHTS AT CENTRAL INTERSECTION ---
  const nsRedMat = track(new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0 }));
  const nsYelMat = track(new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xfacc15, emissiveIntensity: 0 }));
  const nsGrnMat = track(new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 2.2 }));

  const ewRedMat = track(new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 2.2 }));
  const ewYelMat = track(new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xfacc15, emissiveIntensity: 0 }));
  const ewGrnMat = track(new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0 }));

  const tlCorners: Array<{ x: number; z: number; rotY: number; isNS: boolean }> = [
    { x: 6.8, z: 6.8, rotY: 0, isNS: true },
    { x: -6.8, z: -6.8, rotY: Math.PI, isNS: true },
    { x: -6.8, z: 6.8, rotY: Math.PI / 2, isNS: false },
    { x: 6.8, z: -6.8, rotY: -Math.PI / 2, isNS: false },
  ];

  tlCorners.forEach((c) => {
    const tl = new THREE.Group();
    tl.position.set(c.x, 0.08, c.z);
    tl.rotation.y = c.rotY;

    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.12, 4.2, 8)), darkMetalMat);
    post.position.y = 2.1;
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 1.15, 0.36)), darkMetalMat);
    box.position.set(0, 3.8, 0);

    const rMat = c.isNS ? nsRedMat : ewRedMat;
    const yMat = c.isNS ? nsYelMat : ewYelMat;
    const gMat = c.isNS ? nsGrnMat : ewGrnMat;

    [0.34, 0, -0.34].forEach((yOff, idx) => {
      const lens = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12)),
        idx === 0 ? rMat : idx === 1 ? yMat : gMat
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 3.8 + yOff, 0.18);
      tl.add(lens);

      const cowl = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.125, 0.125, 0.16, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.9)),
        darkMetalMat
      );
      cowl.rotation.x = Math.PI / 2;
      cowl.position.set(0, 3.8 + yOff, 0.24);
      tl.add(cowl);
    });

    tl.add(post, box);
    group.add(tl);
  });

  const updateTrafficLights = (nsGreen: boolean, yellow: boolean) => {
    if (yellow) {
      nsRedMat.emissiveIntensity = 0;
      nsYelMat.emissiveIntensity = 2.4;
      nsGrnMat.emissiveIntensity = 0;
      ewRedMat.emissiveIntensity = 0;
      ewYelMat.emissiveIntensity = 2.4;
      ewGrnMat.emissiveIntensity = 0;
    } else if (nsGreen) {
      nsRedMat.emissiveIntensity = 0;
      nsYelMat.emissiveIntensity = 0;
      nsGrnMat.emissiveIntensity = 2.4;
      ewRedMat.emissiveIntensity = 2.4;
      ewYelMat.emissiveIntensity = 0;
      ewGrnMat.emissiveIntensity = 0;
    } else {
      nsRedMat.emissiveIntensity = 2.4;
      nsYelMat.emissiveIntensity = 0;
      nsGrnMat.emissiveIntensity = 0;
      ewRedMat.emissiveIntensity = 0;
      ewYelMat.emissiveIntensity = 0;
      ewGrnMat.emissiveIntensity = 2.4;
    }
  };

  // --- DISCOVERY LANDMARK MARKERS ---
  const discoveryMarkers = new Map<string, THREE.Mesh>();
  DISCOVERY_ZONES.forEach((zone) => {
    const dMesh = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.65, 0)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 1.4,
          roughness: 0.2,
          metalness: 0.6,
        })
      )
    );
    dMesh.position.set(zone.x, groundHeightAt(zone.x, zone.z) + 2.2, zone.z);
    group.add(dMesh);
    discoveryMarkers.set(zone.id, dMesh);
  });

  const syncDiscoveries = (discoveredIds: string[]) => {
    for (const [id, mesh] of discoveryMarkers.entries()) {
      mesh.visible = !discoveredIds.includes(id);
    }
  };

  const applyHouseDecor = (houseId: string, decor: HouseDecor) => {
    const hv = houseVisuals[houseId];
    if (!hv) return;
    (hv.bodyMesh.material as THREE.MeshStandardMaterial).color.set(decor.wallTint);
    hv.lanternGroup.visible = decor.gardenLights;
    hv.standMesh.visible = decor.bikeStand;
  };

  const setHouseCoopVisuals = (houseId: string, coop: HouseCoopState | undefined, owned: boolean) => {
    const hv = houseVisuals[houseId];
    if (!hv) return;
    const built = Boolean(owned && coop?.built);
    hv.coopGroup.visible = built;
    const feedHs = roofFeedHotspots.get(houseId);
    if (feedHs) {
      feedHs.markerMesh.visible = built;
      feedHs.enabled = built;
    }

    const birdIds = built && coop ? coop.birds : [];
    hv.birdSlots.forEach((slot, idx) => {
      const speciesId = birdIds[idx];
      const spec = speciesId ? PET_BIRDS.find((b) => b.id === speciesId) : undefined;
      if (spec) {
        slot.root.visible = true;
        slot.bodyMat.color.set(spec.bodyColor);
        slot.wingMat.color.set(spec.wingColor);
        slot.neckMat.color.set(spec.neckColor);
        slot.tailMat.color.set(spec.tailColor);
      } else {
        slot.root.visible = false;
      }
    });
  };

  const pulseFeedFlock = (houseId: string) => {
    const hv = houseVisuals[houseId];
    if (hv) hv.feedPulseTimer = 4.0;
  };

  // --- AMBIENT NEIGHBORHOOD PIGEON FLOCK (Central Plaza, Park & Kıraathane Courtyard) ---
  interface AmbientBird extends BirdSlotRig {
    centerX: number;
    centerZ: number;
    baseY: number;
    flightTimer: number;
    orbitRadius: number;
    orbitHeight: number;
    flipPhase: number;
  }
  const ambientBirdGroup = new THREE.Group();
  const ambientBirds: AmbientBird[] = [];
  const ambientPalettes = [
    { body: 0x9ea9b8, wing: 0x566270, neck: 0x22c55e, tail: 0x1e293b },
    { body: 0xf8fafc, wing: 0x1f2937, neck: 0xe2e8f0, tail: 0x1f2937 },
    { body: 0x7c5a44, wing: 0x4a3426, neck: 0x92400e, tail: 0x2d1f16 },
    { body: 0xcbd5e1, wing: 0x64748b, neck: 0x0284c7, tail: 0x334155 },
  ];
  const ambientFlockSpots: Array<{ x: number; z: number; count: number }> = [
    { x: 14, z: -13, count: 6 }, // Central plaza near Kıraathane
    { x: -13, z: -14, count: 5 }, // Yıldız Bakkal sidewalk edge
    { x: 18, z: 16, count: 5 }, // Park courtyard
  ];
  let ambIdx = 0;
  for (const spot of ambientFlockSpots) {
    for (let k = 0; k < spot.count; k++) {
      const pal = ambientPalettes[ambIdx % ambientPalettes.length];
      const bRoot = new THREE.Group();
      const bodyPivot = new THREE.Group();
      bodyPivot.position.y = 0.135;
      bRoot.add(bodyPivot);

      const bodyMat = track(new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.66 }));
      const wingMat = track(new THREE.MeshStandardMaterial({ color: pal.wing, roughness: 0.72 }));
      const neckMat = track(
        new THREE.MeshPhysicalMaterial({ color: pal.neck, roughness: 0.3, metalness: 0.48, clearcoat: 0.5 })
      );
      const tailMat = track(new THREE.MeshStandardMaterial({ color: pal.tail, roughness: 0.76 }));

      const body = new THREE.Mesh(birdBodyGeo, bodyMat);
      body.castShadow = true;
      bodyPivot.add(body);
      const tail = new THREE.Mesh(birdTailGeo, tailMat);
      tail.position.set(0, -0.005, -0.14);
      tail.rotation.x = 0.24;
      bodyPivot.add(tail);
      const wingL = new THREE.Group();
      wingL.position.set(-0.068, 0.048, 0.03);
      wingL.add(new THREE.Mesh(birdWingLGeo, wingMat));
      const wingR = new THREE.Group();
      wingR.position.set(0.068, 0.048, 0.03);
      wingR.add(new THREE.Mesh(birdWingRGeo, wingMat));
      bodyPivot.add(wingL, wingR);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.078, 0.118);
      headGroup.add(new THREE.Mesh(birdNeckGeo, neckMat));
      const headMesh = new THREE.Mesh(birdHeadGeo, bodyMat);
      headMesh.position.set(0, 0.062, 0.022);
      headGroup.add(headMesh);
      [-0.026, 0.026].forEach((ex) => {
        const eye = new THREE.Mesh(birdEyeGeo, birdEyeMat);
        eye.position.set(ex, 0.068, 0.032);
        headGroup.add(eye);
      });
      const cere = new THREE.Mesh(birdCereGeo, birdCereMat);
      cere.position.set(0, 0.062, 0.056);
      const beak = new THREE.Mesh(birdBeakGeo, birdBeakMat);
      beak.rotation.x = Math.PI / 2 + 0.12;
      beak.position.set(0, 0.056, 0.074);
      headGroup.add(cere, beak);
      bodyPivot.add(headGroup);

      const legL = new THREE.Mesh(birdLegGeo, birdLegMat);
      legL.position.set(-0.034, 0.055, 0.01);
      const legR = new THREE.Mesh(birdLegGeo, birdLegMat);
      legR.position.set(0.034, 0.055, 0.01);
      bRoot.add(legL, legR);

      const offA = (k / spot.count) * Math.PI * 2;
      const offR = 0.8 + (k % 2) * 0.7;
      const hx = spot.x + Math.cos(offA) * offR;
      const hz = spot.z + Math.sin(offA) * offR;
      bRoot.position.set(hx, 0.08, hz);
      ambientBirdGroup.add(bRoot);

      ambientBirds.push({
        root: bRoot,
        bodyPivot,
        head: headGroup,
        wingL,
        wingR,
        legL,
        legR,
        tail,
        bodyMat,
        wingMat,
        neckMat,
        tailMat,
        homeX: hx,
        homeZ: hz,
        centerX: spot.x,
        centerZ: spot.z,
        baseY: 0.08,
        flightTimer: 0,
        orbitRadius: 5.5 + (ambIdx % 4) * 2.2,
        orbitHeight: 6.5 + (ambIdx % 5) * 1.4,
        flipPhase: ambIdx * 0.9,
        phase: ambIdx * 1.37,
      });
      ambIdx++;
    }
  }
  group.add(ambientBirdGroup);

  // Decorative stone corner planters around Central Plaza sidewalks (clear of vehicle lanes)
  const plazaPlanterStoneMat = track(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 }));
  const plazaSoilMat = track(new THREE.MeshStandardMaterial({ color: 0x452c1e, roughness: 0.96 }));
  const plazaLeafMat = track(new THREE.MeshStandardMaterial({ color: 0x2f6f3b, roughness: 0.82 }));
  const plazaFlowerMat = track(new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.65 }));
  [
    [-9.2, -9.2],
    [9.2, -9.2],
    [-9.2, 9.2],
    [9.2, 9.2],
  ].forEach(([px, pz]) => {
    const planter = new THREE.Group();
    planter.position.set(px, 0.08, pz);
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.42, 1.15)), plazaPlanterStoneMat);
    box.position.y = 0.21;
    box.castShadow = true;
    const soil = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.06, 0.95)), plazaSoilMat);
    soil.position.y = 0.41;
    const bush = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.38, 1)), plazaLeafMat);
    bush.position.y = 0.68;
    bush.castShadow = true;
    planter.add(box, soil, bush);
    for (let f = 0; f < 3; f++) {
      const fl = new THREE.Mesh(track(new THREE.SphereGeometry(0.065, 6, 5)), plazaFlowerMat);
      fl.position.set(Math.cos(f * 2.1) * 0.24, 0.82 + (f % 2) * 0.08, Math.sin(f * 2.1) * 0.24);
      planter.add(fl);
    }
    group.add(planter);
  });

  const whistleBirds = (playerX: number, playerZ: number): number => {
    let triggered = 0;
    for (const hv of Object.values(houseVisuals)) {
      if (!hv.coopGroup.visible) continue;
      if (Math.hypot(hv.x - playerX, hv.z - playerZ) < 65) {
        hv.feedPulseTimer = Math.max(hv.feedPulseTimer, 10.0);
        triggered += hv.birdSlots.filter((s) => s.root.visible).length;
      }
    }
    for (const b of ambientBirds) {
      if (Math.hypot(b.centerX - playerX, b.centerZ - playerZ) < 65) {
        b.flightTimer = 9.0 + (b.phase % 3.0);
        triggered++;
      }
    }
    return triggered;
  };

  let birdAnimTime = 0;
  const updateRooftopBirds = (dt: number, playerX?: number, playerZ?: number) => {
    birdAnimTime += dt;
    const hasPlayer = typeof playerX === 'number' && typeof playerZ === 'number';
    for (const hv of Object.values(houseVisuals)) {
      if (!hv.coopGroup.visible) continue;
      if (hasPlayer) {
        const dx = hv.x - playerX!;
        const dz = hv.z - playerZ!;
        if (dx * dx + dz * dz > 95 * 95) continue;
      }
      if (hv.feedPulseTimer > 0) hv.feedPulseTimer = Math.max(0, hv.feedPulseTimer - dt);
      const excited = hv.feedPulseTimer > 0;
      const whistleSoar = hv.feedPulseTimer > 4.2;
      for (let i = 0; i < hv.birdSlots.length; i++) {
        const s = hv.birdSlots[i];
        if (!s.root.visible) continue;
        const t = birdAnimTime + s.phase;

        if (!whistleSoar && i < 2) {
          // Perched birds on landing board / perch: curious stepped head turns & breathing
          s.root.position.set(s.homeX, 0.91, s.homeZ);
          const lookStep = Math.sin(t * 1.4) + Math.sin(t * 3.1) * 0.35;
          s.head.rotation.y = lookStep * 0.45;
          s.head.rotation.x = Math.sin(t * 2.7) * 0.18;
          s.bodyPivot.rotation.x = Math.sin(t * 2.0) * 0.04;
          s.bodyPivot.rotation.z = 0;
          const stretch = excited ? Math.abs(Math.sin(t * 15)) * 0.95 : Math.max(0, Math.sin(t * 0.7) - 0.88) * 5.2;
          s.wingL.rotation.z = -0.06 - stretch;
          s.wingR.rotation.z = 0.06 + stretch;
          s.tail.rotation.x = 0.24 + stretch * 0.2;
          s.legL.rotation.x = 0;
          s.legR.rotation.x = 0;
        } else if (whistleSoar || i >= 6 || (excited && i >= 5)) {
          // Circling rooftop flight loop with banked roll & Taklacı barrel-rolls on whistle
          const orbitSpeed = whistleSoar ? 1.55 : excited ? 1.25 : 0.72;
          const ang = t * orbitSpeed + i * 1.7;
          const rx = whistleSoar ? 6.5 : excited ? 2.4 : 2.85;
          const rz = whistleSoar ? 5.8 : excited ? 2.0 : 2.35;
          const nx = Math.cos(ang) * rx;
          const nz = 1.6 + Math.sin(ang) * rz;
          const ny = (whistleSoar ? 6.8 : excited ? 2.4 : 3.0) + Math.sin(t * 1.8 + i) * 0.95;
          const vx = -Math.sin(ang) * rx * orbitSpeed;
          const vz = Math.cos(ang) * rz * orbitSpeed;
          s.root.position.set(nx, ny, nz);
          s.root.rotation.y = Math.atan2(vx, vz);
          const doRoll = whistleSoar && Math.sin(t * 1.3 + i) > 0.72;
          s.bodyPivot.rotation.x = doRoll ? Math.sin(t * 12) * Math.PI * 0.9 : -0.18;
          s.bodyPivot.rotation.z = 0.34;
          const flapWave = Math.sin(t * (whistleSoar ? 20.0 : 16.5));
          s.wingL.rotation.z = flapWave * 0.82;
          s.wingR.rotation.z = -flapWave * 0.82;
          s.tail.rotation.x = 0.06;
          s.head.rotation.set(0.15, 0, 0);
          s.legL.rotation.x = 0.65;
          s.legR.rotation.x = 0.65;
        } else {
          // Walking around grain feeder with classic pigeon head-bobbing & double pecking
          const targetX = excited ? 0.35 + (i - 3.5) * 0.32 : s.homeX + Math.sin(t * 0.58) * 0.55;
          const targetZ = excited ? 2.82 + Math.cos(t * 2.1 + i) * 0.16 : s.homeZ + Math.cos(t * 0.48) * 0.22;
          const prevX = s.root.position.x;
          const prevZ = s.root.position.z;
          const lerpAlpha = Math.min(1, dt * 3.2);
          const nextX = THREE.MathUtils.lerp(prevX, targetX, lerpAlpha);
          const nextZ = THREE.MathUtils.lerp(prevZ, targetZ, lerpAlpha);
          const moveDist = Math.hypot(nextX - prevX, nextZ - prevZ);
          s.root.position.x = nextX;
          s.root.position.z = nextZ;
          if (moveDist > 0.0004) {
            s.root.rotation.y = Math.atan2(nextX - prevX, nextZ - prevZ);
          }

          const stridePhase = t * 9.5;
          const walking = moveDist > 0.0006 ? Math.min(1, moveDist / Math.max(0.001, dt * 0.35)) : 0;
          s.legL.rotation.x = Math.sin(stridePhase) * 0.38 * walking;
          s.legR.rotation.x = -Math.sin(stridePhase) * 0.38 * walking;

          const peckPulse = excited ? Math.max(0, Math.sin(t * 10.5)) : Math.max(0, Math.sin(t * 4.2) - 0.55) * 2.2;
          s.root.position.y = excited ? Math.abs(Math.sin(t * 6.5)) * 0.04 : 0;
          s.bodyPivot.rotation.x = peckPulse * 0.32;
          s.bodyPivot.rotation.z = 0;
          s.head.position.z = 0.118 + Math.sin(stridePhase) * 0.018 * walking;
          s.head.rotation.x = peckPulse * 0.65 + Math.sin(stridePhase) * 0.18 * walking;
          s.head.rotation.y = Math.sin(t * 1.9) * 0.25 * (1 - peckPulse * 0.8);
          s.wingL.rotation.z = -0.05;
          s.wingR.rotation.z = 0.05;
          s.tail.rotation.x = 0.24 - peckPulse * 0.18;
        }
      }
    }

    // Update ambient plaza/courtyard pigeons (soaring swirl on whistle, peaceful pecking on ground)
    for (let i = 0; i < ambientBirds.length; i++) {
      const b = ambientBirds[i];
      if (hasPlayer) {
        const dx = b.centerX - playerX!;
        const dz = b.centerZ - playerZ!;
        if (dx * dx + dz * dz > 90 * 90) continue;
      }
      const t = birdAnimTime + b.phase;
      if (b.flightTimer > 0) {
        b.flightTimer = Math.max(0, b.flightTimer - dt);
        const climbFrac = Math.min(1, b.flightTimer < 1.8 ? b.flightTimer / 1.8 : 1.0);
        const ang = t * 1.35 + b.flipPhase;
        const rx = b.orbitRadius;
        const rz = b.orbitRadius * 0.84;
        const targetX = b.centerX + Math.cos(ang) * rx;
        const targetZ = b.centerZ + Math.sin(ang) * rz;
        const targetY = b.baseY + (b.orbitHeight + Math.sin(t * 2.1 + b.flipPhase) * 1.1) * climbFrac;
        const lerpA = Math.min(1, dt * 3.8);
        const nx = THREE.MathUtils.lerp(b.root.position.x, targetX, lerpA);
        const nz = THREE.MathUtils.lerp(b.root.position.z, targetZ, lerpA);
        const ny = THREE.MathUtils.lerp(b.root.position.y, targetY, lerpA);
        const vx = nx - b.root.position.x;
        const vz = nz - b.root.position.z;
        b.root.position.set(nx, ny, nz);
        if (vx * vx + vz * vz > 0.00001) {
          b.root.rotation.y = Math.atan2(vx, vz);
        }
        const doTakla = Math.sin(t * 1.45 + b.flipPhase) > 0.78 && ny > 3.5;
        b.bodyPivot.rotation.x = doTakla ? Math.sin(t * 14.0) * 1.6 : -0.16;
        b.bodyPivot.rotation.z = 0.36;
        const flap = Math.sin(t * 21.0);
        b.wingL.rotation.z = flap * 0.85;
        b.wingR.rotation.z = -flap * 0.85;
        b.tail.rotation.x = 0.05;
        b.head.rotation.set(0.14, 0, 0);
        b.legL.rotation.x = 0.7;
        b.legR.rotation.x = 0.7;
      } else {
        const targetX = b.homeX + Math.sin(t * 0.45) * 0.75;
        const targetZ = b.homeZ + Math.cos(t * 0.38) * 0.65;
        const px = b.root.position.x;
        const pz = b.root.position.z;
        const nx = THREE.MathUtils.lerp(px, targetX, Math.min(1, dt * 2.4));
        const nz = THREE.MathUtils.lerp(pz, targetZ, Math.min(1, dt * 2.4));
        const ny = THREE.MathUtils.lerp(b.root.position.y, b.baseY, Math.min(1, dt * 4.5));
        const dist = Math.hypot(nx - px, nz - pz);
        b.root.position.set(nx, ny, nz);
        if (dist > 0.0005) b.root.rotation.y = Math.atan2(nx - px, nz - pz);
        const peck = Math.max(0, Math.sin(t * 3.8) - 0.58) * 2.3;
        b.bodyPivot.rotation.x = peck * 0.34;
        b.bodyPivot.rotation.z = 0;
        const stride = t * 9.0;
        const walking = dist > 0.0006 ? Math.min(1, dist / Math.max(0.001, dt * 0.35)) : 0;
        b.legL.rotation.x = Math.sin(stride) * 0.35 * walking;
        b.legR.rotation.x = -Math.sin(stride) * 0.35 * walking;
        b.head.rotation.x = peck * 0.62 + Math.sin(stride) * 0.16 * walking;
        b.head.rotation.y = Math.sin(t * 1.6) * 0.28 * (1 - peck * 0.8);
        b.wingL.rotation.z = -0.05;
        b.wingR.rotation.z = 0.05;
        b.tail.rotation.x = 0.24 - peck * 0.18;
      }
    }
  };

  // --- TRAFFIC & PEDESTRIAN WAYPOINTS (Inner + Outer Boulevard Loops) ---
  const trafficLoops: Array<Array<{ x: number; z: number }>> = [
    [
      { x: 45.5, z: -45.5 },
      { x: 45.5, z: 45.5 },
      { x: -45.5, z: 45.5 },
      { x: -45.5, z: -45.5 },
    ],
    [
      { x: -3.2, z: -45.5 },
      { x: -3.2, z: 45.5 },
      { x: 45.5, z: 45.5 },
      { x: 45.5, z: 3.2 },
      { x: -45.5, z: 3.2 },
      { x: -45.5, z: -45.5 },
    ],
    // Outer Highway Boulevard Loop
    [
      { x: 109.5, z: -109.5 },
      { x: 109.5, z: 123.5 },
      { x: -109.5, z: 123.5 },
      { x: -109.5, z: -109.5 },
    ],
  ];

  const pedestrianLoops: Array<Array<{ x: number; z: number }>> = [
    [
      { x: -8.2, z: -8.2 },
      { x: -40.5, z: -8.2 },
      { x: -40.5, z: -40.5 },
      { x: -8.2, z: -40.5 },
    ],
    [
      { x: 8.2, z: -8.2 },
      { x: 40.5, z: -8.2 },
      { x: 40.5, z: -40.5 },
      { x: 8.2, z: -40.5 },
    ],
    [
      { x: 8.2, z: 8.2 },
      { x: 40.5, z: 8.2 },
      { x: 40.5, z: 40.5 },
      { x: 8.2, z: 40.5 },
    ],
    [
      { x: -8.2, z: 8.2 },
      { x: -40.5, z: 8.2 },
      { x: -40.5, z: 40.5 },
      { x: -8.2, z: 40.5 },
    ],
    // Kuzey Çarşı Plaza & Sahil Kordon Promenade walkers
    [
      { x: -65, z: -122 },
      { x: 65, z: -122 },
      { x: 65, z: -125 },
      { x: -65, z: -125 },
    ],
    [
      { x: -80, z: 138 },
      { x: 80, z: 138 },
      { x: 80, z: 144 },
      { x: -80, z: 144 },
    ],
    // Expanded side street & outer neighborhood walkers
    [
      { x: -168, z: -158 },
      { x: -168, z: -214 },
      { x: 168, z: -214 },
      { x: 168, z: -158 },
    ],
    [
      { x: -226, z: -102 },
      { x: -188, z: -102 },
      { x: -188, z: 74 },
      { x: -226, z: 74 },
    ],
    [
      { x: 188, z: -102 },
      { x: 226, z: -102 },
      { x: 226, z: 74 },
      { x: 188, z: 74 },
    ],
  ];

  // --- BİTİŞİK NİZAM ESNAF SOKAKLARI ---
  // Tüm sabit engeller ve noktalar yerleştikten sonra planlanır; dolu yere dükkan kurulmaz
  const keepClear: Array<{ x: number; z: number; r: number }> = [
    ...hotspots.map((h) => ({ x: h.x, z: h.z, r: 3.5 })),
    ...interactiveNpcs.map((n) => ({ x: n.x, z: n.z, r: 3 })),
    ...benches.map((b) => ({ x: b.seatX, z: b.seatZ, r: 2.5 })),
    ...STREET_KEEP_CLEAR,
    ...collectPoints(Object.values(GAME_CONFIG).filter((v) => typeof v === 'object'), 3),
  ];
  for (const h of HOUSES) {
    keepClear.push(
      { x: h.position.x, z: h.position.z, r: 11 },
      { x: h.spawnPos.x, z: h.spawnPos.z, r: 4 },
      { x: h.garagePos.x, z: h.garagePos.z, r: 4 }
    );
  }
  const streetSlots = planStreetShops({
    quality: graphicsQuality,
    obstacles: colliders,
    keepClear,
    loops: [...trafficLoops, ...pedestrianLoops, ...STREET_PATROL_LOOPS],
    isDrivable: (x, z) => getSurfaceType(x, z) !== 'offroad' || isOnAnyRoad(x, z, -3.6, -3.6),
  });
  for (const slot of streetSlots) {
    addBuilding({
      x: slot.x,
      z: slot.z,
      w: slot.w,
      d: slot.d,
      h: slot.h,
      colorHex: slot.color,
      roofType: 'flat',
      sign: { ...slot.shop, face: slot.face },
    });
    // Vitrin önü kaldırım taşı (yol kaldırımının hafif altında: titreme olmaz)
    const ew = slot.face === 'north' || slot.face === 'south';
    const toRoad = slot.face === 'south' || slot.face === 'east' ? 1 : -1;
    const padW = ew ? slot.w : slot.w + 1.4;
    const padD = ew ? slot.d + 1.4 : slot.d;
    const pad = new THREE.Mesh(
      track(scaleBoxUVsWorld(new THREE.BoxGeometry(padW, 0.09, padD), padW, 0.09, padD, 5.0)),
      sidewalkMat
    );
    pad.position.set(slot.x + (ew ? 0 : toRoad * 0.7), 0.022, slot.z + (ew ? toRoad * 0.7 : 0));
    pad.receiveShadow = true;
    group.add(pad);
    staticRoots.push(pad);
  }

  const staticBatch = batchStaticMeshes(group, staticRoots, new Set(barberPoleMeshes));
  staticBatch.geometries.forEach((g) => track(g));

  let lastNightMaterialFactor = -1;
  let lastNightMaterialUpdateAt = Number.NEGATIVE_INFINITY;
  let lastLampUpdateAt = Number.NEGATIVE_INFINITY;
  let lastLampPlayerX = Number.NaN;
  let lastLampPlayerZ = Number.NaN;

  const updateAtmosphereVisuals = (
    playerX: number,
    playerZ: number,
    skyColor: THREE.Color,
    nightFactor: number,
    dt: number,
    playerY = 0
  ) => {
    staticBatch.updateDetailVisibility(playerX, playerZ);
    seaUniforms.uSeaTime.value += dt;
    seaUniforms.uNight.value = nightFactor;
    if (Math.abs(nightFactor - lastNightMaterialFactor) > 0.008 ||
        seaUniforms.uSeaTime.value - lastNightMaterialUpdateAt >= 0.2) {
      storeGlassMat.emissiveIntensity = 0.18 + nightFactor * 1.55;
      const facadeNightEm = Math.max(0, (nightFactor - 0.08) * 1.6);
      for (let i = 0; i < facadeEmissiveMats.length; i++) facadeEmissiveMats[i].emissiveIntensity = facadeNightEm;
      const shopNightEm = 0.22 + nightFactor * 0.96;
      for (let i = 0; i < nightEmissiveMats.length; i++) nightEmissiveMats[i].emissiveIntensity = shopNightEm;
      lastNightMaterialFactor = nightFactor;
      lastNightMaterialUpdateAt = seaUniforms.uSeaTime.value;
    }
    for (let i = 0; i < barberPoleMeshes.length; i++) {
      barberPoleMeshes[i].rotation.y += dt * 1.8;
    }
    lhBeaconMat.emissiveIntensity = 1.0 + nightFactor * 2.2 + Math.sin(seaUniforms.uSeaTime.value * 2.4) * 0.8;
    for (let i = 0; i < boatGroups.length; i++) {
      const b = boatGroups[i];
      b.group.position.y = b.baseY + Math.sin(seaUniforms.uSeaTime.value * 1.4 + b.phase) * 0.1;
      b.group.rotation.z = Math.sin(seaUniforms.uSeaTime.value * 1.1 + b.phase) * 0.04;
      b.group.rotation.x = Math.cos(seaUniforms.uSeaTime.value * 1.3 + b.phase) * 0.025;
    }

    skyDome.position.set(playerX, 0, playerZ);
    skyDomeMat.color.copy(skyColor).lerp(_whiteTint, Math.max(0.15, 0.72 * (1 - nightFactor)));
    starField.position.set(playerX, 0, playerZ);
    const starOpacity = THREE.MathUtils.clamp((nightFactor - 0.15) * 1.45, 0, 0.92);
    starMat.opacity = starOpacity;
    starField.visible = starOpacity > 0.02;
    cloudGroup.position.set(playerX, 0, playerZ);
    cloudGroup.rotation.y += dt * 0.008;
    cloudMat.opacity = Math.max(0.08, 0.52 * (1 - nightFactor * 0.8));

    const lampPlayerMoved = !Number.isFinite(lastLampPlayerX) ||
      Math.hypot(playerX - lastLampPlayerX, playerZ - lastLampPlayerZ) >= 4;
    if (nearestLampLight && nearestLampLight.intensity > 0.05 && lampCoords.length > 0 &&
        (lampPlayerMoved || seaUniforms.uSeaTime.value - lastLampUpdateAt >= 0.5)) {
      lastLampPlayerX = playerX; lastLampPlayerZ = playerZ;
      lastLampUpdateAt = seaUniforms.uSeaTime.value;
      let bestDistSq = Infinity;
      let secondDistSq = Infinity;
      let best = lampCoords[0];
      let second = lampCoords[0];
      for (let i = 0; i < lampCoords.length; i++) {
        const lc = lampCoords[i];
        const dx = lc.x - playerX;
        const dz = lc.z - playerZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          secondDistSq = bestDistSq;
          second = best;
          bestDistSq = dSq;
          best = lc;
        } else if (dSq < secondDistSq) {
          secondDistSq = dSq;
          second = lc;
        }
      }
      nearestLampLight.position.set(best.x, 4.6, best.z);
      if (secondLampLight) {
        secondLampLight.position.set(second.x, 4.6, second.z);
      }
    }

    if (interiorRoomLight) {
      let activeHouse: WalkableHouseZone | null = null;
      for (let i = 0; i < houseZones.length; i++) {
        const hz = houseZones[i];
        if (
          playerX >= hz.minX &&
          playerX <= hz.maxX &&
          playerZ >= hz.minZ &&
          playerZ <= hz.maxZ &&
          playerY < hz.ceilingY
        ) {
          activeHouse = hz;
          break;
        }
      }
      if (activeHouse) {
        interiorRoomLight.position.set(activeHouse.centerX, activeHouse.lightY, activeHouse.centerZ - 1.5);
        interiorRoomLight.intensity = 38;
        if (interiorFillLight) {
          interiorFillLight.position.set(activeHouse.centerX, activeHouse.lightY - 0.4, activeHouse.centerZ + 3.2);
          interiorFillLight.intensity = 22;
        }
      } else {
        interiorRoomLight.intensity = 0;
        if (interiorFillLight) interiorFillLight.intensity = 0;
      }
    }
  };

  const updateInteractiveWorld = (dt: number, playerX: number, playerZ: number) => {
    // Animate independent hinged doors smoothly (shop doors auto-swing smoothly on proximity!)
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (d.autoSwing) {
        const dist = Math.hypot(playerX - d.x, playerZ - d.z);
        if (!d.isOpen && dist < 3.4) {
          d.isOpen = true;
          d.collider.disabled = true;
        } else if (d.isOpen && dist > 4.2) {
          d.isOpen = false;
          d.collider.disabled = true;
        }
      }
      const target = d.isOpen ? 1 : 0;
      if (Math.abs(d.progress - target) > 0.002) {
        d.progress = THREE.MathUtils.lerp(d.progress, target, Math.min(1, dt * (d.autoSwing ? 5.6 : 6.5)));
        const eased = d.progress * d.progress * (3 - 2 * d.progress);
        d.pivotL.rotation.y = d.openRotL * eased;
        if (d.pivotR && typeof d.openRotR === 'number') {
          d.pivotR.rotation.y = d.openRotR * eased;
        }
      }
    }
    // Pulse doorbell LEDs only when active or resetting once to idle
    for (let i = 0; i < doorbells.length; i++) {
      const b = doorbells[i];
      if (b.pulseTimer > 0) {
        b.pulseTimer = Math.max(0, b.pulseTimer - dt);
        if (b.pulseTimer > 0) {
          b.ledMat.emissiveIntensity = 0.6 + Math.abs(Math.sin(b.pulseTimer * 16)) * 2.6;
          b.ledMat.emissive.setHex(0x22c55e);
        } else {
          b.ledMat.emissiveIntensity = 0.55;
          b.ledMat.emissive.setHex(0xf59e0b);
        }
      }
    }
    // Idle breathing + gentle face turn for stationary interactive neighborhood NPCs (distance-culled)
    for (let i = 0; i < interactiveNpcs.length; i++) {
      const npc = interactiveNpcs[i];
      const dist = Math.hypot(playerX - npc.x, playerZ - npc.z);
      if (dist > 65) continue;
      npc.rig.animate(dt, 'idle', 0, 0, 0);
      const desiredRot = dist < 5.2 ? Math.atan2(playerX - npc.x, playerZ - npc.z) : npc.baseRotY;
      let diff = desiredRot - npc.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      npc.rig.root.rotation.y += diff * Math.min(1, dt * 4.5);
    }
  };

  const toggleDoor = (doorId: string): InteractiveDoor | null => {
    const found = doors.find((d) => d.id === doorId);
    if (!found) return null;
    found.isOpen = !found.isOpen;
    found.collider.disabled = found.isOpen;
    return found;
  };

  const pulseDoorbell = (bellId: string): InteractiveDoorbell | null => {
    const found = doorbells.find((b) => b.id === bellId);
    if (!found) return null;
    found.pulseTimer = 1.6;
    return found;
  };

  void contactTex;

  return {
    group,
    colliders,
    roofZones,
    houseZones,
    hotspots,
    lampLights,
    lampEmissives,
    doors,
    doorbells,
    benches,
    apartments,
    interactiveNpcs,
    roadMaterial: roadMat,
    roadMaterialNS: roadMatNS,
    trafficLoops,
    pedestrianLoops,
    updateTrafficLights,
    updateAtmosphereVisuals,
    updateInteractiveWorld,
    toggleDoor,
    pulseDoorbell,
    syncDiscoveries,
    applyHouseDecor,
    setHouseCoopVisuals,
    updateRooftopBirds,
    pulseFeedFlock,
    whistleBirds,
    setParkedTaxiVisible,
    setDefneVisible,
    setDefnePosition,
    setTaxiCustomerVisible,
    setTaxiCustomerPos,
    setTaxiDynamicHotspot,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
