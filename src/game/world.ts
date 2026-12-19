import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DISCOVERY_ZONES, HOUSES, MAX_BIRDS_PER_COOP, PET_BIRDS, ROAD_WIDTH, SPEED_TRAPS } from './config';
import { buildCharacterModel, buildLoftedBody, buildTurkishTaxiModel } from './models';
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

export interface NeighborhoodWorld {
  group: THREE.Group;
  colliders: AABB[];
  roofZones: WalkableRoofZone[];
  houseZones: WalkableHouseZone[];
  hotspots: WorldHotspot[];
  lampLights: THREE.PointLight[];
  lampEmissives: THREE.MeshStandardMaterial[];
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
  syncDiscoveries: (discoveredIds: string[]) => void;
  applyHouseDecor: (houseId: string, decor: HouseDecor) => void;
  setHouseCoopVisuals: (houseId: string, coop: HouseCoopState | undefined, owned: boolean) => void;
  updateRooftopBirds: (dt: number, playerX?: number, playerZ?: number) => void;
  pulseFeedFlock: (houseId: string) => void;
  setParkedTaxiVisible: (visible: boolean) => void;
  dispose: () => void;
}

// All road humps and stray street obstacles removed for smooth free riding across the neighborhood
const BUMPS: Array<{ x: number; z: number; axis: 'x' | 'z' }> = [];

export function groundHeightAt(x: number, z: number): number {
  let h = 0;

  // Keep roads flat and obstacle-free (no hidden ramp lifts or bumps)
  if (BUMPS.length > 0) {
    h += 0;
  }

  // Gentle outer hills beyond playable perimeter (keep southern coast flat)
  if (z < 146) {
    const edgeDist = Math.max(Math.abs(x), Math.max(0, -z)) - 196;
    if (edgeDist > 0) {
      h += Math.min(22, Math.pow(edgeDist * 0.075, 1.45) * 2.2);
    }
  }

  return h;
}

