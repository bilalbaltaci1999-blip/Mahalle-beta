import * as THREE from 'three';
import { DISCOVERY_ZONES, HOUSES, MAX_BIRDS_PER_COOP, PET_BIRDS, ROAD_WIDTH, SPEED_TRAPS } from './config';
import { WalkableRoofZone } from './physics';
import {
  createAsphaltBumpTexture,
  createAsphaltTexture,
  createDirtRoadTexture,
  createFacadeBumpTexture,
  createFacadeTexture,
  createGrassTexture,
  createRoofTileTexture,
  createShopSignTexture,
  createSidewalkBumpTexture,
  createSidewalkTexture,
  createSkyGradientTexture,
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

export interface NeighborhoodWorld {
  group: THREE.Group;
  colliders: AABB[];
  roofZones: WalkableRoofZone[];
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
    dt: number
  ) => void;
  syncDiscoveries: (discoveredIds: string[]) => void;
  applyHouseDecor: (houseId: string, decor: HouseDecor) => void;
  setHouseCoopVisuals: (houseId: string, coop: HouseCoopState | undefined, owned: boolean) => void;
  updateRooftopBirds: (dt: number) => void;
  pulseFeedFlock: (houseId: string) => void;
  dispose: () => void;
}

// Speed bump & ramp coordinates shared with physics
const BUMPS: Array<{ x: number; z: number; axis: 'x' | 'z' }> = [
  { x: -24, z: 0, axis: 'x' },
  { x: 24, z: 0, axis: 'x' },
  { x: 0, z: -24, axis: 'z' },
  { x: 0, z: 24, axis: 'z' },
  { x: -64, z: -112, axis: 'x' },
  { x: 64, z: -112, axis: 'x' },
];

