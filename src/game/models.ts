import * as THREE from 'three';
import {
  getSharedBrakeDiscTexture,
  getSharedCarbonTexture,
  getSharedFabricBumpTexture,
  getSharedFaceTexture,
  getSharedHairTexture,
  getSharedTireBumpTexture,
} from './textures';
import { BikeMods, ClothingConfig, MotorcycleClass } from './types';

export type RidePoseStyle = 'upright' | 'scooter' | 'city' | 'cruiser' | 'sport';

export interface LoftStationZ {
  z: number;
  yCenter: number;
  rx: number;
  ry: number;
  /** Superellipse exponent: 2 = smooth ellipse, >2 = squared/automotive bevel, <2 = pinched */
  power?: number;
  /** Multiplier applied to rx when cos(theta) > 0 (upper half), e.g., 0.72 tapers upper crown */
  topPinch?: number;
  /** Flattens bottom half when < 1 (0.4 = flatter underside) */
  bottomFlat?: number;
}

export interface LoftStationY {
  y: number;
  zCenter: number;
  rx: number;
  rz: number;
  power?: number;
  /** Pinch front half (+Z) vs back half (-Z) */
  frontScale?: number;
}

function signedPow(val: number, exp: number): number {
  const s = val < 0 ? -1 : 1;
  return s * Math.pow(Math.abs(val), exp);
}

/**
 * Pure procedural 3D compound-curved lofted mesh generator along the Z axis.
 * Produces manifold geometry with smooth vertex normals and UVs (zero DOM required).
 */
export function buildLoftedBody(
  stations: LoftStationZ[],
  radialSegments = 20,
  closeCaps = true
): THREE.BufferGeometry {
  const nStations = stations.length;
  const cols = radialSegments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const zMin = stations[0].z;
  const zSpan = Math.max(0.001, stations[nStations - 1].z - zMin);

  for (let i = 0; i < nStations; i++) {
    const st = stations[i];
    const p = st.power ?? 2;
    const topPinch = st.topPinch ?? 1;
    const bottomFlat = st.bottomFlat ?? 1;
    const vCoord = (st.z - zMin) / zSpan;

    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const sx = Math.sin(theta);
      const cy = Math.cos(theta);

      let rxEff = st.rx;
      if (cy > 0 && topPinch !== 1) {
        rxEff *= THREE.MathUtils.lerp(1, topPinch, cy);
      }
      let ryEff = st.ry;
      if (cy < 0 && bottomFlat !== 1) {
        ryEff *= THREE.MathUtils.lerp(1, bottomFlat, -cy);
      }

      const x = rxEff * signedPow(sx, 2 / p);
      const y = st.yCenter + ryEff * signedPow(cy, 2 / p);
      positions.push(x, y, st.z);
      uvs.push(j / radialSegments, vCoord);
    }
  }

  for (let i = 0; i < nStations - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      // Outward winding for +Z ascending stations
      indices.push(a, b, c, a, c, d);
    }
  }

  if (closeCaps) {
    const backIdx = positions.length / 3;
    positions.push(0, stations[0].yCenter, stations[0].z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(backIdx, j, j + 1);
    }

    const lastStart = (nStations - 1) * cols;
    const frontIdx = positions.length / 3;
    positions.push(0, stations[nStations - 1].yCenter, stations[nStations - 1].z);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(frontIdx, lastStart + j + 1, lastStart + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pure procedural 3D compound-curved lofted mesh generator along the Y axis.
 * theta runs [-PI, +PI] so theta=0 (+Z front face) maps directly to u=0.5.
 */
export function buildLoftedY(
  stations: LoftStationY[],
  radialSegments = 22,
  closeCaps = true
): THREE.BufferGeometry {
  const nStations = stations.length;
  const cols = radialSegments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const yMin = stations[0].y;
  const ySpan = Math.max(0.001, stations[nStations - 1].y - yMin);

  for (let i = 0; i < nStations; i++) {
    const st = stations[i];
    const p = st.power ?? 2;
    const frontScale = st.frontScale ?? 1;
    const vCoord = (st.y - yMin) / ySpan;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = (u - 0.5) * Math.PI * 2; // -PI .. +PI, 0 is +Z front
      const sx = Math.sin(theta);
      const cz = Math.cos(theta);

      let rxEff = st.rx;
      if (cz > 0 && frontScale !== 1) {
        rxEff *= THREE.MathUtils.lerp(1, frontScale, cz);
      }

      const x = rxEff * signedPow(sx, 2 / p);
      const z = st.zCenter + st.rz * signedPow(cz, 2 / p);
      positions.push(x, st.y, z);
      uvs.push(u, vCoord);
    }
  }

  for (let i = 0; i < nStations - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      // Outward winding for +Y ascending stations
      indices.push(a, c, b, a, d, c);
    }
  }

  if (closeCaps) {
    const botIdx = positions.length / 3;
    positions.push(0, stations[0].y, stations[0].zCenter);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(botIdx, j + 1, j);
    }

    const lastStart = (nStations - 1) * cols;
    const topIdx = positions.length / 3;
    positions.push(0, stations[nStations - 1].y, stations[nStations - 1].zCenter);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(topIdx, lastStart + j, lastStart + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved sport-touring tire cross-section spun around the X axle via LatheGeometry.
 */
function buildTireGeometry(outerRadius: number, halfWidth: number, radialSegs = 28): THREE.BufferGeometry {
  const rimR = outerRadius * 0.62;
  const shoulderR = rimR + (outerRadius - rimR) * 0.56;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR, -halfWidth * 0.72),
    new THREE.Vector2(rimR + 0.014, -halfWidth * 0.94),
    new THREE.Vector2(shoulderR, -halfWidth),
    new THREE.Vector2(outerRadius * 0.94, -halfWidth * 0.64),
    new THREE.Vector2(outerRadius * 0.992, -halfWidth * 0.25),
    new THREE.Vector2(outerRadius, 0),
    new THREE.Vector2(outerRadius * 0.992, halfWidth * 0.25),
    new THREE.Vector2(outerRadius * 0.94, halfWidth * 0.64),
    new THREE.Vector2(shoulderR, halfWidth),
    new THREE.Vector2(rimR + 0.014, halfWidth * 0.94),
    new THREE.Vector2(rimR, halfWidth * 0.72),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  // Rotate Lathe Y axis onto X axle so wheel spins around X
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  updateClothing: (cfg: ClothingConfig) => void;
  animate: (
    dt: number,
    state: 'idle' | 'walk' | 'run' | 'jump' | 'ride' | 'fall',
    speedFactor: number,
    leanRad: number,
    wheelieRad: number,
    rideStyle?: RidePoseStyle
  ) => void;
  dispose: () => void;
}

function disposeRigObject(root: THREE.Object3D, protectedTex?: THREE.Texture): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  const trackTex = (t: THREE.Texture | null | undefined) => {
    if (t && t !== protectedTex && !t.userData?.shared) {
      textures.add(t);
    }
  };

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        trackTex(std.map);
        trackTex(std.emissiveMap);
        trackTex(std.bumpMap);
        trackTex(std.roughnessMap);
        trackTex(std.normalMap);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}

function createPlateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 160, 96);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 154, 90);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(6, 6, 26, 84);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TR', 19, 76);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('34 MHL', 95, 44);
    ctx.fillText('001', 95, 78);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(40, 36, 22, Math.PI * 0.85, Math.PI * 2.15);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(40, 36, 22, Math.PI * 1.9, Math.PI * 2.2);
    ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(76, 18, 36, 24);
    ctx.fillStyle = '#052e16';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('KM/S', 94, 35);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// HUMAN CHARACTER BUILDER (Anatomical Lofted Meshes + Face/Fabric PBR Maps)
// ============================================================================