export function getSurfaceType(x: number, z: number): 'asphalt' | 'dirt' | 'offroad' {
  // Central main avenues
  const onMainX = Math.abs(x) < ROAD_WIDTH * 0.52 && z >= -120 && z <= 134;
  const onMainZ = Math.abs(z) < ROAD_WIDTH * 0.52 && x >= -160 && x <= 122;
  // Inner ring
  const onInnerRingX = Math.abs(Math.abs(x) - 48) < 5.2 && Math.abs(z) <= 53;
  const onInnerRingZ = Math.abs(Math.abs(z) - 48) < 5.2 && Math.abs(x) <= 53;
  // Outer boulevard ring
  const onNorthBlvd = Math.abs(z + 112) < 6.2 && Math.abs(x) <= 130;
  const onSouthCoast = Math.abs(z - 126) < 7.2 && Math.abs(x) <= 138;
  const onWestIndAve = Math.abs(x + 112) < 6.2 && z >= -118 && z <= 133;
  const onEastRingAve = Math.abs(x - 112) < 6.2 && z >= -118 && z <= 133;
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
    onTrainingPad ||
    onIndustrialSpur
  ) {
    return 'asphalt';
  }

  // Eastern countryside dirt road loop (trimmed cleanly to x >= 118 so it never overlaps East Ring asphalt at x=112)
  const onEastDirtSpur = Math.abs(z) < 4.8 && x >= 118 && x <= 172;
  const onEastDirtNS = Math.abs(x - 166) < 4.8 && z >= -72 && z <= 48;
  const onEastDirtNorth = Math.abs(z + 68) < 4.8 && x >= 118 && x <= 172;
  const onEastDirtSouth = Math.abs(z - 44) < 4.8 && x >= 118 && x <= 172;
  if (onEastDirtSpur || onEastDirtNS || onEastDirtNorth || onEastDirtSouth) {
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
  graphicsQuality: 'low' | 'medium' | 'high',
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
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(290, 24, 16)), skyDomeMat);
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

  // Base terrain plane (640m x 640m) cleanly depressed below roads (y=-0.055) and dipping under coastal sea (z>=148)
  const terrainGeo = track(new THREE.PlaneGeometry(640, 640, 48, 48));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    let vy = -0.055;
    if (vz >= 148) {
      // Drop terrain smoothly below seabed so grass never clips through coastal waves
      vy = -0.055 - Math.min(1.4, (vz - 148) * 0.25);
    } else if (vz < 146) {
      const edge = Math.max(Math.abs(vx), Math.max(0, -vz)) - 196;
      if (edge > 0) {
        const hill = Math.min(22, Math.pow(edge * 0.075, 1.45) * 2.2);
        vy += hill;
      }
    }
    posAttr.setY(i, vy);
  }
  terrainGeo.computeVertexNormals();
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
  const seaMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(640, 175, 32, 12)), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(0, -0.14, 236);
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

  // Coastal safety stone wall & promenade footing along z=148.5 (keeps bikes out of water & covers sea edge cleanly)
  const coastalWallMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82 }));
  const seaWallFooting = new THREE.Mesh(track(new THREE.BoxGeometry(282, 0.36, 2.2)), curbMat);
  seaWallFooting.position.set(0, -0.05, 148.8);
  seaWallFooting.receiveShadow = true;
  const seaWall = new THREE.Mesh(track(new THREE.BoxGeometry(282, 1.15, 1.2)), coastalWallMat);
  seaWall.position.set(0, 0.58, 148.5);
  seaWall.receiveShadow = true;
  group.add(seaWallFooting, seaWall);
  colliders.push({ minX: -141, maxX: 141, minZ: 147.8, maxZ: 149.2, maxY: 1.2, tag: 'seawall' });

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

  // Crisp right-lane stop bars before central intersection
  whiteTransforms.push({ x: -2.85, y: 0.032, z: -10.4, w: 5.1, d: 0.3 });
  whiteTransforms.push({ x: 2.85, y: 0.032, z: 10.4, w: 5.1, d: 0.3 });
  whiteTransforms.push({ x: -10.4, y: 0.032, z: 2.85, w: 0.3, d: 5.1 });
  whiteTransforms.push({ x: 10.4, y: 0.032, z: -2.85, w: 0.3, d: 5.1 });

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
  const storeGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xfde68a,
      emissiveIntensity: 0.2,
      roughness: 0.14,
      metalness: 0.5,
    })
  );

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
    const body = new THREE.Mesh(
      track(new THREE.BoxGeometry(opts.w, opts.h, opts.d)),
      bodyMat
    );
    body.position.y = opts.h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    // Ground plinth
    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.28, 0.45, opts.d + 0.28)), concreteMat);
    plinth.position.y = 0.225;
    bGroup.add(plinth);

    // Roof (Zero Z-fighting: pitched hipped roof with overhang+chimney, or crisp flat cornice+terrace+parapet)
    if (opts.roofType === 'pitched') {
      const cornice = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.44, 0.18, opts.d + 0.44)), concreteMat);
      cornice.position.y = opts.h + 0.09;
      bGroup.add(cornice);

      const roofH = Math.min(2.8, Math.max(1.9, Math.min(opts.w, opts.d) * 0.26));
      const roof = new THREE.Mesh(
        track(createHippedRoofGeometry(opts.w, opts.d, 0.45, roofH)),
        roofMat
      );
      roof.position.y = opts.h + 0.18;
      roof.castShadow = true;
      roof.receiveShadow = true;
      bGroup.add(roof);

      const ridgeLen = Math.max(0.5, Math.abs(opts.w - opts.d));
      const ridgeCap = new THREE.Mesh(
        track(new THREE.BoxGeometry(opts.w >= opts.d ? ridgeLen + 0.25 : 0.24, 0.12, opts.w >= opts.d ? 0.24 : ridgeLen + 0.25)),
        terracottaMat
      );
      ridgeCap.position.y = opts.h + 0.18 + roofH + 0.02;
      bGroup.add(ridgeCap);

      const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(0.52, 1.15, 0.52)), brickMat);
      chimney.position.set(opts.w * 0.22, opts.h + roofH * 0.65 + 0.55, -opts.d * 0.18);
      bGroup.add(chimney);
    } else {
      const roofSlab = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.32, 0.22, opts.d + 0.32)), concreteMat);
      roofSlab.position.y = opts.h + 0.11;
      bGroup.add(roofSlab);

      const deckPad = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w - 0.5, 0.05, opts.d - 0.5)), terraceTileMat);
      deckPad.position.y = opts.h + 0.245;
      deckPad.receiveShadow = true;
      bGroup.add(deckPad);

      const pw = opts.w + 0.16;
      const pd = opts.d + 0.16;
      const pLR = track(new THREE.BoxGeometry(0.24, 0.52, pd));
      const pFB = track(new THREE.BoxGeometry(pw, 0.52, 0.24));
      const pL = new THREE.Mesh(pLR, concreteMat);
      pL.position.set(-pw * 0.5 + 0.12, opts.h + 0.48, 0);
      const pR = new THREE.Mesh(pLR, concreteMat);
      pR.position.set(pw * 0.5 - 0.12, opts.h + 0.48, 0);
      const pF = new THREE.Mesh(pFB, concreteMat);
      pF.position.set(0, opts.h + 0.48, pd * 0.5 - 0.12);
      const pB = new THREE.Mesh(pFB, concreteMat);
      pB.position.set(0, opts.h + 0.48, -pd * 0.5 + 0.12);
      bGroup.add(pL, pR, pF, pB);

      // Rooftop staircase bulkhead, satellite dish & HVAC
      const bulkhead = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 1.35, 2.2)), concreteMat);
      bulkhead.position.set(-opts.w * 0.26, opts.h + 0.9, -opts.d * 0.22);
      bGroup.add(bulkhead);

      const dish = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.1, 0.2, 12)), concreteMat);
      dish.position.set(opts.w * 0.25, opts.h + 0.85, opts.d * 0.2);
      dish.rotation.x = 0.6;
      bGroup.add(dish);

      if (opts.h >= 9) {
        const hvac = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.85, 1.1)), copingMat);
        hvac.position.set(opts.w * 0.22, opts.h + 0.68, -opts.d * 0.18);
        bGroup.add(hvac);
      }
    }

    // Balcony accents for apartments
    if (opts.balconySide && opts.h >= 7) {
      const floors = Math.floor(opts.h / 3.4);
      for (let f = 1; f < floors; f++) {
        const balc = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w * 0.42, 0.85, 1.1)), concreteMat);
        const y = f * 3.2;
        if (opts.balconySide === 'south') balc.position.set(0, y, opts.d * 0.5 + 0.5);
        else if (opts.balconySide === 'north') balc.position.set(0, y, -opts.d * 0.5 - 0.5);
        else if (opts.balconySide === 'east') {
          balc.rotation.y = Math.PI / 2;
          balc.position.set(opts.w * 0.5 + 0.5, y, 0);
        } else {
          balc.rotation.y = Math.PI / 2;
          balc.position.set(-opts.w * 0.5 - 0.5, y, 0);
        }
        bGroup.add(balc);
      }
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
      const signTex = track(
        createShopSignTexture(opts.sign.title, opts.sign.subtitle, opts.sign.bg, opts.sign.fg, maxAnisotropy)
      );
      const signMat = track(
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissiveMap: signTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.15,
          roughness: 0.32,
        })
      );
      nightEmissiveMats.push(signMat);

      const upperTitle = opts.sign.title.toUpperCase();
      const isBarber = upperTitle.includes('BERBER');
      const isGrocery = upperTitle.includes('BAKKAL') || upperTitle.includes('MANAV');
      const isCafe = upperTitle.includes('KIRAATHANE');

      const awningTex = track(createAwningStripeTexture(opts.sign.bg, '#f8fafc', maxAnisotropy));
      const awningMat = track(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72 }));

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
      const shopWindow = new THREE.Mesh(track(new THREE.BoxGeometry(signW * 0.58, 2.15, 0.14)), winMat);
      shopWindow.position.set(-signW * 0.15, 1.3, 0.05);

      // Adjacent rolled-down steel shop shutter (kepenk) for lived-in streetfront detail
      const shutterBay = new THREE.Mesh(track(new THREE.BoxGeometry(signW * 0.28, 2.22, 0.14)), shutterMat);
      shutterBay.position.set(signW * 0.31, 1.32, 0.06);

      storefrontGroup.add(signBoard, awning, awningLip, shopWindow, shutterBay);

      if (isBarber) {
        // Iconic rotating red-white-blue barber pole mounted beside storefront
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
        storefrontGroup.add(poleMount);
      } else if (isGrocery) {
        // Wooden Turkish manav produce crates right under the awning
        const fruitMats = [fruitOrangeMat, fruitRedMat, fruitGreenMat, fruitYellowMat];
        for (let ci = 0; ci < 3; ci++) {
          const cx = -signW * 0.34 + ci * 1.15;
          const crate = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.52, 0.65)), crateWoodMat);
          crate.position.set(cx, 0.26, 0.62);
          crate.rotation.x = 0.08;
          const produce = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.84, 0.18, 0.54)),
            fruitMats[ci % fruitMats.length]
          );
          produce.position.set(cx, 0.54, 0.62);
          produce.rotation.x = 0.08;
          storefrontGroup.add(crate, produce);
        }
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
    x: -34,
    z: -34,
    w: 10,
    d: 10,
    h: 13.5,
    colorHex: '#d6ccc2',
    balconySide: 'west',
  });

  // --- NE BLOCK: Çınar Kıraathanesi, Makas Berber, Apartments ---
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
    x: 16,
    z: -35,
    w: 9,
    d: 9,
    h: 14,
    colorHex: '#cbd5e1',
    balconySide: 'west',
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

  // --- SW BLOCK: Usta Tamirci & Garaj, Mahalle Petrol ---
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

  // --- SE BLOCK: Mahalle Market & Mahalle Parkı ---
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

  // Park Fountain + Gazebo at (28, 32)
  const parkFountain = new THREE.Group();
  parkFountain.position.set(28, 0.08, 32);
  const basin = new THREE.Mesh(track(new THREE.CylinderGeometry(3.1, 3.3, 0.65, 18)), concreteMat);
  basin.position.y = 0.32;
  basin.castShadow = true;
  basin.receiveShadow = true;
  const water = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.7, 2.7, 0.55, 18)),
    track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.3 }))
  );
  water.position.y = 0.38;
  const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.35, 0.55, 1.6, 12)), concreteMat);
  spire.position.y = 0.9;
  parkFountain.add(basin, water, spire);
  group.add(parkFountain);
  colliders.push({ minX: 25, maxX: 31, minZ: 29, maxZ: 35, maxY: 1.5 });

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
    hbGroup.add(pLBase, pRBase, pBBase, pFLBase, pFRBase, doorSill, doorMat);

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

    const doorPivot = new THREE.Group();
    doorPivot.position.set(-1.28, 1.45, frontSign * 4.58);
    doorPivot.rotation.y = faceSouth ? -1.32 : 1.32;
    const doorLeaf = new THREE.Mesh(sharedDoorLeafGeo, interiorDoorMat);
    doorLeaf.position.set(0.68, 0, 0);
    const doorHandle = new THREE.Mesh(sharedDoorHandleGeo, copingMat);
    doorHandle.position.set(1.2, -0.05, 0);
    doorPivot.add(doorLeaf, doorHandle);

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
    hbGroup.add(bedFrame, bedHeadboard, mattress, blanket, pillow, nightstand);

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

      const bodyMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 }));
      const wingMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.76 }));
      const neckMat = track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.48, metalness: 0.28 }));
      const tailMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }));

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

  // Outer perimeter residential apartments for dense neighborhood atmosphere
  const outerApartments: Array<[number, number, number, number, number, string]> = [
    [-64, -18, 12, 12, 14, '#cbd5e1'],
    [-64, 18, 12, 12, 11, '#e7d3b4'],
    [64, -18, 12, 12, 13, '#d6ccc2'],
    [64, 18, 12, 12, 15, '#e2e8f0'],
    [-20, -64, 14, 10, 12, '#d4c3a3'],
    [20, -64, 14, 10, 14, '#cbd5e1'],
    [-20, 64, 14, 10, 13, '#e7d3b4'],
    [20, 64, 14, 10, 12, '#d6ccc2'],
  ];
  for (const [ax, az, aw, ad, ah, acol] of outerApartments) {
    addBuilding({ x: ax, z: az, w: aw, d: ad, h: ah, colorHex: acol, balconySide: az < 0 ? 'south' : 'north' });
  }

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
  const containerColors = [0xb91c1c, 0x0284c7, 0xca8a04];
  containerColors.forEach((cHex, idx) => {
    const cx = -132 - idx * 8.5;
    const cz = 36 - idx * 1.5;
    const cont = new THREE.Mesh(
      track(new THREE.BoxGeometry(6.2, 2.7, 2.6)),
      track(new THREE.MeshStandardMaterial({ color: cHex, roughness: 0.6, metalness: 0.35 }))
    );
    cont.position.set(cx, 1.38, cz);
    cont.castShadow = true;
    cont.receiveShadow = true;
    group.add(cont);
    colliders.push({ minX: cx - 3.1, maxX: cx + 3.1, minZ: cz - 1.3, maxZ: cz + 1.3, maxY: 2.8 });
  });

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

  // --- STREET FURNITURE: Benches, Trash Bins, Bus Stops, Parked Cars ---
  const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 }));
  const addBench = (x: number, z: number, rotY: number) => {
    const bg = new THREE.Group();
    bg.position.set(x, 0.08, z);
    bg.rotation.y = rotY;
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.1, 0.55)), woodMat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.45, 0.08)), woodMat);
    back.position.set(0, 0.72, -0.24);
    bg.add(seat, back);
    group.add(bg);
  };
  addBench(22, 32, Math.PI / 2);
  addBench(34, 32, -Math.PI / 2);
  addBench(18, -16, 0);
  addBench(28, -16, 0);
  // Coastal promenade benches
  [-60, -20, 20, 60].forEach((bx) => addBench(bx, 144, Math.PI));

  // Bus Stop (Otobüs Durağı) at (7.5, -18), (-7.5, 18), and North Blvd
  const addBusStop = (x: number, z: number, rotY: number) => {
    const bs = new THREE.Group();
    bs.position.set(x, 0.08, z);
    bs.rotation.y = rotY;
    const backWall = new THREE.Mesh(
      track(new THREE.BoxGeometry(3.4, 2.3, 0.12)),
      track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.3, transparent: true, opacity: 0.6 }))
    );
    backWall.position.y = 1.15;
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.14, 1.3)), darkMetalMat);
    roof.position.set(0, 2.35, 0.5);
    const signTex = track(createShopSignTexture('DURAK', 'MAHALLE HATTI', '#0284c7', '#ffffff', maxAnisotropy));
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.1, 0.45, 0.08)),
      track(new THREE.MeshStandardMaterial({ map: signTex }))
    );
    sign.position.set(1.9, 2.2, 0);
    bs.add(backWall, roof, sign);
    group.add(bs);
  };
  addBusStop(7.5, -18, -Math.PI / 2);
  addBusStop(-7.5, 18, Math.PI / 2);
  addBusStop(18, -119.5, 0);

  // --- SAHİL ÇAY BAHÇESİ (Coastal Tea Garden Gazebo at x=58, z=139) ---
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
    });
  });
  [-1.8, 1.8].forEach((tx) => {
    const tbl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 12)), woodMat);
    tbl.position.set(tx, 0.85, 0);
    const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.12, 0.75, 8)), darkMetalMat);
    leg.position.set(tx, 0.45, 0);
    teaGazebo.add(tbl, leg);
  });
  group.add(teaGazebo);
  colliders.push({ minX: 53.7, maxX: 62.3, minZ: 135.8, maxZ: 142.2, maxY: 3.5 });

  // --- RADAR HIZ KAPILARI (3D Speed Trap Arches) ---
  SPEED_TRAPS.forEach((trap) => {
    const arch = new THREE.Group();
    arch.position.set(trap.x, 0.08, trap.z);
    const leftP = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.2, 5.8, 10)), darkMetalMat);
    leftP.position.set(0, 2.9, -6.8);
    const rightP = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.2, 5.8, 10)), darkMetalMat);
    rightP.position.set(0, 2.9, 6.8);
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 0.35, 14.0)), darkMetalMat);
    beam.position.set(0, 5.7, 0);

    const rTex = track(
      createShopSignTexture(
        `RADAR ${trap.limitKmh} KM/S`,
        trap.isHighway ? 'SAHİL HIZ ÖLÇÜMÜ' : 'ŞEHİR RADARI',
        '#0f172a',
        '#38bdf8',
        maxAnisotropy
      )
    );
    const rBoard = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 1.0, 4.4)),
      track(new THREE.MeshStandardMaterial({ map: rTex, emissive: 0x0284c7, emissiveIntensity: 0.45 }))
    );
    rBoard.position.set(0, 5.5, 0);
    arch.add(leftP, rightP, beam, rBoard);
    group.add(arch);
    colliders.push(
      { minX: trap.x - 0.35, maxX: trap.x + 0.35, minZ: trap.z - 7.1, maxZ: trap.z - 6.5, maxY: 6.0 },
      { minX: trap.x - 0.35, maxX: trap.x + 0.35, minZ: trap.z + 6.5, maxZ: trap.z + 7.1, maxY: 6.0 }
    );
  });

  // --- STREET LAMPS (Batched via 4 InstancedMeshes for ~25x fewer draw calls!) ---
  const poleGeo = track(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8));
  const armGeo = track(new THREE.BoxGeometry(1.1, 0.08, 0.08));
  const bulbGeo = track(new THREE.BoxGeometry(0.38, 0.1, 0.22));
  const lampPositions: Array<[number, number, number]> = [
    [-7.5, -14, 0],
    [7.5, -14, Math.PI],
    [-7.5, 14, 0],
    [7.5, 14, Math.PI],
    [-26, -7.5, -Math.PI / 2],
    [26, -7.5, -Math.PI / 2],
    [-26, 7.5, Math.PI / 2],
    [26, 7.5, Math.PI / 2],
    [-42, -32, 0],
    [42, -32, Math.PI],
    [-42, 32, 0],
    [42, 32, Math.PI],
    [-60, -119, -Math.PI / 2],
    [0, -119, -Math.PI / 2],
    [60, -119, -Math.PI / 2],
    [-70, 134, Math.PI / 2],
    [0, 134, Math.PI / 2],
    [70, 134, Math.PI / 2],
    [-119, -40, 0],
    [119, -40, Math.PI],
  ];

  const lampPoolGeo = track(new THREE.CircleGeometry(3.4, 14));
  const lampPoolMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const sharedLampBulbMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 0 })
  );
  lampEmissives.push(sharedLampBulbMat);

  const lampPolesInst = new THREE.InstancedMesh(poleGeo, darkMetalMat, lampPositions.length);
  const lampArmsInst = new THREE.InstancedMesh(armGeo, darkMetalMat, lampPositions.length);
  const lampBulbsInst = new THREE.InstancedMesh(bulbGeo, sharedLampBulbMat, lampPositions.length);
  const lampPoolsInst = new THREE.InstancedMesh(lampPoolGeo, lampPoolMat, lampPositions.length);
  const lampCoords: Array<{ x: number; z: number }> = [];
  const lampDummy = new THREE.Object3D();

  lampPositions.forEach(([lx, lz, lrot], idx) => {
    const c = Math.cos(lrot);
    const s = Math.sin(lrot);

    lampDummy.position.set(lx, 2.68, lz);
    lampDummy.rotation.set(0, lrot, 0);
    lampDummy.scale.set(1, 1, 1);
    lampDummy.updateMatrix();
    lampPolesInst.setMatrixAt(idx, lampDummy.matrix);

    lampDummy.position.set(lx + c * 0.5, 5.23, lz - s * 0.5);
    lampDummy.updateMatrix();
    lampArmsInst.setMatrixAt(idx, lampDummy.matrix);

    const bx = lx + c * 0.95;
    const bz = lz - s * 0.95;
    lampDummy.position.set(bx, 5.16, bz);
    lampDummy.updateMatrix();
    lampBulbsInst.setMatrixAt(idx, lampDummy.matrix);

    lampCoords.push({ x: lx + c * 0.9, z: lz - s * 0.9 });

    lampDummy.position.set(lx + c * 0.9, 0.045, lz - s * 0.9);
    lampDummy.rotation.set(-Math.PI / 2, 0, 0);
    lampDummy.updateMatrix();
    lampPoolsInst.setMatrixAt(idx, lampDummy.matrix);
  });
  [lampPolesInst, lampArmsInst, lampBulbsInst, lampPoolsInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  });
  group.add(lampPolesInst, lampArmsInst, lampBulbsInst, lampPoolsInst);

  // Single pooled nearest streetlamp PointLight (saves 6-10 full-scene shader light loops per pixel!)
  const nearestLampLight = graphicsQuality !== 'low' ? new THREE.PointLight(0xffd27d, 0, 28, 1.65) : null;
  if (nearestLampLight) {
    nearestLampLight.position.set(-7.5, 4.8, -14);
    group.add(nearestLampLight);
    lampLights.push(nearestLampLight);
  }
  const interiorRoomLight = graphicsQuality !== 'low' ? new THREE.PointLight(0xffedd5, 0, 17, 1.25) : null;
  if (interiorRoomLight) {
    interiorRoomLight.position.set(0, 4.5, 0);
    group.add(interiorRoomLight);
  }

  // --- MAP BEAUTIFICATION: HARBOR PIER, LIGHTHOUSE, BOATS, PARK PERGOLA, PROPS & RURAL ---
  // 1) Coastal Timber Harbor Pier ("Sahil İskelesi") at (0, 148..171)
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
      const bollard = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.16, 0.42, 8)), darkMetalMat);
      bollard.position.set(px, 1.0, pz);
      pierGroup.add(piling, bollard);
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

  // 2) Coastal Lighthouse ("Deniz Feneri") on stone mole at (120, 154)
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

  // 3) 3 Bobbing Coastal Fishing Boats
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

  // 4) Seawall Promenade Railings & Coastal Rocks (InstancedMesh)
  const railPostGeo = track(new THREE.BoxGeometry(0.12, 0.85, 0.12));
  const railBarGeo = track(new THREE.BoxGeometry(12.0, 0.08, 0.08));
  const railCount = 22;
  const railPostInst = new THREE.InstancedMesh(railPostGeo, darkMetalMat, railCount);
  const railBarInst = new THREE.InstancedMesh(railBarGeo, darkMetalMat, railCount - 1);
  for (let i = 0; i < railCount; i++) {
    const rx = -126 + i * 12;
    lampDummy.position.set(rx, 1.5, 148.5);
    lampDummy.rotation.set(0, 0, 0);
    lampDummy.scale.set(1, 1, 1);
    lampDummy.updateMatrix();
    railPostInst.setMatrixAt(i, lampDummy.matrix);
    if (i < railCount - 1) {
      lampDummy.position.set(rx + 6, 1.88, 148.5);
      lampDummy.updateMatrix();
      railBarInst.setMatrixAt(i, lampDummy.matrix);
    }
  }
  railPostInst.instanceMatrix.needsUpdate = true;
  railBarInst.instanceMatrix.needsUpdate = true;
  railPostInst.computeBoundingSphere();
  railBarInst.computeBoundingSphere();
  group.add(railPostInst, railBarInst);

  const rockGeo = track(new THREE.DodecahedronGeometry(1.1, 0));
  const rockMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92 }));
  const rockCoords: Array<[number, number, number]> = [
    [-122, 151, 1.3], [-98, 152, 1.6], [-62, 150.5, 1.2], [-18, 151, 1.1],
    [16, 151, 1.4], [52, 151.5, 1.5], [96, 151, 1.7], [116, 153, 1.9],
  ];
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCoords.length);
  rockCoords.forEach(([rx, rz, rs], i) => {
    lampDummy.position.set(rx, -0.1, rz);
    lampDummy.rotation.set(i * 0.6, i * 1.1, 0);
    lampDummy.scale.set(rs * 1.4, rs * 0.75, rs * 1.1);
    lampDummy.updateMatrix();
    rockInst.setMatrixAt(i, lampDummy.matrix);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 5) Park Pergola ("Kamelya") & Colorful Flowerbeds around SE Fountain (28, 32)
  const parkPergola = new THREE.Group();
  parkPergola.position.set(36, 0.08, 22);
  const pergDeck = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 0.14, 4.4)), woodPlankMat);
  pergDeck.position.y = 0.07;
  const pergRoof = new THREE.Mesh(track(createHippedRoofGeometry(4.2, 4.2, 0.35, 1.2)), terracottaMat);
  pergRoof.position.y = 2.7;
  pergRoof.castShadow = true;
  parkPergola.add(pergDeck, pergRoof);
  [-1.85, 1.85].forEach((px) => {
    [-1.85, 1.85].forEach((pz) => {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.11, 2.7, 8)), coopTrimMat);
      post.position.set(px, 1.35, pz);
      parkPergola.add(post);
    });
  });
  group.add(parkPergola);
  colliders.push({ minX: 33.8, maxX: 38.2, minZ: 19.8, maxZ: 24.2, maxY: 3.0 });

  const hedgeGeo = track(new THREE.BoxGeometry(3.2, 0.45, 1.1));
  const hedgeMat = track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.88 }));
  const bloomGeo = track(new THREE.SphereGeometry(0.2, 6, 5));
  const bloomMat = track(new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.7 }));
  const flowerBeds: Array<[number, number, number]> = [
    [28, 26, 0], [28, 38, 0], [22, 32, Math.PI / 2], [34, 32, Math.PI / 2],
    [0, -112, 0], [-36, -112, 0], [36, -112, 0],
  ];
  const hedgeInst = new THREE.InstancedMesh(hedgeGeo, hedgeMat, flowerBeds.length);
  const bloomInst = new THREE.InstancedMesh(bloomGeo, bloomMat, flowerBeds.length * 3);
  const bloomTint = new THREE.Color();
  const bloomPalette = [0xf43f5e, 0xfacc15, 0xa855f7, 0xfb923c];
  flowerBeds.forEach(([fx, fz, frot], i) => {
    lampDummy.position.set(fx, 0.28, fz);
    lampDummy.rotation.set(0, frot, 0);
    lampDummy.scale.set(1, 1, 1);
    lampDummy.updateMatrix();
    hedgeInst.setMatrixAt(i, lampDummy.matrix);
    for (let k = -1; k <= 1; k++) {
      const bx = fx + Math.cos(frot) * k * 0.9;
      const bz = fz - Math.sin(frot) * k * 0.9;
      lampDummy.position.set(bx, 0.56, bz);
      lampDummy.scale.set(1.2, 0.85, 1.2);
      lampDummy.updateMatrix();
      bloomInst.setMatrixAt(i * 3 + (k + 1), lampDummy.matrix);
      bloomTint.setHex(bloomPalette[(i + k + 4) % bloomPalette.length]);
      bloomInst.setColorAt(i * 3 + (k + 1), bloomTint);
    }
  });
  hedgeInst.instanceMatrix.needsUpdate = true;
  bloomInst.instanceMatrix.needsUpdate = true;
  if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
  group.add(hedgeInst, bloomInst);

  // 6) Neighborhood Storefront Crates, Garage Oil Drums, Café Tables & Trash Bins (Instanced)
  const crateGeo = track(new THREE.BoxGeometry(0.75, 0.52, 0.58));
  const crateInst = new THREE.InstancedMesh(crateGeo, woodPlankMat, 5);
  [[-26.5, -18.8], [-25.5, -18.8], [-21.5, -18.8], [-22.5, -18.8], [21.5, 13.0]].forEach(([cx, cz], i) => {
    lampDummy.position.set(cx, 0.34, cz);
    lampDummy.rotation.set(0, i * 0.15, 0);
    lampDummy.scale.set(1, 1, 1);
    lampDummy.updateMatrix();
    crateInst.setMatrixAt(i, lampDummy.matrix);
  });
  crateInst.instanceMatrix.needsUpdate = true;
  group.add(crateInst);

  const drumGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 10));
  const drumMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.45 }));
  const drumInst = new THREE.InstancedMesh(drumGeo, drumMat, 5);
  [[-33.2, 15.0], [-32.4, 15.0], [-149, 29], [-148, 29], [-147, 29.8]].forEach(([dx, dz], i) => {
    lampDummy.position.set(dx, 0.54, dz);
    lampDummy.rotation.set(0, 0, 0);
    lampDummy.scale.set(1, 1, 1);
    lampDummy.updateMatrix();
    drumInst.setMatrixAt(i, lampDummy.matrix);
  });
  drumInst.instanceMatrix.needsUpdate = true;
  group.add(drumInst);

  // Trash Bins along sidewalks (InstancedMesh)
  const binGeo = track(new THREE.CylinderGeometry(0.24, 0.2, 0.78, 8));
  const binMat = track(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.55 }));
  const binCoords: Array<[number, number]> = [
    [-8.5, -16], [8.5, -16], [-8.5, 16], [8.5, 16],
    [20, -21], [28, -21], [-35, 138], [35, 138], [0, -121],
  ];
  const binInst = new THREE.InstancedMesh(binGeo, binMat, binCoords.length);
  binCoords.forEach(([bx, bz], i) => {
    lampDummy.position.set(bx, 0.47, bz);
    lampDummy.rotation.set(0, 0, 0);
    lampDummy.scale.set(1, 1, 1);
    lampDummy.updateMatrix();
    binInst.setMatrixAt(i, lampDummy.matrix);
  });
  binInst.instanceMatrix.needsUpdate = true;
  group.add(binInst);

  // Rural wooden split-rail fences & golden hay bales in East Countryside
  const hayGeo = track(new THREE.CylinderGeometry(0.68, 0.68, 1.15, 10));
  const hayMat = track(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.94 }));
  const hayCoords: Array<[number, number, number]> = [
    [135, -31, 0.4], [136.5, -30.5, 1.2], [156, 20, -0.5], [157.5, 21.5, 0.8],
    [154, -12, 0.2], [155.5, -10.5, 1.1],
  ];
  const hayInst = new THREE.InstancedMesh(hayGeo, hayMat, hayCoords.length);
  hayCoords.forEach(([hx, hz, rot], i) => {
    lampDummy.position.set(hx, 0.64, hz);
    lampDummy.rotation.set(Math.PI / 2, rot, 0);
    lampDummy.scale.set(1, 1, 1);
    lampDummy.updateMatrix();
    hayInst.setMatrixAt(i, lampDummy.matrix);
  });
  hayInst.instanceMatrix.needsUpdate = true;
  group.add(hayInst);

  // --- INSTANCED TREES (Split Shadow-Casting Inner Trees + Non-Shadow Perimeter + Palms & Cypresses) ---
  const innerTreePositions: Array<[number, number]> = [
    [-12, -12], [12, -12], [-12, 12], [12, 12],
    [22, 26], [34, 26], [22, 38], [34, 38],
    [-38, -14], [-38, 14], [38, -38], [-38, 38],
    [-54, -40], [54, -40], [54, 40],
    [-26, -86], [26, -86],
    [136, -42], [156, -44], [134, -10], [156, 14],
  ];
  const outerTreePositions: Array<[number, number]> = [
    [178, -30], [178, 15], [142, 62], [164, 64],
  ];
  for (let i = -188; i <= 188; i += 26) {
    outerTreePositions.push([i, -186]);
    if (i < 135) {
      outerTreePositions.push([-186, i], [186, i]);
    }
  }

  const trunkGeo = track(new THREE.CylinderGeometry(0.16, 0.28, 2.4, 8));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x6b3b19, roughness: 0.92 }));
  const lobeA = new THREE.DodecahedronGeometry(1.38, 1);
  lobeA.scale(1.08, 0.92, 1.04);
  const lobeB = new THREE.DodecahedronGeometry(1.02, 1);
  lobeB.translate(0.62, 0.42, -0.35);
  const lobeC = new THREE.DodecahedronGeometry(0.95, 1);
  lobeC.translate(-0.58, 0.28, 0.42);
  const canopyGeo = track(mergeGeometries([lobeA, lobeB, lobeC]) ?? lobeA);
  lobeA.dispose();
  lobeB.dispose();
  lobeC.dispose();
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x3f7d20, roughness: 0.85 }));

  const buildTreeInstGroup = (coords: Array<[number, number]>, castShadows: boolean) => {
    const tInst = new THREE.InstancedMesh(trunkGeo, trunkMat, coords.length);
    const cInst = new THREE.InstancedMesh(canopyGeo, canopyMat, coords.length);
    tInst.castShadow = castShadows;
    cInst.castShadow = castShadows;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    coords.forEach(([tx, tz], i) => {
      const gy = groundHeightAt(tx, tz);
      const s = 0.85 + ((i * 37) % 30) / 100;
      dummy.position.set(tx, gy + 1.15 * s, tz);
      dummy.scale.set(s, s, s);
      dummy.rotation.y = i * 1.1;
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, gy + 2.9 * s, tz);
      dummy.scale.set(s * 1.05, s * 1.15, s * 1.05);
      dummy.updateMatrix();
      cInst.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.26 + ((i * 13) % 10) * 0.005, 0.45, 0.34 + ((i * 7) % 10) * 0.015);
      cInst.setColorAt(i, tint);
    });
    tInst.instanceMatrix.needsUpdate = true;
    cInst.instanceMatrix.needsUpdate = true;
    if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
    tInst.computeBoundingSphere();
    cInst.computeBoundingSphere();
    group.add(tInst, cInst);
  };
  buildTreeInstGroup(innerTreePositions, true);
  buildTreeInstGroup(outerTreePositions, false);

  // Coastal Mediterranean Palm Trees along Sahil Kordon (InstancedMesh)
  const palmPositions: Array<[number, number]> = [
    [-108, 136], [-85, 136], [-56, 136], [-32, 136], [-12, 136],
    [12, 136], [35, 136], [85, 136], [108, 136],
  ];
  const palmTrunkGeo = track(new THREE.CylinderGeometry(0.14, 0.24, 5.2, 7));
  const palmFrondGeo = track(new THREE.ConeGeometry(1.85, 0.55, 6));
  const palmTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, palmPositions.length);
  const palmCrownInst = new THREE.InstancedMesh(palmFrondGeo, hedgeMat, palmPositions.length);
  palmPositions.forEach(([px, pz], i) => {
    lampDummy.position.set(px, 2.6, pz);
    lampDummy.rotation.set(0.05 * Math.sin(i), i * 0.9, 0.04 * Math.cos(i));
    lampDummy.scale.set(1, 1, 1);
    lampDummy.updateMatrix();
    palmTrunkInst.setMatrixAt(i, lampDummy.matrix);

    lampDummy.position.set(px, 5.2, pz);
    lampDummy.rotation.set(0, i * 0.9, 0);
    lampDummy.scale.set(1.15, 1, 1.15);
    lampDummy.updateMatrix();
    palmCrownInst.setMatrixAt(i, lampDummy.matrix);
  });
  palmTrunkInst.instanceMatrix.needsUpdate = true;
  palmCrownInst.instanceMatrix.needsUpdate = true;
  group.add(palmTrunkInst, palmCrownInst);

  // East Countryside & North Hills Mediterranean Cypresses ("Selvi", InstancedMesh)
  const cypressPositions: Array<[number, number]> = [
    [126, -34], [126, -18], [126, 2], [152, -56], [160, -28], [160, 4], [174, -52], [174, 34],
    [-44, -92], [44, -92], [-76, -92], [76, -92],
  ];
  const cypressGeo = track(new THREE.ConeGeometry(0.92, 6.2, 7));
  const cypressMat = track(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.88 }));
  const cypressInst = new THREE.InstancedMesh(cypressGeo, cypressMat, cypressPositions.length);
  cypressPositions.forEach(([cx, cz], i) => {
    const gy = groundHeightAt(cx, cz);
    const s = 0.9 + (i % 3) * 0.18;
    lampDummy.position.set(cx, gy + 3.2 * s, cz);
    lampDummy.rotation.set(0, i * 0.7, 0);
    lampDummy.scale.set(s, s, s);
    lampDummy.updateMatrix();
    cypressInst.setMatrixAt(i, lampDummy.matrix);
  });
  cypressInst.instanceMatrix.needsUpdate = true;
  group.add(cypressInst);

  // --- INTERACTION HOTSPOTS (Visible 3D Ground & Rooftop Rings) ---
  const addHotspot = (
    id: string,
    x: number,
    z: number,
    radius: number,
    color: number,
    prompt: InteractionPrompt,
    y = 0.1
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
    group.add(markerMesh);
    hotspots.push({ id, x, z, y, radius, prompt, markerMesh });
  };

  addHotspot('hotspot_garage', -28, 12.5, 2.4, 0xf97316, {
    id: 'hotspot_garage',
    type: 'garage',
    title: 'Usta Garaj & Bayi',
    subtitle: 'Motosiklet al, değiştir veya modifiye et',
    actionLabel: 'Garajı Aç',
  });
  addHotspot('hotspot_repair', -22, 12.5, 2.1, 0x38bdf8, {
    id: 'hotspot_repair',
    type: 'repair',
    title: 'Usta Tamir Servisi',
    subtitle: 'Hasarlı motosikleti tamir ettir (150 ₺)',
    actionLabel: 'Tamir Et',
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
    type: 'clothes',
    title: 'Moda Tekstil',
    subtitle: 'Kıyafet, kask ve görünümünü değiştir',
    actionLabel: 'Mağazaya Gir',
  });
  addHotspot('hotspot_petshop', 39.8, -36, 2.3, 0xec4899, {
    id: 'hotspot_petshop',
    type: 'petshop',
    title: 'Mahalle Pet Shop',
    subtitle: 'Çatı kümesi, güvercin ve kuş yemi al',
    actionLabel: 'Pet Shop Aç',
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

  // --- MAHALLE TAKSİ DURAĞI (Yellow Booth, Chair, Seated Amca, Tea Stool & Parked Taxi) ---
  const taxiGroup = new THREE.Group();
  const txX = 12.6;
  const txZ = 14.8;

  const txYellowMat = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.15 }));
  const txDarkMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 }));
  const txWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
  const txGlassMat = track(
    new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.72 })
  );

  // Checkered floor pad under taxi stand
  const txPad = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 0.06, 4.2)), concreteMat);
  txPad.position.set(txX, 0.08, txZ - 0.5);
  txPad.receiveShadow = true;
  taxiGroup.add(txPad);

  // Yellow & black kiosk booth
  const boothBase = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 2.35, 1.8)), txYellowMat);
  boothBase.position.set(txX, 1.26, txZ + 0.4);
  boothBase.castShadow = true;
  boothBase.receiveShadow = true;
  const boothBand = new THREE.Mesh(track(new THREE.BoxGeometry(2.46, 0.3, 1.86)), txDarkMat);
  boothBand.position.set(txX, 0.95, txZ + 0.4);
  const boothWindow = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.85, 0.08)), txGlassMat);
  boothWindow.position.set(txX, 1.62, txZ - 0.49);
  const boothRoof = new THREE.Mesh(track(new THREE.BoxGeometry(2.9, 0.18, 2.5)), txDarkMat);
  boothRoof.position.set(txX, 2.48, txZ + 0.25);
  boothRoof.castShadow = true;

  // Illuminated rooftop TAKSİ signboard
  const txSignTex = track(
    createShopSignTexture('TAKSİ DURAĞI', 'MAHALLE · 7/24', '#facc15', '#0f172a', maxAnisotropy)
  );
  const txSignMat = track(
    new THREE.MeshStandardMaterial({
      map: txSignTex,
      emissive: 0xfde047,
      emissiveMap: txSignTex,
      emissiveIntensity: 0.72,
      roughness: 0.28,
    })
  );
  const txSignBoard = new THREE.Mesh(track(new THREE.BoxGeometry(2.5, 0.72, 0.22)), txSignMat);
  txSignBoard.position.set(txX, 2.94, txZ - 0.55);
  taxiGroup.add(boothBase, boothBand, boothWindow, boothRoof, txSignBoard);
  colliders.push({ minX: txX - 1.28, maxX: txX + 1.28, minZ: txZ - 0.55, maxZ: txZ + 1.35, maxY: 2.7, tag: 'taxi_booth' });

  // Classic Turkish wooden kahvehane chair (sandalye) directly in front of the taxi booth
  const chairX = txX - 0.15;
  const chairZ = txZ - 1.55;
  const chairGroup = new THREE.Group();
  chairGroup.position.set(chairX, 0.11, chairZ);
  chairGroup.rotation.y = Math.PI; // Facing North (-Z) toward main avenue

  const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.05, 0.46)), txWoodMat);
  seat.position.set(0, 0.42, 0);
  seat.castShadow = true;
  const backrest = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.48, 0.05)), txWoodMat);
  backrest.position.set(0, 0.68, -0.2);
  backrest.castShadow = true;
  const legGeo = track(new THREE.BoxGeometry(0.05, 0.42, 0.05));
  [
    [-0.19, -0.18],
    [0.19, -0.18],
    [-0.19, 0.18],
    [0.19, 0.18],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, txWoodMat);
    leg.position.set(lx, 0.21, lz);
    leg.castShadow = true;
    chairGroup.add(leg);
  });
  chairGroup.add(seat, backrest);
  taxiGroup.add(chairGroup);

  // Seated Uncle ("Taksici Amca") resting comfortably on the chair!
  const amcaRig = buildCharacterModel(
    {
      jacketStyle: 'vest',
      jacketColor: '#374151',
      pantsColor: '#1e293b',
      shoeColor: '#111827',
      helmetType: 'none',
      helmetColor: '#18181b',
      sunglasses: false,
    },
    contactTex,
    true
  );
  // Subtle classic Turkish mustache on Amca's head
  const stache = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.11, 0.025, 0.025)),
    track(new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.9 }))
  );
  stache.position.set(0, 0.12, 0.135);
  amcaRig.head.add(stache);
  // Position root directly on top of chair seat (0.11 ground + 0.42 seat height = 0.53)
  amcaRig.root.position.set(chairX, 0.53, chairZ);
  amcaRig.root.rotation.y = Math.PI;
  amcaRig.animate(0.016, 'sit', 0, 0, 0);
  taxiGroup.add(amcaRig.root);
  disposables.push(amcaRig);

  // Tiny tea stool (tabure) + tulip tea glass right beside Amca
  const stool = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.34, 0.32)), txWoodMat);
  stool.position.set(chairX + 0.55, 0.28, chairZ + 0.05);
  stool.castShadow = true;
  const teaGlass = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.036, 0.026, 0.085, 8)),
    track(new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0x7f1d1d, emissiveIntensity: 0.25, roughness: 0.2 }))
  );
  teaGlass.position.set(chairX + 0.55, 0.49, chairZ + 0.05);
  taxiGroup.add(stool, teaGlass);

  // Parked Yellow Turkish Taxi sedan right beside the curb (hidden when player drives it)
  const parkedTaxiRig = buildTurkishTaxiModel(contactTex);
  parkedTaxiRig.root.position.set(14.6, 0.06, 9.65);
  parkedTaxiRig.root.rotation.y = Math.PI / 2;
  parkedTaxiRig.setLights(true, false);
  taxiGroup.add(parkedTaxiRig.root);
  disposables.push(parkedTaxiRig);
  const setParkedTaxiVisible = (visible: boolean) => {
    parkedTaxiRig.root.visible = visible;
  };

  group.add(taxiGroup);

  addHotspot('hotspot_taxi_stand', txX, txZ - 3.05, 2.7, 0xfacc15, {
    id: 'hotspot_taxi_stand',
    type: 'taxi_stand',
    title: 'Mahalle Taksi Durağı · Amca',
    subtitle: 'Sarı taksiye bin ve mahallede yolcu taşı (+850..1.400 ₺)',
    actionLabel: 'Taksicilik Başla',
  });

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
    porchGlow.position.set(h.position.x + 1.05, 2.72, h.position.z + interiorFrontSign * 4.78);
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
      for (let i = 0; i < hv.birdSlots.length; i++) {
        const s = hv.birdSlots[i];
        if (!s.root.visible) continue;
        const t = birdAnimTime + s.phase;

        if (i < 2) {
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
        } else if (i >= 6 || (excited && i >= 5)) {
          // Circling rooftop flight loop with banked roll and shoulder-pivoted wingbeats
          const orbitSpeed = excited ? 1.25 : 0.72;
          const ang = t * orbitSpeed + i * 1.7;
          const rx = excited ? 2.4 : 2.85;
          const rz = excited ? 2.0 : 2.35;
          const nx = Math.cos(ang) * rx;
          const nz = 1.6 + Math.sin(ang) * rz;
          const ny = (excited ? 2.4 : 3.0) + Math.sin(t * 1.6 + i) * 0.55;
          const vx = -Math.sin(ang) * rx * orbitSpeed;
          const vz = Math.cos(ang) * rz * orbitSpeed;
          s.root.position.set(nx, ny, nz);
          s.root.rotation.y = Math.atan2(vx, vz);
          s.bodyPivot.rotation.x = -0.18;
          s.bodyPivot.rotation.z = 0.32; // Banked turn into circle
          const flapWave = Math.sin(t * 16.5);
          s.wingL.rotation.z = flapWave * 0.75;
          s.wingR.rotation.z = -flapWave * 0.75;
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

          // Pigeon forward-back head-bob while walking + pecking when near tray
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
  ];

  const updateAtmosphereVisuals = (
    playerX: number,
    playerZ: number,
    skyColor: THREE.Color,
    nightFactor: number,
    dt: number,
    playerY = 0
  ) => {
    seaUniforms.uSeaTime.value += dt;
    seaUniforms.uNight.value = nightFactor;
    storeGlassMat.emissiveIntensity = 0.14 + nightFactor * 1.35;
    const facadeNightEm = Math.max(0, (nightFactor - 0.12) * 1.35);
    for (let i = 0; i < facadeEmissiveMats.length; i++) {
      facadeEmissiveMats[i].emissiveIntensity = facadeNightEm;
    }
    const shopNightEm = 0.16 + nightFactor * 0.82;
    for (let i = 0; i < nightEmissiveMats.length; i++) {
      nightEmissiveMats[i].emissiveIntensity = shopNightEm;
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

    lampPoolMat.opacity = nightFactor > 0.2 ? Math.min(0.28, nightFactor * 0.3) : 0;
    if (nearestLampLight && nearestLampLight.intensity > 0.05 && lampCoords.length > 0) {
      let bestDistSq = Infinity;
      let best = lampCoords[0];
      for (let i = 0; i < lampCoords.length; i++) {
        const lc = lampCoords[i];
        const dx = lc.x - playerX;
        const dz = lc.z - playerZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = lc;
        }
      }
      nearestLampLight.position.set(best.x, 4.8, best.z);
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
        interiorRoomLight.position.set(activeHouse.centerX, activeHouse.lightY, activeHouse.centerZ);
        interiorRoomLight.intensity = 22;
      } else {
        interiorRoomLight.intensity = 0;
      }
    }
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
    roadMaterial: roadMat,
    roadMaterialNS: roadMatNS,
    trafficLoops,
    pedestrianLoops,
    updateTrafficLights,
    updateAtmosphereVisuals,
    syncDiscoveries,
    applyHouseDecor,
    setHouseCoopVisuals,
    updateRooftopBirds,
    pulseFeedFlock,
    setParkedTaxiVisible,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