export function groundHeightAt(x: number, z: number): number {
  let h = 0;

  // Inner Stunt ramp in SW empty lot: x=-68, z=62..74 (facing +Z)
  if (x >= -72 && x <= -64 && z >= 62 && z <= 74) {
    const t = (z - 62) / 12;
    h = Math.max(h, t * 2.1);
  }

  // Western Training Park Big Ramp: x=-152, z=-82..-66 (facing +Z)
  if (x >= -156.5 && x <= -147.5 && z >= -82 && z <= -66) {
    const t = (z + 82) / 16;
    h = Math.max(h, t * 2.9);
  }

  // Speed bumps on main avenues
  for (const b of BUMPS) {
    if (b.axis === 'x') {
      if (Math.abs(z - b.z) < 5.8) {
        const d = Math.abs(x - b.x);
        if (d < 1.1) {
          h = Math.max(h, Math.cos((d / 1.1) * (Math.PI / 2)) * 0.16);
        }
      }
    } else {
      if (Math.abs(x - b.x) < 5.8) {
        const d = Math.abs(z - b.z);
        if (d < 1.1) {
          h = Math.max(h, Math.cos((d / 1.1) * (Math.PI / 2)) * 0.16);
        }
      }
    }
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

export function buildNeighborhoodWorld(
  maxAnisotropy: number,
  graphicsQuality: 'low' | 'medium' | 'high',
  contactTex: THREE.Texture
): NeighborhoodWorld {
  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const roofZones: WalkableRoofZone[] = [];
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
  const terrainGeo = track(new THREE.PlaneGeometry(640, 640, 80, 80));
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
  const seaMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(640, 175, 48, 20)), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(0, -0.14, 236);
  group.add(seaMesh);

  // Sidewalk blocks (top at y = +0.085m) with granite curb border & meter-accurate UVs
  const sidewalkMat = track(
    new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      bumpMap: sidewalkBump,
      bumpScale: 0.03,
      roughness: 0.84,
    })
  );
  const curbMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 }));
  const addBlockPad = (cx: number, cz: number, w: number, d: number) => {
    const curbGeo = track(new THREE.BoxGeometry(w + 0.4, 0.1, d + 0.4));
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

  // Residential corner pads (cleanly separated from roads & SW Stunt Ramp!)
  addBlockPad(-64, -62, 24, 20);
  addBlockPad(64, -62, 24, 20);
  addBlockPad(64, 62, 24, 20);
  addBlockPad(-86, 62, 22, 20); // ev_cati (totally clear of ramp at x=-68)
  addBlockPad(86, 104, 22, 20); // ev_sahil (clear of z=119 road and x=106 ring)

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

  // Asphalt Road Network (layered cleanly with real-meter UVs so intersections never shimmer)
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      bumpMap: asphaltBump,
      bumpScale: 0.022,
      roughness: 0.82,
      metalness: 0.05,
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

  // Realistic street storm drains / cast-iron manhole covers along avenues
  const manholeGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 0.016, 14));
  const manholeMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.65 }));
  const manholeCoords: Array<[number, number]> = [
    [-3.2, -26], [3.2, 26], [-28, -3.2], [28, 3.2],
    [-48, -24], [48, 24], [0, -82], [0, 82], [-72, 126], [72, 126],
  ];
  for (const [mx, mz] of manholeCoords) {
    const mh = new THREE.Mesh(manholeGeo, manholeMat);
    mh.position.set(mx, 0.018, mz);
    mh.receiveShadow = true;
    group.add(mh);
  }

  // Road markings (center dashed lines + crosswalks)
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

  // Center dashes along main avenues & outer highway
  for (let i = -114; i <= 122; i += 7) {
    if (Math.abs(i) < 7 || Math.abs(Math.abs(i) - 48) < 6 || Math.abs(i + 112) < 7 || Math.abs(i - 126) < 8) continue;
    const dashZ = new THREE.Mesh(track(new THREE.PlaneGeometry(0.22, 2.8)), yellowLineMat);
    dashZ.rotation.x = -Math.PI / 2;
    dashZ.position.set(0, 0.032, i);
    group.add(dashZ);

    if (Math.abs(i) <= 106) {
      const dashX = new THREE.Mesh(track(new THREE.PlaneGeometry(2.8, 0.22)), yellowLineMat);
      dashX.rotation.x = -Math.PI / 2;
      dashX.position.set(i, 0.032, 0);
      group.add(dashX);
    }
  }
  // Coastal highway center dashes (z=126)
  for (let x = -124; x <= 124; x += 8) {
    if (Math.abs(x) < 7 || Math.abs(Math.abs(x) - 112) < 7) continue;
    const cDash = new THREE.Mesh(track(new THREE.PlaneGeometry(3.4, 0.24)), lineMat);
    cDash.rotation.x = -Math.PI / 2;
    cDash.position.set(x, 0.032, 126);
    group.add(cDash);
  }

  // Crosswalks at central intersection
  const addCrosswalk = (cx: number, cz: number, horizontal: boolean) => {
    for (let s = -4.2; s <= 4.2; s += 1.4) {
      const stripe = new THREE.Mesh(
        track(new THREE.PlaneGeometry(horizontal ? 0.65 : 2.6, horizontal ? 2.6 : 0.65)),
        lineMat
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(horizontal ? cx + s : cx, 0.034, horizontal ? cz : cz + s);
      group.add(stripe);
    }
  };
  addCrosswalk(0, -8.5, true);
  addCrosswalk(0, 8.5, true);
  addCrosswalk(-8.5, 0, false);
  addCrosswalk(8.5, 0, false);

  // Speed bumps (3D visual meshes matching groundHeightAt)
  const bumpMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 }));
  for (const b of BUMPS) {
    const bumpMesh = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.95, 1.05, 10.8, 12, 1, false, 0, Math.PI)),
      bumpMat
    );
    bumpMesh.scale.set(1, 1, 0.18);
    if (b.axis === 'x') {
      bumpMesh.rotation.z = Math.PI / 2;
      bumpMesh.rotation.y = Math.PI / 2;
    } else {
      bumpMesh.rotation.z = Math.PI / 2;
    }
    bumpMesh.position.set(b.x, 0.015, b.z);
    group.add(bumpMesh);
  }

  // Inner Stunt ramp in SW empty lot with clean grounded apron
  const rampMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 }));
  const rampApron = new THREE.Mesh(track(new THREE.BoxGeometry(8.6, 0.08, 12.6)), curbMat);
  rampApron.position.set(-68, -0.02, 68);
  rampApron.receiveShadow = true;
  const rampGeo = track(new THREE.BoxGeometry(8, 0.4, 12));
  const ramp = new THREE.Mesh(rampGeo, rampMat);
  ramp.position.set(-68, 0.9, 68);
  ramp.rotation.x = -Math.atan2(2.1, 12);
  ramp.castShadow = true;
  ramp.receiveShadow = true;
  group.add(rampApron, ramp);

  // 2nd Big Stunt Ramp & Training Slalom Cones in Western Training Park (-152, -74)
  const bigRamp = new THREE.Mesh(track(new THREE.BoxGeometry(9, 0.45, 16)), rampMat);
  bigRamp.position.set(-152, 1.25, -74);
  bigRamp.rotation.x = -Math.atan2(2.9, 16);
  bigRamp.castShadow = true;
  bigRamp.receiveShadow = true;
  group.add(bigRamp);

  const coneGeo = track(new THREE.ConeGeometry(0.24, 0.65, 10));
  const coneMat = track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }));
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, 10);
  const coneDummy = new THREE.Object3D();
  for (let i = 0; i < 10; i++) {
    coneDummy.position.set(-134 + (i % 2 === 0 ? 1.8 : -1.8), 0.35, -90 + i * 4.2);
    coneDummy.updateMatrix();
    cones.setMatrixAt(i, coneDummy.matrix);
  }
  cones.instanceMatrix.needsUpdate = true;
  group.add(cones);

  // Helper to construct multi-part Turkish buildings
  const facadeMaterials: Record<string, THREE.MeshStandardMaterial> = {};
  const getFacadeMat = (hex: string, lit = true) => {
    const key = `${hex}_${lit}`;
    if (!facadeMaterials[key]) {
      const tex = track(createFacadeTexture(hex, lit, maxAnisotropy));
      facadeMaterials[key] = track(
        new THREE.MeshStandardMaterial({
          map: tex,
          bumpMap: facadeBump,
          bumpScale: 0.032,
          roughness: 0.84,
        })
      );
    }
    return facadeMaterials[key];
  };

  const roofMat = track(new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.82 }));
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.88 }));
  const darkMetalMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 }));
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
    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.25, 0.45, opts.d + 0.25)), concreteMat);
    plinth.position.y = 0.225;
    bGroup.add(plinth);

    // Roof
    if (opts.roofType === 'pitched') {
      const roof = new THREE.Mesh(
        track(new THREE.ConeGeometry(Math.max(opts.w, opts.d) * 0.74, 2.6, 4)),
        roofMat
      );
      roof.position.y = opts.h + 1.3;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      bGroup.add(roof);
    } else {
      const parapet = new THREE.Mesh(track(new THREE.BoxGeometry(opts.w + 0.2, 0.45, opts.d + 0.2)), concreteMat);
      parapet.position.y = opts.h + 0.22;
      bGroup.add(parapet);

      // Rooftop satellite dish & HVAC unit (Turkish neighborhood signature!)
      const dish = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.1, 0.2, 12)), concreteMat);
      dish.position.set(opts.w * 0.25, opts.h + 0.75, opts.d * 0.2);
      dish.rotation.x = 0.6;
      bGroup.add(dish);

      if (opts.h >= 9) {
        const hvac = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.85, 1.1)), concreteMat);
        hvac.position.set(-opts.w * 0.22, opts.h + 0.65, -opts.d * 0.18);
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

    // Shop signboard, awning & 3D storefront display glazing
    if (opts.sign) {
      const signTex = track(
        createShopSignTexture(opts.sign.title, opts.sign.subtitle, opts.sign.bg, opts.sign.fg, maxAnisotropy)
      );
      const signMat = track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 }));
      const signW = Math.min(opts.w * 0.82, 7.5);
      const signBoard = new THREE.Mesh(track(new THREE.BoxGeometry(signW, 1.35, 0.18)), signMat);
      const awning = new THREE.Mesh(
        track(new THREE.BoxGeometry(signW + 0.5, 0.18, 1.6)),
        track(new THREE.MeshStandardMaterial({ color: opts.sign.bg, roughness: 0.7 }))
      );
      const shopWindow = new THREE.Mesh(track(new THREE.BoxGeometry(signW * 0.86, 2.05, 0.14)), storeGlassMat);

      const f = opts.sign.face;
      if (f === 'south') {
        signBoard.position.set(0, 3.6, opts.d * 0.5 + 0.15);
        awning.position.set(0, 2.75, opts.d * 0.5 + 0.8);
        awning.rotation.x = 0.25;
        shopWindow.position.set(0, 1.35, opts.d * 0.5 + 0.04);
      } else if (f === 'north') {
        signBoard.position.set(0, 3.6, -opts.d * 0.5 - 0.15);
        signBoard.rotation.y = Math.PI;
        awning.position.set(0, 2.75, -opts.d * 0.5 - 0.8);
        awning.rotation.x = -0.25;
        shopWindow.position.set(0, 1.35, -opts.d * 0.5 - 0.04);
      } else if (f === 'east') {
        signBoard.position.set(opts.w * 0.5 + 0.15, 3.6, 0);
        signBoard.rotation.y = Math.PI / 2;
        awning.position.set(opts.w * 0.5 + 0.8, 2.75, 0);
        awning.rotation.y = Math.PI / 2;
        awning.rotation.x = 0.25;
        shopWindow.position.set(opts.w * 0.5 + 0.04, 1.35, 0);
        shopWindow.rotation.y = Math.PI / 2;
      } else {
        signBoard.position.set(-opts.w * 0.5 - 0.15, 3.6, 0);
        signBoard.rotation.y = -Math.PI / 2;
        awning.position.set(-opts.w * 0.5 - 0.8, 2.75, 0);
        awning.rotation.y = -Math.PI / 2;
        awning.rotation.x = 0.25;
        shopWindow.position.set(-opts.w * 0.5 - 0.04, 1.35, 0);
        shopWindow.rotation.y = Math.PI / 2;
      }
      bGroup.add(signBoard, awning, shopWindow);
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

  // --- 6 PURCHASABLE HOUSES (Walkable Flat Rooftops + 3D Coops + Animated Pigeons) ---
  const houseColors = ['#fef3c7', '#fde68a', '#e0f2fe', '#fed7aa', '#ede9fe', '#dbeafe'];
  const birdBeakMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }));
  const woodCoopMat = track(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 }));
  const wireMeshMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.55 }));
  const feedGrainMat = track(new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.9 }));

  interface BirdSlotRig {
    root: THREE.Group;
    head: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    bodyMat: THREE.MeshStandardMaterial;
    wingMat: THREE.MeshStandardMaterial;
    neckMat: THREE.MeshStandardMaterial;
    tailMat: THREE.MeshStandardMaterial;
    homeX: number;
    homeZ: number;
    phase: number;
  }

  const houseVisuals: Record<
    string,
    {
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
    hbGroup.position.set(hSpec.position.x, 0.08, hSpec.position.z);
    const hHeight = hSpec.roofHeight;

    const hBody = new THREE.Mesh(track(new THREE.BoxGeometry(12, hHeight, 10)), bodyMat);
    hBody.position.y = hHeight * 0.5;
    hBody.castShadow = true;
    hBody.receiveShadow = true;
    hbGroup.add(hBody);

    const hPlinth = new THREE.Mesh(track(new THREE.BoxGeometry(12.25, 0.45, 10.25)), concreteMat);
    hPlinth.position.y = 0.225;
    hbGroup.add(hPlinth);

    // Walkable concrete rooftop terrace slab + low safety parapet walls on 4 sides
    const roofDeck = new THREE.Mesh(track(new THREE.BoxGeometry(11.8, 0.14, 9.8)), concreteMat);
    roofDeck.position.y = hHeight - 0.07;
    roofDeck.receiveShadow = true;
    hbGroup.add(roofDeck);

    const parapetSideLR = track(new THREE.BoxGeometry(0.28, 0.48, 10.0));
    const parapetSideFB = track(new THREE.BoxGeometry(12.0, 0.48, 0.28));
    const pLeft = new THREE.Mesh(parapetSideLR, concreteMat);
    pLeft.position.set(-5.86, hHeight + 0.24, 0);
    const pRight = new THREE.Mesh(parapetSideLR, concreteMat);
    pRight.position.set(5.86, hHeight + 0.24, 0);
    const pFront = new THREE.Mesh(parapetSideFB, concreteMat);
    pFront.position.set(0, hHeight + 0.24, 4.86);
    const pBack = new THREE.Mesh(parapetSideFB, concreteMat);
    pBack.position.set(0, hHeight + 0.24, -4.86);
    hbGroup.add(pLeft, pRight, pFront, pBack);

    // Rooftop access hatch ("Çatı Kapağı") at (-3.6, hHeight, -2.6)
    const hatchBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.35, 1.5)), darkMetalMat);
    hatchBase.position.set(-3.6, hHeight + 0.17, -2.6);
    const hatchLid = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 0.1, 1.55)), woodCoopMat);
    hatchLid.position.set(-3.6, hHeight + 0.56, -3.22);
    hatchLid.rotation.x = -0.85;
    hbGroup.add(hatchBase, hatchLid);

    // Register walkable rooftop height zone for stepCharacterPhysics
    roofZones.push({
      minX: hSpec.position.x - 5.5,
      maxX: hSpec.position.x + 5.5,
      minZ: hSpec.position.z - 4.5,
      maxZ: hSpec.position.z + 4.5,
      y: hHeight + 0.08,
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
    const faceSouth = hSpec.spawnPos.z > hSpec.position.z;
    signBoard.position.set(0, 3.6, faceSouth ? 5.15 : -5.15);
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

    // --- 3D Rooftop Wooden Pigeon Coop ("Güvercin Kümesi") & 8 Pooled Animated Pigeons ---
    const coopGroup = new THREE.Group();
    coopGroup.position.set(2.2, hHeight, -1.6);
    coopGroup.visible = false;

    const coopBox = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 1.55, 2.1)), woodCoopMat);
    coopBox.position.y = 0.85;
    coopBox.castShadow = true;
    const coopRoof = new THREE.Mesh(track(new THREE.BoxGeometry(3.55, 0.18, 2.45)), roofMat);
    coopRoof.position.y = 1.72;
    coopRoof.rotation.x = 0.12;
    coopRoof.castShadow = true;
    const coopFrontDoor = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 1.05, 0.08)), wireMeshMat);
    coopFrontDoor.position.set(-0.65, 0.65, 1.06);
    const coopPerch = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 8)), woodCoopMat);
    coopPerch.rotation.z = Math.PI / 2;
    coopPerch.position.set(0.4, 0.85, 1.25);

    // Feeding tray right in front of coop
    const feedTray = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 0.1, 0.65)), concreteMat);
    feedTray.position.set(0, 0.05, 2.2);
    const feedGrain = new THREE.Mesh(track(new THREE.BoxGeometry(1.0, 0.06, 0.45)), feedGrainMat);
    feedGrain.position.set(0, 0.11, 2.2);

    coopGroup.add(coopBox, coopRoof, coopFrontDoor, coopPerch, feedTray, feedGrain);

    // Build 8 pooled pigeon rigs per coop
    const birdSlots: BirdSlotRig[] = [];
    const birdBodyGeo = track(new THREE.SphereGeometry(0.14, 10, 8));
    const birdNeckGeo = track(new THREE.SphereGeometry(0.09, 8, 8));
    const birdHeadGeo = track(new THREE.SphereGeometry(0.075, 8, 8));
    const birdBeakGeo = track(new THREE.ConeGeometry(0.025, 0.07, 6));
    const birdWingGeo = track(new THREE.BoxGeometry(0.04, 0.11, 0.22));
    const birdTailGeo = track(new THREE.BoxGeometry(0.12, 0.03, 0.16));

    for (let b = 0; b < MAX_BIRDS_PER_COOP; b++) {
      const bRoot = new THREE.Group();
      const bodyMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 }));
      const wingMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 }));
      const neckMat = track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.6 }));
      const tailMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }));

      const body = new THREE.Mesh(birdBodyGeo, bodyMat);
      body.scale.set(0.85, 0.85, 1.35);
      body.position.y = 0.18;
      body.castShadow = true;

      const tail = new THREE.Mesh(birdTailGeo, tailMat);
      tail.position.set(0, 0.16, -0.2);
      tail.rotation.x = 0.28;

      const wingL = new THREE.Mesh(birdWingGeo, wingMat);
      wingL.position.set(-0.12, 0.2, -0.02);
      const wingR = new THREE.Mesh(birdWingGeo, wingMat);
      wingR.position.set(0.12, 0.2, -0.02);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.28, 0.13);
      const neck = new THREE.Mesh(birdNeckGeo, neckMat);
      neck.position.set(0, -0.02, -0.02);
      const headMesh = new THREE.Mesh(birdHeadGeo, bodyMat);
      headMesh.position.set(0, 0.05, 0.02);
      const beak = new THREE.Mesh(birdBeakGeo, birdBeakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.04, 0.1);
      headGroup.add(neck, headMesh, beak);

      bRoot.add(body, tail, wingL, wingR, headGroup);

      const homeX = ((b % 4) - 1.5) * 0.75;
      const homeZ = b < 2 ? 1.25 : 2.15 + Math.floor((b - 2) / 3) * 0.95;
      bRoot.position.set(homeX, b < 2 ? 0.84 : 0, homeZ);
      bRoot.visible = false;
      coopGroup.add(bRoot);

      birdSlots.push({
        root: bRoot,
        head: headGroup,
        wingL,
        wingR,
        bodyMat,
        wingMat,
        neckMat,
        tailMat,
        homeX,
        homeZ,
        phase: b * 0.95 + idx * 0.7,
      });
    }

    hbGroup.add(coopGroup);
    group.add(hbGroup);

    colliders.push({
      minX: hSpec.position.x - 6,
      maxX: hSpec.position.x + 6,
      minZ: hSpec.position.z - 5,
      maxZ: hSpec.position.z + 5,
      maxY: hHeight,
      tag: hSpec.id,
    });

    houseVisuals[hSpec.id] = {
      bodyMesh: hBody,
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

  // --- STREET LAMPS (Dynamic Night Lighting) ---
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
  const lampCoords: Array<{ x: number; z: number }> = [];

  lampPositions.forEach(([lx, lz, lrot]) => {
    const lg = new THREE.Group();
    lg.position.set(lx, 0.08, lz);
    lg.rotation.y = lrot;

    const pole = new THREE.Mesh(poleGeo, darkMetalMat);
    pole.position.y = 2.6;
    const arm = new THREE.Mesh(armGeo, darkMetalMat);
    arm.position.set(0.5, 5.15, 0);
    const bulbMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 0 })
    );
    lampEmissives.push(bulbMat);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(0.95, 5.08, 0);
    lg.add(pole, arm, bulb);
    group.add(lg);

    const bx = lx + Math.cos(lrot) * 0.9;
    const bz = lz - Math.sin(lrot) * 0.9;
    lampCoords.push({ x: bx, z: bz });

    const poolMesh = new THREE.Mesh(lampPoolGeo, lampPoolMat);
    poolMesh.rotation.x = -Math.PI / 2;
    poolMesh.position.set(bx, 0.045, bz);
    group.add(poolMesh);
  });

  // Single pooled nearest streetlamp PointLight (saves 6-10 full-scene shader light loops per pixel!)
  const nearestLampLight = graphicsQuality !== 'low' ? new THREE.PointLight(0xffd27d, 0, 28, 1.65) : null;
  if (nearestLampLight) {
    nearestLampLight.position.set(-7.5, 4.8, -14);
    group.add(nearestLampLight);
    lampLights.push(nearestLampLight);
  }

  // --- INSTANCED TREES (Neighborhood, Olive Countryside & Perimeter Forest) ---
  const treePositions: Array<[number, number]> = [
    [-12, -12], [12, -12], [-12, 12], [12, 12],
    [22, 26], [34, 26], [22, 38], [34, 38],
    [-38, -14], [-38, 14], [38, -38], [-38, 38],
    [-54, -40], [54, -40], [54, 40],
    // North park & South coast palm/plane trees
    [-26, -86], [26, -86], [-85, 136], [-35, 136], [35, 136], [85, 136],
    // East countryside olive/pine grove
    [136, -42], [156, -44], [134, -10], [156, 14], [178, -30], [178, 15], [142, 62], [164, 64],
  ];
  // Outer perimeter forest (skipping southern sea beyond z > 135)
  for (let i = -188; i <= 188; i += 24) {
    treePositions.push([i, -186], [-186, i], [186, i]);
    if (i < 135) {
      treePositions.push([-186, i], [186, i]);
    }
  }

  const trunkGeo = track(new THREE.CylinderGeometry(0.18, 0.28, 2.3, 8));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 }));
  const canopyGeo = track(new THREE.DodecahedronGeometry(1.55, 1));
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x3f7d20, roughness: 0.85 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
  trunks.castShadow = true;
  canopies.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  treePositions.forEach(([tx, tz], i) => {
    const gy = groundHeightAt(tx, tz);
    const s = 0.85 + ((i * 37) % 30) / 100;
    dummy.position.set(tx, gy + 1.15 * s, tz);
    dummy.scale.set(s, s, s);
    dummy.rotation.y = i * 1.1;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, gy + 2.9 * s, tz);
    dummy.scale.set(s * 1.05, s * 1.15, s * 1.05);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.26 + ((i * 13) % 10) * 0.005, 0.45, 0.34 + ((i * 7) % 10) * 0.015);
    canopies.setColorAt(i, tint);
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks, canopies);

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
    subtitle: 'Demli Çay & Simit molası (+45 XP, aranmayı düşür) (40 ₺)',
    actionLabel: 'Çay & Simit Al',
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

    const roofY = h.roofHeight + 0.14;
    addHotspot(
      `hotspot_feed_${h.id}`,
      h.position.x + 2.0,
      h.position.z + 0.8,
      2.3,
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
      h.position.z - 2.6,
      1.95,
      0x38bdf8,
      {
        id: `hotspot_exit_${h.id}`,
        type: 'roof_exit',
        title: 'Çatı Kapağı (Aşağı İn)',
        subtitle: 'Evin önüne ve motosikletinin yanına dön',
        actionLabel: 'Aşağı İn',
        houseId: h.id,
      },
      roofY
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
  const updateRooftopBirds = (dt: number) => {
    birdAnimTime += dt;
    for (const hv of Object.values(houseVisuals)) {
      if (!hv.coopGroup.visible) continue;
      if (hv.feedPulseTimer > 0) hv.feedPulseTimer = Math.max(0, hv.feedPulseTimer - dt);
      const excited = hv.feedPulseTimer > 0;
      for (let i = 0; i < hv.birdSlots.length; i++) {
        const s = hv.birdSlots[i];
        if (!s.root.visible) continue;
        const t = birdAnimTime + s.phase;
        if (i < 2) {
          // Perched birds bobbing gently on coop bar
          s.head.rotation.x = Math.sin(t * 2.4) * 0.22;
          s.wingL.rotation.z = excited ? Math.abs(Math.sin(t * 14)) * 0.9 : 0.08;
          s.wingR.rotation.z = -(excited ? Math.abs(Math.sin(t * 14)) * 0.9 : 0.08);
          s.root.rotation.y = Math.sin(t * 0.6) * 0.35;
        } else {
          // Roaming / pecking around feeder tray
          const targetX = excited ? (i - 4.5) * 0.22 : s.homeX + Math.sin(t * 0.65) * 0.55;
          const targetZ = excited ? 2.15 + Math.cos(t * 2.2) * 0.22 : s.homeZ + Math.cos(t * 0.5) * 0.4;
          s.root.position.x = THREE.MathUtils.lerp(s.root.position.x, targetX, Math.min(1, dt * 3.5));
          s.root.position.z = THREE.MathUtils.lerp(s.root.position.z, targetZ, Math.min(1, dt * 3.5));
          s.root.rotation.y = Math.atan2(targetX - s.root.position.x, targetZ - s.root.position.z) || Math.sin(t) * 0.8;
          const hop = excited ? Math.abs(Math.sin(t * 7.5)) * 0.14 : Math.max(0, Math.sin(t * 3.0) - 0.75) * 0.18;
          s.root.position.y = hop;
          s.head.rotation.x = excited ? 0.55 + Math.sin(t * 11) * 0.35 : Math.max(0, Math.sin(t * 4.2)) * 0.5;
          const flap = excited || hop > 0.02 ? Math.abs(Math.sin(t * 16)) * 0.85 : 0.05;
          s.wingL.rotation.z = flap;
          s.wingR.rotation.z = -flap;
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
    dt: number
  ) => {
    seaUniforms.uSeaTime.value += dt;
    seaUniforms.uNight.value = nightFactor;
    storeGlassMat.emissiveIntensity = 0.12 + nightFactor * 1.15;

    skyDome.position.set(playerX, 0, playerZ);
    skyDomeMat.color.copy(skyColor).lerp(_whiteTint, Math.max(0.15, 0.72 * (1 - nightFactor)));
    cloudGroup.position.set(playerX, 0, playerZ);
    cloudGroup.rotation.y += dt * 0.008;
    cloudMat.opacity = Math.max(0.08, 0.52 * (1 - nightFactor * 0.8));

    lampPoolMat.opacity = nightFactor > 0.25 ? Math.min(0.18, nightFactor * 0.22) : 0;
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
  };

  void contactTex;

  return {
    group,
    colliders,
    roofZones,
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
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