export function buildCharacterModel(
  initialClothing: ClothingConfig,
  contactTex: THREE.Texture
): CharacterRig {
  const root = new THREE.Group();

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 1.05),
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const fabricBump = getSharedFabricBumpTexture();
  const faceTex = getSharedFaceTexture();
  const hairTex = getSharedHairTexture();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe3b191,
    roughness: 0.56,
    metalness: 0.02,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.52,
    metalness: 0.02,
  });
  const jacketMat = new THREE.MeshPhysicalMaterial({
    color: initialClothing.jacketColor,
    bumpMap: fabricBump,
    bumpScale: 0.008,
    roughness: 0.72,
    metalness: 0.05,
    clearcoat: 0.08,
  });
  const innerShirtMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    bumpMap: fabricBump,
    bumpScale: 0.005,
    roughness: 0.82,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: initialClothing.pantsColor,
    bumpMap: fabricBump,
    bumpScale: 0.01,
    roughness: 0.84,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: initialClothing.shoeColor,
    bumpMap: fabricBump,
    bumpScale: 0.005,
    roughness: 0.46,
    metalness: 0.08,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.78,
    metalness: 0.02,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: initialClothing.helmetColor,
    roughness: 0.14,
    metalness: 0.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x09111e,
    roughness: 0.05,
    metalness: 0.55,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    map: hairTex,
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.52,
    metalness: 0.22,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.2,
    metalness: 0.9,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    bumpMap: fabricBump,
    bumpScale: 0.006,
    roughness: 0.54,
    metalness: 0.14,
  });

  // --- ANATOMICAL PELVIS ---
  const pelvisGeo = buildLoftedY(
    [
      { y: -0.09, zCenter: 0, rx: 0.09, rz: 0.075, power: 2.1 },
      { y: -0.02, zCenter: 0, rx: 0.155, rz: 0.105, power: 2.2 },
      { y: 0.07, zCenter: 0, rx: 0.152, rz: 0.102, power: 2.2 },
    ],
    18
  );
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.position.y = 0.88;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  // --- ANATOMICAL TORSO (V-Taper Waist -> Pectorals -> Deltoid Shoulders) ---
  const torso = new THREE.Group();
  torso.position.y = 0.92;
  bodyPivot.add(torso);

  const chestGeo = buildLoftedY(
    [
      { y: -0.01, zCenter: 0.0, rx: 0.145, rz: 0.102, power: 2.3 },
      { y: 0.09, zCenter: 0.005, rx: 0.152, rz: 0.105, power: 2.3 },
      { y: 0.21, zCenter: 0.012, rx: 0.172, rz: 0.118, power: 2.4, frontScale: 0.96 },
      { y: 0.35, zCenter: 0.018, rx: 0.205, rz: 0.128, power: 2.5, frontScale: 0.92 },
      { y: 0.45, zCenter: 0.006, rx: 0.195, rz: 0.114, power: 2.3, frontScale: 0.9 },
      { y: 0.52, zCenter: -0.005, rx: 0.115, rz: 0.088, power: 2.1 },
      { y: 0.54, zCenter: -0.005, rx: 0.068, rz: 0.068, power: 2.0 },
    ],
    22
  );
  const chestMesh = new THREE.Mesh(chestGeo, jacketMat);
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  // Leather belt & brushed buckle
  const belt = new THREE.Mesh(
    buildLoftedY(
      [
        { y: 0.0, zCenter: 0.002, rx: 0.158, rz: 0.11, power: 2.3 },
        { y: 0.05, zCenter: 0.002, rx: 0.156, rz: 0.108, power: 2.3 },
      ],
      18
    ),
    trimMat
  );
  torso.add(belt);

  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.042, 0.02), metalMat);
  beltBuckle.position.set(0, 0.025, 0.106);
  torso.add(beltBuckle);

  // --- STYLE-SPECIFIC GARMENTS ---
  const hoodieGroup = new THREE.Group();
  const hoodCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.036, 10, 20, Math.PI * 1.55),
    jacketMat
  );
  hoodCollar.rotation.x = Math.PI / 2 + 0.36;
  hoodCollar.rotation.z = -Math.PI * 0.27;
  hoodCollar.position.set(0, 0.495, -0.035);
  hoodieGroup.add(hoodCollar);

  const hoodDrape = new THREE.Mesh(
    buildLoftedBody(
      [
        { z: -0.175, yCenter: 0.41, rx: 0.065, ry: 0.032, power: 2.2 },
        { z: -0.125, yCenter: 0.46, rx: 0.11, ry: 0.045, power: 2.2 },
        { z: -0.055, yCenter: 0.49, rx: 0.115, ry: 0.04, power: 2.2 },
      ],
      14
    ),
    jacketMat
  );
  hoodieGroup.add(hoodDrape);

  const kangarooPocket = new THREE.Mesh(
    buildLoftedY(
      [
        { y: 0.065, zCenter: 0.095, rx: 0.115, rz: 0.032, power: 2.4 },
        { y: 0.195, zCenter: 0.108, rx: 0.088, rz: 0.026, power: 2.4 },
      ],
      14
    ),
    jacketMat
  );
  hoodieGroup.add(kangarooPocket);

  [-0.036, 0.036].forEach((xOff) => {
    const drawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xOff, 0.49, 0.095),
      new THREE.Vector3(xOff * 1.05, 0.41, 0.128),
      new THREE.Vector3(xOff * 0.95, 0.33, 0.124),
    ]);
    const stringMesh = new THREE.Mesh(new THREE.TubeGeometry(drawCurve, 8, 0.0055, 6, false), soleMat);
    hoodieGroup.add(stringMesh);
  });
  torso.add(hoodieGroup);

  const leatherGroup = new THREE.Group();
  const zipperMesh = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.43, 0.016), metalMat);
  zipperMesh.position.set(0.022, 0.27, 0.124);
  zipperMesh.rotation.z = -0.06;
  leatherGroup.add(zipperMesh);

  [-0.075, 0.075].forEach((xOff) => {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.15, 0.022), jacketMat);
    lapel.position.set(xOff, 0.42, 0.118);
    lapel.rotation.z = xOff < 0 ? 0.34 : -0.34;
    lapel.rotation.x = -0.14;
    leatherGroup.add(lapel);
  });
  torso.add(leatherGroup);

  const vestGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const y0 = 0.07 + i * 0.1;
    const wScale = 0.92 + i * 0.06;
    const rib = new THREE.Mesh(
      buildLoftedY(
        [
          { y: y0, zCenter: 0.008, rx: 0.168 * wScale, rz: 0.116 * wScale, power: 2.3 },
          { y: y0 + 0.042, zCenter: 0.01, rx: 0.184 * wScale, rz: 0.126 * wScale, power: 2.3 },
          { y: y0 + 0.084, zCenter: 0.008, rx: 0.168 * wScale, rz: 0.116 * wScale, power: 2.3 },
        ],
        18
      ),
      jacketMat
    );
    vestGroup.add(rib);
  }
  torso.add(vestGroup);

  const crewNeck = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.018, 8, 18), jacketMat);
  crewNeck.rotation.x = Math.PI / 2 + 0.12;
  crewNeck.position.set(0, 0.515, 0.004);
  torso.add(crewNeck);

  // --- SCULPTED NECK, JAWLINE & FACE ---
  const head = new THREE.Group();
  head.position.y = 0.53;
  torso.add(head);

  const neckGeo = buildLoftedY(
    [
      { y: -0.01, zCenter: -0.005, rx: 0.064, rz: 0.062, power: 2.0 },
      { y: 0.045, zCenter: 0.0, rx: 0.056, rz: 0.056, power: 2.0 },
      { y: 0.1, zCenter: 0.005, rx: 0.058, rz: 0.062, power: 2.0 },
    ],
    14
  );
  head.add(new THREE.Mesh(neckGeo, skinMat));

  // Sculpted human head (chin -> jaw -> cheekbones -> brow -> cranium) mapped with faceTex
  const headGeo = buildLoftedY(
    [
      { y: 0.062, zCenter: 0.036, rx: 0.034, rz: 0.042, power: 2.0 },
      { y: 0.088, zCenter: 0.022, rx: 0.068, rz: 0.082, power: 2.1, frontScale: 0.85 },
      { y: 0.128, zCenter: 0.014, rx: 0.092, rz: 0.104, power: 2.1, frontScale: 0.92 },
      { y: 0.175, zCenter: 0.008, rx: 0.102, rz: 0.112, power: 2.0, frontScale: 0.95 },
      { y: 0.222, zCenter: 0.002, rx: 0.102, rz: 0.114, power: 2.0 },
      { y: 0.268, zCenter: -0.008, rx: 0.084, rz: 0.096, power: 2.0 },
      { y: 0.298, zCenter: -0.014, rx: 0.038, rz: 0.044, power: 2.0 },
    ],
    24
  );
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Subtle 3D sculpted nose bridge & ears (no cone pyramid!)
  const noseBridge = new THREE.Mesh(
    buildLoftedY(
      [
        { y: 0.145, zCenter: 0.102, rx: 0.014, rz: 0.018, power: 2.0 },
        { y: 0.158, zCenter: 0.112, rx: 0.016, rz: 0.018, power: 2.0 },
        { y: 0.195, zCenter: 0.102, rx: 0.01, rz: 0.012, power: 2.0 },
      ],
      10
    ),
    skinMat
  );
  head.add(noseBridge);

  [-0.098, 0.098].forEach((xOff) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), skinMat);
    ear.scale.set(0.42, 1.2, 0.78);
    ear.position.set(xOff, 0.174, -0.008);
    head.add(ear);
  });

  // Sculpted Textured Fade Hairstyle (when helmetType === 'none')
  const hairGroup = new THREE.Group();
  const hairCap = new THREE.Mesh(
    buildLoftedY(
      [
        { y: 0.175, zCenter: -0.018, rx: 0.102, rz: 0.104, power: 2.0 },
        { y: 0.222, zCenter: -0.008, rx: 0.107, rz: 0.118, power: 2.0 },
        { y: 0.268, zCenter: -0.005, rx: 0.092, rz: 0.104, power: 2.0 },
        { y: 0.305, zCenter: -0.006, rx: 0.046, rz: 0.055, power: 2.0 },
      ],
      20
    ),
    hairMat
  );
  hairGroup.add(hairCap);

  // Sculpted swept textured top volume
  const hairTop = new THREE.Mesh(
    buildLoftedBody(
      [
        { z: -0.08, yCenter: 0.278, rx: 0.072, ry: 0.024, power: 2.2 },
        { z: 0.01, yCenter: 0.295, rx: 0.082, ry: 0.032, power: 2.2, topPinch: 0.85 },
        { z: 0.085, yCenter: 0.282, rx: 0.068, ry: 0.028, power: 2.2, topPinch: 0.8 },
        { z: 0.115, yCenter: 0.268, rx: 0.036, ry: 0.014, power: 2.0 },
      ],
      14
    ),
    hairMat
  );
  hairGroup.add(hairTop);
  head.add(hairGroup);

  // Aerodynamic Motorcycle Helmet (Open 3/4 + Full Race)
  const helmetGroup = new THREE.Group();
  const helmetShell = new THREE.Mesh(
    buildLoftedY(
      [
        { y: 0.115, zCenter: -0.012, rx: 0.132, rz: 0.142, power: 2.1 },
        { y: 0.175, zCenter: -0.008, rx: 0.146, rz: 0.158, power: 2.1 },
        { y: 0.245, zCenter: -0.012, rx: 0.14, rz: 0.154, power: 2.0 },
        { y: 0.298, zCenter: -0.016, rx: 0.104, rz: 0.116, power: 2.0 },
        { y: 0.326, zCenter: -0.02, rx: 0.042, rz: 0.048, power: 2.0 },
      ],
      22
    ),
    helmetMat
  );
  helmetShell.castShadow = true;
  helmetGroup.add(helmetShell);

  const helmetTrim = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.012, 8, 22), trimMat);
  helmetTrim.rotation.x = Math.PI / 2 - 0.12;
  helmetTrim.scale.set(0.98, 1.08, 1);
  helmetTrim.position.set(0, 0.122, -0.012);
  helmetGroup.add(helmetTrim);

  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.149, 0.147, 0.09, 20, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
    visorMat
  );
  visor.position.set(0, 0.184, 0.006);
  helmetGroup.add(visor);

  const fullFaceParts = new THREE.Group();
  const chinGuard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.144, 0.134, 0.072, 18, 1, false, -Math.PI * 0.4, Math.PI * 0.8),
    helmetMat
  );
  chinGuard.position.set(0, 0.108, 0.014);
  fullFaceParts.add(chinGuard);

  const chinVent = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.028, 0.02), trimMat);
  chinVent.position.set(0, 0.108, 0.156);
  fullFaceParts.add(chinVent);

  const rearSpoiler = new THREE.Mesh(
    buildLoftedBody(
      [
        { z: -0.205, yCenter: 0.258, rx: 0.072, ry: 0.014, power: 2.4 },
        { z: -0.14, yCenter: 0.246, rx: 0.088, ry: 0.022, power: 2.4 },
        { z: -0.09, yCenter: 0.228, rx: 0.064, ry: 0.014, power: 2.2 },
      ],
      12
    ),
    helmetMat
  );
  fullFaceParts.add(rearSpoiler);
  helmetGroup.add(fullFaceParts);
  head.add(helmetGroup);

  // Sport Sunglasses
  const glassesGroup = new THREE.Group();
  const shadesLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.114, 0.114, 0.032, 16, 1, true, -Math.PI * 0.28, Math.PI * 0.56),
    visorMat
  );
  shadesLens.position.set(0, 0.186, 0.002);
  glassesGroup.add(shadesLens);
  head.add(glassesGroup);

  // --- ANATOMICAL TAPERED ARMS (Deltoid -> Sculpted Bicep -> Elbow -> Forearm -> Glove/Hand) ---
  const upperArmGeo = buildLoftedY(
    [
      { y: -0.24, zCenter: 0, rx: 0.044, rz: 0.044, power: 2.0 },
      { y: -0.14, zCenter: 0.004, rx: 0.053, rz: 0.056, power: 2.0 },
      { y: -0.05, zCenter: 0.002, rx: 0.056, rz: 0.056, power: 2.0 },
      { y: 0.01, zCenter: 0, rx: 0.052, rz: 0.052, power: 2.0 },
    ],
    12
  );
  const forearmGeo = buildLoftedY(
    [
      { y: -0.23, zCenter: 0, rx: 0.032, rz: 0.032, power: 2.0 },
      { y: -0.13, zCenter: 0.003, rx: 0.04, rz: 0.042, power: 2.0 },
      { y: -0.04, zCenter: 0.003, rx: 0.047, rz: 0.047, power: 2.0 },
      { y: 0.0, zCenter: 0, rx: 0.044, rz: 0.044, power: 2.0 },
    ],
    12
  );

  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.215, 0.435, 0.005);

    const deltoid = new THREE.Mesh(
      new THREE.SphereGeometry(0.064, 12, 10),
      jacketMat as THREE.MeshStandardMaterial
    );
    deltoid.scale.set(0.95, 0.96, 0.96);
    shoulder.add(deltoid);

    const upperSleeve = new THREE.Mesh(upperArmGeo, jacketMat as THREE.MeshStandardMaterial);
    upperSleeve.castShadow = true;
    shoulder.add(upperSleeve);

    const elbow = new THREE.Group();
    elbow.position.y = -0.24;
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 10, 8),
      jacketMat as THREE.MeshStandardMaterial
    );
    elbow.add(elbowJoint);

    const forearmMesh = new THREE.Mesh(forearmGeo, jacketMat as THREE.MeshStandardMaterial);
    forearmMesh.castShadow = true;
    elbow.add(forearmMesh);

    const hand = new THREE.Mesh(
      buildLoftedY(
        [
          { y: -0.305, zCenter: 0.005, rx: 0.026, rz: 0.036, power: 2.2 },
          { y: -0.255, zCenter: 0.004, rx: 0.034, rz: 0.042, power: 2.2 },
          { y: -0.228, zCenter: 0, rx: 0.03, rz: 0.032, power: 2.0 },
        ],
        10
      ),
      gloveMat
    );
    elbow.add(hand);

    torso.add(shoulder);
    return { shoulder, elbow, deltoid, upperSleeve, elbowJoint, forearmMesh, hand };
  };

  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);

  // --- ANATOMICAL TAPERED LEGS (Thigh -> Knee -> Calf -> Ergonomic 3D Sneaker) ---
  const thighGeo = buildLoftedY(
    [
      { y: -0.39, zCenter: 0, rx: 0.06, rz: 0.062, power: 2.0 },
      { y: -0.24, zCenter: 0.006, rx: 0.074, rz: 0.078, power: 2.0 },
      { y: -0.09, zCenter: 0.005, rx: 0.086, rz: 0.088, power: 2.0 },
      { y: 0.01, zCenter: 0, rx: 0.084, rz: 0.084, power: 2.0 },
    ],
    14
  );
  const shinGeo = buildLoftedY(
    [
      { y: -0.38, zCenter: 0, rx: 0.042, rz: 0.044, power: 2.0 },
      { y: -0.24, zCenter: -0.004, rx: 0.052, rz: 0.056, power: 2.0 },
      { y: -0.1, zCenter: -0.006, rx: 0.064, rz: 0.068, power: 2.0 },
      { y: 0.0, zCenter: 0, rx: 0.06, rz: 0.06, power: 2.0 },
    ],
    14
  );
  const sneakerUpperGeo = buildLoftedBody(
    [
      { z: -0.095, yCenter: 0.055, rx: 0.042, ry: 0.048, power: 2.3 },
      { z: -0.03, yCenter: 0.062, rx: 0.049, ry: 0.056, power: 2.3 },
      { z: 0.04, yCenter: 0.045, rx: 0.051, ry: 0.038, power: 2.4, bottomFlat: 0.5 },
      { z: 0.115, yCenter: 0.034, rx: 0.046, ry: 0.025, power: 2.3, bottomFlat: 0.45 },
      { z: 0.145, yCenter: 0.025, rx: 0.028, ry: 0.015, power: 2.1, bottomFlat: 0.4 },
    ],
    14
  );

  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.87, 0);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.39;
    hip.add(knee);

    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), pantsMat);
    knee.add(kneeJoint);

    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.castShadow = true;
    knee.add(shin);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.4, 0.032);

    const shoeUpper = new THREE.Mesh(sneakerUpperGeo, shoeMat);
    shoeUpper.castShadow = true;
    footGroup.add(shoeUpper);

    const shoeSole = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.098, yCenter: 0.008, rx: 0.046, ry: 0.014, power: 3.2 },
          { z: 0.03, yCenter: 0.008, rx: 0.054, ry: 0.014, power: 3.2 },
          { z: 0.146, yCenter: 0.008, rx: 0.038, ry: 0.012, power: 2.6 },
        ],
        12
      ),
      soleMat
    );
    footGroup.add(shoeSole);

    knee.add(footGroup);
    bodyPivot.add(hip);
    return { hip, knee, footGroup };
  };

  const leftLegRig = makeLeg(-1);
  const rightLegRig = makeLeg(1);

  const updateClothing = (cfg: ClothingConfig) => {
    jacketMat.color.set(cfg.jacketColor);
    jacketMat.roughness = cfg.jacketStyle === 'leather' ? 0.32 : 0.78;
    jacketMat.metalness = cfg.jacketStyle === 'leather' ? 0.22 : 0.04;
    jacketMat.clearcoat = cfg.jacketStyle === 'leather' ? 0.25 : 0.04;

    hoodieGroup.visible = cfg.jacketStyle === 'hoodie';
    leatherGroup.visible = cfg.jacketStyle === 'leather';
    vestGroup.visible = cfg.jacketStyle === 'vest';
    crewNeck.visible = cfg.jacketStyle === 'tshirt';

    [leftArmRig, rightArmRig].forEach((arm) => {
      if (cfg.jacketStyle === 'vest') {
        arm.deltoid.material = innerShirtMat;
        arm.upperSleeve.material = innerShirtMat;
        arm.elbowJoint.material = innerShirtMat;
        arm.forearmMesh.material = innerShirtMat;
      } else if (cfg.jacketStyle === 'tshirt') {
        arm.deltoid.material = jacketMat;
        arm.upperSleeve.material = jacketMat;
        arm.elbowJoint.material = skinMat;
        arm.forearmMesh.material = skinMat;
      } else {
        arm.deltoid.material = jacketMat;
        arm.upperSleeve.material = jacketMat;
        arm.elbowJoint.material = jacketMat;
        arm.forearmMesh.material = jacketMat;
      }
      arm.hand.material = cfg.helmetType === 'full' ? gloveMat : skinMat;
    });

    pantsMat.color.set(cfg.pantsColor);
    shoeMat.color.set(cfg.shoeColor);
    helmetMat.color.set(cfg.helmetColor);

    helmetGroup.visible = cfg.helmetType !== 'none';
    fullFaceParts.visible = cfg.helmetType === 'full';
    visor.scale.y = cfg.helmetType === 'full' ? 1.0 : 0.65;
    visor.position.y = cfg.helmetType === 'full' ? 0.184 : 0.204;
    hairGroup.visible = cfg.helmetType === 'none';
    glassesGroup.visible = cfg.sunglasses && cfg.helmetType !== 'full';
  };

  updateClothing(initialClothing);

  let phase = 0;

  const animate: CharacterRig['animate'] = (
    dt,
    state,
    speedFactor,
    leanRad,
    wheelieRad,
    rideStyle = 'city'
  ) => {
    shadowPlane.visible = state !== 'ride';

    if (state === 'ride') {
      // Hips rest directly on bike riderSeatAnchor
      bodyPivot.position.set(0, -0.79, 0);
      bodyPivot.rotation.set(0, 0, 0);

      const baseLean =
        rideStyle === 'sport'
          ? 0.58
          : rideStyle === 'city'
          ? 0.32
          : rideStyle === 'cruiser'
          ? 0.12
          : rideStyle === 'scooter'
          ? 0.16
          : 0.24;
      const torsoLean = baseLean + Math.min(0.16, Math.max(0, speedFactor) * 0.14);

      torso.position.y = 0.91;
      torso.rotation.x = torsoLean - wheelieRad * 0.42;
      torso.rotation.z = leanRad * 0.3;
      // Head counter-tilts upright and turns slightly into corners
      head.rotation.set(-torsoLean * 0.74, -leanRad * 0.35, -leanRad * 0.2);

      // Ergonomic leg straddle + ankle placement per bike geometry
      if (rideStyle === 'scooter') {
        leftLegRig.hip.position.set(-0.135, 0.87, 0.03);
        rightLegRig.hip.position.set(0.135, 0.87, 0.03);
        leftLegRig.hip.rotation.set(-1.32, 0.08, -0.05);
        rightLegRig.hip.rotation.set(-1.32, -0.08, 0.05);
        leftLegRig.knee.rotation.set(1.38, 0, 0);
        rightLegRig.knee.rotation.set(1.38, 0, 0);
        leftLegRig.footGroup.rotation.x = -0.05;
        rightLegRig.footGroup.rotation.x = -0.05;
      } else if (rideStyle === 'cruiser') {
        leftLegRig.hip.position.set(-0.16, 0.87, 0.02);
        rightLegRig.hip.position.set(0.16, 0.87, 0.02);
        leftLegRig.hip.rotation.set(-1.26, 0.24, -0.14);
        rightLegRig.hip.rotation.set(-1.26, -0.24, 0.14);
        leftLegRig.knee.rotation.set(1.02, 0, 0);
        rightLegRig.knee.rotation.set(1.02, 0, 0);
        leftLegRig.footGroup.rotation.x = 0.22;
        rightLegRig.footGroup.rotation.x = 0.22;
      } else if (rideStyle === 'sport') {
        leftLegRig.hip.position.set(-0.155, 0.87, 0.01);
        rightLegRig.hip.position.set(0.155, 0.87, 0.01);
        leftLegRig.hip.rotation.set(-1.14, 0.24, -0.16);
        rightLegRig.hip.rotation.set(-1.14, -0.24, 0.16);
        leftLegRig.knee.rotation.set(1.62, 0, 0);
        rightLegRig.knee.rotation.set(1.62, 0, 0);
        leftLegRig.footGroup.rotation.x = -0.35;
        rightLegRig.footGroup.rotation.x = -0.35;
      } else {
        leftLegRig.hip.position.set(-0.15, 0.87, 0.01);
        rightLegRig.hip.position.set(0.15, 0.87, 0.01);
        leftLegRig.hip.rotation.set(-1.08, 0.2, -0.14);
        rightLegRig.hip.rotation.set(-1.08, -0.2, 0.14);
        leftLegRig.knee.rotation.set(1.44, 0, 0);
        rightLegRig.knee.rotation.set(1.44, 0, 0);
        leftLegRig.footGroup.rotation.x = -0.24;
        rightLegRig.footGroup.rotation.x = -0.24;
      }

      // Arms angled naturally forward onto handlebar grips
      const armReach =
        rideStyle === 'sport'
          ? -1.04
          : rideStyle === 'cruiser'
          ? -1.16
          : rideStyle === 'scooter'
          ? -0.98
          : -1.06;
      const elbowBend = rideStyle === 'sport' ? -0.42 : rideStyle === 'cruiser' ? -0.28 : -0.38;
      const shoulderSplay = rideStyle === 'sport' ? 0.12 : rideStyle === 'cruiser' ? 0.22 : 0.17;
      leftArmRig.shoulder.rotation.set(armReach, 0, -shoulderSplay);
      rightArmRig.shoulder.rotation.set(armReach, 0, shoulderSplay);
      leftArmRig.elbow.rotation.set(elbowBend, 0, 0.1);
      rightArmRig.elbow.rotation.set(elbowBend, 0, -0.1);
      return;
    }

    leftLegRig.footGroup.rotation.x = 0;
    rightLegRig.footGroup.rotation.x = 0;

    if (state === 'fall') {
      bodyPivot.rotation.set(-Math.PI / 2.15, 0, 0);
      bodyPivot.position.set(0, 0.18, 0);
      leftArmRig.shoulder.rotation.set(-0.7, 0, -0.4);
      rightArmRig.shoulder.rotation.set(-0.5, 0, 0.45);
      leftArmRig.elbow.rotation.set(-0.5, 0, 0);
      rightArmRig.elbow.rotation.set(-0.6, 0, 0);
      leftLegRig.knee.rotation.set(0.35, 0, 0);
      rightLegRig.knee.rotation.set(0.55, 0, 0);
      return;
    }

    bodyPivot.rotation.set(0, 0, 0);
    bodyPivot.position.set(0, 0, 0);
    torso.position.y = 0.92;
    torso.rotation.z = 0;
    leftLegRig.hip.position.set(-0.11, 0.87, 0);
    rightLegRig.hip.position.set(0.11, 0.87, 0);
    head.rotation.set(0, 0, 0);

    if (state === 'walk' || state === 'run') {
      const rate = state === 'run' ? 11.5 : 7.4;
      phase += dt * rate * Math.max(0.55, speedFactor);
      const amp = state === 'run' ? 0.68 : 0.44;
      const s = Math.sin(phase);
      const c = Math.cos(phase);

      leftLegRig.hip.rotation.set(s * amp, 0, 0);
      rightLegRig.hip.rotation.set(-s * amp, 0, 0);
      leftLegRig.knee.rotation.set(Math.max(0.08, -c * amp * 1.05 + 0.25), 0, 0);
      rightLegRig.knee.rotation.set(Math.max(0.08, c * amp * 1.05 + 0.25), 0, 0);
      leftLegRig.footGroup.rotation.x = -s * 0.22;
      rightLegRig.footGroup.rotation.x = s * 0.22;

      leftArmRig.shoulder.rotation.set(-s * amp * 0.8, 0, 0.08);
      rightArmRig.shoulder.rotation.set(s * amp * 0.8, 0, -0.08);
      leftArmRig.elbow.rotation.set(-0.35 - Math.max(0, s) * 0.45, 0, 0);
      rightArmRig.elbow.rotation.set(-0.35 - Math.max(0, -s) * 0.45, 0, 0);

      torso.rotation.x = state === 'run' ? 0.16 : 0.05;
      torso.rotation.z = -s * 0.025;
      bodyPivot.position.y = Math.abs(s) * (state === 'run' ? 0.055 : 0.022);
    } else if (state === 'jump') {
      leftLegRig.hip.rotation.set(-0.55, 0, 0);
      rightLegRig.hip.rotation.set(0.25, 0, 0);
      leftLegRig.knee.rotation.set(0.95, 0, 0);
      rightLegRig.knee.rotation.set(0.45, 0, 0);
      leftArmRig.shoulder.rotation.set(-1.95, 0, -0.22);
      rightArmRig.shoulder.rotation.set(-1.95, 0, 0.22);
      leftArmRig.elbow.rotation.set(-0.4, 0, 0);
      rightArmRig.elbow.rotation.set(-0.4, 0, 0);
      torso.rotation.x = 0.12;
    } else {
      phase += dt * 2.0;
      leftLegRig.hip.rotation.set(0, 0, 0);
      rightLegRig.hip.rotation.set(0, 0, 0);
      leftLegRig.knee.rotation.set(0.04, 0, 0);
      rightLegRig.knee.rotation.set(0.04, 0, 0);
      leftArmRig.shoulder.rotation.set(Math.sin(phase) * 0.025, 0, 0.07);
      rightArmRig.shoulder.rotation.set(-Math.sin(phase) * 0.025, 0, -0.07);
      leftArmRig.elbow.rotation.set(-0.18, 0, 0);
      rightArmRig.elbow.rotation.set(-0.18, 0, 0);
      torso.rotation.x = 0;
      torso.rotation.z = 0;
      torso.position.y = 0.92 + Math.sin(phase) * 0.008;
    }
  };

  animate(0.016, 'idle', 0, 0, 0);

  return {
    root,
    bodyPivot,
    torso,
    head,
    leftArm: leftArmRig.shoulder,
    rightArm: rightArmRig.shoulder,
    leftLeg: leftLegRig.hip,
    rightLeg: rightLegRig.hip,
    updateClothing,
    animate,
    dispose: () => disposeRigObject(root, contactTex),
  };
}

// ============================================================================
// MOTORCYCLE BUILDER (Lofted 3D Compound Bodywork, Treaded Tires, Mechanical Depth)
// ============================================================================

function buildHelicalSpringGeometry(
  coilRadius: number,
  height: number,
  turns: number,
  wireRadius: number
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const totalSteps = Math.max(24, turns * 10);
  for (let i = 0; i <= totalSteps; i++) {
    const t = i / totalSteps;
    const angle = t * turns * Math.PI * 2;
    pts.push(
      new THREE.Vector3(
        Math.cos(angle) * coilRadius,
        (t - 0.5) * height,
        Math.sin(angle) * coilRadius
      )
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, totalSteps, wireRadius, 6, false);
}

export interface MotorcycleRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  forkGroup: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  riderSeatAnchor: THREE.Object3D;
  headlightMesh: THREE.Mesh;
  headlightSpot: THREE.SpotLight;
  taillightMesh: THREE.Mesh;
  ridePose: RidePoseStyle;
  wheelRadius: number;
  applyMods: (mods: BikeMods) => void;
  updateSuspension: (frontComp: number, rearComp: number) => void;
  setLights: (headlightOn: boolean, braking: boolean, xenon: boolean) => void;
  setBackfire: (intensity: number) => void;
  dispose: () => void;
}

export function buildMotorcycleModel(
  bikeClass: MotorcycleClass,
  initialMods: BikeMods,
  contactTex: THREE.Texture,
  enableSpotLight: boolean
): MotorcycleRig {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 2.75),
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const tireBump = getSharedTireBumpTexture();
  const discTex = getSharedBrakeDiscTexture();
  const carbonTex = getSharedCarbonTexture();
  const fabricBump = getSharedFabricBumpTexture();

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: initialMods.paintColor,
    roughness: 0.14,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    color: 0x3f3f46,
    roughness: 0.34,
    metalness: 0.42,
  });
  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.72,
    metalness: 0.25,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x090d14,
    roughness: 0.88,
    metalness: 0.04,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: bikeClass === 'city' ? 0x991b1b : 0x1f2937,
    roughness: 0.38,
    metalness: 0.75,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.82,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.1,
    metalness: 0.95,
  });
  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.2,
    metalness: 0.9,
  });
  const springCoilMat = new THREE.MeshStandardMaterial({
    color: bikeClass === 'starter' ? 0xe2e8f0 : bikeClass === 'sport' ? 0xef4444 : 0xf59e0b,
    roughness: 0.24,
    metalness: 0.86,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.22,
    metalness: 0.88,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x11151c,
    bumpMap: tireBump,
    bumpScale: 0.016,
    roughness: 0.84,
    metalness: 0.04,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: initialMods.rimColor,
    roughness: 0.18,
    metalness: 0.92,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: initialMods.seatColor,
    bumpMap: fabricBump,
    bumpScale: 0.008,
    roughness: 0.76,
    metalness: 0.06,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: bikeClass === 'sport' || bikeClass === 'muscle' ? 0xdc2626 : 0x475569,
    roughness: 0.28,
    metalness: 0.65,
  });
  const discMat = new THREE.MeshStandardMaterial({
    map: discTex,
    roughness: 0.24,
    metalness: 0.88,
  });
  const decalMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.24,
    metalness: 0.35,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.25,
    roughness: 0.08,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.6,
    roughness: 0.1,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.35,
    roughness: 0.14,
  });
  const amberLedMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  const wheelR =
    bikeClass === 'scooter'
      ? 0.255
      : bikeClass === 'sport'
      ? 0.318
      : bikeClass === 'muscle'
      ? 0.312
      : 0.296;
  const frontTireThick = bikeClass === 'sport' ? 0.078 : bikeClass === 'muscle' ? 0.084 : 0.068;
  const rearTireThick =
    bikeClass === 'sport'
      ? 0.106
      : bikeClass === 'muscle'
      ? 0.122
      : bikeClass === 'city'
      ? 0.09
      : 0.074;
  const wheelbase =
    bikeClass === 'scooter'
      ? 1.28
      : bikeClass === 'muscle'
      ? 1.56
      : bikeClass === 'sport'
      ? 1.44
      : 1.39;

  const rimStyleGroups: {
    classic: THREE.Group[];
    sport: THREE.Group[];
    gold: THREE.Group[];
  } = { classic: [], sport: [], gold: [] };

  const makeWheel = (tireThick: number, isFront: boolean) => {
    const wg = new THREE.Group();

    // Sculpted Lathe Tire with V-Tread bump map
    const tireGeo = buildTireGeometry(wheelR, tireThick, 28);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    wg.add(tire);

    // Stepped Machined Rim Barrel + Outer Flanges
    const rimR = wheelR * 0.625;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR, rimR, tireThick * 1.44, 22, 1, true),
      rimMat
    );
    barrel.rotation.z = Math.PI / 2;
    wg.add(barrel);

    [-1, 1].forEach((side) => {
      const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.011, 8, 26), rimMat);
      lip.rotation.y = Math.PI / 2;
      lip.position.x = side * tireThick * 0.7;
      wg.add(lip);
    });

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, tireThick * 1.58, 16),
      alloyMat
    );
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);

    // Classic 5-spoke split alloy / commuter rim (or crisp 10-spoke)
    const gClassic = new THREE.Group();
    if (bikeClass === 'starter') {
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.022, wheelR * 1.2, 0.022), matteBlackMat);
        s.rotation.x = (i * Math.PI) / 5;
        gClassic.add(s);
      }
    } else {
      for (let i = 0; i < 10; i++) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, wheelR * 1.2, 6), rimMat);
        s.rotation.x = (i * Math.PI) / 10;
        gClassic.add(s);
      }
    }
    wg.add(gClassic);
    rimStyleGroups.classic.push(gClassic);

    // Sport 5 Y-split forged spokes
    const gSport = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const baseAngle = (i * Math.PI * 2) / 5;
      [-0.14, 0.14].forEach((offset) => {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.022, wheelR * 0.58, 0.016), rimMat);
        const a = baseAngle + offset;
        s.position.set(0, Math.cos(a) * wheelR * 0.31, Math.sin(a) * wheelR * 0.31);
        s.rotation.x = a;
        gSport.add(s);
      });
    }
    wg.add(gSport);
    rimStyleGroups.sport.push(gSport);

    // Gold billet 6 split-spoke forged wheel
    const gGold = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.028, wheelR * 1.2, 0.022), rimMat);
      s.rotation.x = (i * Math.PI) / 6;
      gGold.add(s);
    }
    wg.add(gGold);
    rimStyleGroups.gold.push(gGold);

    // Drilled Floating Brake Discs (rotates with wheel; calipers stay stationary on fork/swingarm)
    const discR = isFront ? wheelR * 0.51 : wheelR * 0.39;
    const sides = isFront && (bikeClass === 'sport' || bikeClass === 'city') ? [-1, 1] : [1];
    for (const s of sides) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR, 0.012, 24), discMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = s * (tireThick * 0.78);
      wg.add(disc);
    }

    return wg;
  };

  const rearZ = -wheelbase * 0.5;
  const frontZ = wheelbase * 0.5;

  // --- ARTICULATED REAR SWINGARM ASSEMBLY (Pivots cleanly on suspension compression!) ---
  const swingarmPivotZ = -0.06;
  const swingarmPivotY = wheelR + 0.025;
  const rearSwingarmGroup = new THREE.Group();
  rearSwingarmGroup.position.set(0, swingarmPivotY, swingarmPivotZ);
  chassisGroup.add(rearSwingarmGroup);

  const rearLocalZ = rearZ - swingarmPivotZ;
  const rearLocalY = -0.025;

  const rearWheel = makeWheel(rearTireThick, false);
  rearWheel.position.set(0, rearLocalY, rearLocalZ);
  rearSwingarmGroup.add(rearWheel);

  // Rear stationary brake caliper mounted to swingarm
  const rearDiscR = wheelR * 0.39;
  const rearCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.062, 0.048), caliperMat);
  rearCaliper.position.set(rearTireThick * 0.8, rearLocalY + rearDiscR * 0.72, rearLocalZ + 0.08);
  rearSwingarmGroup.add(rearCaliper);

  // Rear sprocket & drive chain on swingarm
  const sprocket = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelR * 0.35, wheelR * 0.35, 0.014, 18),
    alloyMat
  );
  sprocket.rotation.z = Math.PI / 2;
  sprocket.position.set(-rearTireThick * 0.82, rearLocalY, rearLocalZ);
  rearSwingarmGroup.add(sprocket);

  if (bikeClass !== 'scooter') {
    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-rearTireThick * 0.82, rearLocalY + wheelR * 0.3, rearLocalZ),
      new THREE.Vector3(-0.11, 0.04, 0),
      new THREE.Vector3(-0.11, -0.055, 0),
      new THREE.Vector3(-rearTireThick * 0.82, rearLocalY - wheelR * 0.3, rearLocalZ),
    ]);
    rearSwingarmGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 20, 0.009, 6, true), matteBlackMat)
    );
  }

  // Sculpted Twin-Sided Swingarm Arms
  [-0.125, 0.125].forEach((xOff) => {
    const arm = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: rearLocalZ, yCenter: rearLocalY, rx: 0.018, ry: 0.028, power: 2.5 },
          { z: rearLocalZ * 0.5, yCenter: rearLocalY * 0.5, rx: 0.022, ry: 0.036, power: 2.5 },
          { z: 0, yCenter: 0, rx: 0.024, ry: 0.042, power: 2.5 },
        ],
        10
      ),
      bikeClass === 'sport' || bikeClass === 'city' ? alloyMat : frameMat
    );
    arm.position.x = xOff;
    rearSwingarmGroup.add(arm);
  });

  // --- REAL 3D HELICAL COILOVER AMORTISÖRS (Rear Shock Absorbers) ---
  const rearShockAnimators: Array<{
    group: THREE.Group;
    coil: THREE.Mesh;
    lowerBody: THREE.Mesh;
    baseTiltX: number;
    baseLowerY: number;
  }> = [];

  if (bikeClass === 'city' || bikeClass === 'sport') {
    // Central angled Pro-Link Monoshock + Gold Piggyback Reservoir
    const shockGroup = new THREE.Group();
    shockGroup.position.set(0, wheelR + 0.32, -0.18);
    const baseTiltX = 0.62;
    shockGroup.rotation.x = baseTiltX;

    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.28, 10), chromeMat);
    pistonRod.position.y = -0.12;
    shockGroup.add(pistonRod);

    const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.14, 12), alloyMat);
    lowerBody.position.y = -0.2;
    shockGroup.add(lowerBody);

    const coil = new THREE.Mesh(
      buildHelicalSpringGeometry(0.038, 0.19, 6, 0.0075),
      springCoilMat
    );
    coil.position.y = -0.14;
    shockGroup.add(coil);

    // Nitrogen Piggyback Reservoir
    const reservoir = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 12), goldForkMat);
    reservoir.position.set(0.042, -0.05, 0.025);
    reservoir.rotation.z = 0.22;
    shockGroup.add(reservoir);

    chassisGroup.add(shockGroup);
    rearShockAnimators.push({ group: shockGroup, coil, lowerBody, baseTiltX, baseLowerY: -0.2 });
  } else {
    // Twin External Chrome/Gold Coilover Amortisörs (Iconic Turkish CG/Commuter & Muscle)
    [-0.138, 0.138].forEach((xOff) => {
      const shockGroup = new THREE.Group();
      shockGroup.position.set(xOff, wheelR + 0.36, rearZ + 0.2);
      const baseTiltX = 0.38;
      shockGroup.rotation.x = baseTiltX;

      // Top Eye Mount
      const topMount = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.034, 10), chromeMat);
      topMount.rotation.z = Math.PI / 2;
      shockGroup.add(topMount);

      // Upper Shroud & Damper Piston Rod
      const upperShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.11, 12), chromeMat);
      upperShroud.position.y = -0.06;
      shockGroup.add(upperShroud);

      const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.28, 10), chromeMat);
      pistonRod.position.y = -0.17;
      shockGroup.add(pistonRod);

      const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 12), matteBlackMat);
      lowerBody.position.y = -0.26;
      shockGroup.add(lowerBody);

      // True 3D Helical Spring
      const coil = new THREE.Mesh(
        buildHelicalSpringGeometry(0.033, 0.24, 7, 0.0065),
        springCoilMat
      );
      coil.position.y = -0.17;
      shockGroup.add(coil);

      chassisGroup.add(shockGroup);
      rearShockAnimators.push({ group: shockGroup, coil, lowerBody, baseTiltX, baseLowerY: -0.26 });
    });
  }

  // --- TELESCOPIC FRONT FORK STEERING + SLIDING SUSPENSION ASSEMBLY ---
  const forkRake = bikeClass === 'muscle' ? -0.35 : bikeClass === 'scooter' ? -0.2 : -0.25;
  const forkPivotY = wheelR + 0.53;
  const forkGroup = new THREE.Group();
  forkGroup.position.set(0, forkPivotY, frontZ - 0.14);
  chassisGroup.add(forkGroup);

  // Sliding unsprung lower fork group (moves up along forkRake when front suspension compresses!)
  const frontLowerAssembly = new THREE.Group();
  forkGroup.add(frontLowerAssembly);

  const frontWheel = makeWheel(frontTireThick, true);
  frontWheel.position.set(0, -0.53, 0.14);
  frontLowerAssembly.add(frontWheel);

  // Front stationary calipers on lower fork assembly
  const frontDiscR = wheelR * 0.51;
  const frontCaliperSides = bikeClass === 'sport' || bikeClass === 'city' ? [-1, 1] : [1];
  for (const s of frontCaliperSides) {
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.07, 0.05), caliperMat);
    caliper.position.set(
      s * (frontTireThick * 0.8),
      -0.53 + frontDiscR * 0.72,
      0.14 - frontDiscR * 0.54
    );
    frontLowerAssembly.add(caliper);
  }

  const useGoldForks = bikeClass === 'sport' || bikeClass === 'city';
  const forkGaiters: THREE.Mesh[] = [];
  [-0.098, 0.098].forEach((xOff) => {
    // Upper Fork Outer Leg (on forkGroup)
    const upperLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.025, 0.42, 12),
      useGoldForks ? goldForkMat : chromeMat
    );
    upperLeg.position.set(xOff, -0.09, 0.034);
    upperLeg.rotation.x = forkRake;
    upperLeg.castShadow = true;
    forkGroup.add(upperLeg);

    // Telescopic Inner Chrome Stanchion + Oil Seal + Lower Slider (slides with front wheel!)
    const lowerSlider = new THREE.Mesh(
      new THREE.CylinderGeometry(0.023, 0.021, 0.36, 12),
      useGoldForks ? chromeMat : alloyMat
    );
    lowerSlider.position.set(xOff, -0.37, 0.104);
    lowerSlider.rotation.x = forkRake;
    frontLowerAssembly.add(lowerSlider);

    const dustSeal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.029, 0.029, 0.028, 12),
      rubberMat
    );
    dustSeal.position.set(xOff, -0.22, 0.066);
    dustSeal.rotation.x = forkRake;
    frontLowerAssembly.add(dustSeal);

    if (bikeClass === 'starter') {
      // Classic Black Accordion Fork Gaiters (Amortisör Körüğü) that compress visibly!
      const gaiter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.031, 0.033, 0.14, 12),
        rubberMat
      );
      gaiter.position.set(xOff, -0.17, 0.053);
      gaiter.rotation.x = forkRake;
      forkGroup.add(gaiter);
      forkGaiters.push(gaiter);
    }
  });

  // Braided Front Brake Hose
  const brakeHoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.085, 0.04, 0.02),
    new THREE.Vector3(0.115, -0.2, 0.08),
    new THREE.Vector3(0.082, -0.44, 0.11),
  ]);
  forkGroup.add(new THREE.Mesh(new THREE.TubeGeometry(brakeHoseCurve, 10, 0.006, 6, false), matteBlackMat));

  const tripleClamp = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.034, 0.095), alloyMat);
  tripleClamp.position.set(0, 0.065, -0.01);
  forkGroup.add(tripleClamp);

  // Curved Front Fender hugging front tire (moves with frontLowerAssembly!)
  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(
      wheelR + 0.032,
      wheelR + 0.032,
      frontTireThick * 1.65,
      18,
      1,
      true,
      Math.PI * 0.08,
      Math.PI * 0.6
    ),
    bikeClass === 'sport' ? carbonMat : bikeClass === 'starter' ? chromeMat : paintMat
  );
  frontFender.rotation.z = Math.PI / 2;
  frontFender.position.set(0, -0.53, 0.14);
  frontLowerAssembly.add(frontFender);

  // Handlebars, Grips, Bar-end Weights, Levers & Cockpit
  const barHeight = bikeClass === 'sport' ? 0.075 : bikeClass === 'muscle' ? 0.14 : 0.165;
  const barWidth = bikeClass === 'sport' ? 0.58 : bikeClass === 'muscle' ? 0.76 : 0.66;
  const barZ = bikeClass === 'sport' ? -0.065 : -0.04;

  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, barHeight * 0.65, 10), alloyMat);
  riser.position.set(0, 0.08, barZ);
  forkGroup.add(riser);

  if (bikeClass === 'sport') {
    [-1, 1].forEach((side) => {
      const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 10), alloyMat);
      clip.rotation.z = Math.PI / 2 + side * 0.16;
      clip.rotation.y = side * 0.22;
      clip.position.set(side * 0.19, barHeight + 0.01, barZ);
      forkGroup.add(clip);
    });
  } else {
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, barWidth, 12),
      bikeClass === 'city' ? matteBlackMat : chromeMat
    );
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, barHeight + 0.03, barZ);
    forkGroup.add(bar);
  }

  [-barWidth * 0.44, barWidth * 0.44].forEach((xOff) => {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 10), tireMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(xOff, barHeight + 0.02, barZ + (bikeClass === 'sport' ? -0.02 : 0));
    forkGroup.add(grip);

    const barEnd = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.025, 10), alloyMat);
    barEnd.rotation.z = Math.PI / 2;
    barEnd.position.set(xOff + Math.sign(xOff) * 0.075, barHeight + 0.02, barZ + (bikeClass === 'sport' ? -0.02 : 0));
    forkGroup.add(barEnd);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.02), chromeMat);
    lever.position.set(xOff * 0.85, barHeight + 0.015, barZ + 0.045);
    forkGroup.add(lever);
  });

  // Instrument Cluster: Dual Chrome Analog Pods on Starter/Muscle, TFT Dash on Modern Bikes
  const dashTex = createDashTexture();
  const dashMat = new THREE.MeshStandardMaterial({
    map: dashTex,
    emissive: 0x0ea5e9,
    emissiveMap: dashTex,
    emissiveIntensity: 0.5,
    roughness: 0.2,
  });

  if (bikeClass === 'starter' || bikeClass === 'muscle') {
    [-0.058, 0.058].forEach((gx) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.055, 16), chromeMat);
      pod.position.set(gx, barHeight + 0.06, barZ + 0.085);
      pod.rotation.x = -0.68;
      forkGroup.add(pod);

      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.036, 16), dashMat);
      dial.position.set(gx, barHeight + 0.078, barZ + 0.068);
      dial.rotation.x = -0.68 + Math.PI / 2;
      forkGroup.add(dial);
    });
  } else {
    const dashBody = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.075, 0.03), matteBlackMat);
    dashBody.position.set(0, barHeight + 0.06, barZ + 0.08);
    dashBody.rotation.x = -0.65;
    forkGroup.add(dashBody);

    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.058), dashMat);
    dashScreen.position.set(0, barHeight + 0.063, barZ + 0.064);
    dashScreen.rotation.x = -0.65 + Math.PI;
    dashScreen.rotation.z = Math.PI;
    forkGroup.add(dashScreen);
  }

  // Mirrors
  const mirrorsGroup = new THREE.Group();
  const roundMirrors: THREE.Object3D[] = [];
  const sportMirrors: THREE.Object3D[] = [];

  [-1, 1].forEach((side) => {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.135, 8), matteBlackMat);
    stem.position.set(side * (barWidth * 0.42), barHeight + 0.1, barZ);
    stem.rotation.z = -side * 0.35;
    mirrorsGroup.add(stem);

    const roundGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.018, 16), chromeMat);
    roundGlass.rotation.x = Math.PI / 2;
    roundGlass.position.set(side * (barWidth * 0.48), barHeight + 0.17, barZ);
    mirrorsGroup.add(roundGlass);
    roundMirrors.push(roundGlass);

    const sportBlade = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.02, yCenter: 0, rx: 0.055, ry: 0.022, power: 2.3 },
          { z: 0.02, yCenter: 0.004, rx: 0.05, ry: 0.018, power: 2.3 },
        ],
        10
      ),
      matteBlackMat
    );
    sportBlade.position.set(side * (barWidth * 0.48), barHeight + 0.16, barZ);
    sportBlade.rotation.z = -side * 0.18;
    mirrorsGroup.add(sportBlade);
    sportMirrors.push(sportBlade);
  });
  forkGroup.add(mirrorsGroup);

  // Headlight Assembly
  let headlightMesh: THREE.Mesh;
  if (bikeClass === 'sport' || bikeClass === 'scooter') {
    headlightMesh = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.14, yCenter: -0.035, rx: 0.12, ry: 0.035, power: 2.4 },
          { z: 0.21, yCenter: -0.04, rx: 0.085, ry: 0.028, power: 2.4 },
        ],
        12
      ),
      headlightMat
    );
    [-1, 1].forEach((side) => {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.012, 0.04), drlMat);
      brow.position.set(side * 0.068, 0.004, 0.18);
      brow.rotation.z = -side * 0.25;
      brow.rotation.y = side * 0.22;
      forkGroup.add(brow);
    });
  } else if (bikeClass === 'city') {
    const mask = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.07, yCenter: -0.02, rx: 0.11, ry: 0.08, power: 2.4 },
          { z: 0.15, yCenter: -0.03, rx: 0.095, ry: 0.065, power: 2.5 },
        ],
        14
      ),
      matteBlackMat
    );
    forkGroup.add(mask);
    headlightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.085, 0.025), headlightMat);
    headlightMesh.position.set(0, -0.028, 0.152);
    headlightMesh.rotation.x = 0.18;
  } else if (bikeClass === 'starter') {
    // Classic Turkish Commuter Square-Chrome Headlight Bucket (CG style!)
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.12, 0.11), matteBlackMat);
    housing.position.set(0, -0.01, 0.115);
    forkGroup.add(housing);

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.126, 0.022), chromeMat);
    bezel.position.set(0, -0.01, 0.164);
    forkGroup.add(bezel);

    headlightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.102, 0.016), headlightMat);
    headlightMesh.position.set(0, -0.01, 0.171);
  } else {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.074, 0.13, 20), chromeMat);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(0, -0.02, 0.1);
    forkGroup.add(housing);

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.01, 8, 22), chromeMat);
    bezel.position.set(0, -0.02, 0.16);
    forkGroup.add(bezel);

    headlightMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.025, 20), headlightMat);
    headlightMesh.rotation.x = Math.PI / 2;
    headlightMesh.position.set(0, -0.02, 0.158);
  }
  forkGroup.add(headlightMesh);

  [-0.145, 0.145].forEach((xOff) => {
    const blinkerStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.045, 6), matteBlackMat);
    blinkerStalk.rotation.z = Math.PI / 2;
    blinkerStalk.position.set(xOff * 0.85, -0.04, 0.11);
    forkGroup.add(blinkerStalk);

    const blinker = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.028, 0.03), amberLedMat);
    blinker.position.set(xOff, -0.04, 0.11);
    forkGroup.add(blinker);
  });

  const headlightSpot = new THREE.SpotLight(0xfffbeb, 0, 38, Math.PI / 4.2, 0.52, 1.4);
  headlightSpot.position.set(0, -0.02, 0.22);
  headlightSpot.target.position.set(0, -0.75, 15);
  if (enableSpotLight) {
    forkGroup.add(headlightSpot);
    forkGroup.add(headlightSpot.target);
  }

  // --- CRANKCASE, CYLINDERS, COOLING FINS, FOOTPEGS & CENTER STAND ---
  const crankcase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.132, 0.132, 0.275, 16),
    bikeClass === 'starter' ? alloyMat : matteBlackMat
  );
  crankcase.rotation.z = Math.PI / 2;
  crankcase.position.set(0, wheelR + 0.05, -0.02);
  crankcase.castShadow = true;
  chassisGroup.add(crankcase);

  const clutchCover = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.308, 16),
    bikeClass === 'muscle' || bikeClass === 'starter' ? chromeMat : matteBlackMat
  );
  clutchCover.rotation.z = Math.PI / 2;
  clutchCover.position.set(0, wheelR + 0.04, -0.02);
  chassisGroup.add(clutchCover);

  if (bikeClass !== 'scooter') {
    const cylCount = bikeClass === 'muscle' ? 2 : 1;
    for (let c = 0; c < cylCount; c++) {
      const tilt = cylCount === 2 ? (c === 0 ? 0.38 : -0.38) : 0.18;
      const zOff = cylCount === 2 ? (c === 0 ? 0.075 : -0.075) : 0.02;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.24, 14), matteBlackMat);
      cyl.position.set(0, wheelR + 0.21, 0.04 + zOff);
      cyl.rotation.x = tilt;
      chassisGroup.add(cyl);

      for (let f = 0; f < 6; f++) {
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.205, 0.01, 0.175),
          bikeClass === 'muscle' || bikeClass === 'starter' ? alloyMat : matteBlackMat
        );
        fin.position.set(0, wheelR + 0.135 + f * 0.028, 0.03 + zOff);
        fin.rotation.x = tilt;
        chassisGroup.add(fin);
      }
    }

    if (bikeClass === 'starter') {
      // Carburettor & Chrome Kickstarter Lever
      const carb = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.07, 12), alloyMat);
      carb.position.set(0, wheelR + 0.24, -0.09);
      carb.rotation.x = Math.PI / 2;
      chassisGroup.add(carb);

      const kickArm = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.16, 0.02), chromeMat);
      kickArm.position.set(0.17, wheelR + 0.07, -0.1);
      kickArm.rotation.x = -0.35;
      chassisGroup.add(kickArm);

      // Painted Side Battery Cover Panels (Yan Kapak)
      [-0.125, 0.125].forEach((xOff) => {
        const sidePanel = new THREE.Mesh(
          buildLoftedBody(
            [
              { z: -0.32, yCenter: wheelR + 0.31, rx: 0.022, ry: 0.075, power: 2.3 },
              { z: -0.12, yCenter: wheelR + 0.33, rx: 0.026, ry: 0.09, power: 2.3 },
            ],
            12
          ),
          paintMat
        );
        sidePanel.position.x = xOff;
        chassisGroup.add(sidePanel);
      });
    }

    if (bikeClass === 'muscle') {
      const airFilter = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.045, 16), chromeMat);
      airFilter.rotation.z = Math.PI / 2;
      airFilter.position.set(0.165, wheelR + 0.18, 0.02);
      chassisGroup.add(airFilter);
    }

    if (bikeClass === 'city' || bikeClass === 'sport') {
      const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.042), matteBlackMat);
      radiator.position.set(0, wheelR + 0.2, 0.34);
      radiator.rotation.x = -0.25;
      chassisGroup.add(radiator);
    }

    [-0.22, 0.22].forEach((xOff) => {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), alloyMat);
      peg.rotation.z = Math.PI / 2;
      peg.position.set(xOff, wheelR - 0.06, -0.06);
      chassisGroup.add(peg);
    });
  }

  // Exposed Trellis / Perimeter Frame Spars
  if (bikeClass === 'city' || bikeClass === 'sport' || bikeClass === 'starter') {
    [-0.135, 0.135].forEach((xOff) => {
      const frameCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff, wheelR + 0.5, frontZ - 0.18),
        new THREE.Vector3(xOff * 1.15, wheelR + 0.34, 0.1),
        new THREE.Vector3(xOff * 0.9, wheelR + 0.12, -0.18),
      ]);
      const spar = new THREE.Mesh(
        new THREE.TubeGeometry(frameCurve, 12, bikeClass === 'sport' ? 0.025 : 0.017, 8, false),
        bikeClass === 'sport' ? alloyMat : frameMat
      );
      chassisGroup.add(spar);
    });
  }

  // --- LOFTED COMPOUND-CURVED BODYWORK PER CLASS ---
  let seatY = wheelR + 0.44;
  let seatZ = -0.22;

  if (bikeClass === 'scooter') {
    const apronGeo = buildLoftedBody(
      [
        { z: 0.21, yCenter: wheelR + 0.36, rx: 0.21, ry: 0.28, power: 2.4, topPinch: 0.85 },
        { z: 0.35, yCenter: wheelR + 0.38, rx: 0.23, ry: 0.29, power: 2.4, topPinch: 0.84 },
        { z: 0.49, yCenter: wheelR + 0.41, rx: 0.175, ry: 0.25, power: 2.3, topPinch: 0.82 },
        { z: 0.59, yCenter: wheelR + 0.43, rx: 0.08, ry: 0.12, power: 2.1 },
      ],
      20
    );
    const apron = new THREE.Mesh(apronGeo, paintMat);
    apron.castShadow = true;
    chassisGroup.add(apron);

    const screen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.26, 16, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        roughness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
      })
    );
    screen.position.set(0, wheelR + 0.74, 0.28);
    screen.rotation.x = -0.45;
    chassisGroup.add(screen);

    const floor = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.14, yCenter: wheelR + 0.03, rx: 0.2, ry: 0.042, power: 3.0 },
          { z: 0.32, yCenter: wheelR + 0.03, rx: 0.21, ry: 0.042, power: 3.0 },
        ],
        14
      ),
      matteBlackMat
    );
    chassisGroup.add(floor);

    const tunnel = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.06, yCenter: wheelR + 0.12, rx: 0.09, ry: 0.09, power: 2.4, topPinch: 0.78 },
          { z: 0.26, yCenter: wheelR + 0.15, rx: 0.1, ry: 0.11, power: 2.4, topPinch: 0.78 },
        ],
        14
      ),
      paintMat
    );
    chassisGroup.add(tunnel);

    const rearCowl = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.74, yCenter: wheelR + 0.37, rx: 0.11, ry: 0.08, power: 2.2 },
          { z: -0.58, yCenter: wheelR + 0.34, rx: 0.22, ry: 0.15, power: 2.4, topPinch: 0.88 },
          { z: -0.25, yCenter: wheelR + 0.28, rx: 0.23, ry: 0.16, power: 2.4, topPinch: 0.88 },
          { z: -0.04, yCenter: wheelR + 0.24, rx: 0.16, ry: 0.14, power: 2.2 },
        ],
        20
      ),
      paintMat
    );
    rearCowl.castShadow = true;
    chassisGroup.add(rearCowl);

    const cvt = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.56, yCenter: wheelR + 0.04, rx: 0.045, ry: 0.07, power: 2.4 },
          { z: -0.14, yCenter: wheelR + 0.04, rx: 0.055, ry: 0.08, power: 2.4 },
        ],
        12
      ),
      alloyMat
    );
    cvt.position.x = -0.135;
    chassisGroup.add(cvt);

    const seatMesh = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.6, yCenter: wheelR + 0.48, rx: 0.125, ry: 0.048, power: 2.4, topPinch: 0.86 },
          { z: -0.38, yCenter: wheelR + 0.48, rx: 0.17, ry: 0.056, power: 2.4, topPinch: 0.88 },
          { z: -0.26, yCenter: wheelR + 0.43, rx: 0.165, ry: 0.054, power: 2.4, topPinch: 0.88 },
          { z: -0.04, yCenter: wheelR + 0.41, rx: 0.135, ry: 0.046, power: 2.3, topPinch: 0.85 },
        ],
        18
      ),
      seatMat
    );
    seatMesh.castShadow = true;
    chassisGroup.add(seatMesh);

    const grabRail = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.016, 8, 16, Math.PI), chromeMat);
    grabRail.rotation.x = Math.PI / 2;
    grabRail.rotation.z = Math.PI;
    grabRail.position.set(0, wheelR + 0.49, -0.58);
    chassisGroup.add(grabRail);

    seatY = wheelR + 0.46;
    seatZ = -0.18;
  } else {
    const tankStations: LoftStationZ[] =
      bikeClass === 'muscle'
        ? [
            { z: -0.06, yCenter: wheelR + 0.39, rx: 0.085, ry: 0.065, power: 2.2 },
            { z: 0.08, yCenter: wheelR + 0.45, rx: 0.175, ry: 0.115, power: 2.2, topPinch: 0.82 },
            { z: 0.24, yCenter: wheelR + 0.48, rx: 0.215, ry: 0.135, power: 2.2, topPinch: 0.8 },
            { z: 0.39, yCenter: wheelR + 0.45, rx: 0.17, ry: 0.11, power: 2.2, topPinch: 0.84 },
            { z: 0.47, yCenter: wheelR + 0.41, rx: 0.08, ry: 0.055, power: 2.0 },
          ]
        : bikeClass === 'sport'
        ? [
            { z: -0.08, yCenter: wheelR + 0.42, rx: 0.095, ry: 0.075, power: 2.3 },
            { z: 0.06, yCenter: wheelR + 0.48, rx: 0.165, ry: 0.125, power: 2.4, topPinch: 0.78 },
            { z: 0.22, yCenter: wheelR + 0.5, rx: 0.195, ry: 0.14, power: 2.5, topPinch: 0.76 },
            { z: 0.36, yCenter: wheelR + 0.47, rx: 0.15, ry: 0.11, power: 2.3, topPinch: 0.8 },
            { z: 0.43, yCenter: wheelR + 0.44, rx: 0.075, ry: 0.055, power: 2.1 },
          ]
        : [
            { z: -0.08, yCenter: wheelR + 0.4, rx: 0.095, ry: 0.072, power: 2.4 },
            { z: 0.07, yCenter: wheelR + 0.46, rx: 0.16, ry: 0.118, power: 2.5, topPinch: 0.84 },
            { z: 0.22, yCenter: wheelR + 0.475, rx: 0.175, ry: 0.125, power: 2.5, topPinch: 0.84 },
            { z: 0.36, yCenter: wheelR + 0.45, rx: 0.135, ry: 0.098, power: 2.4, topPinch: 0.86 },
            { z: 0.42, yCenter: wheelR + 0.41, rx: 0.075, ry: 0.055, power: 2.1 },
          ];

    const tank = new THREE.Mesh(buildLoftedBody(tankStations, 22), paintMat);
    tank.castShadow = true;
    chassisGroup.add(tank);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.016, 14), chromeMat);
    cap.position.set(0, wheelR + (bikeClass === 'muscle' ? 0.61 : 0.595), 0.21);
    cap.rotation.x = -0.12;
    chassisGroup.add(cap);

    if (bikeClass === 'city') {
      [-1, 1].forEach((side) => {
        const shroud = new THREE.Mesh(
          buildLoftedBody(
            [
              { z: 0.16, yCenter: wheelR + 0.36, rx: 0.025, ry: 0.09, power: 2.4 },
              { z: 0.32, yCenter: wheelR + 0.37, rx: 0.032, ry: 0.11, power: 2.4 },
              { z: 0.46, yCenter: wheelR + 0.39, rx: 0.016, ry: 0.055, power: 2.2 },
            ],
            12
          ),
          paintMat
        );
        shroud.position.x = side * 0.175;
        shroud.rotation.y = side * -0.18;
        chassisGroup.add(shroud);
      });
    }

    if (bikeClass === 'sport') {
      const noseFairing = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: 0.22, yCenter: wheelR + 0.4, rx: 0.195, ry: 0.15, power: 2.4, topPinch: 0.82 },
            { z: 0.42, yCenter: wheelR + 0.43, rx: 0.205, ry: 0.155, power: 2.5, topPinch: 0.78 },
            { z: 0.6, yCenter: wheelR + 0.44, rx: 0.155, ry: 0.115, power: 2.4, topPinch: 0.75 },
            { z: 0.72, yCenter: wheelR + 0.42, rx: 0.08, ry: 0.055, power: 2.2 },
          ],
          22
        ),
        paintMat
      );
      noseFairing.castShadow = true;
      chassisGroup.add(noseFairing);

      const bellyPan = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.12, yCenter: wheelR + 0.08, rx: 0.14, ry: 0.11, power: 2.4, bottomFlat: 0.6 },
            { z: 0.22, yCenter: wheelR + 0.15, rx: 0.175, ry: 0.16, power: 2.4, bottomFlat: 0.65 },
            { z: 0.48, yCenter: wheelR + 0.24, rx: 0.15, ry: 0.13, power: 2.4 },
            { z: 0.56, yCenter: wheelR + 0.3, rx: 0.075, ry: 0.06, power: 2.2 },
          ],
          18
        ),
        paintMat
      );
      bellyPan.castShadow = true;
      chassisGroup.add(bellyPan);

      [-1, 1].forEach((side) => {
        const wing = new THREE.Mesh(
          buildLoftedBody(
            [
              { z: 0.44, yCenter: wheelR + 0.4, rx: 0.06, ry: 0.01, power: 2.6 },
              { z: 0.56, yCenter: wheelR + 0.41, rx: 0.05, ry: 0.008, power: 2.6 },
            ],
            10
          ),
          carbonMat
        );
        wing.position.x = side * 0.21;
        wing.rotation.z = side * -0.16;
        chassisGroup.add(wing);
      });

      const windscreen = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.175, 0.26, 16, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
        new THREE.MeshPhysicalMaterial({
          color: 0x090d16,
          roughness: 0.04,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.76,
          side: THREE.DoubleSide,
        })
      );
      windscreen.position.set(0, wheelR + 0.62, 0.46);
      windscreen.rotation.x = 0.62;
      chassisGroup.add(windscreen);
    }

    const seatStations: LoftStationZ[] =
      bikeClass === 'starter'
        ? [
            { z: -0.6, yCenter: wheelR + 0.44, rx: 0.115, ry: 0.044, power: 2.5, topPinch: 0.9 },
            { z: -0.32, yCenter: wheelR + 0.43, rx: 0.135, ry: 0.046, power: 2.4, topPinch: 0.88 },
            { z: -0.04, yCenter: wheelR + 0.42, rx: 0.115, ry: 0.04, power: 2.3, topPinch: 0.86 },
          ]
        : bikeClass === 'muscle'
        ? [
            { z: -0.5, yCenter: wheelR + 0.41, rx: 0.115, ry: 0.048, power: 2.3, topPinch: 0.85 },
            { z: -0.26, yCenter: wheelR + 0.37, rx: 0.165, ry: 0.048, power: 2.4, topPinch: 0.88 },
            { z: -0.04, yCenter: wheelR + 0.38, rx: 0.125, ry: 0.042, power: 2.3, topPinch: 0.85 },
          ]
        : [
            { z: -0.58, yCenter: wheelR + 0.51, rx: 0.105, ry: 0.038, power: 2.4, topPinch: 0.85 },
            { z: -0.36, yCenter: wheelR + 0.49, rx: 0.14, ry: 0.048, power: 2.4, topPinch: 0.86 },
            { z: -0.24, yCenter: wheelR + 0.42, rx: 0.145, ry: 0.046, power: 2.4, topPinch: 0.86 },
            { z: -0.05, yCenter: wheelR + 0.41, rx: 0.11, ry: 0.04, power: 2.3, topPinch: 0.85 },
          ];

    const seatMesh = new THREE.Mesh(buildLoftedBody(seatStations, 18), seatMat);
    seatMesh.castShadow = true;
    chassisGroup.add(seatMesh);

    if (bikeClass === 'starter') {
      // Classic Chrome Rear Cargo Rack / Grab Bar (Bagaj Demiri)
      [-0.12, 0.12].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.32, 8), chromeMat);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(rx, wheelR + 0.48, -0.68);
        chassisGroup.add(rail);
      });
      const rearLoop = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.01, 8, 14, Math.PI), chromeMat);
      rearLoop.rotation.x = Math.PI / 2;
      rearLoop.rotation.z = Math.PI;
      rearLoop.position.set(0, wheelR + 0.48, -0.84);
      chassisGroup.add(rearLoop);

      const rackBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.016, 0.018), chromeMat);
      rackBar.position.set(0, wheelR + 0.48, -0.72);
      chassisGroup.add(rackBar);
    }

    if (bikeClass === 'starter' || bikeClass === 'muscle') {
      const rearFender = new THREE.Mesh(
        new THREE.CylinderGeometry(
          wheelR + 0.042,
          wheelR + 0.042,
          rearTireThick * 1.5,
          18,
          1,
          true,
          -Math.PI * 0.65,
          Math.PI * 0.56
        ),
        bikeClass === 'starter' ? chromeMat : paintMat
      );
      rearFender.rotation.z = Math.PI / 2;
      rearFender.position.set(0, wheelR + 0.015, rearZ);
      chassisGroup.add(rearFender);
    } else {
      const tailCowl = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.84, yCenter: wheelR + 0.58, rx: 0.055, ry: 0.028, power: 2.3 },
            { z: -0.62, yCenter: wheelR + 0.52, rx: 0.125, ry: 0.062, power: 2.4, topPinch: 0.82 },
            { z: -0.3, yCenter: wheelR + 0.43, rx: 0.145, ry: 0.068, power: 2.4, topPinch: 0.85 },
          ],
          18
        ),
        paintMat
      );
      tailCowl.castShadow = true;
      chassisGroup.add(tailCowl);
    }

    seatY = bikeClass === 'muscle' ? wheelR + 0.41 : wheelR + 0.45;
    seatZ = -0.22;
  }

  // Racing / Flame Decal Striping
  const decalGroup = new THREE.Group();
  const centerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.36), decalMat);
  centerStripe.position.set(0, wheelR + 0.61, 0.21);
  centerStripe.rotation.x = -0.14;
  decalGroup.add(centerStripe);

  [-0.15, 0.15].forEach((xOff) => {
    const sideAccent = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.038, 0.32), decalMat);
    sideAccent.position.set(xOff, wheelR + 0.47, bikeClass === 'scooter' ? -0.36 : 0.18);
    decalGroup.add(sideAccent);
  });
  chassisGroup.add(decalGroup);

  // Curved TubeGeometry Exhaust Headers + Tapered Mufflers + Heat Collar + Flame Tip
  const blueHeatMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.16,
    metalness: 0.94,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const buildExhaustSide = (side: -1 | 1) => {
    const g = new THREE.Group();
    const headerPts =
      bikeClass === 'scooter'
        ? [
            new THREE.Vector3(side * 0.11, wheelR + 0.04, -0.15),
            new THREE.Vector3(side * 0.19, wheelR + 0.02, -0.36),
            new THREE.Vector3(side * 0.205, wheelR + 0.08, -0.52),
          ]
        : [
            new THREE.Vector3(side * 0.09, wheelR + 0.19, 0.18),
            new THREE.Vector3(side * 0.155, wheelR + 0.02, 0.12),
            new THREE.Vector3(side * 0.175, wheelR - 0.01, -0.18),
            new THREE.Vector3(side * 0.19, wheelR + 0.07, -0.4),
          ];
    const headerCurve = new THREE.CatmullRomCurve3(headerPts);
    const header = new THREE.Mesh(
      new THREE.TubeGeometry(headerCurve, 16, 0.024, 10, false),
      chromeMat
    );
    header.castShadow = true;
    g.add(header);

    const muffRotX = Math.PI / 2 - (bikeClass === 'muscle' || bikeClass === 'starter' ? 0.05 : 0.24);
    const muffPosY = wheelR + (bikeClass === 'muscle' || bikeClass === 'starter' ? 0.08 : 0.15);

    const muffler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.042, 0.48, 16),
      bikeClass === 'starter' ? matteBlackMat : chromeMat
    );
    muffler.rotation.x = muffRotX;
    muffler.position.set(side * 0.205, muffPosY, -0.6);
    muffler.castShadow = true;
    g.add(muffler);

    const clampBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.061, 0.061, 0.036, 16),
      carbonMat
    );
    clampBand.rotation.x = muffRotX;
    clampBand.position.set(side * 0.205, muffPosY, -0.6);
    g.add(clampBand);

    const blueCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.063, 0.063, 0.075, 16),
      blueHeatMat
    );
    blueCollar.rotation.x = muffRotX;
    blueCollar.position.set(
      side * 0.205,
      muffPosY + (bikeClass === 'muscle' || bikeClass === 'starter' ? 0.01 : 0.045),
      -0.79
    );
    g.add(blueCollar);

    const endCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.058, 0.06, 14),
      carbonMat
    );
    endCap.rotation.x = muffRotX;
    endCap.position.set(
      side * 0.205,
      muffPosY + (bikeClass === 'muscle' || bikeClass === 'starter' ? 0.012 : 0.058),
      -0.84
    );
    g.add(endCap);

    const bore = new THREE.Mesh(
      new THREE.CircleGeometry(0.032, 12),
      new THREE.MeshBasicMaterial({ color: 0x020617 })
    );
    bore.rotation.x = Math.PI + (bikeClass === 'muscle' || bikeClass === 'starter' ? 0.05 : 0.24);
    bore.position.set(
      side * 0.205,
      muffPosY + (bikeClass === 'muscle' || bikeClass === 'starter' ? 0.014 : 0.066),
      -0.872
    );
    g.add(bore);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.24, 10), flameMat);
    flame.rotation.x = -Math.PI / 2 + (bikeClass === 'muscle' || bikeClass === 'starter' ? 0.05 : 0.24);
    flame.position.set(
      side * 0.205,
      muffPosY + (bikeClass === 'muscle' || bikeClass === 'starter' ? 0.016 : 0.088),
      -0.98
    );
    flame.visible = false;
    g.add(flame);

    chassisGroup.add(g);
    return { group: g, header, muffler, blueCollar, flame };
  };

  const rightExhaust = buildExhaustSide(1);
  const leftExhaust = buildExhaustSide(-1);

  // Integrated LED Taillight & Turkish TR License Plate
  const taillightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.042), taillightMat);
  taillightMesh.position.set(0, wheelR + 0.52, rearZ - 0.16);
  chassisGroup.add(taillightMesh);

  const plateMat = new THREE.MeshStandardMaterial({
    map: createPlateTexture(),
    roughness: 0.35,
    metalness: 0.1,
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.015), plateMat);
  plate.position.set(0, wheelR + 0.36, rearZ - 0.19);
  plate.rotation.x = 0.26;
  chassisGroup.add(plate);

  const riderSeatAnchor = new THREE.Object3D();
  riderSeatAnchor.position.set(0, seatY, seatZ);
  chassisGroup.add(riderSeatAnchor);

  const ridePose: RidePoseStyle =
    bikeClass === 'scooter'
      ? 'scooter'
      : bikeClass === 'sport'
      ? 'sport'
      : bikeClass === 'muscle'
      ? 'cruiser'
      : bikeClass === 'starter'
      ? 'upright'
      : 'city';

  const applyMods = (mods: BikeMods) => {
    paintMat.color.set(mods.paintColor);
    seatMat.color.set(mods.seatColor);
    rimMat.color.set(mods.rimType === 'gold' ? '#eab308' : mods.rimColor);

    rimStyleGroups.classic.forEach((g) => (g.visible = mods.rimType === 'classic'));
    rimStyleGroups.sport.forEach((g) => (g.visible = mods.rimType === 'sport'));
    rimStyleGroups.gold.forEach((g) => (g.visible = mods.rimType === 'gold'));

    mirrorsGroup.visible = mods.mirrorType !== 'none';
    roundMirrors.forEach((m) => (m.visible = mods.mirrorType === 'round'));
    sportMirrors.forEach((m) => (m.visible = mods.mirrorType === 'sport'));

    leftExhaust.group.visible = mods.exhaustType === 'dual';
    leftExhaust.blueCollar.visible = false;
    rightExhaust.blueCollar.visible = mods.exhaustType === 'titanium';
    rightExhaust.muffler.material =
      mods.exhaustType === 'titanium'
        ? titaniumMat
        : bikeClass === 'starter'
        ? matteBlackMat
        : chromeMat;
    rightExhaust.muffler.scale.set(
      mods.exhaustType === 'titanium' ? 1.18 : 1,
      1,
      mods.exhaustType === 'titanium' ? 1.18 : 1
    );

    decalGroup.visible = mods.decalType !== 'none';
    decalMat.color.set(mods.decalType === 'flame' ? '#f97316' : '#fef08a');

    caliperMat.color.set(
      mods.brakeLevel > 0 || bikeClass === 'sport' || bikeClass === 'muscle'
        ? 0xdc2626
        : 0x475569
    );
  };

  const updateSuspension = (frontComp: number, rearComp: number) => {
    // 1. Telescopic front fork slider travel along rake axis
    frontLowerAssembly.position.set(
      0,
      frontComp * Math.cos(forkRake),
      frontComp * Math.sin(forkRake)
    );
    const gaiterScaleY = Math.max(0.55, Math.min(1.22, 1 - frontComp * 4.2));
    for (const g of forkGaiters) {
      g.scale.set(1 + frontComp * 1.1, gaiterScaleY, 1 + frontComp * 1.1);
    }

    // 2. Pivoting rear swingarm around frame pivot
    const swingAngle = rearComp * 1.55;
    rearSwingarmGroup.rotation.x = swingAngle;

    // 3. Helical Coilover Amortisörs visibly compress & tilt between chassis and swingarm
    const coilScaleY = Math.max(0.62, Math.min(1.22, 1 - rearComp * 2.8));
    for (const sh of rearShockAnimators) {
      sh.coil.scale.set(1 + rearComp * 0.45, coilScaleY, 1 + rearComp * 0.45);
      sh.lowerBody.position.y = sh.baseLowerY + rearComp * 0.65;
      sh.group.rotation.x = sh.baseTiltX + rearComp * 0.55;
    }
  };

  const setLights = (headlightOn: boolean, braking: boolean, xenon: boolean) => {
    headlightMat.emissive.set(xenon ? 0xbae6fd : 0xfef08a);
    headlightMat.emissiveIntensity = headlightOn ? 2.5 : 0.15;
    drlMat.emissiveIntensity = headlightOn ? 1.8 : 0.4;
    if (enableSpotLight) {
      headlightSpot.color.set(xenon ? 0xe0f2fe : 0xfffbeb);
      headlightSpot.intensity = headlightOn ? 6.0 : 0;
    }
    taillightMat.emissiveIntensity = braking ? 3.0 : headlightOn ? 0.95 : 0.25;
  };

  const setBackfire = (intensity: number) => {
    const show = intensity > 0.05;
    rightExhaust.flame.visible = show;
    leftExhaust.flame.visible = show && leftExhaust.group.visible;
    if (show) {
      flameMat.opacity = Math.min(0.95, intensity);
      const s = 0.75 + intensity * 0.55;
      rightExhaust.flame.scale.set(s, s, s);
      leftExhaust.flame.scale.set(s, s, s);
    }
  };

  applyMods(initialMods);

  return {
    root,
    chassisGroup,
    forkGroup,
    frontWheel,
    rearWheel,
    riderSeatAnchor,
    headlightMesh,
    headlightSpot,
    taillightMesh,
    ridePose,
    wheelRadius: wheelR,
    applyMods,
    updateSuspension,
    setLights,
    setBackfire,
    dispose: () => {
      riderSeatAnchor.clear();
      disposeRigObject(root, contactTex);
    },
  };
}

