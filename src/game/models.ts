import * as THREE from 'three';
import {
  getSharedBrakeDiscTexture,
  getSharedCarbonTexture,
  getSharedFabricBumpTexture,
  getSharedFaceTexture,
  getSharedHairTexture,
  getSharedKaraCemilFaceTexture,
  getSharedKaraCemilLeatherTexture,
  getSharedKaraCemilShirtTexture,
  getSharedNpcFaceTexture,
  getSharedReisFaceTexture,
  getSharedReisFadeTexture,
  getSharedTireBumpTexture,
} from './textures';
import { normalizePlateText } from './config';
import { BikeModelId, BikeMods, ClothingConfig, MotorcycleClass } from './types';

export type RidePoseStyle =
  | 'retro_scooter'
  | 'scooter'
  | 'commuter'
  | 'naked'
  | 'sport'
  | 'superbike'
  | 'upright'
  | 'city'
  | 'cruiser'
  | 'motocross'
  | 'tuck';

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
function buildTireGeometry(outerRadius: number, halfWidth: number, radialSegs = 26): THREE.BufferGeometry {
  const rimR = outerRadius * 0.62;
  const beadR = rimR * 0.95;
  const shoulderR = rimR + (outerRadius - rimR) * 0.56;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(beadR, -halfWidth * 0.64),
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
    new THREE.Vector2(beadR, halfWidth * 0.64),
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
  aimArmsToGrips: (
    leftTargetWorld: THREE.Vector3,
    rightTargetWorld: THREE.Vector3,
    leftGripAxisWorld?: THREE.Vector3,
    rightGripAxisWorld?: THREE.Vector3
  ) => void;
  animate: (
    dt: number,
    state:
      | 'idle'
      | 'walk'
      | 'run'
      | 'jump'
      | 'ride'
      | 'pillion'
      | 'fall'
      | 'stagger'
      | 'getup'
      | 'guard'
      | 'sit'
      | 'sleep'
      | 'punch'
      | 'kick'
      | 'mount'
      | 'dismount'
      | 'toss'
      | 'turn'
      | 'standup'
      | 'talk'
      | 'door',
    speedFactor: number,
    leanRad: number,
    wheelieRad: number,
    rideStyle?: RidePoseStyle,
    attackProgress?: number,
    attackVariant?: number
  ) => void;
  setSmoking?: (active: boolean, smokingTimeSec?: number, burnProgress?: number) => void;
  setSmokingState?: (state: {
    active: boolean;
    smokingTimeSec: number;
    burnProgress: number;
    inhaleHold: boolean;
    exhaleActive: boolean;
    lightingActive: boolean;
    blowRingPulse: number;
    ashFlickPulse: number;
    charge: number;
  }) => void;
  getCigaretteTipWorld?: (out: THREE.Vector3) => boolean;
  getMouthWorld?: (out: THREE.Vector3) => boolean;
  getLighterFlameWorld?: (out: THREE.Vector3) => boolean;
  isSmokingExhalePhase?: () => boolean;
  isSmokingInhalePhase?: () => boolean;
  isSmokingLightingPhase?: () => boolean;
  consumeAshFlickEvent?: () => boolean;
  dispose: () => void;
}

export interface NpcAppearanceOptions {
  faceVariant?: number;
  skinColor?: string;
  hairColor?: string;
  hairStyle?: 'fade' | 'buzz' | 'wavy' | 'cap' | 'ponytail';
  capColor?: string;
  heightScale?: number;
  buildScale?: number;
  sunglasses?: boolean;
  isFemale?: boolean;
}

const _ikLocal = new THREE.Vector3();
const _ikLocalR = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikU = new THREE.Vector3();
const _ikN = new THREE.Vector3();
const _ikX = new THREE.Vector3();
const _ikY = new THREE.Vector3();
const _ikZ = new THREE.Vector3();
const _ikMat = new THREE.Matrix4();
const _ikHandX = new THREE.Vector3();
const _ikHandY = new THREE.Vector3();
const _ikHandZ = new THREE.Vector3();
const _ikForearmDir = new THREE.Vector3();
const _ikWorldToElbow = new THREE.Matrix4();
const _ikHandMat = new THREE.Matrix4();
const _ikTorsoInv = new THREE.Matrix4();
const _smokeWorldUp = new THREE.Vector3(0, 1, 0);
const _smokeMouthWorld = new THREE.Vector3();
const _smokeHeadQuat = new THREE.Quaternion();
const _smokeCigDir = new THREE.Vector3();
const _smokeCigX = new THREE.Vector3();
const _smokeCigZ = new THREE.Vector3();
const _smokeCigMat = new THREE.Matrix4();
const _smokeBlendPos = new THREE.Vector3();
const _smokeBlendDir = new THREE.Vector3();
const _smokeWristQuat = new THREE.Quaternion();
const _smokeHeadRight = new THREE.Vector3();
const _smokeHeadUp = new THREE.Vector3();
const _smokeHeadFwd = new THREE.Vector3();
const _smokeTorsoQuat = new THREE.Quaternion();
const _smokeTorsoRight = new THREE.Vector3();
const _smokeTorsoUp = new THREE.Vector3();
const _smokeTorsoFwd = new THREE.Vector3();
const _smokeHoldWristPos = new THREE.Vector3();
const _smokeDrawWristPos = new THREE.Vector3();
const _smokeHoldHandQuat = new THREE.Quaternion();
const _smokeDrawHandQuat = new THREE.Quaternion();
const _smokeHoldShQ = new THREE.Quaternion();
const _smokeDrawShQ = new THREE.Quaternion();
const _smokeHoldWrQ = new THREE.Quaternion();
const _smokeDrawWrQ = new THREE.Quaternion();
const _smokeHandZ = new THREE.Vector3();
const _smokeHandY = new THREE.Vector3();
const _smokeHandX = new THREE.Vector3();
const _smokeHandMat = new THREE.Matrix4();
const _smokeFlickQuat = new THREE.Quaternion();
const _smokeFlickEuler = new THREE.Euler();
const _smokePinchTarget = new THREE.Vector3();
const _smokePinchOffset = new THREE.Vector3();
const _smokeEmberWorld = new THREE.Vector3();
const _smokeLighterPos = new THREE.Vector3();
const _smokeLighterWrist = new THREE.Vector3();
const _smokeLighterQuat = new THREE.Quaternion();
const _smokeLighterX = new THREE.Vector3();
const _smokeLighterZ = new THREE.Vector3();
const _smokeLighterMat = new THREE.Matrix4();
const _smokeFlameOffset = new THREE.Vector3();
const _smokeElbowPole = new THREE.Vector3();
const _smokeCigLocalDir = new THREE.Vector3(0, 0.05, -0.9987).normalize();
const _smokeCigLocalZ = new THREE.Vector3().crossVectors(_smokeCigLocalDir, new THREE.Vector3(1, 0, 0)).normalize();
const _smokeCigLocalX = new THREE.Vector3().crossVectors(_smokeCigLocalDir, _smokeCigLocalZ).normalize();
const _smokeCigLocalQuat = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(_smokeCigLocalX, _smokeCigLocalDir, _smokeCigLocalZ)
);
const _smokeCigPinchLocal = new THREE.Vector3(0.0165, -0.062, 0.014);
const _smokeCigPinchOnY = 0.034; // Right behind gold ring: orange filter (0..0.028) exits palm side, ember exits knuckle side
const _smokeCigLocalPos = _smokeCigPinchLocal.clone().addScaledVector(_smokeCigLocalDir, -_smokeCigPinchOnY);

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
      if (mesh.geometry && !mesh.geometry.userData?.shared) geometries.add(mesh.geometry);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        if (!m.userData?.shared) materials.add(m);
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

function drawPlateCanvas(canvas: HTMLCanvasElement, plateText?: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const cleaned = normalizePlateText(plateText);

  // Split Turkish format cleanly: leading 2-digit city code on top, remainder bold below
  const trW = 92;
  const maxTextW = w - 36 - trW - 28;
  const match = cleaned.match(/^(\d{2})\s*(.+)$/);

  // Crisp pure white reflective plate
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Bold embossed black plate frame
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, w - 18, h - 18);

  // Left blue Turkish TR strip
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(18, 18, trW, h - 36);

  // Crisp Turkish flag emblem (red rounded square + white crescent & star)
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(28, 34, 72, 48);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(58, 58, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(62, 58, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(73, 58, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Bold white TR letters
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TR', 18 + trW / 2, h - 78);

  const centerX = 18 + trW + (w - 36 - trW) / 2;

  if (match && match[2].trim().length > 0) {
    const topLine = match[1];
    const bottomLine = match[2].trim();

    // Ultra-bold city code on top
    ctx.fillStyle = '#000000';
    ctx.font = '900 112px "Arial Black", "Barlow Condensed", Impact, sans-serif';
    ctx.fillText(topLine, centerX, 110, maxTextW);

    // Crisp divider line
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(140, 172, w - 178, 8);

    // Huge ultra-bold bottom letters/numbers (always fits cleanly)
    const bottomFontSize =
      bottomLine.length <= 5 ? 148 : bottomLine.length <= 7 ? 122 : bottomLine.length <= 9 ? 98 : 84;
    ctx.fillStyle = '#000000';
    ctx.font = `900 ${bottomFontSize}px "Arial Black", "Barlow Condensed", Impact, sans-serif`;
    ctx.fillText(bottomLine, centerX, 276, maxTextW);
  } else {
    // Custom word plate (e.g. MAHALLE): center boldly across full plate height
    const singleSize =
      cleaned.length <= 5 ? 156 : cleaned.length <= 7 ? 124 : cleaned.length <= 9 ? 98 : 80;
    ctx.fillStyle = '#000000';
    ctx.font = `900 ${singleSize}px "Arial Black", "Barlow Condensed", Impact, sans-serif`;
    ctx.fillText(cleaned, centerX, h / 2 + 6, maxTextW);
  }
}

function createPlateTexture(plateText?: string): { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 384;
  drawPlateCanvas(canvas, plateText);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return { tex, canvas };
}

interface LiveDashboardController {
  tex: THREE.CanvasTexture;
  update: (
    speedKmh: number,
    rpmRatio: number,
    gear: number,
    fuelPct: number,
    headlightOn: boolean,
    leftSignalLit: boolean,
    rightSignalLit: boolean,
    force?: boolean
  ) => void;
}

function createLiveDashboard(
  style: 'analog_retro' | 'analog_speedo' | 'analog_tacho' | 'tft' = 'tft',
  accentHex = '#38bdf8'
): LiveDashboardController {
  const isRound = style !== 'tft';
  const canvas = document.createElement('canvas');
  canvas.width = isRound ? 256 : 384;
  canvas.height = isRound ? 256 : 192;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;

  let lastKey = '';
  let lastSignalsKey = '';
  let lastRedrawMs = 0;

  const drawTurnArrow = (
    cx: number,
    cy: number,
    dir: -1 | 1,
    lit: boolean,
    w: number,
    h: number
  ) => {
    if (!ctx) return;
    ctx.save();
    // High-contrast telltale housing pod
    const padX = 8;
    const padY = 6;
    const bx = cx - w / 2 - padX;
    const by = cy - h / 2 - padY;
    const bw = w + padX * 2;
    const bh = h + padY * 2;
    ctx.fillStyle = lit ? '#052e16' : '#0b1220';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(bx, by, bw, bh, 10);
    } else {
      const r = Math.min(10, bw * 0.5, bh * 0.5);
      ctx.moveTo(bx + r, by);
      ctx.lineTo(bx + bw - r, by);
      ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
      ctx.lineTo(bx + bw, by + bh - r);
      ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
      ctx.lineTo(bx + r, by + bh);
      ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
      ctx.lineTo(bx, by + r);
      ctx.quadraticCurveTo(bx, by, bx + r, by);
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = lit ? '#4ade80' : '#1e293b';
    ctx.lineWidth = lit ? 3.5 : 2;
    ctx.stroke();

    if (lit) {
      ctx.shadowColor = '#4ade80';
      ctx.shadowBlur = 18;
    }
    const hw = w * 0.48;
    const hh = h * 0.48;
    const stemH = hh * 0.44;
    ctx.fillStyle = lit ? '#22c55e' : '#14532d';
    ctx.beginPath();
    ctx.moveTo(cx + dir * hw, cy);
    ctx.lineTo(cx, cy - hh);
    ctx.lineTo(cx, cy - stemH);
    ctx.lineTo(cx - dir * hw, cy - stemH);
    ctx.lineTo(cx - dir * hw, cy + stemH);
    ctx.lineTo(cx, cy + stemH);
    ctx.lineTo(cx, cy + hh);
    ctx.closePath();
    ctx.fill();

    if (lit) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#dcfce7';
      const innerScale = 0.56;
      const ihw = hw * innerScale;
      const ihh = hh * innerScale;
      const istemH = stemH * innerScale;
      ctx.beginPath();
      ctx.moveTo(cx + dir * ihw, cy);
      ctx.lineTo(cx, cy - ihh);
      ctx.lineTo(cx, cy - istemH);
      ctx.lineTo(cx - dir * ihw, cy - istemH);
      ctx.lineTo(cx - dir * ihw, cy + istemH);
      ctx.lineTo(cx, cy + istemH);
      ctx.lineTo(cx, cy + ihh);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  const draw = (
    speedKmh: number,
    rpmRatio: number,
    gear: number,
    fuelPct: number,
    headlightOn: boolean,
    leftSignalLit: boolean,
    rightSignalLit: boolean
  ) => {
    if (!ctx) return;
    ctx.save();
    const scale = isRound ? 0.5 : 0.75; // 512x512 logical for round pods, 512x256 logical for TFT
    ctx.scale(scale, scale);
    const clampedRpm = THREE.MathUtils.clamp(rpmRatio, 0.06, 1.0);
    const clampedFuel = THREE.MathUtils.clamp(fuelPct, 0, 100);
    const clampedSpeed = Math.min(299, Math.max(0, Math.round(speedKmh)));
    const isNeutral = speedKmh < 2;

    if (style === 'analog_retro') {
      // Square 512x512 high-contrast classic retro speedometer for Mondial ZNU / Kuba Blueberry
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 512, 512);

      const cx = 256;
      const cy = 256;
      const r = 228;

      ctx.fillStyle = '#fefce8';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
      ctx.stroke();

      // Speed ticks 0..100 km/h across 252 deg sweep
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.8 + (i / 10) * Math.PI * 1.4;
        const innerR = i % 2 === 0 ? r - 44 : r - 28;
        ctx.strokeStyle = i >= 8 ? '#dc2626' : '#0f172a';
        ctx.lineWidth = i % 2 === 0 ? 9 : 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
        ctx.lineTo(cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14));
        ctx.stroke();

        if (i % 2 === 0) {
          const nr = r - 72;
          ctx.fillStyle = i >= 8 ? '#dc2626' : '#0f172a';
          ctx.font = 'bold 28px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(i * 10), cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
        }
      }

      // Digital Speed / Odometer window
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 84, cy + 56, 168, 56);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.strokeRect(cx - 84, cy + 56, 168, 56);
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(String(clampedSpeed).padStart(3, '0'), cx - 22, cy + 95);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('KM/SA', cx + 42, cy + 92);

      // Headlight jewel (no turn signals on dash)
      ctx.fillStyle = headlightOn ? '#0284c7' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(cx, cy - 72, 16, 0, Math.PI * 2);
      ctx.fill();

      // Fuel bar at bottom
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 64, cy + 132, 128, 22);
      ctx.fillStyle = clampedFuel < 20 ? '#ef4444' : clampedFuel < 40 ? '#f59e0b' : '#22c55e';
      ctx.fillRect(cx - 60, cy + 136, Math.round(120 * (clampedFuel / 100)), 14);

      // Sweeping needle
      const dialFrac = THREE.MathUtils.clamp(Math.max(speedKmh / 100, clampedRpm * 0.16), 0.01, 1.0);
      const needleAngle = Math.PI * 0.8 + dialFrac * Math.PI * 1.4;
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(needleAngle) * 26, cy - Math.sin(needleAngle) * 26);
      ctx.lineTo(cx + Math.cos(needleAngle) * (r - 36), cy + Math.sin(needleAngle) * (r - 36));
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'analog_speedo' || style === 'analog_tacho') {
      // Square 512x512 twin-pod analog gauges for YBR 125
      ctx.fillStyle = '#090e18';
      ctx.fillRect(0, 0, 512, 512);

      const cx = 256;
      const cy = 256;
      const r = 228;

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
      ctx.stroke();

      const steps = style === 'analog_tacho' ? 12 : 14;
      for (let i = 0; i <= steps; i++) {
        const a = Math.PI * 0.78 + (i / steps) * Math.PI * 1.44;
        const innerR = i % 2 === 0 ? r - 44 : r - 26;
        const isRed = style === 'analog_tacho' ? i >= 9 : i >= 12;
        ctx.strokeStyle = isRed ? '#ef4444' : '#e2e8f0';
        ctx.lineWidth = i % 2 === 0 ? 8 : 3.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
        ctx.lineTo(cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14));
        ctx.stroke();

        if (i % 2 === 0) {
          const nr = r - 72;
          ctx.fillStyle = isRed ? '#f87171' : '#f1f5f9';
          ctx.font = 'bold 26px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const label = style === 'analog_tacho' ? String(i) : String(i * 10);
          ctx.fillText(label, cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
        }
      }

      if (style === 'analog_speedo') {
        // Digital speed readout + high-visibility blinkers + headlight
        ctx.fillStyle = '#020617';
        ctx.fillRect(cx - 82, cy + 56, 164, 56);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3;
        ctx.strokeRect(cx - 82, cy + 56, 164, 56);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 38px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(String(clampedSpeed).padStart(3, '0'), cx - 18, cy + 98);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('KM', cx + 48, cy + 96);

        ctx.fillStyle = headlightOn ? '#38bdf8' : '#1e293b';
        ctx.beginPath();
        ctx.arc(cx, cy - 72, 15, 0, Math.PI * 2);
        ctx.fill();

        const spdFrac = THREE.MathUtils.clamp(speedKmh / 140, 0.01, 1.0);
        const needleAngle = Math.PI * 0.78 + spdFrac * Math.PI * 1.44;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(needleAngle) * 24, cy - Math.sin(needleAngle) * 24);
        ctx.lineTo(cx + Math.cos(needleAngle) * (r - 36), cy + Math.sin(needleAngle) * (r - 36));
        ctx.stroke();
      } else {
        // Right pod: Tachometer + Gear indicator + Fuel bar
        ctx.fillStyle = '#020617';
        ctx.fillRect(cx - 62, cy + 48, 124, 62);
        ctx.strokeStyle = isNeutral ? '#22c55e' : accentHex;
        ctx.lineWidth = 3;
        ctx.strokeRect(cx - 62, cy + 48, 124, 62);
        ctx.fillStyle = isNeutral ? '#4ade80' : '#fbbf24';
        ctx.font = 'bold 42px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(isNeutral ? 'N' : String(Math.max(1, Math.min(6, gear))), cx - 18, cy + 93);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('VİT', cx + 30, cy + 90);

        // Fuel bar
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx - 62, cy + 126, 124, 22);
        ctx.fillStyle = clampedFuel < 20 ? '#ef4444' : clampedFuel < 40 ? '#f59e0b' : '#22c55e';
        ctx.fillRect(cx - 58, cy + 130, Math.round(116 * (clampedFuel / 100)), 14);

        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('x1000 RPM', cx, cy - 72);

        const needleAngle = Math.PI * 0.78 + clampedRpm * Math.PI * 1.44;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(needleAngle) * 24, cy - Math.sin(needleAngle) * 24);
        ctx.lineTo(cx + Math.cos(needleAngle) * (r - 36), cy + Math.sin(needleAngle) * (r - 36));
        ctx.stroke();
      }

      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Full-color High-Contrast Live TFT Cockpit Cluster (512x256 logical -> 384x192 crisp canvas)
      ctx.fillStyle = '#040812';
      ctx.fillRect(0, 0, 512, 256);

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 496, 240);

      // Top live 14-segment glowing RPM tachometer (clean, no turn signal pods)
      const segs = 14;
      const activeSegs = Math.max(1, Math.round(clampedRpm * segs));
      for (let i = 0; i < segs; i++) {
        const sx = 96 + i * 23.2;
        const h = i < 4 ? 22 + i * 4 : 38;
        const lit = i < activeSegs;
        ctx.fillStyle = !lit
          ? '#111c33'
          : i >= 11
          ? '#ef4444'
          : i >= 8
          ? '#f59e0b'
          : accentHex;
        ctx.fillRect(sx, 60 - h, 17, h);
      }

      // Headlight High Beam badge
      ctx.fillStyle = headlightOn ? '#0284c7' : '#0f172a';
      ctx.fillRect(24, 86, 56, 36);
      ctx.fillStyle = headlightOn ? '#e0f2fe' : '#334155';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FAR', 52, 110);

      // Live Fuel Bar (bottom-left)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(24, 134, 56, 92);
      ctx.strokeStyle = clampedFuel < 20 ? '#ef4444' : '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 134, 56, 92);
      const fuelH = Math.round(78 * (clampedFuel / 100));
      ctx.fillStyle = clampedFuel < 20 ? '#ef4444' : clampedFuel < 40 ? '#f59e0b' : '#22c55e';
      ctx.fillRect(32, 220 - fuelH, 40, fuelH);

      // Center Live Digital Speed Box
      ctx.fillStyle = '#0b1222';
      ctx.fillRect(96, 76, 250, 150);
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(96, 76, 250, 150);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 88px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(clampedSpeed).padStart(3, '0'), 221, 168);

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('KM/SA', 221, 206);

      // Right Live Gear Indicator Box
      ctx.fillStyle = isNeutral ? '#052e16' : '#0f172a';
      ctx.fillRect(364, 76, 122, 102);
      ctx.strokeStyle = isNeutral ? '#22c55e' : accentHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(364, 76, 122, 102);
      ctx.fillStyle = isNeutral ? '#4ade80' : '#f8fafc';
      ctx.font = 'bold 68px monospace';
      ctx.fillText(isNeutral ? 'N' : String(Math.max(1, Math.min(6, gear))), 425, 150);

      // Status badges (ABS / TC)
      ctx.fillStyle = '#eab308';
      ctx.fillRect(364, 192, 56, 34);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(430, 192, 56, 34);
      ctx.fillStyle = '#090d16';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('ABS', 392, 215);
      ctx.fillText('TC', 458, 215);
    }
    ctx.restore();
    tex.needsUpdate = true;
  };

  draw(0, 0.08, 1, 100, true, false, false);

  return {
    tex,
    update: (speedKmh, rpmRatio, gear, fuelPct, headlightOn, leftSignalLit, rightSignalLit, force = false) => {
      const now = performance.now();
      const signalsKey = `${headlightOn ? 1 : 0}:${leftSignalLit ? 1 : 0}:${rightSignalLit ? 1 : 0}`;
      const signalChanged = signalsKey !== lastSignalsKey;
      if (!force && !signalChanged && now - lastRedrawMs < 55) return;
      const spd = Math.round(speedKmh);
      const rpmSeg = Math.round(THREE.MathUtils.clamp(rpmRatio, 0, 1) * 18);
      const fuelBin = Math.round(THREE.MathUtils.clamp(fuelPct, 0, 100) / 10);
      const key = `${spd}:${rpmSeg}:${gear}:${fuelBin}:${signalsKey}`;
      if (!force && key === lastKey) return;
      lastKey = key;
      lastSignalsKey = signalsKey;
      lastRedrawMs = now;
      draw(spd, rpmRatio, gear, fuelPct, headlightOn, leftSignalLit, rightSignalLit);
    },
  };
}

interface SharedNpcResources {
  geos: {
    shadowPlane: THREE.PlaneGeometry;
    pelvis: THREE.BufferGeometry;
    chest: THREE.BufferGeometry;
    belt: THREE.BufferGeometry;
    hoodCollar: THREE.TorusGeometry;
    hoodDrape: THREE.BufferGeometry;
    kangarooPocket: THREE.BufferGeometry;
    crewNeck: THREE.TorusGeometry;
    neck: THREE.BufferGeometry;
    head: THREE.BufferGeometry;
    hairCap: THREE.BufferGeometry;
    hairTop: THREE.BufferGeometry;
    deltoid: THREE.SphereGeometry;
    upperArm: THREE.BufferGeometry;
    elbowJoint: THREE.SphereGeometry;
    forearm: THREE.BufferGeometry;
    hand: THREE.BufferGeometry;
    thigh: THREE.BufferGeometry;
    kneeJoint: THREE.SphereGeometry;
    shin: THREE.BufferGeometry;
    sneakerUpper: THREE.BufferGeometry;
    shoeSole: THREE.BufferGeometry;
  };
  mats: {
    skin: THREE.MeshStandardMaterial;
    face: THREE.MeshStandardMaterial;
    sole: THREE.MeshStandardMaterial;
    hair: THREE.MeshStandardMaterial;
    trim: THREE.MeshStandardMaterial;
  };
}

let sharedNpcCache: SharedNpcResources | null = null;

function getSharedNpcResources(): SharedNpcResources {
  if (sharedNpcCache) return sharedNpcCache;
  const mark = <T extends THREE.BufferGeometry | THREE.Material>(obj: T): T => {
    obj.userData.shared = true;
    return obj;
  };
  const faceTex = getSharedFaceTexture();
  const hairTex = getSharedHairTexture();

  sharedNpcCache = {
    geos: {
      shadowPlane: mark(new THREE.PlaneGeometry(1.05, 1.05)),
      pelvis: mark(
        buildLoftedY(
          [
            { y: -0.09, zCenter: 0, rx: 0.09, rz: 0.075, power: 2.1 },
            { y: -0.02, zCenter: 0, rx: 0.155, rz: 0.105, power: 2.2 },
            { y: 0.07, zCenter: 0, rx: 0.152, rz: 0.102, power: 2.2 },
          ],
          12
        )
      ),
      chest: mark(
        buildLoftedY(
          [
            { y: -0.01, zCenter: 0.0, rx: 0.145, rz: 0.102, power: 2.3 },
            { y: 0.09, zCenter: 0.005, rx: 0.152, rz: 0.105, power: 2.3 },
            { y: 0.21, zCenter: 0.012, rx: 0.172, rz: 0.118, power: 2.4, frontScale: 0.96 },
            { y: 0.35, zCenter: 0.018, rx: 0.205, rz: 0.128, power: 2.5, frontScale: 0.92 },
            { y: 0.45, zCenter: 0.006, rx: 0.195, rz: 0.114, power: 2.3, frontScale: 0.9 },
            { y: 0.52, zCenter: -0.005, rx: 0.115, rz: 0.088, power: 2.1 },
            { y: 0.54, zCenter: -0.005, rx: 0.068, rz: 0.068, power: 2.0 },
          ],
          14
        )
      ),
      belt: mark(
        buildLoftedY(
          [
            { y: 0.0, zCenter: 0.002, rx: 0.158, rz: 0.11, power: 2.3 },
            { y: 0.05, zCenter: 0.002, rx: 0.156, rz: 0.108, power: 2.3 },
          ],
          12
        )
      ),
      hoodCollar: mark(new THREE.TorusGeometry(0.115, 0.036, 7, 14, Math.PI * 1.55)),
      hoodDrape: mark(
        buildLoftedBody(
          [
            { z: -0.175, yCenter: 0.41, rx: 0.065, ry: 0.032, power: 2.2 },
            { z: -0.125, yCenter: 0.46, rx: 0.11, ry: 0.045, power: 2.2 },
            { z: -0.055, yCenter: 0.49, rx: 0.115, ry: 0.04, power: 2.2 },
          ],
          10
        )
      ),
      kangarooPocket: mark(
        buildLoftedY(
          [
            { y: 0.065, zCenter: 0.095, rx: 0.115, rz: 0.032, power: 2.4 },
            { y: 0.195, zCenter: 0.108, rx: 0.088, rz: 0.026, power: 2.4 },
          ],
          10
        )
      ),
      crewNeck: mark(new THREE.TorusGeometry(0.084, 0.018, 6, 12)),
      neck: mark(
        buildLoftedY(
          [
            { y: -0.01, zCenter: -0.005, rx: 0.064, rz: 0.062, power: 2.0 },
            { y: 0.045, zCenter: 0.0, rx: 0.056, rz: 0.056, power: 2.0 },
            { y: 0.1, zCenter: 0.005, rx: 0.058, rz: 0.062, power: 2.0 },
          ],
          10
        )
      ),
      head: mark(
        buildLoftedY(
          [
            { y: 0.062, zCenter: 0.036, rx: 0.034, rz: 0.042, power: 2.0 },
            { y: 0.088, zCenter: 0.022, rx: 0.068, rz: 0.082, power: 2.1, frontScale: 0.85 },
            { y: 0.128, zCenter: 0.014, rx: 0.092, rz: 0.104, power: 2.1, frontScale: 0.92 },
            { y: 0.175, zCenter: 0.008, rx: 0.102, rz: 0.112, power: 2.0, frontScale: 0.95 },
            { y: 0.222, zCenter: 0.002, rx: 0.102, rz: 0.114, power: 2.0 },
            { y: 0.268, zCenter: -0.008, rx: 0.084, rz: 0.096, power: 2.0 },
            { y: 0.298, zCenter: -0.014, rx: 0.038, rz: 0.044, power: 2.0 },
          ],
          14
        )
      ),
      hairCap: mark(
        buildLoftedY(
          [
            { y: 0.175, zCenter: -0.018, rx: 0.102, rz: 0.104, power: 2.0 },
            { y: 0.222, zCenter: -0.008, rx: 0.107, rz: 0.118, power: 2.0 },
            { y: 0.268, zCenter: -0.005, rx: 0.092, rz: 0.104, power: 2.0 },
            { y: 0.305, zCenter: -0.006, rx: 0.046, rz: 0.055, power: 2.0 },
          ],
          12
        )
      ),
      hairTop: mark(
        buildLoftedBody(
          [
            { z: -0.08, yCenter: 0.278, rx: 0.072, ry: 0.024, power: 2.2 },
            { z: 0.01, yCenter: 0.295, rx: 0.082, ry: 0.032, power: 2.2, topPinch: 0.85 },
            { z: 0.085, yCenter: 0.282, rx: 0.068, ry: 0.028, power: 2.2, topPinch: 0.8 },
            { z: 0.115, yCenter: 0.268, rx: 0.036, ry: 0.014, power: 2.0 },
          ],
          10
        )
      ),
      deltoid: mark(new THREE.SphereGeometry(0.064, 8, 7)),
      upperArm: mark(
        buildLoftedY(
          [
            { y: -0.275, zCenter: 0, rx: 0.044, rz: 0.044, power: 2.0 },
            { y: -0.16, zCenter: 0.004, rx: 0.053, rz: 0.056, power: 2.0 },
            { y: -0.055, zCenter: 0.002, rx: 0.056, rz: 0.056, power: 2.0 },
            { y: 0.01, zCenter: 0, rx: 0.052, rz: 0.052, power: 2.0 },
          ],
          10
        )
      ),
      elbowJoint: mark(new THREE.SphereGeometry(0.044, 8, 6)),
      forearm: mark(
        buildLoftedY(
          [
            { y: -0.255, zCenter: 0, rx: 0.032, rz: 0.032, power: 2.0 },
            { y: -0.14, zCenter: 0.003, rx: 0.04, rz: 0.042, power: 2.0 },
            { y: -0.045, zCenter: 0.003, rx: 0.047, rz: 0.047, power: 2.0 },
            { y: 0.0, zCenter: 0, rx: 0.044, rz: 0.044, power: 2.0 },
          ],
          10
        )
      ),
      hand: mark(
        buildLoftedY(
          [
            { y: -0.072, zCenter: 0.004, rx: 0.025, rz: 0.034, power: 2.2 },
            { y: -0.028, zCenter: 0.003, rx: 0.033, rz: 0.04, power: 2.2 },
            { y: 0.012, zCenter: 0, rx: 0.029, rz: 0.031, power: 2.0 },
          ],
          8
        )
      ),
      thigh: mark(
        buildLoftedY(
          [
            { y: -0.39, zCenter: 0, rx: 0.06, rz: 0.062, power: 2.0 },
            { y: -0.24, zCenter: 0.006, rx: 0.074, rz: 0.078, power: 2.0 },
            { y: -0.09, zCenter: 0.005, rx: 0.086, rz: 0.088, power: 2.0 },
            { y: 0.01, zCenter: 0, rx: 0.084, rz: 0.084, power: 2.0 },
          ],
          10
        )
      ),
      kneeJoint: mark(new THREE.SphereGeometry(0.058, 8, 6)),
      shin: mark(
        buildLoftedY(
          [
            { y: -0.38, zCenter: 0, rx: 0.042, rz: 0.044, power: 2.0 },
            { y: -0.24, zCenter: -0.004, rx: 0.052, rz: 0.056, power: 2.0 },
            { y: -0.1, zCenter: -0.006, rx: 0.064, rz: 0.068, power: 2.0 },
            { y: 0.0, zCenter: 0, rx: 0.06, rz: 0.06, power: 2.0 },
          ],
          10
        )
      ),
      sneakerUpper: mark(
        buildLoftedBody(
          [
            { z: -0.095, yCenter: 0.055, rx: 0.042, ry: 0.048, power: 2.3 },
            { z: -0.03, yCenter: 0.062, rx: 0.049, ry: 0.056, power: 2.3 },
            { z: 0.04, yCenter: 0.045, rx: 0.051, ry: 0.038, power: 2.4, bottomFlat: 0.5 },
            { z: 0.115, yCenter: 0.034, rx: 0.046, ry: 0.025, power: 2.3, bottomFlat: 0.45 },
            { z: 0.145, yCenter: 0.025, rx: 0.028, ry: 0.015, power: 2.1, bottomFlat: 0.4 },
          ],
          10
        )
      ),
      shoeSole: mark(
        buildLoftedBody(
          [
            { z: -0.098, yCenter: 0.008, rx: 0.046, ry: 0.014, power: 3.2 },
            { z: 0.03, yCenter: 0.008, rx: 0.054, ry: 0.014, power: 3.2 },
            { z: 0.146, yCenter: 0.008, rx: 0.038, ry: 0.012, power: 2.6 },
          ],
          10
        )
      ),
    },
    mats: {
      skin: mark(new THREE.MeshStandardMaterial({ color: 0xe3b191, roughness: 0.56, metalness: 0.02 })),
      face: mark(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.52, metalness: 0.02 })),
      sole: mark(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78, metalness: 0.02 })),
      hair: mark(new THREE.MeshStandardMaterial({ map: hairTex, color: 0xffffff, roughness: 0.82, metalness: 0.04 })),
      trim: mark(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.52, metalness: 0.22 })),
    },
  };
  return sharedNpcCache;
}

// ============================================================================
// HUMAN CHARACTER BUILDER (Anatomical Lofted Meshes + Face/Fabric PBR Maps)
// ============================================================================

export function buildCharacterModel(
  initialClothing: ClothingConfig,
  contactTex: THREE.Texture,
  isNpc = false,
  npcAppearance?: NpcAppearanceOptions
): CharacterRig {
  const root = new THREE.Group();

  const npcRes = isNpc ? getSharedNpcResources() : null;

  const shadowPlane = new THREE.Mesh(
    npcRes ? npcRes.geos.shadowPlane : new THREE.PlaneGeometry(1.05, 1.05),
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: isNpc ? 0.45 : 0.64,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  shadowPlane.userData.keepWithModel = true;
  root.add(shadowPlane);

  const bodyPivot = new THREE.Group();
  if (isNpc && npcAppearance) {
    const hs = npcAppearance.heightScale ?? 1.0;
    const bs = npcAppearance.buildScale ?? 1.0;
    bodyPivot.scale.set(bs, hs, bs);
  }
  root.add(bodyPivot);

  const fabricBump = isNpc ? null : getSharedFabricBumpTexture();
  const faceTex = isNpc
    ? getSharedNpcFaceTexture(npcAppearance?.faceVariant ?? 0)
    : getSharedFaceTexture();
  const karaCemilFaceTex = isNpc ? null : getSharedKaraCemilFaceTexture();
  const karaCemilShirtTex = isNpc ? null : getSharedKaraCemilShirtTexture();
  const karaCemilLeatherTex = isNpc ? null : getSharedKaraCemilLeatherTexture();
  const hairTex = isNpc ? null : getSharedHairTexture();
  const reisFaceTex = isNpc ? null : getSharedReisFaceTexture();

  const skinMat =
    npcRes && !npcAppearance?.skinColor
      ? npcRes.mats.skin
      : new THREE.MeshStandardMaterial({
          color: npcAppearance?.skinColor ?? 0xcf9270,
          roughness: 0.64,
          metalness: 0.01,
        });
  const faceMat = isNpc
    ? new THREE.MeshStandardMaterial({
        map: faceTex,
        roughness: 0.62,
        metalness: 0.01,
      })
    : new THREE.MeshPhysicalMaterial({
        map: faceTex,
        roughness: 0.56,
        metalness: 0.01,
        clearcoat: 0.04,
        clearcoatRoughness: 0.78,
      });
  const jacketMat = isNpc
    ? new THREE.MeshStandardMaterial({
        color: initialClothing.jacketColor,
        roughness: 0.78,
        metalness: 0.04,
      })
    : new THREE.MeshPhysicalMaterial({
        color: initialClothing.jacketColor,
        bumpMap: fabricBump,
        bumpScale: 0.008,
        roughness: 0.72,
        metalness: 0.05,
        clearcoat: 0.08,
      });
  const innerShirtMat = isNpc
    ? jacketMat
    : new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        bumpMap: fabricBump,
        bumpScale: 0.005,
        roughness: 0.82,
        metalness: 0.02,
      });
  const karaCemilShirtMat = isNpc
    ? jacketMat
    : new THREE.MeshStandardMaterial({
        map: karaCemilShirtTex,
        color: 0xffffff,
        bumpMap: fabricBump,
        bumpScale: 0.004,
        roughness: 0.78,
        metalness: 0.02,
      });
  const karaCemilLeatherMat = isNpc
    ? jacketMat
    : new THREE.MeshPhysicalMaterial({
        map: karaCemilLeatherTex,
        color: 0xffffff,
        roughness: 0.44,
        metalness: 0.14,
        clearcoat: 0.18,
        clearcoatRoughness: 0.55,
      });
  const karaCemilRibMat = isNpc
    ? jacketMat
    : new THREE.MeshStandardMaterial({
        color: 0x1c1410,
        bumpMap: fabricBump,
        bumpScale: 0.012,
        roughness: 0.88,
        metalness: 0.04,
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
  const soleMat = npcRes
    ? npcRes.mats.sole
    : new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.78,
        metalness: 0.02,
      });
  const helmetMat = isNpc
    ? npcRes!.mats.trim
    : new THREE.MeshPhysicalMaterial({
        color: initialClothing.helmetColor,
        roughness: 0.14,
        metalness: 0.38,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      });
  const visorMat = isNpc
    ? npcRes!.mats.trim
    : new THREE.MeshPhysicalMaterial({
        color: 0x09111e,
        roughness: 0.05,
        metalness: 0.55,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
      });
  const hairMat =
    npcRes && !npcAppearance?.hairColor
      ? npcRes.mats.hair
      : new THREE.MeshStandardMaterial({
          map: !isNpc ? hairTex : null,
          bumpMap: isNpc ? null : fabricBump,
          bumpScale: 0.012,
          color: npcAppearance?.hairColor ?? initialClothing.hairColor ?? '#1c1511',
          roughness: isNpc ? 0.78 : 0.64,
          metalness: 0.08,
        });
  const trimMat = npcRes
    ? npcRes.mats.trim
    : new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.52,
        metalness: 0.22,
      });
  const metalMat = npcRes
    ? npcRes.mats.trim
    : new THREE.MeshStandardMaterial({
        color: 0xd1d5db,
        roughness: 0.2,
        metalness: 0.9,
      });
  const gloveMat = npcRes
    ? npcRes.mats.trim
    : new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        bumpMap: fabricBump,
        bumpScale: 0.006,
        roughness: 0.54,
        metalness: 0.14,
      });

  // --- ANATOMICAL PELVIS ---
  const pelvisGeo = npcRes
    ? npcRes.geos.pelvis
    : buildLoftedY(
        [
          { y: -0.09, zCenter: 0, rx: 0.09, rz: 0.075, power: 2.1 },
          { y: -0.02, zCenter: 0, rx: 0.155, rz: 0.105, power: 2.2 },
          { y: 0.07, zCenter: 0, rx: 0.152, rz: 0.102, power: 2.2 },
        ],
        18
      );
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.position.y = 0.88;
  pelvis.castShadow = !isNpc;
  bodyPivot.add(pelvis);

  // --- ANATOMICAL TORSO (V-Taper Waist -> Pectorals -> Deltoid Shoulders) ---
  const torso = new THREE.Group();
  torso.position.y = 0.92;
  bodyPivot.add(torso);

  const chestGeo = npcRes
    ? npcRes.geos.chest
    : buildLoftedY(
        [
          { y: -0.01, zCenter: 0.0, rx: 0.149, rz: 0.106, power: 2.3 },
          { y: 0.09, zCenter: 0.005, rx: 0.158, rz: 0.11, power: 2.3 },
          { y: 0.21, zCenter: 0.014, rx: 0.18, rz: 0.124, power: 2.45, frontScale: 0.96 },
          { y: 0.35, zCenter: 0.02, rx: 0.218, rz: 0.134, power: 2.55, frontScale: 0.92 },
          { y: 0.45, zCenter: 0.008, rx: 0.208, rz: 0.118, power: 2.35, frontScale: 0.9 },
          { y: 0.52, zCenter: -0.005, rx: 0.124, rz: 0.092, power: 2.15 },
          { y: 0.545, zCenter: -0.005, rx: 0.072, rz: 0.072, power: 2.0 },
        ],
        24
      );
  const chestMesh = new THREE.Mesh(chestGeo, jacketMat);
  chestMesh.castShadow = !isNpc;
  torso.add(chestMesh);

  // Classic brushed silver chain necklace ("gümüş kolye") draped cleanly outside chest/collar surface
  if (!isNpc) {
    const chainMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8edf3,
      roughness: 0.16,
      metalness: 0.96,
      clearcoat: 0.45,
    });
    const chestProfile: Array<{ y: number; zc: number; rx: number; rz: number; p: number; fs: number }> = [
      { y: 0.35, zc: 0.02, rx: 0.218, rz: 0.134, p: 2.55, fs: 0.92 },
      { y: 0.45, zc: 0.008, rx: 0.208, rz: 0.118, p: 2.35, fs: 0.9 },
      { y: 0.52, zc: -0.005, rx: 0.124, rz: 0.092, p: 2.15, fs: 1.0 },
      { y: 0.545, zc: -0.005, rx: 0.072, rz: 0.072, p: 2.0, fs: 1.0 },
    ];
    const sampleChestZ = (y: number, x: number, frontSide: boolean) => {
      let lo = chestProfile[0];
      let hi = chestProfile[chestProfile.length - 1];
      for (let k = 0; k < chestProfile.length - 1; k++) {
        if (y >= chestProfile[k].y && y <= chestProfile[k + 1].y) {
          lo = chestProfile[k];
          hi = chestProfile[k + 1];
          break;
        }
      }
      const t = THREE.MathUtils.clamp((y - lo.y) / Math.max(0.001, hi.y - lo.y), 0, 1);
      const zc = THREE.MathUtils.lerp(lo.zc, hi.zc, t);
      const rx = THREE.MathUtils.lerp(lo.rx, hi.rx, t) * (frontSide ? THREE.MathUtils.lerp(lo.fs, hi.fs, t) : 1);
      const rz = THREE.MathUtils.lerp(lo.rz, hi.rz, t);
      const p = THREE.MathUtils.lerp(lo.p, hi.p, t);
      const xn = THREE.MathUtils.clamp(Math.abs(x) / Math.max(0.01, rx), 0, 0.995);
      const rem = Math.max(0, 1 - Math.pow(xn, p));
      const dz = rz * Math.pow(rem, 1 / p);
      return zc + (frontSide ? dz : -dz);
    };

    const chainPts: THREE.Vector3[] = [];
    const chainSegs = 28;
    for (let i = 0; i <= chainSegs; i++) {
      const a = (i / chainSegs) * Math.PI * 2;
      const cz = Math.cos(a);
      const sx = Math.sin(a);
      const front = Math.max(0, cz);
      const y = 0.542 - Math.pow(front, 1.35) * 0.145;
      const halfWidth = THREE.MathUtils.lerp(0.078, 0.088, Math.sin(Math.min(Math.PI, Math.abs(a))));
      const x = sx * halfWidth;
      const isFront = cz >= 0;
      const baseZ = sampleChestZ(y, x, isFront);
      const z = baseZ + (isFront ? 0.011 : -0.011);
      chainPts.push(new THREE.Vector3(x, y, z));
    }
    const chainCurve = new THREE.CatmullRomCurve3(chainPts, true);
    const silverChain = new THREE.Mesh(
      new THREE.TubeGeometry(chainCurve, 44, 0.0058, 8, true),
      chainMat
    );
    torso.add(silverChain);
    silverChain.name = 'player_silver_chain';
  }

  // Leather belt & brushed buckle
  const belt = new THREE.Mesh(
    npcRes
      ? npcRes.geos.belt
      : buildLoftedY(
          [
            { y: 0.0, zCenter: 0.002, rx: 0.158, rz: 0.11, power: 2.3 },
            { y: 0.05, zCenter: 0.002, rx: 0.156, rz: 0.108, power: 2.3 },
          ],
          18
        ),
    trimMat
  );
  torso.add(belt);

  if (!isNpc) {
    // Detailed rectangular belt buckle frame + center prong tongue + 5 stitched belt loops
    const buckleFrame = new THREE.Group();
    buckleFrame.position.set(0, 0.025, 0.109);
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.008, 0.014), metalMat);
    barTop.position.y = 0.018;
    const barBot = barTop.clone();
    barBot.position.y = -0.018;
    const barL = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.044, 0.014), metalMat);
    barL.position.x = -0.025;
    const barR = barL.clone();
    barR.position.x = 0.025;
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.028, 0.016), metalMat);
    prong.position.set(0, 0.004, 0.003);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.032, 0.008), trimMat);
    backing.position.z = -0.003;
    buckleFrame.add(barTop, barBot, barL, barR, prong, backing);
    torso.add(buckleFrame);

    const loopAngles = [-0.52, -1.35, Math.PI, 1.35, 0.52];
    for (const ang of loopAngles) {
      const loop = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.06, 0.014), pantsMat);
      loop.position.set(Math.sin(ang) * 0.157, 0.026, Math.cos(ang) * 0.109 + 0.002);
      loop.rotation.y = ang;
      torso.add(loop);
    }

    // Subtle brass shoulder seam rivets/yoke accents
    [-0.142, 0.142].forEach((xOff) => {
      const yokeSeam = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.006, 0.008), trimMat);
      yokeSeam.position.set(xOff, 0.452, 0.068);
      yokeSeam.rotation.z = xOff < 0 ? 0.18 : -0.18;
      yokeSeam.rotation.y = xOff < 0 ? -0.35 : 0.35;
      torso.add(yokeSeam);
    });
  }

  // --- STYLE-SPECIFIC GARMENTS ---
  const hoodieGroup = new THREE.Group();
  const hoodCollar = new THREE.Mesh(
    npcRes ? npcRes.geos.hoodCollar : new THREE.TorusGeometry(0.115, 0.036, 10, 20, Math.PI * 1.55),
    jacketMat
  );
  hoodCollar.rotation.x = Math.PI / 2 + 0.36;
  hoodCollar.rotation.z = -Math.PI * 0.27;
  hoodCollar.position.set(0, 0.495, -0.035);
  hoodieGroup.add(hoodCollar);

  const hoodDrape = new THREE.Mesh(
    npcRes
      ? npcRes.geos.hoodDrape
      : buildLoftedBody(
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
    npcRes
      ? npcRes.geos.kangarooPocket
      : buildLoftedY(
          [
            { y: 0.065, zCenter: 0.095, rx: 0.115, rz: 0.032, power: 2.4 },
            { y: 0.195, zCenter: 0.108, rx: 0.088, rz: 0.026, power: 2.4 },
          ],
          14
        ),
    jacketMat
  );
  hoodieGroup.add(kangarooPocket);

  if (!isNpc) {
    [-0.036, 0.036].forEach((xOff) => {
      const drawCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff, 0.49, 0.095),
        new THREE.Vector3(xOff * 1.05, 0.41, 0.128),
        new THREE.Vector3(xOff * 0.95, 0.33, 0.124),
      ]);
      const stringMesh = new THREE.Mesh(new THREE.TubeGeometry(drawCurve, 8, 0.0055, 6, false), soleMat);
      hoodieGroup.add(stringMesh);
    });
  }
  torso.add(hoodieGroup);

  const leatherGroup = new THREE.Group();
  const vestGroup = new THREE.Group();
  if (!isNpc) {
    const zipperMesh = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.43, 0.014), metalMat);
    zipperMesh.position.set(0.022, 0.27, 0.124);
    zipperMesh.rotation.z = -0.06;
    leatherGroup.add(zipperMesh);

    const zipPull = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.026, 0.008), metalMat);
    zipPull.position.set(0.01, 0.44, 0.133);
    zipPull.rotation.z = 0.08;
    leatherGroup.add(zipPull);

    [-0.075, 0.075].forEach((xOff) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.15, 0.022), jacketMat);
      lapel.position.set(xOff, 0.42, 0.118);
      lapel.rotation.z = xOff < 0 ? 0.34 : -0.34;
      lapel.rotation.x = -0.14;
      leatherGroup.add(lapel);

      const snapStud = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.008, 8), metalMat);
      snapStud.rotation.x = Math.PI / 2;
      snapStud.position.set(xOff * 1.15, 0.468, 0.13);
      leatherGroup.add(snapStud);
    });
    torso.add(leatherGroup);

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
  }

  const bomberGroup = new THREE.Group();
  const trackGroup = new THREE.Group();
  const innerCollarMesh = isNpc
    ? null
    : new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.095, 0.14, 16, 1, false, -Math.PI * 0.25, Math.PI * 0.5),
        innerShirtMat
      );
  if (!isNpc) {
    // Bomber jacket: ribbed hem & collar + centered metal zipper + chest welt pocket
    const bomberHem = new THREE.Mesh(
      buildLoftedY(
        [
          { y: 0.025, zCenter: 0.002, rx: 0.157, rz: 0.111, power: 2.3 },
          { y: 0.075, zCenter: 0.004, rx: 0.16, rz: 0.113, power: 2.3 },
        ],
        18
      ),
      trimMat
    );
    bomberGroup.add(bomberHem);

    const bomberCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.02, 8, 20),
      trimMat
    );
    bomberCollar.rotation.x = Math.PI / 2 + 0.12;
    bomberCollar.position.set(0, 0.51, -0.002);
    bomberGroup.add(bomberCollar);

    const bomberZip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.44, 0.015), metalMat);
    bomberZip.position.set(0, 0.285, 0.126);
    bomberGroup.add(bomberZip);

    const bomberPull = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.008), metalMat);
    bomberPull.position.set(0, 0.462, 0.135);
    bomberGroup.add(bomberPull);

    const bomberChestPocket = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.016, 0.016), trimMat);
    bomberChestPocket.position.set(-0.088, 0.36, 0.116);
    bomberChestPocket.rotation.y = -0.25;
    bomberGroup.add(bomberChestPocket);

    [-0.105, 0.105].forEach((xOff) => {
      const sidePocket = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.085, 0.018), trimMat);
      sidePocket.position.set(xOff, 0.165, 0.112);
      sidePocket.rotation.z = xOff < 0 ? 0.22 : -0.22;
      sidePocket.rotation.y = xOff < 0 ? -0.35 : 0.35;
      bomberGroup.add(sidePocket);
    });
    torso.add(bomberGroup);

    // Track jacket: stand athletic collar + contrast twin stripes + center zip
    const trackCollar = new THREE.Mesh(
      buildLoftedY(
        [
          { y: 0.495, zCenter: -0.004, rx: 0.086, rz: 0.08, power: 2.1 },
          { y: 0.555, zCenter: -0.004, rx: 0.078, rz: 0.074, power: 2.1 },
        ],
        18
      ),
      jacketMat
    );
    trackGroup.add(trackCollar);

    const trackZip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.49, 0.015), metalMat);
    trackZip.position.set(0, 0.305, 0.126);
    trackGroup.add(trackZip);

    [-0.165, 0.165].forEach((xOff) => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.4, 0.056), innerShirtMat);
      stripe.position.set(xOff, 0.25, 0.015);
      stripe.rotation.z = xOff < 0 ? 0.08 : -0.08;
      trackGroup.add(stripe);
    });

    const chestBand = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.036, 0.018), innerShirtMat);
    chestBand.position.set(0, 0.345, 0.118);
    trackGroup.add(chestBand);
    torso.add(trackGroup);

    if (innerCollarMesh) {
      innerCollarMesh.position.set(0, 0.44, 0.048);
      innerCollarMesh.rotation.x = 0.08;
      torso.add(innerCollarMesh);
    }
  }

  // --- OPEN LEATHER BOMBER (shared by the Reis and Kara Cemil looks) ---
  const karaCemilJacketGroup = new THREE.Group();
  // Parts that only belong to Kara Cemil's patterned V-neck shirt
  const kcShirtDetails = new THREE.Group();
  karaCemilJacketGroup.add(kcShirtDetails);
  let openShirtMesh: THREE.Mesh | null = null;
  // Plain black leather for the Reis look (the Kara Cemil leather has a brown texture)
  const reisLeatherMat = isNpc
    ? jacketMat
    : new THREE.MeshPhysicalMaterial({
        color: 0x1b1b1e,
        bumpMap: fabricBump,
        bumpScale: 0.006,
        roughness: 0.36,
        metalness: 0.18,
        clearcoat: 0.35,
        clearcoatRoughness: 0.4,
      });
  const reisRibMat = isNpc
    ? jacketMat
    : new THREE.MeshStandardMaterial({ color: 0x101012, bumpMap: fabricBump, bumpScale: 0.012, roughness: 0.9 });
  if (!isNpc) {
    // Dedicated sculpted inner patterned shirt (replaces overlapping chestMesh to eliminate z-fighting)
    const kcShirtLoft = new THREE.Mesh(
      buildLoftedY(
        [
          { y: -0.015, zCenter: 0.0, rx: 0.146, rz: 0.104, power: 2.3 },
          { y: 0.09, zCenter: 0.004, rx: 0.156, rz: 0.109, power: 2.3 },
          { y: 0.21, zCenter: 0.012, rx: 0.175, rz: 0.121, power: 2.4, frontScale: 0.96 },
          { y: 0.35, zCenter: 0.018, rx: 0.206, rz: 0.128, power: 2.45, frontScale: 0.92 },
          { y: 0.455, zCenter: 0.006, rx: 0.194, rz: 0.112, power: 2.3, frontScale: 0.9 },
          { y: 0.518, zCenter: -0.004, rx: 0.116, rz: 0.086, power: 2.1 },
          { y: 0.54, zCenter: -0.004, rx: 0.068, rz: 0.068, power: 2.0 },
        ],
        24
      ),
      karaCemilShirtMat
    );
    kcShirtLoft.castShadow = true;
    karaCemilJacketGroup.add(kcShirtLoft);
    openShirtMesh = kcShirtLoft;

    // Smooth tanned open V-neck skin inset following upper chest contour
    const kcSkinMat = new THREE.MeshStandardMaterial({
      color: 0xd9a888,
      roughness: 0.62,
      metalness: 0.01,
    });
    const chestVShape = new THREE.Shape();
    chestVShape.moveTo(-0.046, 0.08);
    chestVShape.quadraticCurveTo(0, 0.086, 0.046, 0.08);
    chestVShape.quadraticCurveTo(0.036, 0.012, 0.0, -0.068);
    chestVShape.quadraticCurveTo(-0.036, 0.012, -0.046, 0.08);
    const chestVGeo = new THREE.ExtrudeGeometry(chestVShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    const chestV = new THREE.Mesh(chestVGeo, kcSkinMat);
    chestV.position.set(0, 0.456, 0.101);
    chestV.rotation.x = -0.22;
    kcShirtDetails.add(chestV);

    // Subtle dark chest hair contour inside open collar
    const chestHairMat = new THREE.MeshStandardMaterial({
      color: 0x241a15,
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      opacity: 0.36,
    });
    const chestHairPatch = new THREE.Mesh(new THREE.PlaneGeometry(0.056, 0.072), chestHairMat);
    chestHairPatch.position.set(0, 0.448, 0.123);
    chestHairPatch.rotation.x = -0.22;
    kcShirtDetails.add(chestHairPatch);

    // Open V-neck pointed camp collar flaps on patterned shirt
    [-1, 1].forEach((side) => {
      const collarShape = new THREE.Shape();
      collarShape.moveTo(0, 0);
      collarShape.lineTo(side * 0.056, 0.014);
      collarShape.lineTo(side * 0.048, 0.108);
      collarShape.lineTo(side * 0.006, 0.086);
      collarShape.closePath();
      const sCollarGeo = new THREE.ExtrudeGeometry(collarShape, {
        depth: 0.008,
        bevelEnabled: true,
        bevelThickness: 0.0025,
        bevelSize: 0.0025,
        bevelSegments: 2,
      });
      const shirtCollar = new THREE.Mesh(sCollarGeo, karaCemilShirtMat);
      shirtCollar.position.set(side * 0.014, 0.422, 0.114);
      shirtCollar.rotation.y = side * -0.24;
      shirtCollar.rotation.x = -0.18;
      kcShirtDetails.add(shirtCollar);
    });

    // Small dark shirt buttons down front placket below open V-neck
    [0.375, 0.305, 0.235, 0.165, 0.095].forEach((by) => {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0052, 0.0052, 0.007, 10),
        karaCemilRibMat
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, by, by > 0.2 ? 0.13 : 0.117);
      kcShirtDetails.add(btn);
    });

    // Clean full back shell of open dark espresso leather bomber jacket (zero z-fighting)
    const kcBackShell = new THREE.Mesh(
      buildLoftedY(
        [
          { y: 0.06, zCenter: -0.02, rx: 0.172, rz: 0.106, power: 2.35 },
          { y: 0.21, zCenter: -0.014, rx: 0.194, rz: 0.121, power: 2.4 },
          { y: 0.36, zCenter: -0.008, rx: 0.226, rz: 0.131, power: 2.45 },
          { y: 0.465, zCenter: -0.014, rx: 0.214, rz: 0.116, power: 2.3 },
          { y: 0.515, zCenter: -0.018, rx: 0.132, rz: 0.09, power: 2.15 },
        ],
        24
      ),
      karaCemilLeatherMat
    );
    kcBackShell.castShadow = true;
    kcBackShell.scale.set(1.02, 1.0, 0.94);
    karaCemilJacketGroup.add(kcBackShell);

    // Sculpted, gently curved open front leather jacket panels (no boxy edges)
    [-1, 1].forEach((side) => {
      const panelShape = new THREE.Shape();
      panelShape.moveTo(0, -0.195);
      panelShape.quadraticCurveTo(side * 0.092, -0.195, side * 0.108, -0.17);
      panelShape.quadraticCurveTo(side * 0.125, 0.04, side * 0.116, 0.205);
      panelShape.quadraticCurveTo(side * 0.06, 0.23, side * 0.004, 0.205);
      panelShape.quadraticCurveTo(side * -0.004, 0.02, 0, -0.195);
      const panelGeo = new THREE.ExtrudeGeometry(panelShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.012,
        bevelSegments: 3,
      });
      const panel = new THREE.Mesh(panelGeo, karaCemilLeatherMat);
      panel.position.set(side * 0.088, 0.282, 0.102);
      panel.rotation.y = side * -0.44;
      panel.rotation.z = side * -0.03;
      panel.castShadow = true;
      karaCemilJacketGroup.add(panel);

      // Smooth rounded shoulder cap bridging chest to leather sleeve seamlessly
      const shCap = new THREE.Mesh(new THREE.SphereGeometry(0.086, 16, 12), karaCemilLeatherMat);
      shCap.scale.set(1.16, 0.84, 1.08);
      shCap.position.set(side * 0.188, 0.442, 0.006);
      karaCemilJacketGroup.add(shCap);

      // Vertical brushed silver zipper track along inner edge of each open panel
      const zipStrip = new THREE.Mesh(new THREE.BoxGeometry(0.0075, 0.39, 0.01), metalMat);
      zipStrip.position.set(side * 0.088, 0.275, 0.13);
      zipStrip.rotation.z = side * -0.028;
      karaCemilJacketGroup.add(zipStrip);

      // Slant welt pocket on lower front hip
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.095, 0.014), karaCemilRibMat);
      pocket.position.set(side * 0.142, 0.178, 0.128);
      pocket.rotation.z = side * 0.25;
      pocket.rotation.y = side * -0.44;
      karaCemilJacketGroup.add(pocket);

      // Rounded folded leather bomber collar flaring naturally outside shirt collar
      const jCollarShape = new THREE.Shape();
      jCollarShape.moveTo(0, 0);
      jCollarShape.quadraticCurveTo(side * 0.068, 0.012, side * 0.072, 0.078);
      jCollarShape.quadraticCurveTo(side * 0.028, 0.095, 0, 0.065);
      jCollarShape.closePath();
      const jCollarGeo = new THREE.ExtrudeGeometry(jCollarShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2,
      });
      const jCollar = new THREE.Mesh(jCollarGeo, karaCemilLeatherMat);
      jCollar.position.set(side * 0.06, 0.454, 0.096);
      jCollar.rotation.y = side * -0.58;
      jCollar.rotation.x = -0.32;
      karaCemilJacketGroup.add(jCollar);

      // Split ribbed dark-brown waist hem contoured under each front panel
      const hemSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.056, 0.052, 12), karaCemilRibMat);
      hemSeg.scale.set(1.25, 1.0, 0.65);
      hemSeg.position.set(side * 0.126, 0.068, 0.088);
      hemSeg.rotation.y = side * -0.42;
      karaCemilJacketGroup.add(hemSeg);
    });

    // Dangling silver zipper pull on left inner edge
    const kcPull = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.024, 0.007), metalMat);
    kcPull.position.set(-0.088, 0.094, 0.136);
    kcPull.rotation.z = 0.2;
    karaCemilJacketGroup.add(kcPull);

    // Back ribbed waist hem
    const backHem = new THREE.Mesh(
      buildLoftedY(
        [
          { y: 0.044, zCenter: -0.02, rx: 0.174, rz: 0.106, power: 2.35 },
          { y: 0.094, zCenter: -0.02, rx: 0.176, rz: 0.108, power: 2.35 },
        ],
        20
      ),
      karaCemilRibMat
    );
    backHem.scale.set(1.02, 1.0, 0.94);
    karaCemilJacketGroup.add(backHem);

    // Rear jacket collar band behind neck
    const rearCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.092, 0.021, 10, 20, Math.PI * 1.15),
      karaCemilLeatherMat
    );
    rearCollar.rotation.x = Math.PI / 2 + 0.18;
    rearCollar.rotation.z = Math.PI * 0.925;
    rearCollar.position.set(0, 0.525, -0.014);
    karaCemilJacketGroup.add(rearCollar);

    karaCemilJacketGroup.visible = false;
    torso.add(karaCemilJacketGroup);
  }

  // --- DENIM TRUCKER JACKET ---
  const denimGroup = new THREE.Group();
  if (!isNpc) {
    const dInner = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.44, 0.032), innerShirtMat);
    dInner.position.set(0, 0.285, 0.118);
    denimGroup.add(dInner);
    [-1, 1].forEach((side) => {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 0.012), jacketMat);
      flap.position.set(side * 0.095, 0.34, 0.13);
      denimGroup.add(flap);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8), metalMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(side * 0.095, 0.335, 0.137);
      denimGroup.add(btn);
      const dCol = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.088, 0.02), jacketMat);
      dCol.position.set(side * 0.062, 0.482, 0.095);
      dCol.rotation.set(-0.28, side * -0.4, side * -0.35);
      denimGroup.add(dCol);
      [0.39, 0.3, 0.21, 0.12].forEach((by) => {
        const sbtn = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 8), metalMat);
        sbtn.rotation.x = Math.PI / 2;
        sbtn.position.set(side * 0.055, by, 0.133);
        denimGroup.add(sbtn);
      });
    });
    const dHem = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 8, 22), jacketMat);
    dHem.rotation.x = Math.PI / 2;
    dHem.scale.set(1.06, 0.72, 1);
    dHem.position.set(0, 0.05, 0.005);
    denimGroup.add(dHem);
    denimGroup.visible = false;
    torso.add(denimGroup);
  }

  // --- LONG ISTANBUL TRENCH COAT ---
  const trenchGroup = new THREE.Group();
  if (!isNpc) {
    const skirt = new THREE.Mesh(
      buildLoftedY(
        [
          { y: -0.34, zCenter: 0.0, rx: 0.228, rz: 0.165, power: 2.3 },
          { y: -0.14, zCenter: 0.002, rx: 0.198, rz: 0.142, power: 2.3 },
          { y: 0.04, zCenter: 0.002, rx: 0.165, rz: 0.118, power: 2.3 },
        ],
        20
      ),
      jacketMat
    );
    skirt.castShadow = true;
    trenchGroup.add(skirt);
    const tInner = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.48, 0.028), innerShirtMat);
    tInner.position.set(0, 0.27, 0.12);
    trenchGroup.add(tInner);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.017, 8, 22), trimMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.06, 0.76, 1);
    belt.position.set(0, 0.11, 0.006);
    trenchGroup.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.036, 0.012), metalMat);
    buckle.position.set(0, 0.11, 0.132);
    trenchGroup.add(buckle);
    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.18, 0.018), jacketMat);
      lapel.position.set(side * 0.068, 0.43, 0.106);
      lapel.rotation.set(-0.2, side * -0.42, side * -0.22);
      trenchGroup.add(lapel);
      const epaulet = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.042), jacketMat);
      epaulet.position.set(side * 0.16, 0.485, 0.012);
      epaulet.rotation.z = side * -0.18;
      trenchGroup.add(epaulet);
    });
    trenchGroup.visible = false;
    torso.add(trenchGroup);
  }

  // --- KABADAYI TAILORED SUIT JACKET ---
  const suitGroup = new THREE.Group();
  if (!isNpc) {
    const sShirt = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.45, 0.028), innerShirtMat);
    sShirt.position.set(0, 0.285, 0.118);
    suitGroup.add(sShirt);
    const suitSkirt = new THREE.Mesh(
      buildLoftedY(
        [
          { y: -0.14, zCenter: 0.0, rx: 0.182, rz: 0.13, power: 2.35 },
          { y: 0.04, zCenter: 0.002, rx: 0.162, rz: 0.114, power: 2.3 },
        ],
        20
      ),
      jacketMat
    );
    suitGroup.add(suitSkirt);
    const pocketSquare = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.016, 0.008),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
    );
    pocketSquare.position.set(0.095, 0.365, 0.132);
    pocketSquare.rotation.z = 0.08;
    suitGroup.add(pocketSquare);
    [-1, 1].forEach((side) => {
      const peakLapel = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.24, 0.016), trimMat);
      peakLapel.position.set(side * 0.056, 0.37, 0.118);
      peakLapel.rotation.set(-0.14, side * -0.32, side * -0.18);
      suitGroup.add(peakLapel);
    });
    const suitBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.008, 10), metalMat);
    suitBtn.rotation.x = Math.PI / 2;
    suitBtn.position.set(0.014, 0.19, 0.132);
    suitGroup.add(suitBtn);
    suitGroup.visible = false;
    torso.add(suitGroup);
  }

  const crewNeck = new THREE.Mesh(
    npcRes ? npcRes.geos.crewNeck : new THREE.TorusGeometry(0.084, 0.018, 8, 18),
    jacketMat
  );
  crewNeck.rotation.x = Math.PI / 2 + 0.12;
  crewNeck.position.set(0, 0.515, 0.004);
  torso.add(crewNeck);

  // --- SCULPTED NECK, JAWLINE & FACE ---
  const head = new THREE.Group();
  head.position.y = 0.53;
  torso.add(head);

  const neckGeo = npcRes
    ? npcRes.geos.neck
    : buildLoftedY(
        [
          { y: -0.01, zCenter: -0.005, rx: 0.064, rz: 0.062, power: 2.0 },
          { y: 0.045, zCenter: 0.0, rx: 0.056, rz: 0.056, power: 2.0 },
          { y: 0.1, zCenter: 0.005, rx: 0.058, rz: 0.062, power: 2.0 },
        ],
        14
      );
  head.add(new THREE.Mesh(neckGeo, skinMat));

  if (!isNpc) {
    // Subtle Adam's apple contour on player's anterior neck
    const adamsApple = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), skinMat);
    adamsApple.scale.set(0.85, 0.72, 0.78);
    adamsApple.position.set(0, 0.052, 0.053);
    head.add(adamsApple);
  }

  // Sculpted masculine human head (stronger square jaw -> defined cheekbones -> brow -> cranium)
  const headGeo = npcRes
    ? npcRes.geos.head
    : buildLoftedY(
        [
          { y: 0.062, zCenter: 0.036, rx: 0.044, rz: 0.046, power: 2.3 },
          { y: 0.088, zCenter: 0.022, rx: 0.078, rz: 0.085, power: 2.3, frontScale: 0.88 },
          { y: 0.128, zCenter: 0.014, rx: 0.098, rz: 0.106, power: 2.2, frontScale: 0.94 },
          { y: 0.175, zCenter: 0.008, rx: 0.104, rz: 0.113, power: 2.05, frontScale: 0.96 },
          { y: 0.222, zCenter: 0.002, rx: 0.104, rz: 0.114, power: 2.0 },
          { y: 0.268, zCenter: -0.008, rx: 0.085, rz: 0.096, power: 2.0 },
          { y: 0.298, zCenter: -0.014, rx: 0.038, rz: 0.044, power: 2.0 },
        ],
        26
      );
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.castShadow = !isNpc;
  head.add(headMesh);

  // Subtle 3D sculpted brow ridge + trimmed Turkish boxed beard & connected mustache (player only)
  if (!isNpc) {
    // Curved brow bone ridge matching the forehead arc (zero boxy corners)
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.058, 0.209, 0.091),
      new THREE.Vector3(-0.026, 0.214, 0.109),
      new THREE.Vector3(0, 0.212, 0.114),
      new THREE.Vector3(0.026, 0.214, 0.109),
      new THREE.Vector3(0.058, 0.209, 0.091),
    ]);
    const browRidge = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 14, 0.0075, 6, false), skinMat);
    browRidge.name = 'player_brow_ridge';
    head.add(browRidge);

    // Front-and-side boxed Turkish beard shell hugging jaw & chin (leaves nape clean)
    const jawPts = [
      { y: 0.062, zc: 0.038, rx: 0.048, rz: 0.050 },
      { y: 0.088, zc: 0.026, rx: 0.082, rz: 0.089 },
      { y: 0.116, zc: 0.021, rx: 0.095, rz: 0.099 },
    ];
    const arcCols = 14;
    const bPos: number[] = [];
    const bIdx: number[] = [];
    const bUv: number[] = [];
    for (let i = 0; i < jawPts.length; i++) {
      const st = jawPts[i];
      const v = i / (jawPts.length - 1);
      for (let j = 0; j <= arcCols; j++) {
        const u = j / arcCols;
        const ang = THREE.MathUtils.lerp(-Math.PI * 0.52, Math.PI * 0.52, u);
        const sx = Math.sin(ang);
        const cz = Math.cos(ang);
        const x = st.rx * signedPow(sx, 2 / 2.25);
        const z = st.zc + st.rz * signedPow(cz, 2 / 2.25);
        bPos.push(x, st.y, z);
        bUv.push(u, v);
      }
    }
    const stride = arcCols + 1;
    for (let i = 0; i < jawPts.length - 1; i++) {
      for (let j = 0; j < arcCols; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        bIdx.push(a, c, b, a, d, c);
      }
    }
    const beardGeo = new THREE.BufferGeometry();
    beardGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
    beardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUv, 2));
    beardGeo.setIndex(bIdx);
    beardGeo.computeVertexNormals();
    const beardVolume = new THREE.Mesh(beardGeo, hairMat);
    beardVolume.name = 'player_beard_volume';
    head.add(beardVolume);

    // Sculpted 3D Turkish mustache bridging seamlessly across upper lip
    const defaultMustacheGroup = new THREE.Group();
    defaultMustacheGroup.name = 'player_default_mustache';
    [-1, 1].forEach((side) => {
      const stacheSide = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0102, 0.025, 4, 8),
        hairMat
      );
      stacheSide.position.set(side * 0.0175, 0.141, 0.109);
      stacheSide.rotation.z = side * 1.28;
      stacheSide.rotation.y = side * -0.34;
      stacheSide.scale.set(0.88, 1.0, 0.72);
      defaultMustacheGroup.add(stacheSide);
    });
    head.add(defaultMustacheGroup);

    // Iconic thick jet-black handlebar Turkish mustache for Kara Cemil — aligned cleanly ABOVE upper lip (y=0.144) and BELOW nose tip (y=0.163)
    const kcMustacheGroup = new THREE.Group();
    kcMustacheGroup.name = 'kara_cemil_mustache';
    const kcMustacheMat = new THREE.MeshStandardMaterial({
      color: 0x0d0a09,
      roughness: 0.72,
      metalness: 0.08,
    });
    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.002, 0.1535, 0.114),
        new THREE.Vector3(side * 0.017, 0.1528, 0.113),
        new THREE.Vector3(side * 0.035, 0.1495, 0.1055),
        new THREE.Vector3(side * 0.048, 0.149, 0.097),
        new THREE.Vector3(side * 0.055, 0.1535, 0.0915),
      ]);
      const stacheTube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 16, 0.0082, 8, false),
        kcMustacheMat
      );
      stacheTube.scale.set(1.0, 0.94, 0.72);
      kcMustacheGroup.add(stacheTube);

      // Tapered subtle upward tip framing the upper lip cleanly
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0064, 0.016, 8), kcMustacheMat);
      tip.position.set(side * 0.056, 0.1555, 0.09);
      tip.rotation.z = side * -0.92;
      tip.rotation.y = side * -0.24;
      kcMustacheGroup.add(tip);
    });
    kcMustacheGroup.visible = false;
    head.add(kcMustacheGroup);
  }

  // Sculpted 3D nose bridge & ears for ALL humans (player & NPCs alike)
  const noseBridge = new THREE.Mesh(
    buildLoftedY(
      [
        { y: 0.157, zCenter: 0.103, rx: 0.0125, rz: 0.016, power: 2.0 },
        { y: 0.168, zCenter: 0.112, rx: 0.014, rz: 0.0175, power: 2.0 },
        { y: 0.197, zCenter: 0.103, rx: 0.0095, rz: 0.012, power: 2.0 },
      ],
      8
    ),
    skinMat
  );
  head.add(noseBridge);
  const noseParts: THREE.Mesh[] = [noseBridge];

  if (!isNpc) {
    // Refined nostril wings & subtle nose tip dome raised cleanly above mustache
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0122, 8, 6), skinMat);
    noseTip.scale.set(1.0, 0.8, 0.94);
    noseTip.position.set(0, 0.164, 0.118);
    head.add(noseTip);
    noseParts.push(noseTip);
    [-0.0105, 0.0105].forEach((nx) => {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 5), skinMat);
      wing.scale.set(0.95, 0.7, 0.8);
      wing.position.set(nx, 0.159, 0.112);
      head.add(wing);
      noseParts.push(wing);
    });
  }

  // Give the nose the same unwrap as the head loft, so the photo face runs across it unbroken
  let reisNoseMat: THREE.MeshStandardMaterial | null = null;
  if (!isNpc) {
    reisNoseMat = new THREE.MeshStandardMaterial({ map: reisFaceTex, roughness: 0.56, metalness: 0.01 });
    const v = new THREE.Vector3();
    for (const part of noseParts) {
      part.updateMatrix();
      const pos = part.geometry.getAttribute('position');
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(part.matrix);
        // Half-width of the head loft around nose height, and its superellipse power
        const s = THREE.MathUtils.clamp(v.x / 0.103, -1, 1);
        const theta = Math.asin(Math.sign(s) * Math.pow(Math.abs(s), 2.05 / 2));
        uv[i * 2] = theta / (Math.PI * 2) + 0.5;
        uv[i * 2 + 1] = (v.y - 0.062) / (0.298 - 0.062);
      }
      part.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
  }

  [-0.098, 0.098].forEach((xOff) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 7, 6), skinMat);
    ear.scale.set(0.42, 1.2, 0.78);
    ear.position.set(xOff, 0.174, -0.008);
    head.add(ear);
    if (!isNpc) {
      const earRim = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0042, 6, 12, Math.PI * 1.4), skinMat);
      earRim.position.set(xOff + Math.sign(xOff) * 0.004, 0.176, -0.009);
      earRim.rotation.y = Math.sign(xOff) * (Math.PI / 2 - 0.18);
      earRim.rotation.z = -0.3;
      earRim.scale.set(0.85, 1.18, 1);
      head.add(earRim);
    }
  });

  // Autonomous blinking 3D upper eyelids (player only, zero-cost for NPCs)
  const eyelidPivots: THREE.Group[] = [];
  let eyelidMat: THREE.MeshStandardMaterial | null = null;
  if (!isNpc) {
    const lidMat = new THREE.MeshStandardMaterial({
      color: skinMat.color.clone().multiplyScalar(0.92),
      roughness: 0.72,
      metalness: 0.02,
    });
    eyelidMat = lidMat;
    const lidGeo = new THREE.BoxGeometry(0.032, 0.019, 0.006);
    lidGeo.translate(0, -0.0095, 0); // Hinge cleanly at upper eye crease
    [-1, 1].forEach((side) => {
      const lidPivot = new THREE.Group();
      lidPivot.position.set(side * 0.04, 0.203, 0.103);
      lidPivot.rotation.y = side * 0.38;
      lidPivot.scale.y = 0.08;
      const lidMesh = new THREE.Mesh(lidGeo, lidMat);
      lidPivot.add(lidMesh);
      const lashStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.033, 0.0032, 0.0072),
        new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.9 })
      );
      lashStrip.position.set(0, -0.0185, 0.0012);
      lidPivot.add(lashStrip);
      head.add(lidPivot);
      eyelidPivots.push(lidPivot);
    });
  }

  // Sculpted Hairstyle (fade, wavy, buzz, cap, or ponytail)
  const hairGroup = new THREE.Group();
  const chosenHairStyle = isNpc ? (npcAppearance?.hairStyle ?? 'fade') : 'fade';

  const hairCap = new THREE.Mesh(
    npcRes
      ? npcRes.geos.hairCap
      : buildLoftedY(
          [
            { y: 0.186, zCenter: -0.026, rx: 0.101, rz: 0.098, power: 2.0 },
            { y: 0.226, zCenter: -0.015, rx: 0.106, rz: 0.114, power: 2.0 },
            { y: 0.258, zCenter: -0.008, rx: 0.098, rz: 0.109, power: 2.0 },
            { y: 0.287, zCenter: -0.008, rx: 0.072, rz: 0.084, power: 2.0 },
            { y: 0.303, zCenter: -0.01, rx: 0.036, rz: 0.042, power: 2.0 },
          ],
          22
        ),
    hairMat
  );
  hairGroup.add(hairCap);

  const sideHair: THREE.Mesh[] = [];
  // Tapered sideburns & nape contour connecting hair cleanly toward ears (player only)
  if (!isNpc) {
    [-1, 1].forEach((side) => {
      const sideburn = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.052, 0.02), hairMat);
      sideburn.position.set(side * 0.094, 0.19, 0.016);
      sideburn.rotation.y = side * 0.16;
      hairGroup.add(sideburn);
      sideHair.push(sideburn);
    });
    const napeFade = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 8), hairMat);
    napeFade.scale.set(1.06, 0.62, 0.58);
    napeFade.position.set(0, 0.156, -0.072);
    hairGroup.add(napeFade);
    sideHair.push(napeFade);
  }

  let playerFadeGroup: THREE.Group | null = null;
  let reisHairGroup: THREE.Group | null = null;
  const reisFadeMat = isNpc
    ? null
    : new THREE.MeshStandardMaterial({ map: getSharedReisFadeTexture(), roughness: 0.75 });
  let playerWavyGroup: THREE.Group | null = null;
  let playerPonyGroup: THREE.Group | null = null;
  let playerCapGroup: THREE.Group | null = null;

  if (!isNpc) {
    // Natural layered swept fade haircut (no flat boxy crown)
    playerFadeGroup = new THREE.Group();
    const fadeCore = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.088, yCenter: 0.264, rx: 0.076, ry: 0.024, power: 2.0 },
          { z: -0.015, yCenter: 0.284, rx: 0.088, ry: 0.028, power: 2.0, topPinch: 0.9 },
          { z: 0.052, yCenter: 0.28, rx: 0.08, ry: 0.026, power: 2.0, topPinch: 0.88 },
          { z: 0.104, yCenter: 0.266, rx: 0.048, ry: 0.015, power: 2.0 },
        ],
        16
      ),
      hairMat
    );
    playerFadeGroup.add(fadeCore);
    // Subtle swept textured top strands for realistic silhouette at mobile resolution
    [-0.038, -0.012, 0.016, 0.042].forEach((sx, i) => {
      const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.078, 4, 8), hairMat);
      tuft.rotation.x = Math.PI / 2 - 0.14;
      tuft.rotation.z = 0.08 - i * 0.05;
      tuft.position.set(sx, 0.288 + (i === 1 || i === 2 ? 0.008 : 0), 0.034 + (i === 1 ? 0.012 : 0));
      tuft.scale.set(1.15, 1, 0.62);
      playerFadeGroup!.add(tuft);
    });
    hairGroup.add(playerFadeGroup);

    // Reis: short textured crop, thin locks lying forward over a flat core
    reisHairGroup = new THREE.Group();
    const lockGeo = new THREE.SphereGeometry(1, 8, 6);
    const core = new THREE.Mesh(lockGeo, hairMat);
    core.scale.set(0.084, 0.028, 0.092);
    core.position.set(0, 0.28, 0.004);
    reisHairGroup.add(core);
    const jitter = (n: number) => (((Math.sin(n * 12.9898) * 43758.5453) % 1) + 1) % 1 - 0.5;
    for (let ix = 0; ix < 9; ix++) {
      for (let iz = 0; iz < 5; iz++) {
        const n = ix * 5 + iz + 1;
        const x = (ix - 4) * 0.0185 + jitter(n) * 0.008;
        const z = -0.05 + iz * 0.032 + jitter(n + 50) * 0.012;
        const y = 0.303 - (x / 0.1) ** 2 * 0.03 - Math.max(0, z - 0.04) * 0.2 + jitter(n + 100) * 0.004;
        const lock = new THREE.Mesh(lockGeo, hairMat);
        lock.scale.set(0.0075, 0.0068, 0.027);
        lock.position.set(x, y, z);
        lock.rotation.order = 'YXZ';
        lock.rotation.set(0.18, 0.35 + jitter(n + 150) * 0.24, 0);
        reisHairGroup.add(lock);
      }
    }
    hairGroup.add(reisHairGroup);

    playerWavyGroup = new THREE.Group();
    const wavyTop = new THREE.Mesh(fadeCore.geometry, hairMat);
    wavyTop.scale.set(1.16, 1.28, 1.06);
    wavyTop.position.y = -0.012;
    const waveL = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), hairMat);
    waveL.scale.set(0.84, 0.72, 1.32);
    waveL.position.set(-0.074, 0.258, 0.01);
    const waveR = waveL.clone();
    waveR.position.x = 0.074;
    playerWavyGroup.add(wavyTop, waveL, waveR);

    // Side-parted swept-back top volume for Kara Cemil (parted on character's right / viewer's left)
    const kcHairCrest = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.092, yCenter: 0.268, rx: 0.088, ry: 0.028, power: 2.0 },
          { z: -0.01, yCenter: 0.296, rx: 0.098, ry: 0.036, power: 2.0, topPinch: 0.88 },
          { z: 0.068, yCenter: 0.292, rx: 0.086, ry: 0.034, power: 2.0, topPinch: 0.86 },
          { z: 0.112, yCenter: 0.272, rx: 0.056, ry: 0.019, power: 2.0 },
        ],
        16
      ),
      hairMat
    );
    kcHairCrest.position.set(-0.014, -0.004, 0.002);
    kcHairCrest.rotation.z = 0.12;
    kcHairCrest.name = 'kara_cemil_hair_crest';
    playerWavyGroup.add(kcHairCrest);
    hairGroup.add(playerWavyGroup);

    playerPonyGroup = new THREE.Group();
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 10, 8), hairMat);
    backHair.scale.set(0.95, 1.05, 0.92);
    backHair.position.set(0, 0.23, -0.022);
    const pony = new THREE.Mesh(
      buildLoftedY(
        [
          { y: -0.18, zCenter: -0.02, rx: 0.022, rz: 0.024, power: 2.0 },
          { y: -0.09, zCenter: -0.01, rx: 0.038, rz: 0.04, power: 2.0 },
          { y: 0.0, zCenter: 0, rx: 0.042, rz: 0.042, power: 2.0 },
        ],
        10
      ),
      hairMat
    );
    pony.position.set(0, 0.22, -0.125);
    pony.rotation.x = 0.3;
    playerPonyGroup.add(backHair, pony);
    hairGroup.add(playerPonyGroup);

    playerCapGroup = new THREE.Group();
    const capMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.78,
      metalness: 0.05,
    });
    const capCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      capMat
    );
    capCrown.position.set(0, 0.218, -0.008);
    capCrown.scale.set(0.96, 0.88, 1.05);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.012, 0.11), capMat);
    brim.position.set(0, 0.22, 0.13);
    brim.rotation.x = 0.08;
    playerCapGroup.add(capCrown, brim);
    hairGroup.add(playerCapGroup);
  } else if (chosenHairStyle === 'fade' || chosenHairStyle === 'wavy') {
    const hairTop = new THREE.Mesh(
      npcRes
        ? npcRes.geos.hairTop
        : buildLoftedBody(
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
    if (chosenHairStyle === 'wavy') {
      hairTop.scale.set(1.16, 1.35, 1.05);
      hairTop.position.y = -0.02;
    }
    hairGroup.add(hairTop);
  } else if (chosenHairStyle === 'ponytail') {
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 10, 8), hairMat);
    backHair.scale.set(0.95, 1.05, 0.92);
    backHair.position.set(0, 0.23, -0.022);
    hairGroup.add(backHair);

    const pony = new THREE.Mesh(
      buildLoftedY(
        [
          { y: -0.17, zCenter: -0.02, rx: 0.022, rz: 0.024, power: 2.0 },
          { y: -0.09, zCenter: -0.01, rx: 0.038, rz: 0.04, power: 2.0 },
          { y: 0.0, zCenter: 0, rx: 0.042, rz: 0.042, power: 2.0 },
        ],
        10
      ),
      hairMat
    );
    pony.position.set(0, 0.22, -0.125);
    pony.rotation.x = 0.28;
    hairGroup.add(pony);
  } else if (chosenHairStyle === 'cap') {
    const capMat = new THREE.MeshStandardMaterial({
      color: npcAppearance?.capColor ?? '#1e293b',
      roughness: 0.78,
      metalness: 0.05,
    });
    const capCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      capMat
    );
    capCrown.position.set(0, 0.218, -0.008);
    capCrown.scale.set(0.96, 0.88, 1.05);
    hairGroup.add(capCrown);

    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.012, 0.11), capMat);
    brim.position.set(0, 0.22, 0.13);
    brim.rotation.x = 0.08;
    hairGroup.add(brim);
  }

  if (isNpc && npcAppearance?.sunglasses) {
    const npcShades = new THREE.Group();
    [-1, 1].forEach((side) => {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, 0.008), visorMat);
      lens.position.set(side * 0.032, 0.188, 0.106);
      lens.rotation.y = side * 0.18;
      npcShades.add(lens);
    });
    const npcBridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.005, 0.007), trimMat);
    npcBridge.position.set(0, 0.193, 0.109);
    npcShades.add(npcBridge);
    head.add(npcShades);
  }
  head.add(hairGroup);

  // Aerodynamic Motorcycle Helmet (Open 3/4 + Full Race)
  const helmetGroup = new THREE.Group();
  helmetGroup.userData.keepWithModel = true;
  const fullFaceParts = new THREE.Group();
  let visor: THREE.Mesh | null = null;
  const glassesGroup = new THREE.Group();
  if (!isNpc) {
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

    visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.149, 0.147, 0.09, 20, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
      visorMat
    );
    visor.position.set(0, 0.184, 0.006);
    helmetGroup.add(visor);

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

    // Sculpted 3D Dual-Lens Wayfarer / Aviator Sunglasses (no flat blindfold strip)
    const shadesFrameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.22,
      metalness: 0.55,
    });
    const shadesLensMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      roughness: 0.06,
      metalness: 0.72,
      clearcoat: 1.0,
    });
    [-1, 1].forEach((side) => {
      const lensGrp = new THREE.Group();
      lensGrp.position.set(side * 0.036, 0.188, 0.106);
      lensGrp.rotation.y = side * 0.2;

      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.031, 0.007), shadesFrameMat);
      lensGrp.add(rim);

      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.041, 0.024, 0.0085), shadesLensMat);
      lens.position.z = 0.001;
      lensGrp.add(lens);

      glassesGroup.add(lensGrp);

      // Side temple arm running smoothly back to ear
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.006, 0.108), shadesFrameMat);
      temple.position.set(side * 0.095, 0.194, 0.042);
      temple.rotation.y = side * -0.14;
      glassesGroup.add(temple);
    });
    const bridgeBar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.0055, 0.007), metalMat);
    bridgeBar.position.set(0, 0.192, 0.111);
    const browBar = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.0045, 0.007), shadesFrameMat);
    browBar.position.set(0, 0.203, 0.11);
    glassesGroup.add(bridgeBar, browBar);
    head.add(glassesGroup);
  }

  // --- ANATOMICAL TAPERED ARMS (Deltoid -> Sculpted Bicep -> Elbow -> Forearm -> Articulated Grip Hand) ---
  const upperArmLen = 0.275;
  const wristOffsetLen = 0.255;
  const gripCenterInWristY = -0.032; // Total forearm-to-grip-pocket l2 = 0.287 m

  const upperArmGeo = npcRes
    ? npcRes.geos.upperArm
    : buildLoftedY(
        [
          { y: -0.275, zCenter: 0, rx: 0.047, rz: 0.047, power: 2.0 },
          { y: -0.155, zCenter: 0.006, rx: 0.059, rz: 0.062, power: 2.0 },
          { y: -0.055, zCenter: 0.002, rx: 0.061, rz: 0.06, power: 2.0 },
          { y: 0.01, zCenter: 0, rx: 0.055, rz: 0.055, power: 2.0 },
        ],
        14
      );
  const forearmGeo = npcRes
    ? npcRes.geos.forearm
    : buildLoftedY(
        [
          { y: -0.255, zCenter: 0, rx: 0.034, rz: 0.034, power: 2.0 },
          { y: -0.14, zCenter: 0.004, rx: 0.043, rz: 0.045, power: 2.0 },
          { y: -0.045, zCenter: 0.004, rx: 0.051, rz: 0.051, power: 2.0 },
          { y: 0.0, zCenter: 0, rx: 0.046, rz: 0.046, power: 2.0 },
        ],
        14
      );
  const deltoidGeo = npcRes ? npcRes.geos.deltoid : new THREE.SphereGeometry(0.069, 14, 12);
  const elbowJointGeo = npcRes ? npcRes.geos.elbowJoint : new THREE.SphereGeometry(0.047, 12, 10);
  const handGeo = npcRes
    ? npcRes.geos.hand
    : buildLoftedY(
        [
          { y: -0.048, zCenter: 0.005, rx: 0.036, rz: 0.016, power: 2.3 },
          { y: -0.022, zCenter: 0.005, rx: 0.039, rz: 0.019, power: 2.3 },
          { y: 0.012, zCenter: 0.001, rx: 0.031, rz: 0.021, power: 2.1 },
        ],
        10
      );
  const fingerGeo = isNpc ? null : new THREE.CapsuleGeometry(0.0074, 0.034, 4, 6);
  const gripThumbGeo = isNpc ? null : new THREE.CapsuleGeometry(0.0096, 0.03, 4, 8);
  const playerFingerSets: {
    index?: THREE.Mesh;
    middle?: THREE.Mesh;
    ring?: THREE.Mesh;
    pinky?: THREE.Mesh;
  }[] = [];

  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.215, 0.435, 0.005);

    const deltoid = new THREE.Mesh(deltoidGeo, jacketMat as THREE.MeshStandardMaterial);
    deltoid.scale.set(0.95, 0.96, 0.96);
    shoulder.add(deltoid);

    const upperSleeve = new THREE.Mesh(upperArmGeo, jacketMat as THREE.MeshStandardMaterial);
    upperSleeve.castShadow = !isNpc;
    shoulder.add(upperSleeve);

    const elbow = new THREE.Group();
    elbow.name = 'rig_elbow';
    elbow.position.y = -upperArmLen;
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(elbowJointGeo, jacketMat as THREE.MeshStandardMaterial);
    elbow.add(elbowJoint);

    const forearmMesh = new THREE.Mesh(forearmGeo, jacketMat as THREE.MeshStandardMaterial);
    forearmMesh.castShadow = !isNpc;
    elbow.add(forearmMesh);

    const handWrist = new THREE.Group();
    handWrist.name = 'rig_wrist';
    handWrist.position.set(0, -wristOffsetLen, 0);
    elbow.add(handWrist);

    const handMeshes: THREE.Mesh[] = [];
    const hand = new THREE.Mesh(handGeo, gloveMat);
    handWrist.add(hand);
    handMeshes.push(hand);

    const fingerSet: {
      index?: THREE.Mesh;
      middle?: THREE.Mesh;
      ring?: THREE.Mesh;
      pinky?: THREE.Mesh;
    } = {};

    if (!isNpc && fingerGeo && gripThumbGeo) {
      // Sculpted 4 individual articulated fingers (index/middle spread cleanly when holding cigarette)
      const fSpecs = [
        { key: 'index' as const, x: -side * 0.025, scaleY: 1.0, zRot: -side * 0.06 },
        { key: 'middle' as const, x: -side * 0.008, scaleY: 1.08, zRot: 0 },
        { key: 'ring' as const, x: side * 0.009, scaleY: 1.0, zRot: side * 0.04 },
        { key: 'pinky' as const, x: side * 0.024, scaleY: 0.84, zRot: side * 0.09 },
      ];
      for (const fs of fSpecs) {
        const fMesh = new THREE.Mesh(fingerGeo, gloveMat);
        fMesh.position.set(fs.x, -0.056, 0.01);
        fMesh.rotation.set(0.32, 0, fs.zRot);
        fMesh.scale.set(fs.key === 'pinky' ? 0.86 : 1, fs.scaleY, 1);
        handWrist.add(fMesh);
        handMeshes.push(fMesh);
        fingerSet[fs.key] = fMesh;
      }

      // Opposable thumb on medial side (-side * X)
      const thumb = new THREE.Mesh(gripThumbGeo, gloveMat);
      thumb.position.set(-side * 0.033, -0.027, 0.012);
      thumb.rotation.z = side * 0.78;
      thumb.rotation.x = 0.58;
      handWrist.add(thumb);
      handMeshes.push(thumb);
    }
    playerFingerSets.push(fingerSet);

    // Brushed stainless steel wristwatch on anatomical left wrist (classic mahalle abisi timepiece)
    if (!isNpc && side === 1) {
      const watchBand = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 16), metalMat);
      watchBand.position.set(0, 0.02, 0);
      handWrist.add(watchBand);

      const watchClasp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.017, 0.008), trimMat);
      watchClasp.position.set(0, 0.02, -0.035);
      handWrist.add(watchClasp);

      const watchBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.009, 16), metalMat);
      watchBezel.rotation.x = Math.PI / 2;
      watchBezel.position.set(0, 0.02, 0.034);
      handWrist.add(watchBezel);

      const watchDialFace = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0135, 0.0135, 0.01, 14),
        new THREE.MeshStandardMaterial({ color: 0x09111f, roughness: 0.25, metalness: 0.45 })
      );
      watchDialFace.rotation.x = Math.PI / 2;
      watchDialFace.position.set(0, 0.02, 0.0345);
      handWrist.add(watchDialFace);

      const watchHandH = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.007, 0.002), metalMat);
      watchHandH.position.set(-0.002, 0.022, 0.04);
      watchHandH.rotation.z = 0.6;
      handWrist.add(watchHandH);
      const watchHandM = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.01, 0.002), metalMat);
      watchHandM.position.set(0.0025, 0.023, 0.04);
      watchHandM.rotation.z = -0.8;
      handWrist.add(watchHandM);
    }

    // Classic brushed silver signet ring ("gümüş yüzük") on anatomical right ring finger
    if (!isNpc && side === -1 && fingerSet.ring) {
      const ringBand = new THREE.Mesh(new THREE.TorusGeometry(0.0086, 0.0022, 8, 12), metalMat);
      ringBand.rotation.x = Math.PI / 2;
      ringBand.position.set(0, 0.002, 0);
      const ringTop = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.006, 0.0045), trimMat);
      ringTop.position.set(0, 0.002, 0.0085);
      fingerSet.ring.add(ringBand, ringTop);
    }

    // Subtle sleeve cuff trim on player jacket wrists + rolled short-sleeve cuff for t-shirt
    let cuffTrim: THREE.Mesh | null = null;
    let tshirtSleeveCuff: THREE.Mesh | null = null;
    if (!isNpc) {
      cuffTrim = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.005, 6, 14), trimMat);
      cuffTrim.rotation.x = Math.PI / 2;
      cuffTrim.position.set(0, -wristOffsetLen + 0.01, 0);
      elbow.add(cuffTrim);

      tshirtSleeveCuff = new THREE.Mesh(
        new THREE.TorusGeometry(0.051, 0.0095, 8, 16),
        jacketMat as THREE.MeshStandardMaterial
      );
      tshirtSleeveCuff.rotation.x = Math.PI / 2;
      tshirtSleeveCuff.position.set(0, -upperArmLen + 0.012, 0);
      tshirtSleeveCuff.visible = false;
      shoulder.add(tshirtSleeveCuff);
    }

    torso.add(shoulder);
    return {
      shoulder,
      elbow,
      handWrist,
      deltoid,
      upperSleeve,
      elbowJoint,
      forearmMesh,
      hand,
      handMeshes,
      cuffTrim,
      tshirtSleeveCuff,
    };
  };

  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);

  // --- REALISTIC 3D CIGARETTE & POCKET LIGHTER PROPS (Player only) ---
  const mouthAnchor = new THREE.Object3D();
  // Dead-center on upper/lower lip parting (headGeo UV v=0.655 -> y=0.143, z=0.115)
  mouthAnchor.position.set(0, 0.132, 0.115);
  head.add(mouthAnchor);

  const cigGroup = new THREE.Group();
  cigGroup.userData.keepWithModel = true;
  cigGroup.visible = false;
  const cigTipAnchor = new THREE.Object3D();
  let cigPaperMesh: THREE.Mesh | null = null;
  let cigCharMesh: THREE.Mesh | null = null;
  let cigAshMesh: THREE.Mesh | null = null;
  let cigEmberMesh: THREE.Mesh | null = null;
  let cigEmberMat: THREE.MeshStandardMaterial | null = null;
  let cigEmberHalo: THREE.Mesh | null = null;

  const lighterGroup = new THREE.Group();
  lighterGroup.userData.keepWithModel = true;
  lighterGroup.visible = false;
  let lighterLid: THREE.Mesh | null = null;
  let flameOuter: THREE.Mesh | null = null;
  let flameCore: THREE.Mesh | null = null;
  let flameHalo: THREE.Mesh | null = null;
  const lighterFlameAnchor = new THREE.Object3D();

  let smokingActive = false;
  let smokingTime = 0;
  let smokingBurn = 0;
  let smokingInExhale = false;
  let smokingInInhale = false;
  let smokingInLighting = false;
  let smokingInhaleHold = false;
  let smokingExhaleActive = false;
  let smokingLightingActive = false;
  let smokingBlowRingPulse = 0;
  let smokingAshFlickPulse = 0;
  let smokingCharge = 0;
  let smokeLift = 0;
  let lighterLift = 0;
  let currentEmberLocalY = 0.118;
  let ashFlickEventPending = false;
  let prevAshFlickActive = false;
  let blinkTimer = 3.2;
  let blinkProgress = -1;
  let blinkDoublePending = false;
  const rightHandFingers = playerFingerSets[0] ?? {};

  if (!isNpc) {
    // Cigarette firmly locked perpendicular inside index/middle finger V-cleft of anatomical right hand
    cigGroup.position.copy(_smokeCigLocalPos);
    cigGroup.quaternion.copy(_smokeCigLocalQuat);

    const filterMat = new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.86, metalness: 0.02 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.94, metalness: 0.0 });
    const charMat = new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.96, metalness: 0.0 });
    const ashMat = new THREE.MeshStandardMaterial({ color: 0x71717a, roughness: 0.99, metalness: 0.0 });
    cigEmberMat = new THREE.MeshStandardMaterial({
      color: 0xff3b00,
      emissive: 0xff5a12,
      emissiveIntensity: 0.85,
      roughness: 0.55,
    });

    const filterMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.028, 10), filterMat);
    filterMesh.position.y = 0.014;
    cigGroup.add(filterMesh);

    const goldRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.00465, 0.00465, 0.0032, 10),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.32, metalness: 0.8 })
    );
    goldRing.position.y = 0.0295;
    cigGroup.add(goldRing);

    cigPaperMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.00435, 0.0044, 0.072, 10), paperMat);
    cigPaperMesh.position.y = 0.066;
    cigGroup.add(cigPaperMesh);

    cigCharMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0043, 0.00435, 0.0045, 10), charMat);
    cigCharMesh.position.y = 0.104;
    cigGroup.add(cigCharMesh);

    cigAshMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0043, 0.012, 10), ashMat);
    cigAshMesh.position.y = 0.112;
    cigGroup.add(cigAshMesh);

    cigEmberMesh = new THREE.Mesh(new THREE.SphereGeometry(0.0047, 8, 6), cigEmberMat);
    cigEmberMesh.scale.set(1, 0.72, 1);
    cigEmberMesh.position.y = 0.118;
    cigGroup.add(cigEmberMesh);

    // Subtle realistic ember glow halo (tight around burning tip, never a giant orange bubble)
    cigEmberHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.0068, 8, 6),
      new THREE.MeshBasicMaterial({
        color: 0xff6b22,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    cigEmberHalo.position.y = 0.119;
    cigGroup.add(cigEmberHalo);

    cigTipAnchor.position.set(0, 0.121, 0);
    cigGroup.add(cigTipAnchor);

    leftArmRig.handWrist.add(cigGroup);

    // Pocket metallic flip lighter held in player's anatomical left hand (rightArmRig, side = 1)
    lighterGroup.position.set(0.012, -0.056, 0.022);
    lighterGroup.rotation.set(0.28, -0.2, 0.15);

    const lighterSteelMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.92,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.3,
      metalness: 0.85,
    });

    const lighterBody = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.014), lighterSteelMat);
    lighterGroup.add(lighterBody);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 0.011), brassMat);
    chimney.position.set(-0.005, 0.031, 0);
    lighterGroup.add(chimney);

    const sparkWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 10), brassMat);
    sparkWheel.rotation.x = Math.PI / 2;
    sparkWheel.position.set(0.009, 0.029, 0);
    lighterGroup.add(sparkWheel);

    lighterLid = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.018, 0.014), lighterSteelMat);
    lighterLid.position.set(-0.022, 0.03, 0);
    lighterLid.rotation.z = 1.15;
    lighterGroup.add(lighterLid);

    flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.0075, 0.028, 8),
      new THREE.MeshBasicMaterial({
        color: 0xffa726,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    flameOuter.position.set(-0.005, 0.052, 0);
    lighterGroup.add(flameOuter);

    flameCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.004, 0.014, 7),
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    flameCore.position.set(-0.005, 0.044, 0);
    lighterGroup.add(flameCore);

    flameHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffb74d,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    flameHalo.position.set(-0.005, 0.053, 0);
    lighterGroup.add(flameHalo);

    lighterFlameAnchor.position.set(-0.005, 0.06, 0);
    lighterGroup.add(lighterFlameAnchor);

    rightArmRig.handWrist.add(lighterGroup);
  }

  // Phone & parcel carry props removed per user request.

  // --- ANATOMICAL TAPERED LEGS (Thigh -> Knee -> Calf -> Ergonomic 3D Sneaker) ---
  const thighGeo = npcRes
    ? npcRes.geos.thigh
    : buildLoftedY(
        [
          { y: -0.39, zCenter: 0, rx: 0.06, rz: 0.062, power: 2.0 },
          { y: -0.24, zCenter: 0.006, rx: 0.074, rz: 0.078, power: 2.0 },
          { y: -0.09, zCenter: 0.005, rx: 0.086, rz: 0.088, power: 2.0 },
          { y: 0.01, zCenter: 0, rx: 0.084, rz: 0.084, power: 2.0 },
        ],
        14
      );
  const kneeJointGeo = npcRes ? npcRes.geos.kneeJoint : new THREE.SphereGeometry(0.058, 10, 8);
  const shinGeo = npcRes
    ? npcRes.geos.shin
    : buildLoftedY(
        [
          { y: -0.38, zCenter: 0, rx: 0.042, rz: 0.044, power: 2.0 },
          { y: -0.24, zCenter: -0.004, rx: 0.052, rz: 0.056, power: 2.0 },
          { y: -0.1, zCenter: -0.006, rx: 0.064, rz: 0.068, power: 2.0 },
          { y: 0.0, zCenter: 0, rx: 0.06, rz: 0.06, power: 2.0 },
        ],
        14
      );
  const sneakerUpperGeo = npcRes
    ? npcRes.geos.sneakerUpper
    : buildLoftedBody(
        [
          { z: -0.095, yCenter: 0.055, rx: 0.042, ry: 0.048, power: 2.3 },
          { z: -0.03, yCenter: 0.062, rx: 0.049, ry: 0.056, power: 2.3 },
          { z: 0.04, yCenter: 0.045, rx: 0.051, ry: 0.038, power: 2.4, bottomFlat: 0.5 },
          { z: 0.115, yCenter: 0.034, rx: 0.046, ry: 0.025, power: 2.3, bottomFlat: 0.45 },
          { z: 0.145, yCenter: 0.025, rx: 0.028, ry: 0.015, power: 2.1, bottomFlat: 0.4 },
        ],
        14
      );
  const shoeSoleGeo = npcRes
    ? npcRes.geos.shoeSole
    : buildLoftedBody(
        [
          { z: -0.098, yCenter: 0.008, rx: 0.046, ry: 0.014, power: 3.2 },
          { z: 0.03, yCenter: 0.008, rx: 0.054, ry: 0.014, power: 3.2 },
          { z: 0.146, yCenter: 0.008, rx: 0.038, ry: 0.012, power: 2.6 },
        ],
        12
      );

  const cargoPocketGroups: THREE.Group[] = [];
  const joggerCuffGroups: THREE.Group[] = [];
  const slimCuffGroups: THREE.Group[] = [];
  const pleatCreaseGroups: THREE.Group[] = [];
  const bootShaftGroups: THREE.Group[] = [];
  const sneakerDetailGroups: THREE.Group[] = [];
  const loaferDetailGroups: THREE.Group[] = [];
  const highTopGroups: THREE.Group[] = [];
  const shoeUpperMeshes: THREE.Mesh[] = [];
  const shoeSoleMeshes: THREE.Mesh[] = [];

  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.87, 0);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = !isNpc;
    hip.add(thigh);

    if (!isNpc) {
      // Subtle trouser outer side-seam piping for realistic denim/cargo tailors look
      const sideSeamThigh = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.35, 0.01), trimMat);
      sideSeamThigh.position.set(side * 0.076, -0.2, 0.004);
      hip.add(sideSeamThigh);

      const cargoGroup = new THREE.Group();
      const pocketBody = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.135, 0.095), pantsMat);
      pocketBody.position.set(side * 0.088, -0.22, 0.008);
      const pocketFlap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.028, 0.098), pantsMat);
      pocketFlap.position.set(side * 0.09, -0.155, 0.008);
      const pocketButton = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.012), metalMat);
      pocketButton.position.set(side * 0.11, -0.158, 0.008);
      cargoGroup.add(pocketBody, pocketFlap, pocketButton);
      hip.add(cargoGroup);
      cargoPocketGroups.push(cargoGroup);
    }

    const knee = new THREE.Group();
    knee.name = 'rig_knee';
    knee.position.y = -0.39;
    hip.add(knee);

    const kneeJoint = new THREE.Mesh(kneeJointGeo, pantsMat);
    knee.add(kneeJoint);

    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.castShadow = !isNpc;
    knee.add(shin);

    if (!isNpc) {
      const sideSeamShin = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.32, 0.009), trimMat);
      sideSeamShin.position.set(side * 0.056, -0.18, -0.002);
      knee.add(sideSeamShin);

      const joggerCuff = new THREE.Group();
      const cuffBand = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.056, 12), trimMat);
      cuffBand.position.set(0, -0.352, 0);
      joggerCuff.add(cuffBand);
      knee.add(joggerCuff);
      joggerCuffGroups.push(joggerCuff);

      const slimCuff = new THREE.Group();
      const rolledHem = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.012, 8, 16), pantsMat);
      rolledHem.rotation.x = Math.PI / 2;
      rolledHem.position.set(0, -0.34, 0);
      slimCuff.add(rolledHem);
      const ankleSock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0405, 0.0395, 0.038, 12),
        new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.92, metalness: 0 })
      );
      ankleSock.position.set(0, -0.366, 0);
      slimCuff.add(ankleSock);
      knee.add(slimCuff);
      slimCuffGroups.push(slimCuff);

      const pleatGroup = new THREE.Group();
      const frontCrease = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.34, 0.008), trimMat);
      frontCrease.position.set(0, -0.18, 0.056);
      pleatGroup.add(frontCrease);
      pleatGroup.visible = false;
      knee.add(pleatGroup);
      pleatCreaseGroups.push(pleatGroup);
    }

    const footGroup = new THREE.Group();
    footGroup.name = 'rig_foot';
    footGroup.position.set(0, -0.4, 0.032);

    const shoeUpper = new THREE.Mesh(sneakerUpperGeo, shoeMat);
    shoeUpper.castShadow = !isNpc;
    footGroup.add(shoeUpper);
    shoeUpperMeshes.push(shoeUpper);

    const shoeSole = new THREE.Mesh(shoeSoleGeo, soleMat);
    footGroup.add(shoeSole);
    shoeSoleMeshes.push(shoeSole);

    if (!isNpc) {
      const sneakerDetail = new THREE.Group();
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.036, 0.016), soleMat);
      tongue.position.set(0, 0.09, 0.022);
      tongue.rotation.x = -0.36;
      sneakerDetail.add(tongue);
      // 3 crisp lace bars across sneaker instep
      [0.048, 0.068, 0.088].forEach((lz, idx) => {
        const lace = new THREE.Mesh(new THREE.BoxGeometry(0.056 - idx * 0.005, 0.006, 0.009), soleMat);
        lace.position.set(0, 0.073 - idx * 0.014, lz);
        sneakerDetail.add(lace);
      });
      // Sculpted toe-cap bumper, heel pull tab & midsole foxing accent
      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), soleMat);
      toeCap.scale.set(1.06, 0.42, 0.85);
      toeCap.position.set(0, 0.026, 0.124);
      sneakerDetail.add(toeCap);
      const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.009), trimMat);
      heelTab.position.set(0, 0.086, -0.095);
      sneakerDetail.add(heelTab);
      const quarterStripe = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.015, 0.094), trimMat);
      quarterStripe.position.set(side * 0.05, 0.042, 0.012);
      quarterStripe.rotation.x = 0.08;
      sneakerDetail.add(quarterStripe);
      footGroup.add(sneakerDetail);
      sneakerDetailGroups.push(sneakerDetail);

      const bootShaft = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.115, 14), shoeMat);
      shaft.position.set(0, 0.095, -0.032);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 14), trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.145, -0.032);
      const laceStrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.075, 0.022), trimMat);
      laceStrip.position.set(0, 0.088, 0.022);
      laceStrip.rotation.x = -0.25;
      bootShaft.add(shaft, collar, laceStrip);
      footGroup.add(bootShaft);
      bootShaftGroups.push(bootShaft);

      // Sleek penny loafer vamp strap & subtle ankle sliver for Kara Cemil classic shoes
      const loaferDetail = new THREE.Group();
      const vampStrap = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.012, 0.028), shoeMat);
      vampStrap.position.set(0, 0.068, 0.036);
      vampStrap.rotation.x = 0.18;
      const strapSlot = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.008), trimMat);
      strapSlot.position.set(0, 0.069, 0.036);
      const ankleSkin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.039, 0.038, 0.034, 12),
        new THREE.MeshStandardMaterial({ color: 0xd4a483, roughness: 0.65, metalness: 0.01 })
      );
      ankleSkin.position.set(0, 0.088, -0.028);
      loaferDetail.add(vampStrap, strapSlot, ankleSkin);
      loaferDetail.visible = false;
      footGroup.add(loaferDetail);
      loaferDetailGroups.push(loaferDetail);

      const highTop = new THREE.Group();
      const htCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.055, 0.088, 14), shoeMat);
      htCollar.position.set(0, 0.086, -0.028);
      const htBand = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 8, 14), soleMat);
      htBand.rotation.x = Math.PI / 2;
      htBand.position.set(0, 0.125, -0.028);
      const htTongue = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.072, 0.014), soleMat);
      htTongue.position.set(0, 0.082, 0.024);
      htTongue.rotation.x = -0.18;
      highTop.add(htCollar, htBand, htTongue);
      highTop.visible = false;
      footGroup.add(highTop);
      highTopGroups.push(highTop);
    }

    knee.add(footGroup);
    bodyPivot.add(hip);
    return { hip, knee, footGroup };
  };

  const leftLegRig = makeLeg(-1);
  const rightLegRig = makeLeg(1);

  const bootSoleMat = isNpc
    ? soleMat
    : new THREE.MeshStandardMaterial({
        color: 0x18181b,
        roughness: 0.88,
        metalness: 0.05,
      });

  const updateClothing = (cfg: ClothingConfig) => {
    const jacketStyle = cfg.jacketStyle;
    const pantsStyle = cfg.pantsStyle ?? 'classic';
    const shoeStyle = cfg.shoeStyle ?? 'sneaker';
    const isKaraCemil = !isNpc && jacketStyle === 'kara_cemil';
    const isReis = !isNpc && jacketStyle === 'reis';
    const isOpenJacket = isKaraCemil || isReis;

    if (!isNpc) {
      if (karaCemilFaceTex) {
        faceMat.map = isReis ? reisFaceTex : isKaraCemil ? karaCemilFaceTex : faceTex;
        faceMat.needsUpdate = true;
      }
      // Match neck, hands and eyelids to the skin tone of the photo face
      skinMat.color.set(isReis ? '#e3a891' : 0xcf9270);
      eyelidMat?.color.copy(skinMat.color).multiplyScalar(0.92);
      const browObj = head.getObjectByName('player_brow_ridge');
      if (browObj) browObj.visible = !isReis;
      if (reisNoseMat) noseParts.forEach((m) => (m.material = isReis ? reisNoseMat! : skinMat));
      const beardObj = head.getObjectByName('player_beard_volume');
      const defMustache = head.getObjectByName('player_default_mustache');
      const kcMustache = head.getObjectByName('kara_cemil_mustache');
      const chainObj = torso.getObjectByName('player_silver_chain');
      // Reis keeps only the painted short beard, without the thick 3D shell
      if (beardObj) beardObj.visible = !isKaraCemil && !isReis;
      if (defMustache) defMustache.visible = !isKaraCemil && !isReis;
      if (kcMustache) kcMustache.visible = isKaraCemil;
      if (chainObj) chainObj.visible = !isKaraCemil;

      chestMesh.visible = !isOpenJacket;
      chestMesh.material = jacketMat;
      karaCemilJacketGroup.visible = isOpenJacket;
      kcShirtDetails.visible = isKaraCemil;
      if (openShirtMesh) openShirtMesh.material = isReis ? innerShirtMat : karaCemilShirtMat;
      karaCemilJacketGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (mesh.material === karaCemilLeatherMat || mesh.material === reisLeatherMat) {
          mesh.material = isReis ? reisLeatherMat : karaCemilLeatherMat;
        } else if (mesh.material === karaCemilRibMat || mesh.material === reisRibMat) {
          mesh.material = isReis ? reisRibMat : karaCemilRibMat;
        }
      });
    }

    jacketMat.color.set(cfg.jacketColor);
    jacketMat.roughness =
      jacketStyle === 'leather'
        ? 0.28
        : jacketStyle === 'bomber'
        ? 0.42
        : jacketStyle === 'track'
        ? 0.56
        : jacketStyle === 'suit'
        ? 0.68
        : jacketStyle === 'trench'
        ? 0.72
        : jacketStyle === 'denim'
        ? 0.86
        : 0.78;
    jacketMat.metalness =
      jacketStyle === 'leather' ? 0.24 : jacketStyle === 'bomber' ? 0.16 : jacketStyle === 'suit' ? 0.08 : 0.04;
    if ('clearcoat' in jacketMat) {
      jacketMat.clearcoat = jacketStyle === 'leather' ? 0.3 : jacketStyle === 'bomber' ? 0.14 : 0.04;
    }
    if (!isNpc && karaCemilLeatherMat !== jacketMat && isKaraCemil) {
      const baseLeather = new THREE.Color(cfg.jacketColor || '#2d2018');
      baseLeather.offsetHSL(0, 0.02, 0.06);
      karaCemilLeatherMat.color.copy(baseLeather);
    }
    if (isReis) reisLeatherMat.color.set(cfg.jacketColor);
    if (!isNpc && innerShirtMat !== jacketMat && cfg.innerShirtColor) {
      innerShirtMat.color.set(cfg.innerShirtColor);
      if (isKaraCemil && karaCemilShirtMat !== jacketMat) {
        karaCemilShirtMat.color.set(cfg.innerShirtColor === '#efe2cb' ? 0xffffff : cfg.innerShirtColor);
      }
    }

    hoodieGroup.visible = jacketStyle === 'hoodie';
    leatherGroup.visible = jacketStyle === 'leather';
    vestGroup.visible = jacketStyle === 'vest';
    bomberGroup.visible = jacketStyle === 'bomber';
    trackGroup.visible = jacketStyle === 'track';
    denimGroup.visible = jacketStyle === 'denim';
    trenchGroup.visible = jacketStyle === 'trench';
    suitGroup.visible = jacketStyle === 'suit';
    crewNeck.visible = jacketStyle === 'tshirt' || isReis;
    crewNeck.material = isReis ? innerShirtMat : jacketMat;
    if (innerCollarMesh) {
      innerCollarMesh.visible =
        jacketStyle === 'vest' ||
        jacketStyle === 'leather' ||
        jacketStyle === 'bomber' ||
        jacketStyle === 'denim' ||
        jacketStyle === 'suit';
    }

    [leftArmRig, rightArmRig].forEach((arm) => {
      if (isOpenJacket) {
        const sleeveMat = isReis ? reisLeatherMat : karaCemilLeatherMat;
        arm.deltoid.material = sleeveMat;
        arm.upperSleeve.material = sleeveMat;
        arm.elbowJoint.material = sleeveMat;
        arm.forearmMesh.material = sleeveMat;
      } else if (jacketStyle === 'vest') {
        arm.deltoid.material = innerShirtMat;
        arm.upperSleeve.material = innerShirtMat;
        arm.elbowJoint.material = innerShirtMat;
        arm.forearmMesh.material = innerShirtMat;
      } else if (jacketStyle === 'tshirt') {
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
      if (arm.cuffTrim) {
        arm.cuffTrim.visible = jacketStyle !== 'tshirt';
      }
      if (arm.tshirtSleeveCuff) {
        arm.tshirtSleeveCuff.visible = jacketStyle === 'tshirt';
      }
      const hMat = cfg.helmetType === 'full' ? gloveMat : skinMat;
      for (const hm of arm.handMeshes) {
        hm.material = hMat;
      }
    });

    pantsMat.color.set(cfg.pantsColor);
    pantsMat.roughness =
      pantsStyle === 'leather_pants'
        ? 0.34
        : pantsStyle === 'pleated'
        ? 0.72
        : pantsStyle === 'jogger'
        ? 0.9
        : pantsStyle === 'slim'
        ? 0.78
        : 0.84;
    pantsMat.metalness = pantsStyle === 'leather_pants' ? 0.22 : 0.02;
    for (const g of cargoPocketGroups) g.visible = pantsStyle === 'cargo';
    for (const g of joggerCuffGroups) g.visible = pantsStyle === 'jogger';
    for (const g of slimCuffGroups) g.visible = pantsStyle === 'slim';
    for (const g of pleatCreaseGroups) g.visible = pantsStyle === 'pleated';

    const legWidthScale =
      pantsStyle === 'cargo'
        ? 1.09
        : pantsStyle === 'jogger'
        ? 1.04
        : pantsStyle === 'pleated'
        ? 1.03
        : pantsStyle === 'slim' || pantsStyle === 'leather_pants'
        ? 0.93
        : 1.0;
    leftLegRig.hip.scale.set(legWidthScale, 1, legWidthScale);
    rightLegRig.hip.scale.set(legWidthScale, 1, legWidthScale);
    const invFootScale = 1 / legWidthScale;
    leftLegRig.footGroup.scale.set(invFootScale, 1, invFootScale);
    rightLegRig.footGroup.scale.set(invFootScale, 1, invFootScale);

    shoeMat.color.set(cfg.shoeColor);
    shoeMat.roughness =
      shoeStyle === 'loafer'
        ? 0.18
        : shoeStyle === 'classic'
        ? 0.28
        : shoeStyle === 'boot'
        ? 0.48
        : shoeStyle === 'high_top'
        ? 0.5
        : 0.54;
    shoeMat.metalness =
      shoeStyle === 'loafer' ? 0.28 : shoeStyle === 'classic' ? 0.18 : shoeStyle === 'boot' ? 0.12 : 0.05;
    for (const g of bootShaftGroups) g.visible = shoeStyle === 'boot';
    for (const g of sneakerDetailGroups) g.visible = shoeStyle === 'sneaker' || shoeStyle === 'high_top';
    for (const g of highTopGroups) g.visible = shoeStyle === 'high_top';
    for (const g of loaferDetailGroups) g.visible = shoeStyle === 'loafer' || (shoeStyle === 'classic' && isKaraCemil);
    for (const sm of shoeSoleMeshes) {
      sm.material = shoeStyle === 'sneaker' || shoeStyle === 'high_top' ? soleMat : bootSoleMat;
      sm.scale.y = shoeStyle === 'boot' ? 1.65 : shoeStyle === 'high_top' ? 1.35 : shoeStyle === 'classic' || shoeStyle === 'loafer' ? 0.8 : 1.05;
    }
    for (const um of shoeUpperMeshes) {
      um.scale.set(
        shoeStyle === 'boot' ? 1.06 : shoeStyle === 'high_top' ? 1.03 : 1.0,
        shoeStyle === 'classic' || shoeStyle === 'loafer' ? 0.82 : 1.0,
        1.0
      );
    }

    if (!isNpc) {
      helmetMat.color.set(cfg.helmetColor);
      helmetGroup.visible = cfg.helmetType !== 'none';
      fullFaceParts.visible = cfg.helmetType === 'full';
      if (visor) {
        visor.scale.y = cfg.helmetType === 'full' ? 1.0 : 0.65;
        visor.position.y = cfg.helmetType === 'full' ? 0.184 : 0.204;
      }
      glassesGroup.visible = cfg.sunglasses && cfg.helmetType !== 'full';
      const activeHair = cfg.hairStyle ?? 'fade';
      const reisCrop = isReis && activeHair === 'fade';
      if (playerFadeGroup) playerFadeGroup.visible = activeHair === 'fade' && !isReis;
      if (reisHairGroup) reisHairGroup.visible = reisCrop;
      if (reisFadeMat) hairCap.material = reisCrop ? reisFadeMat : hairMat;
      sideHair.forEach((m) => (m.visible = !isReis));
      if (playerWavyGroup) playerWavyGroup.visible = activeHair === 'wavy';
      if (playerPonyGroup) playerPonyGroup.visible = activeHair === 'ponytail';
      if (playerCapGroup) playerCapGroup.visible = activeHair === 'cap';
      if (cfg.hairColor) {
        hairMat.color.set(cfg.hairColor);
      }
    }
    hairGroup.visible = cfg.helmetType === 'none' || isNpc;
  };

  updateClothing(initialClothing);

  let phase = 0;

  const updateCigaretteGeometry = () => {
    if (!cigPaperMesh || !cigCharMesh || !cigAshMesh || !cigEmberMesh || !cigEmberMat) return;
    // Shorten rolled paper naturally as cigarette burns down
    const remain = 1 - smokingBurn * 0.62;
    const paperLen = 0.072 * remain;
    cigPaperMesh.scale.y = remain;
    cigPaperMesh.position.y = 0.031 + paperLen * 0.5;
    cigCharMesh.position.y = 0.031 + paperLen + 0.0022;

    const ashLen = smokingLightingActive
      ? 0.0035
      : smokingAshFlickPulse > 0.25
        ? 0.004
        : 0.0065 + ((smokingBurn * 3.5) % 1) * 0.011;
    cigAshMesh.scale.y = ashLen / 0.012;
    cigAshMesh.position.y = 0.031 + paperLen + 0.0045 + ashLen * 0.5;
    currentEmberLocalY = 0.031 + paperLen + 0.0045 + ashLen * 0.88;
    cigEmberMesh.position.y = currentEmberLocalY;
    cigTipAnchor.position.y = 0.031 + paperLen + 0.0045 + ashLen + 0.004;
    if (cigEmberHalo) cigEmberHalo.position.y = currentEmberLocalY;
  };

  const setSmokingState: NonNullable<CharacterRig['setSmokingState']> = (st) => {
    smokingActive = st.active;
    smokingTime = st.smokingTimeSec;
    smokingBurn = Math.max(0, Math.min(1, st.burnProgress));
    smokingInhaleHold = st.inhaleHold;
    smokingExhaleActive = st.exhaleActive;
    smokingLightingActive = st.lightingActive;
    smokingBlowRingPulse = st.blowRingPulse;
    smokingAshFlickPulse = st.ashFlickPulse;
    smokingCharge = st.charge;
    cigGroup.visible = st.active && !isNpc;

    if (!st.active) {
      smokingInExhale = false;
      smokingInInhale = false;
      smokingInLighting = false;
      smokeLift = 0;
      lighterLift = 0;
      ashFlickEventPending = false;
      prevAshFlickActive = false;
      lighterGroup.visible = false;
      if (rightHandFingers.index) {
        rightHandFingers.index.position.set(0.025, -0.056, 0.01);
        rightHandFingers.index.rotation.set(0.32, 0, 0.06);
      }
      if (rightHandFingers.middle) {
        rightHandFingers.middle.position.set(0.008, -0.056, 0.01);
        rightHandFingers.middle.rotation.set(0.32, 0, 0);
      }
      if (rightHandFingers.ring) {
        rightHandFingers.ring.position.set(-0.009, -0.056, 0.01);
        rightHandFingers.ring.rotation.set(0.32, 0, -0.04);
      }
      if (rightHandFingers.pinky) {
        rightHandFingers.pinky.position.set(-0.024, -0.056, 0.01);
        rightHandFingers.pinky.rotation.set(0.32, 0, -0.09);
      }
      return;
    }

    updateCigaretteGeometry();
  };

  const setSmoking = (active: boolean, smokingTimeSec = 0, burnProgress = 0) => {
    setSmokingState({
      active,
      smokingTimeSec,
      burnProgress,
      inhaleHold: false,
      exhaleActive: false,
      lightingActive: active && smokingTimeSec < 1.5,
      blowRingPulse: 0,
      ashFlickPulse: 0,
      charge: 0,
    });
  };

  const updateEyelids = (dt: number) => {
    if (isNpc || eyelidPivots.length === 0) return;
    blinkTimer -= dt;
    if (blinkTimer <= 0 && blinkProgress < 0) {
      blinkProgress = 0;
      blinkDoublePending = !blinkDoublePending && Math.random() < 0.18;
      blinkTimer = blinkDoublePending ? 0.18 : 3.0 + Math.random() * 2.6;
    }
    let blinkAmt = 0;
    if (blinkProgress >= 0) {
      blinkProgress += dt;
      if (blinkProgress < 0.065) {
        blinkAmt = blinkProgress / 0.065;
      } else if (blinkProgress < 0.175) {
        blinkAmt = 1 - (blinkProgress - 0.065) / 0.11;
      } else {
        blinkProgress = -1;
      }
    }
    const smokeSquint =
      smokingActive && (smokingInhaleHold || smokingExhaleActive || smokingBlowRingPulse > 0.05)
        ? 0.34
        : smokingActive && smokingLightingActive
          ? 0.24
          : 0;
    const lidScale = THREE.MathUtils.clamp(0.08 + Math.max(blinkAmt, smokeSquint) * 0.94, 0.08, 1.02);
    for (const lp of eyelidPivots) {
      lp.scale.y = lidScale;
    }
  };

  const solveArmToWorldWithPole = (
    arm: typeof leftArmRig,
    targetWorld: THREE.Vector3,
    poleLocalX: number,
    poleLocalY: number,
    poleLocalZ: number
  ) => {
    torso.updateWorldMatrix(true, false);
    _ikTorsoInv.copy(torso.matrixWorld).invert();
    _ikLocal.copy(targetWorld).applyMatrix4(_ikTorsoInv);

    _ikDir.subVectors(_ikLocal, arm.shoulder.position);
    const rawDist = _ikDir.length();
    if (rawDist < 1e-4) return;
    _ikDir.multiplyScalar(1 / rawDist);

    const armL1 = upperArmLen;
    const armL2 = wristOffsetLen; // Exact forearm bone length (zero IK overshoot)
    const dist = THREE.MathUtils.clamp(rawDist, 0.12, armL1 + armL2 - 0.005);
    const cosAlpha = THREE.MathUtils.clamp(
      (armL1 * armL1 + dist * dist - armL2 * armL2) / (2 * armL1 * dist),
      -1,
      1
    );
    const alpha = Math.acos(cosAlpha);
    const cosBeta = THREE.MathUtils.clamp(
      (armL1 * armL1 + armL2 * armL2 - dist * dist) / (2 * armL1 * armL2),
      -1,
      1
    );
    const beta = Math.acos(cosBeta);

    _smokeElbowPole.set(poleLocalX, poleLocalY, poleLocalZ).normalize();
    _smokeElbowPole.addScaledVector(_ikDir, -_smokeElbowPole.dot(_ikDir));
    if (_smokeElbowPole.lengthSq() < 1e-5) {
      _smokeElbowPole.set(Math.sign(poleLocalX || 1) * 0.5, -0.82, 0.25);
      _smokeElbowPole.addScaledVector(_ikDir, -_smokeElbowPole.dot(_ikDir));
    }
    _smokeElbowPole.normalize();

    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);
    _ikU.copy(_ikDir).multiplyScalar(cosA).addScaledVector(_smokeElbowPole, sinA).normalize();
    _ikN.copy(_ikDir).multiplyScalar(sinA).addScaledVector(_smokeElbowPole, -cosA).normalize();

    _ikY.copy(_ikU).negate();
    _ikZ.copy(_ikN);
    _ikX.crossVectors(_ikY, _ikZ).normalize();
    _ikZ.crossVectors(_ikX, _ikY).normalize();

    _ikMat.makeBasis(_ikX, _ikY, _ikZ);
    arm.shoulder.quaternion.setFromRotationMatrix(_ikMat);
    arm.elbow.rotation.set(-(Math.PI - beta), 0, 0);
  };

  const computeSmokingHandQuat = (
    desCigDir: THREE.Vector3,
    desFingerDir: THREE.Vector3,
    out: THREE.Quaternion
  ) => {
    // Cigarette exits knuckle side (-Z local), filter exits palm side (+Z local), fingers point along -Y local
    _smokeHandZ.copy(desCigDir).negate().normalize();
    _smokeHandY.copy(desFingerDir).negate().normalize();
    _smokeHandY.addScaledVector(_smokeHandZ, -_smokeHandY.dot(_smokeHandZ)).normalize();
    _smokeHandX.crossVectors(_smokeHandY, _smokeHandZ).normalize();
    _smokeHandY.crossVectors(_smokeHandZ, _smokeHandX).normalize();
    _smokeHandMat.makeBasis(_smokeHandX, _smokeHandY, _smokeHandZ);
    out.setFromRotationMatrix(_smokeHandMat);
  };

  const applySmokingOverlay = (dt = 0.016) => {
    if (!smokingActive || isNpc) {
      smokingInExhale = false;
      smokingInInhale = false;
      smokingInLighting = false;
      lighterGroup.visible = false;
      return;
    }

    // Natural cigarette grip: index & middle form a clean V around shaft; ring & pinky curl IN toward palm (+Z -> negative X rot)
    if (rightHandFingers.index) {
      rightHandFingers.index.position.set(0.025, -0.056, 0.012);
      rightHandFingers.index.rotation.set(-0.14, 0, 0.1);
    }
    if (rightHandFingers.middle) {
      rightHandFingers.middle.position.set(0.008, -0.056, 0.012);
      rightHandFingers.middle.rotation.set(-0.14, 0, -0.1);
    }
    if (rightHandFingers.ring) {
      rightHandFingers.ring.position.set(-0.009, -0.048, 0.022);
      rightHandFingers.ring.rotation.set(-0.88, 0, -0.05);
    }
    if (rightHandFingers.pinky) {
      rightHandFingers.pinky.position.set(-0.024, -0.046, 0.021);
      rightHandFingers.pinky.rotation.set(-0.96, 0, -0.09);
    }

    // Always keep cigarette mathematically locked in the index/middle V-cleft (never floats or flips)
    cigGroup.position.copy(_smokeCigLocalPos);
    cigGroup.quaternion.copy(_smokeCigLocalQuat);

    const wantMouth = smokingLightingActive || smokingInhaleHold;
    const liftSpeed = wantMouth ? 7.2 : 4.8;
    smokeLift = THREE.MathUtils.lerp(smokeLift, wantMouth ? 1 : 0, Math.min(1, dt * liftSpeed));
    if (wantMouth && smokeLift > 0.985) smokeLift = 1;
    if (!wantMouth && smokeLift < 0.015) smokeLift = 0;

    smokingInLighting = smokingLightingActive;
    smokingInInhale = !smokingLightingActive && smokingInhaleHold && smokeLift > 0.62;
    smokingInExhale = !smokingLightingActive && !smokingInhaleHold && smokingExhaleActive;

    const flickWave =
      smokingAshFlickPulse > 0 ? Math.sin(smokingAshFlickPulse * Math.PI * 2) * 0.34 : 0;
    const isFlickPeak = smokingAshFlickPulse > 0.35 && smokingAshFlickPulse < 0.68;
    if (isFlickPeak && !prevAshFlickActive) {
      ashFlickEventPending = true;
    }
    prevAshFlickActive = isFlickPeak;

    // Head choreography for natural realistic smoking posture
    if (smokingLightingActive) {
      head.rotation.x += 0.14 * smokeLift;
      head.rotation.y -= 0.04 * smokeLift;
      torso.rotation.x -= 0.02 * smokeLift;
    } else if (smokingInhaleHold && smokeLift > 0.15) {
      head.rotation.x += 0.06 * smokeLift;
      head.rotation.y -= 0.04 * smokeLift;
      torso.rotation.x -= 0.04 * smokingCharge;
      torso.position.y += 0.01 * smokingCharge;
    } else if (smokingBlowRingPulse > 0.01) {
      const rp = Math.sin(smokingBlowRingPulse * Math.PI);
      head.rotation.x -= 0.14 * rp;
      torso.rotation.x -= 0.02 * rp;
    } else if (smokingExhaleActive) {
      head.rotation.x -= 0.14;
    }

    // Update world matrices so torso, head, and mouthAnchor reflect current frame posture
    root.updateMatrixWorld(true);
    mouthAnchor.getWorldPosition(_smokeMouthWorld);
    head.getWorldQuaternion(_smokeHeadQuat);
    torso.getWorldQuaternion(_smokeTorsoQuat);

    _smokeHeadRight.set(-1, 0, 0).applyQuaternion(_smokeHeadQuat).normalize();
    _smokeHeadUp.set(0, 1, 0).applyQuaternion(_smokeHeadQuat).normalize();
    _smokeHeadFwd.set(0, 0, 1).applyQuaternion(_smokeHeadQuat).normalize();

    _smokeTorsoRight.set(-1, 0, 0).applyQuaternion(_smokeTorsoQuat).normalize();
    _smokeTorsoUp.set(0, 1, 0).applyQuaternion(_smokeTorsoQuat).normalize();
    _smokeTorsoFwd.set(0, 0, 1).applyQuaternion(_smokeTorsoQuat).normalize();

    // 1) RELAXED HOLDING POSE (elbow tucked comfortably by ribs, wrist at waist-chest, filter in, ember forward-out-up)
    _smokeHoldWristPos.set(-0.235, 0.19, 0.27).applyMatrix4(torso.matrixWorld);
    _smokeCigDir
      .copy(_smokeTorsoFwd)
      .multiplyScalar(0.86)
      .addScaledVector(_smokeTorsoRight, 0.42)
      .addScaledVector(_smokeTorsoUp, 0.18)
      .normalize();
    _smokeBlendDir
      .copy(_smokeTorsoUp)
      .multiplyScalar(0.68)
      .addScaledVector(_smokeTorsoRight, -0.45)
      .addScaledVector(_smokeTorsoFwd, 0.35)
      .normalize();
    computeSmokingHandQuat(_smokeCigDir, _smokeBlendDir, _smokeHoldHandQuat);

    solveArmToWorldWithPole(leftArmRig, _smokeHoldWristPos, -0.28, -0.94, -0.18);
    leftArmRig.shoulder.updateWorldMatrix(true, false);
    leftArmRig.elbow.updateWorldMatrix(true, false);
    _smokeHoldShQ.copy(leftArmRig.shoulder.quaternion);
    const holdElX = leftArmRig.elbow.rotation.x;
    leftArmRig.elbow.getWorldQuaternion(_smokeWristQuat);
    _smokeHoldWrQ.copy(_smokeWristQuat).invert().multiply(_smokeHoldHandQuat);

    if (flickWave !== 0 && smokeLift < 0.2) {
      _smokeFlickEuler.set(flickWave * 0.42, 0, flickWave * 0.55);
      _smokeFlickQuat.setFromEuler(_smokeFlickEuler);
      _smokeHoldWrQ.multiply(_smokeFlickQuat);
    }

    // 2) MOUTH-DRAW / LIGHTING POSE (filter tip dead-center on lips within ~1.7mm, ember forward, palm faces mouth)
    if (smokeLift > 0.001) {
      _smokeCigDir.set(-0.06, -0.04, 1.0).normalize().applyQuaternion(_smokeHeadQuat).normalize();
      _smokeBlendDir
        .copy(_smokeHeadUp)
        .multiplyScalar(0.86)
        .addScaledVector(_smokeHeadRight, -0.42)
        .addScaledVector(_smokeHeadFwd, 0.08)
        .normalize();
      computeSmokingHandQuat(_smokeCigDir, _smokeBlendDir, _smokeDrawHandQuat);

      _smokePinchTarget.copy(_smokeMouthWorld).addScaledVector(_smokeCigDir, _smokeCigPinchOnY);
      _smokePinchOffset.copy(_smokeCigPinchLocal).applyQuaternion(_smokeDrawHandQuat);
      _smokeDrawWristPos.copy(_smokePinchTarget).sub(_smokePinchOffset);

      solveArmToWorldWithPole(leftArmRig, _smokeDrawWristPos, -0.52, -0.82, 0.22);
      leftArmRig.shoulder.updateWorldMatrix(true, false);
      leftArmRig.elbow.updateWorldMatrix(true, false);
      _smokeDrawShQ.copy(leftArmRig.shoulder.quaternion);
      const drawElX = leftArmRig.elbow.rotation.x;
      leftArmRig.elbow.getWorldQuaternion(_smokeWristQuat);
      _smokeDrawWrQ.copy(_smokeWristQuat).invert().multiply(_smokeDrawHandQuat);

      // Alias-free smooth blend from holding arm to mouth-draw arm
      leftArmRig.shoulder.quaternion.copy(_smokeHoldShQ).slerp(_smokeDrawShQ, smokeLift);
      leftArmRig.elbow.rotation.x = THREE.MathUtils.lerp(holdElX, drawElX, smokeLift);
      leftArmRig.handWrist.quaternion.copy(_smokeHoldWrQ).slerp(_smokeDrawWrQ, smokeLift);
    } else {
      leftArmRig.shoulder.quaternion.copy(_smokeHoldShQ);
      leftArmRig.elbow.rotation.x = holdElX;
      leftArmRig.handWrist.quaternion.copy(_smokeHoldWrQ);
    }
    leftArmRig.shoulder.updateWorldMatrix(true, true);

    // Pocket lighter choreography: exact rotated flame offset so flame kisses real burning ember tip at any yaw angle
    let inhaleGlow = 0;
    if (smokingLightingActive) {
      const p = Math.min(1, smokingTime / 1.55);
      const lTarget = p > 0.08 && p < 0.94 ? 1 : 0;
      lighterLift = THREE.MathUtils.lerp(lighterLift, lTarget, Math.min(1, dt * 8.5));
      lighterGroup.visible = lighterLift > 0.08;

      // Compute exact world ember tip directly from locked cigGroup world transform
      cigGroup.updateWorldMatrix(true, false);
      _smokeBlendPos.set(0, 0, 0).applyMatrix4(cigGroup.matrixWorld);
      cigGroup.getWorldQuaternion(_smokeWristQuat);
      _smokeBlendDir.set(0, 1, 0).applyQuaternion(_smokeWristQuat).normalize();
      _smokeEmberWorld
        .copy(_smokeBlendPos)
        .addScaledVector(_smokeBlendDir, currentEmberLocalY + 0.002);

      // Upright world quaternion for lighter (+Y = world UP)
      _smokeLighterX.copy(_smokeHeadRight);
      _smokeLighterX.y = 0;
      if (_smokeLighterX.lengthSq() < 1e-4) _smokeLighterX.set(1, 0, 0);
      _smokeLighterX.normalize();
      _smokeLighterZ.crossVectors(_smokeLighterX, _smokeWorldUp).normalize();
      _smokeLighterMat.makeBasis(_smokeLighterX, _smokeWorldUp, _smokeLighterZ);
      _smokeLighterQuat.setFromRotationMatrix(_smokeLighterMat);

      // Align lighterFlameAnchor (-0.005, 0.06, 0) rotated into world directly beneath ember tip
      _smokeFlameOffset.set(-0.005, 0.06, 0).applyQuaternion(_smokeLighterQuat);
      _smokeLighterPos
        .copy(_smokeEmberWorld)
        .addScaledVector(_smokeWorldUp, -0.004)
        .sub(_smokeFlameOffset);

      _smokeLighterWrist
        .copy(_smokeLighterPos)
        .addScaledVector(_smokeLighterX, -0.018)
        .addScaledVector(_smokeWorldUp, -0.025);
      solveArmToWorldWithPole(rightArmRig, _smokeLighterWrist, 0.56, -0.76, 0.26);
      rightArmRig.handWrist.rotation.set(0.18, -0.22, 0.12);
      rightArmRig.shoulder.updateWorldMatrix(true, true);

      lighterGroup.position.copy(_smokeLighterPos);
      rightArmRig.handWrist.worldToLocal(lighterGroup.position);
      rightArmRig.handWrist.getWorldQuaternion(_smokeWristQuat);
      lighterGroup.quaternion.copy(_smokeWristQuat.invert().multiply(_smokeLighterQuat));

      const flameOn = p > 0.26 && p < 0.86;
      if (flameOuter) flameOuter.visible = flameOn;
      if (flameCore) flameCore.visible = flameOn;
      if (flameHalo) flameHalo.visible = flameOn;
      if (lighterLid) lighterLid.rotation.z = flameOn ? 1.18 : 0.25;
      if (flameOn) {
        const flicker = 0.88 + Math.sin(smokingTime * 42) * 0.14 + Math.cos(smokingTime * 67) * 0.08;
        if (flameOuter) {
          flameOuter.scale.set(0.92 + Math.sin(smokingTime * 31) * 0.08, flicker, 0.92);
          flameOuter.rotation.z = Math.sin(smokingTime * 29) * 0.14;
        }
        if (flameCore) flameCore.scale.setScalar(0.9 + Math.cos(smokingTime * 37) * 0.08);
        if (flameHalo) {
          flameHalo.scale.setScalar(0.9 + flicker * 0.28);
          (flameHalo.material as THREE.MeshBasicMaterial).opacity = 0.24 + flicker * 0.14;
        }
        inhaleGlow = 0.85 * lighterLift;
      }
    } else {
      lighterLift = 0;
      lighterGroup.visible = false;
      if (smokingInInhale) {
        inhaleGlow = 0.52 + smokingCharge * 0.65;
      }
    }

    // Ember glow flares hot orange-red during lighting & manual inhale holds
    if (cigEmberMat) {
      const pulse = 0.76 + Math.sin(smokingTime * 4.2) * 0.14 + inhaleGlow * 2.25;
      cigEmberMat.emissiveIntensity = pulse;
      cigEmberMat.color.setHex(inhaleGlow > 0.25 ? 0xff8a1f : 0xff3b00);
    }
    if (cigEmberHalo) {
      const lMat = cigEmberHalo.material as THREE.MeshBasicMaterial;
      lMat.opacity = 0.1 + inhaleGlow * 0.28;
      cigEmberHalo.scale.setScalar(0.85 + Math.min(0.5, inhaleGlow * 0.48));
    }
  };

  const animate: CharacterRig['animate'] = (
    dt,
    state,
    speedFactor,
    leanRad,
    wheelieRad,
    rideStyle = 'city',
    attackProgress = 0,
    attackVariant = 0
  ) => {
    shadowPlane.visible = state !== 'ride' && state !== 'pillion';
    leftArmRig.shoulder.position.y = 0.435;
    rightArmRig.shoulder.position.y = 0.435;
    updateEyelids(dt);

    if (state === 'pillion') {
      // Dedicated rear-seat passenger posture: pelvis sits flush on rear passenger pad
      phase += dt * (1.8 + Math.min(2.2, Math.max(0, speedFactor) * 2.0));
      const pBreath = Math.sin(phase) * 0.011;
      bodyPivot.position.set(0, -0.79, 0);
      bodyPivot.rotation.set(0, 0, 0);
      torso.position.y = 0.91 + pBreath;
      torso.rotation.set(0.14 + Math.min(0.08, Math.max(0, speedFactor) * 0.06) + pBreath * 0.4, 0, leanRad * 0.28);
      head.rotation.set(-0.08 - pBreath * 0.4, -leanRad * 0.35, -leanRad * 0.16);
      // Legs straddling rear saddle naturally, knees bent onto passenger footpegs
      leftLegRig.hip.position.set(-0.155, 0.87, 0.01);
      rightLegRig.hip.position.set(0.155, 0.87, 0.01);
      leftLegRig.hip.rotation.set(-1.06, 0.24, -0.16);
      rightLegRig.hip.rotation.set(-1.06, -0.24, 0.16);
      leftLegRig.knee.rotation.set(1.42, 0, 0);
      rightLegRig.knee.rotation.set(1.42, 0, 0);
      leftLegRig.footGroup.rotation.x = -0.18;
      rightLegRig.footGroup.rotation.x = -0.18;
      // Arms gently curved downward beside thighs holding rear grab rail/rider waist (zero clipping)
      leftArmRig.shoulder.rotation.set(-0.26, 0.18, 0.28);
      rightArmRig.shoulder.rotation.set(-0.26, -0.18, -0.28);
      leftArmRig.elbow.rotation.set(-0.88, 0.12, 0);
      rightArmRig.elbow.rotation.set(-0.88, -0.12, 0);
      return;
    }

    if (state === 'ride') {
      // Pelvis bottom sits at y=0.79 inside bodyPivot -> -0.79 lands flush on riderSeatAnchor saddle surface
      bodyPivot.position.set(0, -0.79, -0.01);
      bodyPivot.rotation.set(0, 0, 0);
      torso.rotation.y = 0;

      const isSport = rideStyle === 'sport' || rideStyle === 'superbike';
      const isScooter = rideStyle === 'scooter' || rideStyle === 'retro_scooter';
      const isNaked = rideStyle === 'naked' || rideStyle === 'city';
      const isTuck = rideStyle === 'tuck';
      const isMotocrossPose = rideStyle === 'motocross';
      phase += dt * (isTuck ? 2.4 : 1.7);
      const rideBreath = Math.sin(phase) * 0.012;

      const baseLean = isTuck
        ? 1.38
        : isMotocrossPose
        ? 0.28
        : rideStyle === 'superbike'
        ? 0.48
        : rideStyle === 'sport'
        ? 0.42
        : rideStyle === 'naked'
        ? 0.24
        : rideStyle === 'commuter' || rideStyle === 'upright' || rideStyle === 'city'
        ? 0.22
        : rideStyle === 'retro_scooter'
        ? 0.18
        : rideStyle === 'scooter'
        ? 0.22
        : 0.2;
      const torsoLean = isTuck
        ? 1.38 + Math.min(0.08, Math.max(0, speedFactor) * 0.06)
        : baseLean + Math.min(0.14, Math.max(0, speedFactor) * 0.1);
      const wheelieCounter = Math.min(isTuck ? 0.34 : 0.48, wheelieRad * 0.42);

      if (isTuck) {
        // Horizontal aero tuck resting flush on saddle & clear above tank
        bodyPivot.position.set(0, -0.76, -0.04);
        torso.position.y = 0.89 + rideBreath * 0.6;
        torso.rotation.x = Math.min(1.48, torsoLean + 0.04) - wheelieCounter * 0.48;
        torso.rotation.z = leanRad * 0.2;
        head.rotation.set(-1.32 + wheelieCounter * 0.36, -leanRad * 0.22, -leanRad * 0.14);
      } else {
        torso.position.y = 0.92 + rideBreath;
        torso.rotation.x = torsoLean - wheelieCounter + rideBreath * 0.5;
        torso.rotation.z = leanRad * 0.3;
        // Rider naturally looks into corners & reacts smoothly to acceleration/wheelie
        head.rotation.set(
          -torsoLean * 0.72 + wheelieCounter * 0.5 - rideBreath * 0.4,
          -leanRad * 0.48,
          -leanRad * 0.22
        );
      }

      // Natural stop-at-light foot dab (kept tucked when lying flat!)
      const stopFactor = isTuck ? 0 : 1 - Math.min(1, Math.max(0, speedFactor) * 6.5);

      if (isTuck) {
        // Legs completely straight & horizontal extending behind the rear fender/rack (Superman tuck)
        leftLegRig.hip.position.set(-0.118, 0.87, -0.02);
        rightLegRig.hip.position.set(0.118, 0.87, -0.02);
        leftLegRig.hip.rotation.set(Math.PI / 2 - 0.04, 0.02, -0.035);
        rightLegRig.hip.rotation.set(Math.PI / 2 - 0.04, -0.02, 0.035);
        leftLegRig.knee.rotation.set(0.05, 0, 0);
        rightLegRig.knee.rotation.set(0.05, 0, 0);
        leftLegRig.footGroup.rotation.x = -0.44;
        rightLegRig.footGroup.rotation.x = -0.44;
      } else if (isScooter) {
        const footSpread = rideStyle === 'retro_scooter' ? 0.115 : 0.142;
        const stopBendHip = rideStyle === 'retro_scooter' ? -0.7 : -0.64;
        const stopBendKnee = rideStyle === 'retro_scooter' ? 1.04 : 0.92;
        leftLegRig.hip.position.set(-footSpread, 0.87, 0.03);
        rightLegRig.hip.position.set(footSpread, 0.87, 0.03);
        leftLegRig.hip.rotation.set(-1.26, 0.08, -0.05);
        rightLegRig.hip.rotation.set(
          THREE.MathUtils.lerp(-1.26, stopBendHip, stopFactor),
          -0.08 - stopFactor * 0.14,
          0.05 + stopFactor * 0.16
        );
        leftLegRig.knee.rotation.set(1.32, 0, 0);
        rightLegRig.knee.rotation.set(THREE.MathUtils.lerp(1.32, stopBendKnee, stopFactor), 0, 0);
        leftLegRig.footGroup.rotation.x = -0.04;
        rightLegRig.footGroup.rotation.x = -0.04 - stopFactor * 0.12;
      } else if (rideStyle === 'cruiser') {
        leftLegRig.hip.position.set(-0.16, 0.87, 0.02);
        rightLegRig.hip.position.set(0.16, 0.87, 0.02);
        leftLegRig.hip.rotation.set(-1.24, 0.24, -0.14);
        rightLegRig.hip.rotation.set(-1.24 + stopFactor * 0.56, -0.24, 0.14 + stopFactor * 0.16);
        leftLegRig.knee.rotation.set(1.0, 0, 0);
        rightLegRig.knee.rotation.set(1.0 - stopFactor * 0.24, 0, 0);
        leftLegRig.footGroup.rotation.x = 0.22;
        rightLegRig.footGroup.rotation.x = 0.22 - stopFactor * 0.2;
      } else if (isSport) {
        leftLegRig.hip.position.set(-0.148, 0.87, 0.015);
        rightLegRig.hip.position.set(0.148, 0.87, 0.015);
        leftLegRig.hip.rotation.set(-1.08, 0.22, -0.15);
        rightLegRig.hip.rotation.set(-1.08 + stopFactor * 0.52, -0.22 - stopFactor * 0.1, 0.15 + stopFactor * 0.17);
        leftLegRig.knee.rotation.set(1.48, 0, 0);
        rightLegRig.knee.rotation.set(1.48 - stopFactor * 0.72, 0, 0);
        leftLegRig.footGroup.rotation.x = -0.24;
        rightLegRig.footGroup.rotation.x = -0.24 + stopFactor * 0.12;
      } else if (isNaked) {
        leftLegRig.hip.position.set(-0.148, 0.87, 0.018);
        rightLegRig.hip.position.set(0.148, 0.87, 0.018);
        leftLegRig.hip.rotation.set(-1.04, 0.2, -0.13);
        rightLegRig.hip.rotation.set(-1.04 + stopFactor * 0.48, -0.2 - stopFactor * 0.1, 0.13 + stopFactor * 0.17);
        leftLegRig.knee.rotation.set(1.38, 0, 0);
        rightLegRig.knee.rotation.set(1.38 - stopFactor * 0.62, 0, 0);
        leftLegRig.footGroup.rotation.x = -0.2;
        rightLegRig.footGroup.rotation.x = -0.2 + stopFactor * 0.08;
      } else {
        // Commuter / YBR 125 upright seated stance
        leftLegRig.hip.position.set(-0.142, 0.87, 0.015);
        rightLegRig.hip.position.set(0.142, 0.87, 0.015);
        leftLegRig.hip.rotation.set(-1.02, 0.18, -0.12);
        rightLegRig.hip.rotation.set(-1.02 + stopFactor * 0.46, -0.18 - stopFactor * 0.1, 0.12 + stopFactor * 0.16);
        leftLegRig.knee.rotation.set(1.32, 0, 0);
        rightLegRig.knee.rotation.set(1.32 - stopFactor * 0.56, 0, 0);
        leftLegRig.footGroup.rotation.x = -0.16;
        rightLegRig.footGroup.rotation.x = -0.16 + stopFactor * 0.06;
      }

      // Baseline arm pose (immediately refined to exact grip coordinates by aimArmsToGrips)
      const armReach =
        (isTuck
          ? -1.56
          : isMotocrossPose
          ? -1.04
          : rideStyle === 'superbike'
          ? -1.12
          : rideStyle === 'sport'
          ? -1.08
          : isScooter
          ? -0.96
          : isNaked
          ? -1.08
          : -1.02) -
        Math.min(0.28, wheelieCounter * 0.45);
      const elbowBend =
        (isTuck ? -0.14 : isMotocrossPose ? -0.52 : isSport ? -0.4 : isScooter ? -0.34 : -0.38) +
        Math.min(0.22, wheelieCounter * 0.35);
      const shoulderSplay = isTuck
        ? 0.05
        : isMotocrossPose
        ? 0.3
        : isSport
        ? 0.12
        : rideStyle === 'naked'
        ? 0.22
        : 0.16;
      leftArmRig.shoulder.rotation.set(armReach, 0, -shoulderSplay);
      rightArmRig.shoulder.rotation.set(armReach, 0, shoulderSplay);
      leftArmRig.elbow.rotation.set(elbowBend, 0, 0);
      rightArmRig.elbow.rotation.set(elbowBend, 0, 0);
      leftArmRig.handWrist.rotation.set(0, 0, 0);
      rightArmRig.handWrist.rotation.set(0, 0, 0);
      return;
    }

    leftLegRig.footGroup.rotation.x = 0;
    rightLegRig.footGroup.rotation.x = 0;
    // Standing / walking: orient palms inward toward legs
    leftArmRig.handWrist.rotation.set(0, 1.28, 0);
    rightArmRig.handWrist.rotation.set(0, -1.28, 0);

    if (state === 'sit') {
      // Natural upright seated pose for sofas & kahvehane chairs:
      // Root Y should match the seat top surface height (~0.42..0.44m).
      shadowPlane.visible = false;
      bodyPivot.rotation.set(0, 0, 0);
      bodyPivot.position.set(0, -0.84, -0.06);
      torso.position.y = 0.9;
      torso.rotation.set(-0.08, 0, 0);
      head.rotation.set(0.06, Math.sin((phase += dt * 0.85)) * 0.05, 0);

      leftLegRig.hip.position.set(-0.12, 0.87, 0.04);
      rightLegRig.hip.position.set(0.12, 0.87, 0.04);
      leftLegRig.hip.rotation.set(-Math.PI / 2 + 0.05, 0.04, 0);
      rightLegRig.hip.rotation.set(-Math.PI / 2 + 0.05, -0.04, 0);
      leftLegRig.knee.rotation.set(Math.PI / 2 - 0.05, 0, 0);
      rightLegRig.knee.rotation.set(Math.PI / 2 - 0.05, 0, 0);
      leftLegRig.footGroup.rotation.x = 0;
      rightLegRig.footGroup.rotation.x = 0;

      leftArmRig.shoulder.rotation.set(-0.58, 0, -0.14);
      rightArmRig.shoulder.rotation.set(-0.58, 0, 0.14);
      leftArmRig.elbow.rotation.set(-0.88, 0, 0);
      rightArmRig.elbow.rotation.set(-0.88, 0, 0);
      leftArmRig.handWrist.rotation.set(0, 0.4, 0);
      rightArmRig.handWrist.rotation.set(0, -0.4, 0);
      applySmokingOverlay(dt);
      return;
    }

    if (state === 'sleep') {
      // Natural horizontal sleeping pose on bed mattress (head points toward -Z in local rig space)
      shadowPlane.visible = false;
      bodyPivot.rotation.set(-Math.PI / 2, 0, 0);
      bodyPivot.position.set(0, 0.12, 0.72);
      torso.position.y = 0.92;
      torso.rotation.set(0, 0, 0);
      head.rotation.set(0, 0.18, 0);

      leftLegRig.hip.position.set(-0.11, 0.87, 0);
      rightLegRig.hip.position.set(0.11, 0.87, 0);
      leftLegRig.hip.rotation.set(0.02, 0, -0.04);
      rightLegRig.hip.rotation.set(0.04, 0, 0.05);
      leftLegRig.knee.rotation.set(0.12, 0, 0);
      rightLegRig.knee.rotation.set(0.18, 0, 0);

      leftArmRig.shoulder.rotation.set(-0.1, 0, -0.18);
      rightArmRig.shoulder.rotation.set(-0.22, 0, 0.22);
      leftArmRig.elbow.rotation.set(-0.35, 0, 0);
      rightArmRig.elbow.rotation.set(-0.55, 0, 0);
      return;
    }

    if (state === 'fall') {
      const p = Math.max(0, Math.min(1, attackProgress));
      // Smooth knockdown arc: tumble back (0..0.28) -> stunned sprawl (0.28..1)
      const fallEase = p <= 0 ? 1 : p < 0.28 ? 1 - Math.pow(1 - p / 0.28, 3) : 1;
      const bounce = p > 0.28 && p < 0.42 ? Math.sin(((p - 0.28) / 0.14) * Math.PI) * 0.12 : 0;
      const groan = p > 0.42 ? Math.sin(p * 28) * 0.04 : 0;

      bodyPivot.rotation.set(-fallEase * (Math.PI / 2.08), 0, fallEase * 0.08);
      bodyPivot.position.set(0, 0.16 * fallEase + bounce, -0.18 * fallEase);
      torso.position.y = 0.92;
      torso.rotation.set(groan, 0, groan * 0.5);
      head.rotation.set(0.18 * fallEase + groan * 1.4, groan * 2.2, 0.14 * fallEase);

      leftArmRig.shoulder.rotation.set(-0.65 * fallEase, 0, -0.68 * fallEase);
      rightArmRig.shoulder.rotation.set(-0.48 * fallEase, 0, 0.72 * fallEase);
      leftArmRig.elbow.rotation.set(-0.42 * fallEase, 0, 0);
      rightArmRig.elbow.rotation.set(-0.68 * fallEase, 0, 0);
      leftLegRig.hip.rotation.set(-0.18 * fallEase, 0, -0.14 * fallEase);
      rightLegRig.hip.rotation.set(-0.24 * fallEase, 0, 0.18 * fallEase);
      leftLegRig.knee.rotation.set(0.32 * fallEase, 0, 0);
      rightLegRig.knee.rotation.set(0.62 * fallEase, 0, 0);
      return;
    }

    if (state === 'stagger') {
      const p = Math.max(0, Math.min(1, attackProgress));
      // Snap back on impact, recover smoothly
      const whip = Math.sin(Math.min(1, p * 1.45) * Math.PI);
      const twistDir = attackVariant % 2 === 1 ? -1 : 1;

      bodyPivot.rotation.set(-whip * 0.22, 0, 0);
      bodyPivot.position.set(0, -whip * 0.04, -whip * 0.12);
      torso.position.y = 0.92;
      torso.rotation.set(-whip * 0.34, twistDir * whip * 0.35, -twistDir * whip * 0.14);
      head.rotation.set(-whip * 0.42, -twistDir * whip * 0.45, twistDir * whip * 0.2);

      // Defensive arms flare upward near chest/face
      leftArmRig.shoulder.rotation.set(-1.1 * whip - 0.25, 0, -0.35 * whip);
      rightArmRig.shoulder.rotation.set(-0.95 * whip - 0.25, 0, 0.42 * whip);
      leftArmRig.elbow.rotation.set(-1.35 * whip - 0.35, 0, 0);
      rightArmRig.elbow.rotation.set(-1.25 * whip - 0.35, 0, 0);
      leftLegRig.hip.rotation.set(-0.18 * whip, 0, -0.05);
      rightLegRig.hip.rotation.set(0.24 * whip, 0, 0.06);
      leftLegRig.knee.rotation.set(0.38 * whip, 0, 0);
      rightLegRig.knee.rotation.set(0.22 * whip, 0, 0);
      return;
    }

    if (state === 'getup') {
      const p = Math.max(0, Math.min(1, attackProgress));
      const lie = 1 - p * p * (3 - 2 * p);
      const crouch = Math.sin(p * Math.PI);

      bodyPivot.rotation.set(-lie * (Math.PI / 2.08), 0, lie * 0.08);
      bodyPivot.position.set(0, 0.16 * lie - 0.1 * crouch, -0.18 * lie);
      torso.position.y = 0.92;
      torso.rotation.set(0.55 * crouch, 0, 0);
      head.rotation.set(-0.35 * crouch, 0, 0);

      rightArmRig.shoulder.rotation.set(-0.95 * crouch - 0.4 * lie, 0, 0.25 * lie);
      rightArmRig.elbow.rotation.set(-0.6 * crouch, 0, 0);
      leftArmRig.shoulder.rotation.set(-0.55 * crouch - 0.5 * lie, 0, -0.35 * lie);
      leftArmRig.elbow.rotation.set(-0.85 * crouch, 0, 0);
      leftLegRig.hip.rotation.set(-0.9 * crouch, 0, -0.08 * crouch);
      rightLegRig.hip.rotation.set(-0.45 * crouch, 0, 0.08 * crouch);
      leftLegRig.knee.rotation.set(1.25 * crouch, 0, 0);
      rightLegRig.knee.rotation.set(0.95 * crouch, 0, 0);
      return;
    }

    bodyPivot.rotation.set(0, 0, 0);
    bodyPivot.position.set(0, 0, 0);
    torso.position.y = 0.92;
    torso.rotation.y = 0;
    torso.rotation.z = 0;
    leftLegRig.hip.position.set(-0.11, 0.87, 0);
    rightLegRig.hip.position.set(0.11, 0.87, 0);
    head.rotation.set(0, 0, 0);

    if (state === 'guard') {
      phase += dt * 3.8;
      const bob = Math.sin(phase) * 0.025;
      bodyPivot.position.y = -0.04 + bob;
      torso.rotation.set(0.12, -0.22, 0);
      head.rotation.set(-0.08, 0.2, 0);

      leftArmRig.shoulder.rotation.set(-0.98, 0.14, -0.18);
      leftArmRig.elbow.rotation.set(-1.55, 0, 0);
      rightArmRig.shoulder.rotation.set(-0.86, -0.12, 0.16);
      rightArmRig.elbow.rotation.set(-1.68, 0, 0);

      leftLegRig.hip.rotation.set(-0.24, 0, -0.06);
      rightLegRig.hip.rotation.set(0.22, 0, 0.06);
      leftLegRig.knee.rotation.set(0.32, 0, 0);
      rightLegRig.knee.rotation.set(0.26, 0, 0);
      return;
    }

    if (state === 'punch') {
      // Overhauled boxing kinetic chain: guard -> coil -> snap extension -> crisp retract
      const p = Math.max(0, Math.min(1, attackProgress));
      const comboVariant = ((attackVariant % 3) + 3) % 3;
      const isHook = comboVariant === 2;
      const isLeftLead = comboVariant !== 1; // 0: jab, 1: cross, 2: lead hook
      // Anatomical left arm sits at +X (rightArmRig), anatomical right at -X (leftArmRig) when facing +Z
      const strikeArm = isLeftLead ? rightArmRig : leftArmRig;
      const guardArm = isLeftLead ? leftArmRig : rightArmRig;
      const sSign = isLeftLead ? 1 : -1;

      const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -9 * x));
      let coil = 0;
      let snap = 0;
      if (p < 0.16) {
        coil = Math.sin((p / 0.16) * (Math.PI * 0.5));
      } else if (p < 0.34) {
        const k = (p - 0.16) / 0.18;
        coil = 1 - k;
        snap = easeOutExpo(k);
      } else if (p < 0.50) {
        snap = 1.0;
      } else {
        const k = (p - 0.50) / 0.50;
        const r = 1 - k * k * (3 - 2 * k);
        snap = r;
      }

      const fwd = isHook ? 0.14 : isLeftLead ? 0.10 : 0.15;
      bodyPivot.position.set(-sSign * snap * 0.025, -snap * 0.042 - coil * 0.02, snap * fwd - coil * 0.04);
      bodyPivot.rotation.set(0, sSign * (coil * 0.22 - snap * (isHook ? 0.56 : 0.38)), 0);

      if (isHook) {
        // Horizontal boxing hook: tight 90° elbow whipping across the centerline
        const hookSweep = -coil * 0.58 + snap * 0.82;
        torso.rotation.set(0.16 + snap * 0.10, sSign * (coil * 0.28 - snap * 0.62), -sSign * snap * 0.10);
        head.rotation.set(-0.08, -sSign * (coil * 0.16 - snap * 0.42), sSign * 0.04 * snap);
        strikeArm.shoulder.rotation.set(-1.38 - snap * 0.18, sSign * hookSweep, sSign * (0.42 - snap * 0.28));
        strikeArm.elbow.rotation.set(-1.42 + snap * 0.24, 0, 0);
        strikeArm.handWrist.rotation.set(0.08 * snap, -sSign * (0.95 + snap * 0.4), 0);
      } else {
        // Straight crisp jab / cross punching straight along +Z
        torso.rotation.set(0.12 + snap * 0.14, sSign * (coil * 0.24 - snap * (isLeftLead ? 0.32 : 0.54)), -sSign * snap * 0.05);
        head.rotation.set(-0.08, -sSign * (coil * 0.16 - snap * (isLeftLead ? 0.24 : 0.42)), 0);
        strikeArm.shoulder.rotation.set(-1.05 - snap * 0.58 + coil * 0.18, sSign * (-snap * 0.12 + coil * 0.16), sSign * 0.08);
        strikeArm.elbow.rotation.set(-1.45 + snap * 1.38, 0, 0);
        strikeArm.handWrist.rotation.set(0, -sSign * (1.28 - snap * 1.2), sSign * snap * 0.3);
      }

      // Opposite hand stays glued tightly to chin/cheek in true boxing guard
      guardArm.shoulder.rotation.set(-1.02 + snap * 0.12, -sSign * 0.18, -sSign * 0.16);
      guardArm.elbow.rotation.set(-1.74, 0, 0);
      guardArm.handWrist.rotation.set(0, sSign * 0.85, 0);

      // Grounded athletic stance with rear heel pivot on cross/hook
      leftLegRig.hip.rotation.set(-0.22 - snap * 0.14, sSign < 0 ? 0.18 * snap : 0, -0.06);
      rightLegRig.hip.rotation.set(0.24 + snap * 0.14, sSign > 0 ? -0.18 * snap : 0, 0.06);
      leftLegRig.knee.rotation.set(0.26 + snap * 0.1, 0, 0);
      rightLegRig.knee.rotation.set(0.24 + snap * 0.08, 0, 0);
      return;
    }

    if (state === 'kick') {
      // Overhauled martial arts kicks: chamber -> whip extension -> balance guard -> recoil
      const p = Math.max(0, Math.min(1, attackProgress));
      const isRoundhouse = attackVariant % 2 === 1;
      const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
      let chamber = 0;
      let ext = 0;
      if (p < 0.22) {
        const k = p / 0.22;
        chamber = Math.sin(k * Math.PI * 0.5);
      } else if (p < 0.40) {
        const k = (p - 0.22) / 0.18;
        chamber = 1.0;
        ext = easeOutCubic(k);
      } else if (p < 0.54) {
        chamber = 1.0;
        ext = 1.0;
      } else if (p < 0.74) {
        const k = (p - 0.54) / 0.20;
        chamber = 1.0;
        ext = 1.0 - k * k;
      } else {
        const k = (p - 0.74) / 0.26;
        chamber = 1.0 - k * k * (3 - 2 * k);
      }

      if (isRoundhouse) {
        // High athletic roundhouse kick (döner tekme) with hip turnover & counterweight arms
        bodyPivot.rotation.set(0, -0.32 * chamber + ext * 0.78, -0.12 * ext);
        bodyPivot.position.set(-0.04 * ext, -0.025 * chamber, 0.06 * ext);
        torso.rotation.set(-0.14 * ext, -0.28 * ext, -0.32 * ext);
        head.rotation.set(0.10 * ext, -0.28 * ext, 0.22 * ext);

        leftLegRig.hip.rotation.set(-chamber * 1.12 - ext * 0.42, -0.22 * chamber, -0.68 * chamber - 0.18 * ext);
        leftLegRig.knee.rotation.set(1.55 * chamber * (1 - ext * 0.94), 0, 0);
        leftLegRig.footGroup.rotation.x = 0.34 * ext;

        rightLegRig.hip.rotation.set(0.10 * ext, 0.35 * chamber, 0.08 * ext);
        rightLegRig.knee.rotation.set(0.16 * chamber, 0, 0);
        rightLegRig.footGroup.rotation.x = 0;

        leftArmRig.shoulder.rotation.set(0.28 * ext - 0.25 * chamber, 0, -0.52 * chamber);
        rightArmRig.shoulder.rotation.set(-0.92, -0.18, 0.24);
        leftArmRig.elbow.rotation.set(-0.78, 0, 0);
        rightArmRig.elbow.rotation.set(-1.55, 0, 0);
      } else {
        // Clean Muay Thai front push kick (teep) driving straight forward
        bodyPivot.position.set(0, -0.02 * chamber, 0.07 * ext);
        bodyPivot.rotation.set(-0.06 * ext, 0.08 * chamber, 0);
        torso.rotation.set(-0.22 * ext - 0.05 * chamber, -0.18 * chamber, -0.05 * ext);
        head.rotation.set(0.16 * ext, 0.12 * chamber, 0);

        leftLegRig.hip.rotation.set(-chamber * 1.28 - ext * 0.38, 0, -0.04);
        leftLegRig.knee.rotation.set(1.68 * chamber * (1 - ext * 0.96), 0, 0);
        leftLegRig.footGroup.rotation.x = -0.38 * ext;

        rightLegRig.hip.rotation.set(0.12 * ext, 0, 0.04);
        rightLegRig.knee.rotation.set(0.14 * chamber, 0, 0);
        rightLegRig.footGroup.rotation.x = 0;

        leftArmRig.shoulder.rotation.set(-0.2 + 0.42 * ext, 0, -0.36 * chamber);
        rightArmRig.shoulder.rotation.set(-0.98, -0.14, 0.20);
        leftArmRig.elbow.rotation.set(-0.92, 0, 0);
        rightArmRig.elbow.rotation.set(-1.62, 0, 0);
      }
      return;
    }

    if (state === 'walk' || state === 'run') {
      // Upgraded biomechanical walk/run cycle: heel-toe roll, double-bob, hip sway, counter-twist, steady head
      const isRun = state === 'run';
      const rate = isRun ? 11.4 : 7.6;
      phase += dt * rate * Math.max(0.55, speedFactor);
      const amp = isRun ? 0.72 : 0.46;
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const s2 = Math.sin(phase * 2);

      // Left leg forward when s > 0, right leg forward when s < 0
      const lSwing = Math.max(0, -c);
      const rSwing = Math.max(0, c);
      leftLegRig.hip.rotation.set(s * amp, 0, -0.015 * s);
      rightLegRig.hip.rotation.set(-s * amp, 0, -0.015 * s);
      leftLegRig.knee.rotation.set(
        isRun
          ? 0.14 + lSwing * 1.12 + Math.max(0, s) * 0.18
          : 0.06 + lSwing * 0.62 + Math.max(0, s) * 0.08,
        0,
        0
      );
      rightLegRig.knee.rotation.set(
        isRun
          ? 0.14 + rSwing * 1.12 + Math.max(0, -s) * 0.18
          : 0.06 + rSwing * 0.62 + Math.max(0, -s) * 0.08,
        0,
        0
      );
      // Heel strike & toe-off ankle roll so feet never look stiff or slidey
      leftLegRig.footGroup.rotation.x = -s * (isRun ? 0.28 : 0.22) + lSwing * 0.16;
      rightLegRig.footGroup.rotation.x = s * (isRun ? 0.28 : 0.22) + rSwing * 0.16;

      // Natural opposite arm swing with athletic bent elbow on forward drive
      const armAmp = isRun ? 0.74 : 0.42;
      leftArmRig.shoulder.rotation.set(-s * armAmp, 0, 0.08);
      rightArmRig.shoulder.rotation.set(s * armAmp, 0, -0.08);
      leftArmRig.elbow.rotation.set((isRun ? -0.95 : -0.26) - Math.max(0, -s) * (isRun ? 0.55 : 0.36), 0, 0);
      rightArmRig.elbow.rotation.set((isRun ? -0.95 : -0.26) - Math.max(0, s) * (isRun ? 0.55 : 0.36), 0, 0);

      // Pelvis bob (lowest on double-support, highest passing) + counter-rotated ribcage + steady head
      const bob = isRun ? Math.abs(s) * 0.056 : (0.5 - 0.5 * s2) * 0.024;
      bodyPivot.position.set(s * (isRun ? 0.012 : 0.016), bob, 0);
      bodyPivot.rotation.set(0, s * (isRun ? 0.085 : 0.055), s * (isRun ? 0.02 : 0.014));
      torso.position.y = 0.92;
      torso.rotation.set(isRun ? 0.18 : 0.05, -s * (isRun ? 0.14 : 0.095), -s * (isRun ? 0.032 : 0.022));
      torso.scale.set(1, 1, 1);
      head.rotation.set(
        -(isRun ? 0.14 : 0.04) + s2 * 0.012,
        s * (isRun ? 0.04 : 0.028),
        s * 0.012
      );
      if (!isRun) {
        applySmokingOverlay(dt);
      }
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
    } else if (state === 'mount' || state === 'dismount') {
      // Purpose-authored mount/dismount choreography. Each phase has its own timing:
      // brace -> transfer weight -> clear the saddle -> plant foot -> settle.
      const p = THREE.MathUtils.clamp(attackProgress, 0, 1);
      const isMount = state === 'mount';
      const onLeftSide = attackVariant >= 0;
      const sideSign = onLeftSide ? -1 : 1;
      const smoothStep = (a: number, b: number, x: number) => {
        const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
        return t * t * (3 - 2 * t);
      };
      const smoother = (a: number, b: number, x: number) => {
        const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
        return t * t * t * (t * (t * 6 - 15) + 10);
      };

      // On mount the outside leg clears the rear saddle only after the rider has braced.
      // On dismount the same leg starts lifting after the rider has shifted onto the planted foot.
      const arcT = isMount
        ? THREE.MathUtils.clamp((p - 0.19) / 0.55, 0, 1)
        : THREE.MathUtils.clamp((p - 0.14) / 0.53, 0, 1);
      const legArc = Math.sin(arcT * Math.PI);
      const legClear = isMount
        ? smoother(0.19, 0.70, p)
        : 1 - smoother(0.16, 0.70, p);
      const sitBlend = isMount
        ? smoother(0.48, 0.94, p)
        : 1 - smoother(0.43, 0.82, p);
      const handBrace = isMount
        ? smoother(0.05, 0.32, p)
        : 1 - smoother(0.68, 0.91, p);
      const weightShift = Math.sin(Math.PI * (isMount
        ? smoother(0.08, 0.58, p)
        : smoother(0.08, 0.64, p)));
      const landSettle = isMount
        ? (p > 0.82 ? Math.sin(((p - 0.82) / 0.18) * Math.PI) * -0.018 : 0)
        : (p > 0.68 && p < 0.94 ? Math.sin(((p - 0.68) / 0.26) * Math.PI) * 0.014 : 0);

      const isSport = rideStyle === 'sport' || rideStyle === 'superbike';
      const isScooter = rideStyle === 'scooter' || rideStyle === 'retro_scooter';
      const isMotocross = rideStyle === 'motocross';
      const seatTorsoLean = isSport ? (rideStyle === 'superbike' ? 0.48 : 0.42)
        : isMotocross ? 0.28 : isScooter ? 0.20 : rideStyle === 'cruiser' ? 0.16 : 0.22;
      const seatHeadPitch = -seatTorsoLean * 0.72;
      const seatHipX = isSport ? (rideStyle === 'superbike' ? -1.08 : -1.08)
        : isScooter ? -1.26 : isMotocross ? -1.04 : rideStyle === 'cruiser' ? -1.24 : -1.02;
      const seatKneeX = isSport ? 1.48 : isScooter ? 1.32 : isMotocross ? 1.38 : rideStyle === 'cruiser' ? 1.0 : 1.32;
      const seatArmX = isSport ? (rideStyle === 'superbike' ? -1.12 : -1.08)
        : isScooter ? -0.96 : isMotocross ? -1.04 : rideStyle === 'naked' ? -1.08 : -1.02;
      const seatElbowX = isSport ? -0.40 : isScooter ? -0.34 : isMotocross ? -0.52 : -0.38;
      const seatSplay = isSport ? 0.12 : isMotocross ? 0.30 : rideStyle === 'naked' ? 0.22 : 0.16;
      const seatSpread = isScooter ? (rideStyle === 'retro_scooter' ? 0.115 : 0.142)
        : isSport ? 0.148 : rideStyle === 'cruiser' ? 0.16 : 0.142;
      const seatKnee = seatKneeX;
      const dismountFootPlant = !isMount ? smoother(0.54, 0.76, p) : 0;

      shadowPlane.visible = isMount ? p < 0.18 : p > 0.72;

      // Torso leads the motion before the hips move. A small counter-rotation keeps the
      // head level while the pelvis turns toward the bike, avoiding a stiff one-piece pivot.
      const faceBikeYaw = -sideSign * (1 - sitBlend) * (0.30 + legArc * 0.18);
      const chestReach = handBrace * (1 - sitBlend * 0.12);
      bodyPivot.position.set(
        sideSign * weightShift * 0.025,
        THREE.MathUtils.lerp(0, -0.79, sitBlend) + landSettle + legArc * 0.025,
        THREE.MathUtils.lerp(0, -0.01, sitBlend) - legArc * 0.035
      );
      bodyPivot.rotation.set(0, faceBikeYaw, -sideSign * weightShift * 0.035);
      torso.position.y = 0.92 + legArc * 0.018;
      torso.scale.set(1, 1, 1);
      const forwardLean = isMount
        ? THREE.MathUtils.lerp(0.04, seatTorsoLean, sitBlend) + handBrace * 0.06 + legArc * 0.045
        : THREE.MathUtils.lerp(0.04, seatTorsoLean, sitBlend) + (1 - sitBlend) * legArc * 0.035;
      torso.rotation.set(
        forwardLean,
        -sideSign * legArc * 0.055,
        sideSign * (weightShift * 0.06 + legArc * 0.025)
      );
      head.rotation.set(
        THREE.MathUtils.lerp(0.02, seatHeadPitch, sitBlend) - legArc * 0.025,
        sideSign * (1 - sitBlend) * 0.14,
        -sideSign * legArc * 0.025
      );

      const plantedLeg = onLeftSide ? leftLegRig : rightLegRig;
      const swingLeg = onLeftSide ? rightLegRig : leftLegRig;
      const plantSign = onLeftSide ? -1 : 1;
      const swingSign = -plantSign;

      // Support leg remains almost straight and under the body's centre until the saddle
      // takes the rider's weight; during dismount it becomes the landing leg.
      const plantedHipX = THREE.MathUtils.lerp(0.02, seatHipX, sitBlend);
      const plantedKneeX = THREE.MathUtils.lerp(0.06, seatKnee, sitBlend);
      plantedLeg.hip.position.set(
        plantSign * THREE.MathUtils.lerp(0.105, seatSpread, sitBlend),
        0.87,
        THREE.MathUtils.lerp(0.035, 0.015, sitBlend)
      );
      plantedLeg.hip.rotation.set(
        plantedHipX - dismountFootPlant * 0.10,
        -plantSign * THREE.MathUtils.lerp(0.02, 0.18, sitBlend),
        plantSign * THREE.MathUtils.lerp(0.015, 0.13, sitBlend) - dismountFootPlant * plantSign * 0.025
      );
      plantedLeg.knee.rotation.set(plantedKneeX * (1 - dismountFootPlant * 0.88), 0, 0);
      plantedLeg.footGroup.rotation.x = THREE.MathUtils.lerp(0, -0.16, sitBlend) * (1 - dismountFootPlant);

      // Swing leg lifts with a bent knee, clears the seat/tail, then reaches down before
      // the hips finish rising. Keep the arc modest enough to avoid clipping through the bike.
      const swingHipX = THREE.MathUtils.lerp(0.02, seatHipX, legClear) + legArc * 0.42;
      const swingHipZ = swingSign * (0.025 + legArc * 0.82 + sitBlend * 0.10);
      const swingKneeX = THREE.MathUtils.lerp(0.08, seatKnee, legClear) + legArc * 0.58;
      swingLeg.hip.position.set(
        swingSign * THREE.MathUtils.lerp(0.105, seatSpread, sitBlend),
        0.87 + legArc * 0.025,
        THREE.MathUtils.lerp(0.035, 0.015, sitBlend) - legArc * 0.04
      );
      swingLeg.hip.rotation.set(swingHipX, -swingSign * 0.12 * sitBlend, swingHipZ);
      swingLeg.knee.rotation.set(swingKneeX, 0, 0);
      swingLeg.footGroup.rotation.x = THREE.MathUtils.lerp(0, -0.16, sitBlend) + legArc * 0.22;

      // Hands reach the bars before the leg moves. During dismount they remain braced until
      // the foot is down, then release as the torso returns to a neutral standing pose.
      leftArmRig.shoulder.rotation.set(
        THREE.MathUtils.lerp(-0.08, seatArmX, chestReach),
        0,
        THREE.MathUtils.lerp(0.07, -seatSplay, chestReach)
      );
      rightArmRig.shoulder.rotation.set(
        THREE.MathUtils.lerp(-0.08, seatArmX, chestReach),
        0,
        THREE.MathUtils.lerp(-0.07, seatSplay, chestReach)
      );
      leftArmRig.elbow.rotation.set(THREE.MathUtils.lerp(-0.20, seatElbowX, chestReach), 0, 0);
      rightArmRig.elbow.rotation.set(THREE.MathUtils.lerp(-0.20, seatElbowX, chestReach), 0, 0);
      leftArmRig.handWrist.rotation.set(0, THREE.MathUtils.lerp(1.15, 0, chestReach), 0);
      rightArmRig.handWrist.rotation.set(0, THREE.MathUtils.lerp(-1.15, 0, chestReach), 0);
      return;
    } else if (state === 'toss') {
      const p = Math.max(0, Math.min(1, attackProgress));
      const swing = Math.sin(p * Math.PI);
      leftLegRig.hip.rotation.set(-0.08 * swing, 0, 0);
      rightLegRig.hip.rotation.set(0.12 * swing, 0, 0);
      leftLegRig.knee.rotation.set(0.08, 0, 0);
      rightLegRig.knee.rotation.set(0.08, 0, 0);
      torso.rotation.set(0.22 * swing, -0.24 * swing, 0);
      head.rotation.set(0.14 * swing, 0, 0);
      rightArmRig.shoulder.rotation.set(-1.35 * swing, -0.15 * swing, 0.12 * swing);
      rightArmRig.elbow.rotation.set(-0.45 + 0.35 * swing, 0, 0);
      leftArmRig.shoulder.rotation.set(-0.18 * swing, 0, -0.08);
      leftArmRig.elbow.rotation.set(-0.24, 0, 0);
    } else if (state === 'turn') {
      // Pivot turn with grounded stepping feet & gentle torso lead
      phase += dt * 7.8;
      const step = Math.sin(phase);
      const dir = attackVariant >= 0 ? 1 : -1;
      bodyPivot.position.set(0, Math.abs(step) * 0.014, 0);
      torso.rotation.set(0.04, dir * 0.14, -dir * 0.03);
      head.rotation.set(0.02, dir * 0.18, 0);
      leftLegRig.hip.rotation.set(step * 0.22, dir * 0.1, -0.04);
      rightLegRig.hip.rotation.set(-step * 0.22, dir * 0.1, 0.04);
      leftLegRig.knee.rotation.set(Math.max(0.06, Math.abs(step) * 0.26), 0, 0);
      rightLegRig.knee.rotation.set(Math.max(0.06, Math.abs(-step) * 0.26), 0, 0);
      leftArmRig.shoulder.rotation.set(-step * 0.14, 0, 0.12);
      rightArmRig.shoulder.rotation.set(step * 0.14, 0, -0.12);
      leftArmRig.elbow.rotation.set(-0.28, 0, 0);
      rightArmRig.elbow.rotation.set(-0.28, 0, 0);
    } else if (state === 'standup') {
      // Smooth rise from seated position (0 = seated, 1 = standing upright)
      const p = Math.max(0, Math.min(1, attackProgress));
      const ease = p * p * (3 - 2 * p);
      const inv = 1 - ease;
      const leanPeak = Math.sin(p * Math.PI);
      bodyPivot.position.set(0, -0.44 * inv, -0.06 * inv);
      torso.rotation.set(leanPeak * 0.36, 0, 0);
      head.rotation.set(-leanPeak * 0.22, 0, 0);
      leftLegRig.hip.rotation.set(-1.35 * inv, 0.04 * inv, -0.02);
      rightLegRig.hip.rotation.set(-1.35 * inv, -0.04 * inv, 0.02);
      leftLegRig.knee.rotation.set(1.42 * inv + 0.04, 0, 0);
      rightLegRig.knee.rotation.set(1.42 * inv + 0.04, 0, 0);
      leftArmRig.shoulder.rotation.set(-0.5 * inv - leanPeak * 0.3, 0, -0.1);
      rightArmRig.shoulder.rotation.set(-0.5 * inv - leanPeak * 0.3, 0, 0.1);
      leftArmRig.elbow.rotation.set(-0.8 * inv - 0.18 * ease, 0, 0);
      rightArmRig.elbow.rotation.set(-0.8 * inv - 0.18 * ease, 0, 0);
    } else if (state === 'talk') {
      // Expressive conversational gestures & subtle nod during NPC dialogues
      phase += dt * 3.1;
      const g1 = Math.sin(phase);
      const g2 = Math.cos(phase * 0.72);
      torso.rotation.set(0.03 + g2 * 0.025, g1 * 0.08, 0);
      head.rotation.set(Math.abs(g1) * 0.09 - 0.03, g2 * 0.14, g1 * 0.04);
      leftLegRig.hip.rotation.set(0.02, 0, -0.03);
      rightLegRig.hip.rotation.set(-0.02, 0, 0.03);
      leftLegRig.knee.rotation.set(0.04, 0, 0);
      rightLegRig.knee.rotation.set(0.04, 0, 0);
      leftArmRig.shoulder.rotation.set(-0.68 + g1 * 0.24, 0.18, 0.18 + g2 * 0.1);
      leftArmRig.elbow.rotation.set(-1.05 + g2 * 0.28, 0, 0);
      leftArmRig.handWrist.rotation.set(0.12 * g1, 0.9, 0);
      rightArmRig.shoulder.rotation.set(-0.48 - g2 * 0.18, -0.16, -0.16 - g1 * 0.08);
      rightArmRig.elbow.rotation.set(-0.88 - g1 * 0.2, 0, 0);
      rightArmRig.handWrist.rotation.set(-0.1 * g2, -0.9, 0);
    } else if (state === 'door') {
      // Natural reach-and-push door opening motion
      const p = Math.max(0, Math.min(1, attackProgress));
      const reach = Math.sin(p * Math.PI);
      torso.rotation.set(0.12 * reach, -0.2 * reach, 0);
      head.rotation.set(0.06 * reach, 0.12 * reach, 0);
      leftLegRig.hip.rotation.set(-0.18 * reach, 0, 0);
      rightLegRig.hip.rotation.set(0.16 * reach, 0, 0);
      leftLegRig.knee.rotation.set(0.18 * reach + 0.04, 0, 0);
      rightLegRig.knee.rotation.set(0.08, 0, 0);
      leftArmRig.shoulder.rotation.set(-1.32 * reach, -0.12 * reach, 0.06);
      leftArmRig.elbow.rotation.set(-0.28 * reach - 0.18, 0, 0);
      leftArmRig.handWrist.rotation.set(-0.18 * reach, 0.3, 0);
      rightArmRig.shoulder.rotation.set(0.08 * reach, 0, -0.08);
      rightArmRig.elbow.rotation.set(-0.25, 0, 0);
    } else {
      phase += dt * 1.75;
      const breath = Math.sin(phase) + Math.sin(phase * 2.0) * 0.18;
      const sway = Math.sin(phase * 0.42);
      const gazeWander = smokingActive ? 0.035 : 0.11;
      bodyPivot.position.set(sway * 0.006, 0, 0);
      bodyPivot.rotation.set(0, sway * 0.025, 0);
      leftLegRig.hip.rotation.set(0.01 * sway, 0, -0.025);
      rightLegRig.hip.rotation.set(-0.01 * sway, 0, 0.025);
      leftLegRig.knee.rotation.set(0.04 + Math.max(0, sway) * 0.02, 0, 0);
      rightLegRig.knee.rotation.set(0.04 + Math.max(0, -sway) * 0.02, 0, 0);
      leftArmRig.shoulder.position.y = 0.435 + breath * 0.0045;
      rightArmRig.shoulder.position.y = 0.435 + breath * 0.0045;
      leftArmRig.shoulder.rotation.set(breath * 0.028, 0, 0.08 + breath * 0.012);
      rightArmRig.shoulder.rotation.set(-breath * 0.022, 0, -0.08 - breath * 0.012);
      leftArmRig.elbow.rotation.set(-0.18 - breath * 0.02, 0, 0);
      rightArmRig.elbow.rotation.set(-0.18 - breath * 0.02, 0, 0);
      torso.rotation.x = breath * 0.018;
      torso.rotation.z = sway * 0.02;
      torso.rotation.y = sway * 0.034;
      torso.position.y = 0.92 + breath * 0.011;
      torso.scale.set(1 + breath * 0.008, 1, 1 + breath * 0.014);
      head.rotation.set(
        -breath * 0.018 + Math.sin(phase * 0.27) * 0.032,
        Math.sin(phase * 0.34) * gazeWander,
        sway * 0.018
      );
      applySmokingOverlay(dt);
    }
  };

  const ikL1 = upperArmLen;
  const ikL2 = wristOffsetLen - gripCenterInWristY; // 0.255 + 0.032 = 0.287 m

  const solveArmToWorld = (
    arm: typeof leftArmRig,
    targetWorld: THREE.Vector3,
    gripAxisWorld?: THREE.Vector3
  ) => {
    const sideSign = Math.sign(arm.shoulder.position.x) || 1;
    _ikLocal.copy(targetWorld).applyMatrix4(_ikTorsoInv);

    _ikDir.subVectors(_ikLocal, arm.shoulder.position);
    const rawDist = _ikDir.length();
    if (rawDist < 1e-4) return;
    _ikDir.multiplyScalar(1 / rawDist);

    const dist = THREE.MathUtils.clamp(rawDist, 0.15, ikL1 + ikL2 - 0.004);
    const cosAlpha = THREE.MathUtils.clamp(
      (ikL1 * ikL1 + dist * dist - ikL2 * ikL2) / (2 * ikL1 * dist),
      -1,
      1
    );
    const alpha = Math.acos(cosAlpha);
    const cosBeta = THREE.MathUtils.clamp(
      (ikL1 * ikL1 + ikL2 * ikL2 - dist * dist) / (2 * ikL1 * ikL2),
      -1,
      1
    );
    const beta = Math.acos(cosBeta);

    // Natural rider elbow pole: in flat Superman tuck (torso local +Z points world down), tuck elbows outward & slightly down
    if (torso.rotation.x >= 1.05) {
      _ikPole.set(sideSign * 0.78, -0.25, 0.56).normalize();
    } else {
      _ikPole.set(sideSign * 0.34, -0.78, -0.52).normalize();
    }
    _ikPole.addScaledVector(_ikDir, -_ikPole.dot(_ikDir));
    if (_ikPole.lengthSq() < 1e-5) {
      _ikPole.set(sideSign * 0.5, -0.86, 0);
      _ikPole.addScaledVector(_ikDir, -_ikPole.dot(_ikDir));
    }
    _ikPole.normalize();

    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);
    _ikU.copy(_ikDir).multiplyScalar(cosA).addScaledVector(_ikPole, sinA).normalize();
    _ikN.copy(_ikDir).multiplyScalar(sinA).addScaledVector(_ikPole, -cosA).normalize();

    _ikY.copy(_ikU).negate();
    _ikZ.copy(_ikN);
    _ikX.crossVectors(_ikY, _ikZ).normalize();
    _ikZ.crossVectors(_ikX, _ikY).normalize();

    _ikMat.makeBasis(_ikX, _ikY, _ikZ);
    arm.shoulder.quaternion.setFromRotationMatrix(_ikMat);
    arm.elbow.rotation.set(-(Math.PI - beta), 0, 0);

    // Align hand wrist & curled fingers directly around handlebar grip axis
    if (gripAxisWorld && gripAxisWorld.lengthSq() > 0.01) {
      arm.elbow.updateWorldMatrix(true, false);
      _ikForearmDir.set(0, -1, 0).transformDirection(arm.elbow.matrixWorld);
      _ikHandX.copy(gripAxisWorld).normalize();
      // Forearm axis projected perpendicular to handlebar cylinder axis
      _ikHandY.copy(_ikForearmDir).negate();
      _ikHandY.addScaledVector(_ikHandX, -_ikHandY.dot(_ikHandX));
      if (_ikHandY.lengthSq() > 1e-4) {
        _ikHandY.normalize();
        _ikHandZ.crossVectors(_ikHandX, _ikHandY).normalize();
        _ikHandY.crossVectors(_ikHandZ, _ikHandX).normalize();
        _ikHandMat.makeBasis(_ikHandX, _ikHandY, _ikHandZ);
        _ikWorldToElbow.copy(arm.elbow.matrixWorld).invert();
        _ikHandMat.premultiply(_ikWorldToElbow);
        arm.handWrist.quaternion.setFromRotationMatrix(_ikHandMat);
      }
    } else {
      arm.handWrist.rotation.set(0, 0, 0);
    }
  };

  // Remember: in character local +Z forward, +X is rider LEFT and -X is rider RIGHT
  const aimArmsToGrips: CharacterRig['aimArmsToGrips'] = (
    leftTargetWorld,
    rightTargetWorld,
    leftGripAxisWorld,
    rightGripAxisWorld
  ) => {
    torso.updateWorldMatrix(true, false);
    _ikTorsoInv.copy(torso.matrixWorld).invert();

    _ikLocal.copy(leftTargetWorld).applyMatrix4(_ikTorsoInv);
    _ikLocalR.copy(rightTargetWorld).applyMatrix4(_ikTorsoInv);

    const distL = _ikLocal.distanceTo(rightArmRig.shoulder.position);
    const distR = _ikLocalR.distanceTo(leftArmRig.shoulder.position);
    const worstDist = Math.max(distL, distR);
    const comfortLimit = (ikL1 + ikL2) * 0.93;

    // Adaptively lean torso forward when wheelieing or on long-reach bars without breaking flat Superman tuck
    if (worstDist > comfortLimit) {
      const extraLean = Math.min(0.46, (worstDist - comfortLimit) / 0.34 + 0.04);
      if (torso.rotation.x < 1.05) {
        torso.rotation.x = Math.min(0.86, torso.rotation.x + extraLean);
        head.rotation.x -= extraLean * 0.72;
      }
      torso.updateWorldMatrix(true, false);
      _ikTorsoInv.copy(torso.matrixWorld).invert();
    }

    solveArmToWorld(rightArmRig, leftTargetWorld, leftGripAxisWorld);
    solveArmToWorld(leftArmRig, rightTargetWorld, rightGripAxisWorld);
  };

  if (isNpc) {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).castShadow = false;
      }
    });
  }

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
    aimArmsToGrips,
    animate,
    setSmoking,
    setSmokingState,
    getCigaretteTipWorld: (out: THREE.Vector3) => {
      if (!smokingActive || isNpc || !cigGroup.visible) return false;
      cigTipAnchor.updateWorldMatrix(true, false);
      cigTipAnchor.getWorldPosition(out);
      return true;
    },
    getMouthWorld: (out: THREE.Vector3) => {
      mouthAnchor.updateWorldMatrix(true, false);
      mouthAnchor.getWorldPosition(out);
      return true;
    },
    getLighterFlameWorld: (out: THREE.Vector3) => {
      if (!smokingActive || isNpc || !lighterGroup.visible || !flameOuter?.visible) return false;
      lighterFlameAnchor.updateWorldMatrix(true, false);
      lighterFlameAnchor.getWorldPosition(out);
      return true;
    },
    isSmokingExhalePhase: () => smokingActive && smokingInExhale,
    isSmokingInhalePhase: () => smokingActive && smokingInInhale,
    isSmokingLightingPhase: () => smokingActive && smokingInLighting,
    consumeAshFlickEvent: () => {
      if (!ashFlickEventPending) return false;
      ashFlickEventPending = false;
      return true;
    },
    dispose: () => {
      disposeRigObject(root, contactTex);
      // Whichever jacket set is not currently attached is not reached by the traversal
      [karaCemilLeatherMat, karaCemilRibMat, reisLeatherMat, reisRibMat, reisNoseMat, reisFadeMat].forEach((m) => {
        if (m && !m.userData?.shared) m.dispose();
      });
    },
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
  wheeliePivot: THREE.Group;
  chassisGroup: THREE.Group;
  forkGroup: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  riderSeatAnchor: THREE.Object3D;
  leftGripAnchor: THREE.Object3D;
  rightGripAnchor: THREE.Object3D;
  headlightMesh: THREE.Mesh;
  headlightSpot: THREE.SpotLight;
  headlightBeamAnchor: THREE.Object3D;
  taillightMesh: THREE.Mesh;
  ridePose: RidePoseStyle;
  wheelRadius: number;
  applyMods: (mods: BikeMods) => void;
  updateSuspension: (frontComp: number, rearComp: number) => void;
  setLights: (headlightOn: boolean, braking: boolean, xenon: boolean) => void;
  setSignals: (leftLit: boolean, rightLit: boolean) => void;
  setBackfire: (intensity: number) => void;
  updateDashboard: (
    speedKmh: number,
    rpmRatio: number,
    gear: number,
    fuelPct: number,
    headlightOn: boolean,
    leftSignalLit: boolean,
    rightSignalLit: boolean
  ) => void;
  setCockpitHands: (
    visible: boolean,
    throttleOn: boolean,
    brakingOn: boolean,
    clothing?: ClothingConfig
  ) => void;
  dispose: () => void;
}

function defaultModelForClass(bikeClass: MotorcycleClass): BikeModelId {
  if (bikeClass === 'starter') return 'mondial_50_znu';
  if (bikeClass === 'scooter') return 'honda_pcx_125';
  if (bikeClass === 'naked' || bikeClass === 'muscle') return 'ktm_duke_390';
  if (bikeClass === 'sport') return 'yamaha_r25';
  if (bikeClass === 'motocross') return 'stealth_450_mx';
  return 'yamaha_ybr_125';
}

export function buildMotorcycleModel(
  bikeClass: MotorcycleClass,
  initialMods: BikeMods,
  contactTex: THREE.Texture,
  enableSpotLight: boolean,
  modelId: BikeModelId = defaultModelForClass(bikeClass)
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

  const tireBump = getSharedTireBumpTexture();
  const discTex = getSharedBrakeDiscTexture();
  const carbonTex = getSharedCarbonTexture();
  const fabricBump = getSharedFabricBumpTexture();

  const isSmallScooter = modelId === 'mondial_50_znu' || modelId === 'kuba_blueberry_50';
  const isMaxiScooter = modelId === 'honda_pcx_125' || modelId === 'yamaha_nmax_155';
  const isAnyScooter = isSmallScooter || isMaxiScooter;
  const isSport = modelId === 'yamaha_r25' || modelId === 'bmw_s1000rr';
  const isDuke = modelId === 'ktm_duke_390';
  const isYbr = modelId === 'yamaha_ybr_125';
  const isBmw = modelId === 'bmw_s1000rr';
  const isR25 = modelId === 'yamaha_r25';
  const isNmax = modelId === 'yamaha_nmax_155';
  const isPcx = modelId === 'honda_pcx_125';
  const isBlueberry = modelId === 'kuba_blueberry_50';
  const isZnu = modelId === 'mondial_50_znu';
  const isMotocross =
    modelId === 'stealth_450_mx' ||
    modelId === 'turuncu_450_sxf' ||
    modelId === 'mavi_wr450f' ||
    modelId === 'yesil_kx450' ||
    modelId === 'kirmizi_crf250f';

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: initialMods.paintColor || '#ef4444',
    roughness: 0.12,
    metalness: 0.58,
    clearcoat: 1.0,
    clearcoatRoughness: 0.032,
    reflectivity: 0.95,
    side: THREE.DoubleSide,
  });
  const trimAccentMat = new THREE.MeshPhysicalMaterial({
    color: isZnu || isBlueberry ? 0xf5efe0 : isNmax ? 0x94a3b8 : isBmw ? 0x1d4ed8 : 0x1e293b,
    roughness: 0.22,
    metalness: isNmax ? 0.76 : 0.34,
    clearcoat: 0.72,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: carbonTex,
    color: 0x3f3f46,
    roughness: 0.28,
    metalness: 0.45,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
  });
  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: 0x141923,
    roughness: 0.68,
    metalness: 0.28,
    side: THREE.DoubleSide,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f16,
    roughness: 0.9,
    metalness: 0.03,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: isDuke ? 0xf97316 : isYbr ? 0x1e293b : isBmw ? 0x94a3b8 : 0x1f2937,
    roughness: isDuke ? 0.24 : 0.32,
    metalness: isDuke ? 0.54 : 0.78,
  });
  const subframeMat = new THREE.MeshStandardMaterial({
    color: isDuke ? 0xf1f5f9 : 0x334155,
    roughness: 0.28,
    metalness: 0.68,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xa1b0c2,
    roughness: 0.24,
    metalness: 0.88,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    roughness: 0.08,
    metalness: 0.96,
  });
  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xe0901f,
    roughness: 0.18,
    metalness: 0.92,
  });
  const springCoilMat = new THREE.MeshStandardMaterial({
    color: isDuke ? 0xf97316 : isBmw ? 0xef4444 : isNmax ? 0xf59e0b : isR25 ? 0xfacc15 : 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.88,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xa5aeb9,
    roughness: 0.2,
    metalness: 0.9,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0e1218,
    bumpMap: tireBump,
    bumpScale: 0.018,
    roughness: 0.88,
    metalness: 0.03,
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: initialMods.rimColor || '#94a3b8',
    roughness: 0.16,
    metalness: 0.92,
    clearcoat: 0.8,
    clearcoatRoughness: 0.06,
    side: THREE.DoubleSide,
  });
  const frontFenderMat = isBmw
    ? new THREE.MeshPhysicalMaterial({
        map: carbonTex,
        color: 0x3f3f46,
        roughness: 0.28,
        metalness: 0.45,
        clearcoat: 0.65,
        clearcoatRoughness: 0.12,
        side: THREE.DoubleSide,
      })
    : isDuke
    ? new THREE.MeshStandardMaterial({
        color: 0x141923,
        roughness: 0.68,
        metalness: 0.28,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: initialMods.paintColor || '#ef4444',
        roughness: 0.12,
        metalness: 0.58,
        clearcoat: 1.0,
        clearcoatRoughness: 0.032,
        side: THREE.DoubleSide,
      });
  const rearFenderMat = new THREE.MeshStandardMaterial({
    color: 0x141923,
    roughness: 0.68,
    metalness: 0.28,
    side: THREE.DoubleSide,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: initialMods.seatColor || '#1e293b',
    bumpMap: fabricBump,
    bumpScale: 0.009,
    roughness: 0.72,
    metalness: 0.06,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: isBmw || isDuke ? 0xdc2626 : isR25 ? 0xd97706 : 0x64748b,
    roughness: 0.24,
    metalness: 0.72,
  });
  const discMat = new THREE.MeshStandardMaterial({
    map: discTex,
    roughness: 0.2,
    metalness: 0.92,
  });
  const decalMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.22,
    metalness: 0.38,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffef8,
    emissive: 0xfff3cc,
    emissiveIntensity: 0.35,
    roughness: 0.06,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xe6f6ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.45,
    roughness: 0.08,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x8f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    roughness: 0.12,
  });

  // Model-accurate wheel radii, tire sections, and wheelbases
  const wheelR = isZnu
    ? 0.222
    : isBlueberry
    ? 0.232
    : isPcx
    ? 0.256
    : isNmax
    ? 0.264
    : isYbr
    ? 0.295
    : isMotocross
    ? 0.342
    : isR25
    ? 0.308
    : isDuke
    ? 0.308
    : 0.322; // bmw_s1000rr

  const frontTireThick = isSmallScooter
    ? 0.056
    : isMaxiScooter
    ? 0.068
    : isYbr
    ? 0.062
    : isMotocross
    ? 0.064
    : isBmw
    ? 0.082
    : 0.075;

  const rearTireThick = isSmallScooter
    ? 0.062
    : isPcx
    ? 0.078
    : isNmax
    ? 0.088
    : isYbr
    ? 0.076
    : isMotocross
    ? 0.084
    : isR25
    ? 0.102
    : isDuke
    ? 0.106
    : 0.124; // bmw_s1000rr wide 200-section rear tire

  const wheelbase = isZnu
    ? 1.19
    : isBlueberry
    ? 1.22
    : isYbr
    ? 1.32
    : isPcx
    ? 1.35
    : isNmax
    ? 1.37
    : isDuke
    ? 1.37
    : isR25
    ? 1.39
    : isMotocross
    ? 1.47
    : 1.45; // bmw_s1000rr

  const rearZ = -wheelbase * 0.5;
  const frontZ = wheelbase * 0.5;

  // Pivot strictly around the REAR AXLE CENTER (y = wheelR, z = rearZ) so wheelies NEVER push rear tire below y = 0!
  const wheeliePivot = new THREE.Group();
  wheeliePivot.position.set(0, wheelR, rearZ);
  root.add(wheeliePivot);

  const chassisGroup = new THREE.Group();
  chassisGroup.position.set(0, -wheelR, -rearZ);
  wheeliePivot.add(chassisGroup);

  const rimStyleGroups: {
    classic: THREE.Group[];
    sport: THREE.Group[];
    gold: THREE.Group[];
  } = { classic: [], sport: [], gold: [] };

  const makeWheel = (tireThick: number, isFront: boolean) => {
    const wg = new THREE.Group();

    const tireGeo = buildTireGeometry(wheelR, tireThick, 28);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    wg.add(tire);

    // Aggressive off-road knobby tread blocks on motocross/enduro bikes
    if (isMotocross) {
      const knobGeo = new THREE.BoxGeometry(tireThick * 1.18, 0.024, 0.036);
      const knobCount = 18;
      for (let k = 0; k < knobCount; k++) {
        const ka = (k * Math.PI * 2) / knobCount;
        const knob = new THREE.Mesh(knobGeo, rubberMat);
        knob.position.set(0, Math.cos(ka) * (wheelR - 0.002), Math.sin(ka) * (wheelR - 0.002));
        knob.rotation.x = ka;
        wg.add(knob);
      }
    }

    const rimR = wheelR * 0.625;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR, rimR, tireThick * 1.44, 22, 1, true),
      rimMat
    );
    barrel.rotation.z = Math.PI / 2;
    wg.add(barrel);

    [-1, 1].forEach((side) => {
      const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.012, 8, 26), rimMat);
      lip.rotation.y = Math.PI / 2;
      lip.position.x = side * tireThick * 0.7;
      wg.add(lip);

      const hubFlange = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.016, 16),
        alloyMat
      );
      hubFlange.rotation.z = Math.PI / 2;
      hubFlange.position.x = side * tireThick * 0.48;
      wg.add(hubFlange);
    });

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, tireThick * 1.56, 16),
      alloyMat
    );
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);

    // Classic Spokes per model character (wire-spoked MX rims for motocross)
    const gClassic = new THREE.Group();
    if (isSmallScooter) {
      for (let i = 0; i < 6; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, wheelR * 1.18, 0.022), rimMat);
        s.rotation.x = (i * Math.PI) / 6;
        gClassic.add(s);
      }
    } else if (isYbr) {
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.022, wheelR * 1.2, 0.022), rimMat);
        s.rotation.x = (i * Math.PI) / 5;
        gClassic.add(s);
      }
    } else if (isMotocross) {
      for (let i = 0; i < 16; i++) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, wheelR * 1.22, 6), chromeMat);
        s.rotation.x = (i * Math.PI) / 16;
        s.position.x = (i % 2 === 0 ? 1 : -1) * 0.018;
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

    // Sport Y-split forged spokes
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

    // Gold billet split-spoke forged wheel
    const gGold = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.028, wheelR * 1.2, 0.022), rimMat);
      s.rotation.x = (i * Math.PI) / 6;
      gGold.add(s);
    }
    wg.add(gGold);
    rimStyleGroups.gold.push(gGold);

    // Brake Discs: dual front floating discs on BMW S 1000 RR, single ventilated disc (+X front left, -X rear right)
    const discR = isFront ? wheelR * (isDuke || isBmw ? 0.54 : 0.5) : wheelR * 0.39;
    const sides = isFront ? (isBmw ? [-1, 1] : [1]) : [-1];
    for (const s of sides) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR, 0.012, 24), discMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = s * (tireThick * 0.78);
      wg.add(disc);
    }

    return wg;
  };

  // --- ARTICULATED REAR SWINGARM ASSEMBLY ---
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

  // Rear brake caliper on rider RIGHT (-X) matching rear disc
  const rearDiscR = wheelR * 0.39;
  const rearCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.062, 0.048), caliperMat);
  rearCaliper.position.set(-rearTireThick * 0.8, rearLocalY + rearDiscR * 0.72, rearLocalZ + 0.08);
  rearSwingarmGroup.add(rearCaliper);

  if (!isAnyScooter) {
    // Chain & sprocket drive on rider LEFT (+X)
    const sprocketOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR * 0.36, wheelR * 0.36, 0.012, 24),
      alloyMat
    );
    sprocketOuter.rotation.z = Math.PI / 2;
    sprocketOuter.position.set(rearTireThick * 0.82, rearLocalY, rearLocalZ);
    rearSwingarmGroup.add(sprocketOuter);

    const sprocketCarrier = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR * 0.23, wheelR * 0.23, 0.016, 16),
      matteBlackMat
    );
    sprocketCarrier.rotation.z = Math.PI / 2;
    sprocketCarrier.position.set(rearTireThick * 0.825, rearLocalY, rearLocalZ);
    rearSwingarmGroup.add(sprocketCarrier);

    for (let b = 0; b < 5; b++) {
      const a = (b * Math.PI * 2) / 5;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 6), chromeMat);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(rearTireThick * 0.83, rearLocalY + Math.cos(a) * wheelR * 0.16, rearLocalZ + Math.sin(a) * wheelR * 0.16);
      rearSwingarmGroup.add(bolt);
    }

    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rearTireThick * 0.82, rearLocalY + wheelR * 0.32, rearLocalZ),
      new THREE.Vector3(0.114, 0.044, 0),
      new THREE.Vector3(0.114, -0.052, 0),
      new THREE.Vector3(rearTireThick * 0.82, rearLocalY - wheelR * 0.32, rearLocalZ),
    ]);
    rearSwingarmGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 22, 0.0095, 6, true), alloyMat)
    );

    // Sculpted upper chain guard along left swingarm beam
    const chainGuard = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.024, Math.abs(rearLocalZ) * 0.62),
      matteBlackMat
    );
    chainGuard.position.set(0.118, 0.058, rearLocalZ * 0.44);
    rearSwingarmGroup.add(chainGuard);
  } else {
    // Scooter CVT Belt Transmission Cover on LEFT (+X) + Cooling Fan Shroud on RIGHT (-X)
    const cvt = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: rearLocalZ, yCenter: rearLocalY + 0.01, rx: 0.042, ry: 0.062, power: 2.4 },
          { z: rearLocalZ * 0.45, yCenter: rearLocalY + 0.02, rx: 0.048, ry: 0.068, power: 2.4 },
          { z: -0.04, yCenter: 0.01, rx: 0.054, ry: 0.075, power: 2.4 },
        ],
        12
      ),
      isSmallScooter ? alloyMat : matteBlackMat
    );
    cvt.position.x = 0.115;
    rearSwingarmGroup.add(cvt);

    const engineBlockCenter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.19, 14),
      alloyMat
    );
    engineBlockCenter.rotation.z = Math.PI / 2;
    engineBlockCenter.position.set(0, rearLocalY + 0.03, rearLocalZ * 0.35);
    rearSwingarmGroup.add(engineBlockCenter);

    const fanShroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.078, 0.042, 16),
      matteBlackMat
    );
    fanShroud.rotation.z = Math.PI / 2;
    fanShroud.position.set(-0.115, rearLocalY + 0.02, rearLocalZ * 0.35);
    rearSwingarmGroup.add(fanShroud);
  }

  // Front Swingarm Pivot Cross-Bridge
  const swingarmBridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.072, 0.14),
    isSport || isDuke ? alloyMat : frameMat
  );
  swingarmBridge.position.set(0, 0, -0.07);
  rearSwingarmGroup.add(swingarmBridge);

  // Machined Gullwing Swingarm Arms + Outer Pocket + Axle Blocks
  [-1, 1].forEach((side) => {
    const xOff = side * 0.132;
    const arm = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: rearLocalZ - 0.02, yCenter: rearLocalY, rx: 0.018, ry: 0.03, power: 2.8 },
          { z: rearLocalZ * 0.52, yCenter: rearLocalY * 0.45, rx: 0.022, ry: 0.048, power: 2.8 },
          { z: 0, yCenter: 0, rx: 0.024, ry: 0.054, power: 2.8 },
        ],
        10
      ),
      isSport || isDuke ? alloyMat : frameMat
    );
    arm.position.x = xOff;
    rearSwingarmGroup.add(arm);

    if (isSport || isDuke) {
      // Machined dark relief pocket along outer swingarm face (IMG_2709 CNC look)
      const pocket = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.036, Math.abs(rearLocalZ) * 0.54),
        matteBlackMat
      );
      pocket.position.set(xOff + side * 0.016, rearLocalY * 0.48, rearLocalZ * 0.48);
      rearSwingarmGroup.add(pocket);
    }

    if (!isAnyScooter) {
      const axleBlock = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.046, 0.078), matteBlackMat);
      axleBlock.position.set(xOff, rearLocalY, rearLocalZ);
      rearSwingarmGroup.add(axleBlock);

      const axleNut = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.048, 8), chromeMat);
      axleNut.rotation.z = Math.PI / 2;
      axleNut.position.set(xOff, rearLocalY, rearLocalZ);
      rearSwingarmGroup.add(axleNut);
    }
  });

  // Wheel-mounted Rear Tire Hugger inside rearSwingarmGroup (hugs tire cleanly through suspension travel)
  if (!isYbr) {
    const hugger = new THREE.Mesh(
      new THREE.CylinderGeometry(
        wheelR + 0.026,
        wheelR + 0.026,
        rearTireThick * 1.48,
        18,
        1,
        true,
        Math.PI * 0.22,
        Math.PI * 0.46
      ),
      rearFenderMat
    );
    hugger.rotation.z = Math.PI / 2;
    hugger.position.set(0, rearLocalY, rearLocalZ);
    rearSwingarmGroup.add(hugger);
  }

  // --- REAL 3D HELICAL COILOVER AMORTISÖRS ---
  const rearShockAnimators: Array<{
    group: THREE.Group;
    coil: THREE.Mesh;
    lowerBody: THREE.Mesh;
    baseTiltX: number;
    baseLowerY: number;
  }> = [];

  if (isSport || isDuke) {
    // Exposed High-Contrast Central Monoshock framed clearly in the swingarm/subframe linkage window
    const shockGroup = new THREE.Group();
    shockGroup.position.set(isDuke ? 0.024 : 0, wheelR + 0.295, -0.2);
    const baseTiltX = 0.44;
    shockGroup.rotation.x = baseTiltX;

    const topClevis = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.052, 10), alloyMat);
    topClevis.rotation.z = Math.PI / 2;
    shockGroup.add(topClevis);

    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.23, 10), chromeMat);
    pistonRod.position.y = -0.115;
    shockGroup.add(pistonRod);

    const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.115, 12), alloyMat);
    lowerBody.position.y = -0.175;
    shockGroup.add(lowerBody);

    const coil = new THREE.Mesh(
      buildHelicalSpringGeometry(0.04, 0.16, 7, 0.0085),
      springCoilMat
    );
    coil.position.y = -0.115;
    shockGroup.add(coil);

    const reservoir = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.1, 12), goldForkMat);
    reservoir.position.set(0.046, -0.045, 0.026);
    reservoir.rotation.z = 0.22;
    shockGroup.add(reservoir);

    chassisGroup.add(shockGroup);
    rearShockAnimators.push({ group: shockGroup, coil, lowerBody, baseTiltX, baseLowerY: -0.175 });
  } else {
    // Twin External Coilover Amortisörs (Single left-side +X on 50cc scooters, twin on YBR/PCX/NMAX)
    const shockOffsets = isSmallScooter ? [0.125] : [-0.142, 0.142];
    shockOffsets.forEach((xOff) => {
      const shockGroup = new THREE.Group();
      shockGroup.position.set(xOff, wheelR + (isAnyScooter ? 0.3 : 0.36), rearZ + 0.18);
      const baseTiltX = isAnyScooter ? 0.28 : 0.38;
      shockGroup.rotation.x = baseTiltX;

      const topMount = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.036, 10), chromeMat);
      topMount.rotation.z = Math.PI / 2;
      shockGroup.add(topMount);

      const upperShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.1, 12), chromeMat);
      upperShroud.position.y = -0.05;
      shockGroup.add(upperShroud);

      const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 10), chromeMat);
      pistonRod.position.y = -0.15;
      shockGroup.add(pistonRod);

      const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 12), matteBlackMat);
      lowerBody.position.y = -0.23;
      shockGroup.add(lowerBody);

      const coil = new THREE.Mesh(
        buildHelicalSpringGeometry(0.035, 0.21, 7, 0.0072),
        springCoilMat
      );
      coil.position.y = -0.15;
      shockGroup.add(coil);

      if (isNmax || isPcx) {
        const piggy = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.095, 10), goldForkMat);
        piggy.position.set(Math.sign(xOff) * 0.036, -0.04, 0.02);
        shockGroup.add(piggy);
      }

      chassisGroup.add(shockGroup);
      rearShockAnimators.push({ group: shockGroup, coil, lowerBody, baseTiltX, baseLowerY: -0.23 });
    });
  }

  // --- TELESCOPIC FRONT FORK STEERING + COLLINEAR SLIDING SUSPENSION ASSEMBLY ---
  const forkLen = isSmallScooter ? 0.45 : isMaxiScooter ? 0.5 : 0.56;
  const forkZOffset = 0.135;
  const forkAxisLen = Math.hypot(forkZOffset, forkLen);
  const forkRake = -Math.atan2(forkZOffset, forkLen);
  const forkPivotY = wheelR + forkLen;
  const forkGroup = new THREE.Group();
  forkGroup.position.set(0, forkPivotY, frontZ - forkZOffset);
  chassisGroup.add(forkGroup);

  // Chassis steering head tube bridging frame/apron into fork triple clamps
  const steeringNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.038, forkAxisLen * 0.34, 12),
    isAnyScooter ? matteBlackMat : frameMat
  );
  steeringNeck.position.set(0, forkPivotY - forkLen * 0.1, frontZ - forkZOffset + forkZOffset * 0.1);
  steeringNeck.rotation.x = forkRake;
  chassisGroup.add(steeringNeck);

  const frontLowerAssembly = new THREE.Group();
  forkGroup.add(frontLowerAssembly);

  const frontWheel = makeWheel(frontTireThick, true);
  frontWheel.position.set(0, -forkLen, forkZOffset);
  frontLowerAssembly.add(frontWheel);

  const useGoldUsdForks = isR25 || isBmw || isDuke || isMotocross;
  const forkHalfSpread = isSmallScooter ? 0.095 : isYbr ? 0.104 : 0.118;

  const frontDiscR = wheelR * (isDuke || isBmw || isMotocross ? 0.54 : 0.5);
  const frontCaliperSides = isBmw ? [-1, 1] : [1];
  for (const s of frontCaliperSides) {
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.072, 0.052), caliperMat);
    caliper.position.set(
      s * (frontTireThick * 0.64 + 0.014),
      -forkLen + frontDiscR * 0.68,
      forkZOffset - frontDiscR * 0.5
    );
    frontLowerAssembly.add(caliper);

    if (useGoldUsdForks) {
      // CNC Radial Brake Caliper Bracket linking axle lug cleanly to radial caliper
      const radBracket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.115, 0.032), alloyMat);
      radBracket.position.set(
        s * (forkHalfSpread - 0.008),
        -forkLen + frontDiscR * 0.36,
        forkZOffset - frontDiscR * 0.28
      );
      radBracket.rotation.x = 0.72;
      frontLowerAssembly.add(radBracket);
    }
  }

  const dukeBronzeForkMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.26,
    metalness: 0.85,
  });
  const forkGaiters: THREE.Mesh[] = [];
  [-forkHalfSpread, forkHalfSpread].forEach((xOff) => {
    if (useGoldUsdForks) {
      // USD Upside-Down Forks: High-contrast outer anodized barrels + wiper collar + gleaming exposed chrome inner stanchion travel gap
      const tUpper = 0.11;
      const upperLeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.031, 0.029, forkAxisLen * 0.5, 16),
        isDuke ? dukeBronzeForkMat : goldForkMat
      );
      upperLeg.position.set(xOff, -forkLen * tUpper, forkZOffset * tUpper);
      upperLeg.rotation.x = forkRake;
      forkGroup.add(upperLeg);

      // Machined slider clamp step ring on USD outer tube
      const tStep = 0.33;
      const stepRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0325, 0.0325, 0.024, 14),
        matteBlackMat
      );
      stepRing.position.set(xOff, -forkLen * tStep, forkZOffset * tStep);
      stepRing.rotation.x = forkRake;
      forkGroup.add(stepRing);

      const tWiper = 0.37;
      const dustSeal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.027, 0.026, 14),
        rubberMat
      );
      dustSeal.position.set(xOff, -forkLen * tWiper, forkZOffset * tWiper);
      dustSeal.rotation.x = forkRake;
      forkGroup.add(dustSeal);

      const tLower = 0.65;
      const lowerSlider = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0215, 0.0215, forkAxisLen * 0.66, 16),
        chromeMat
      );
      lowerSlider.position.set(xOff, -forkLen * tLower, forkZOffset * tLower);
      lowerSlider.rotation.x = forkRake;
      frontLowerAssembly.add(lowerSlider);

      // High-contrast red anodized travel telltale O-ring + lower stanchion fork protector collar
      const travelRing = new THREE.Mesh(new THREE.TorusGeometry(0.0225, 0.0045, 6, 14), caliperMat);
      travelRing.position.set(xOff, -forkLen * 0.49, forkZOffset * 0.49);
      travelRing.rotation.x = Math.PI / 2 + forkRake;
      frontLowerAssembly.add(travelRing);

      const lowerGuardSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.027, 0.029, 0.095, 14),
        matteBlackMat
      );
      lowerGuardSleeve.position.set(xOff, -forkLen * 0.87, forkZOffset * 0.87);
      lowerGuardSleeve.rotation.x = forkRake;
      frontLowerAssembly.add(lowerGuardSleeve);
    } else {
      // Conventional RWU Telescopic Forks: Exposed gleaming upper chrome stanchions + beefy lower slider legs + dust wipers
      const tUpper = 0.24;
      const upperLeg = new THREE.Mesh(
        new THREE.CylinderGeometry(isSmallScooter ? 0.019 : 0.022, isSmallScooter ? 0.019 : 0.022, forkAxisLen * 0.7, 14),
        chromeMat
      );
      upperLeg.position.set(xOff, -forkLen * tUpper, forkZOffset * tUpper);
      upperLeg.rotation.x = forkRake;
      forkGroup.add(upperLeg);

      const tLower = 0.74;
      const lowerSlider = new THREE.Mesh(
        new THREE.CylinderGeometry(isSmallScooter ? 0.026 : 0.03, isSmallScooter ? 0.023 : 0.027, forkAxisLen * 0.52, 14),
        isSmallScooter ? alloyMat : isYbr ? alloyMat : matteBlackMat
      );
      lowerSlider.position.set(xOff, -forkLen * tLower, forkZOffset * tLower);
      lowerSlider.rotation.x = forkRake;
      frontLowerAssembly.add(lowerSlider);

      const tSeal = 0.49;
      const dustSeal = new THREE.Mesh(
        new THREE.CylinderGeometry(isSmallScooter ? 0.028 : 0.032, isSmallScooter ? 0.028 : 0.032, 0.028, 14),
        rubberMat
      );
      dustSeal.position.set(xOff, -forkLen * tSeal, forkZOffset * tSeal);
      dustSeal.rotation.x = forkRake;
      frontLowerAssembly.add(dustSeal);

      if (isYbr) {
        const tGaiter = 0.36;
        const gaiter = new THREE.Mesh(
          new THREE.CylinderGeometry(0.028, 0.03, 0.145, 12),
          rubberMat
        );
        gaiter.position.set(xOff, -forkLen * tGaiter, forkZOffset * tGaiter);
        gaiter.rotation.x = forkRake;
        forkGroup.add(gaiter);
        forkGaiters.push(gaiter);
      }
    }

    // CNC / Cast Front Axle Dropout Lug & Chrome Axle Nut
    const axleLug = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.07, 0.056),
      isSport || isDuke ? alloyMat : matteBlackMat
    );
    axleLug.position.set(xOff, -forkLen, forkZOffset);
    frontLowerAssembly.add(axleLug);

    const frontAxleNut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.054, 10), chromeMat);
    frontAxleNut.rotation.z = Math.PI / 2;
    frontAxleNut.position.set(xOff, -forkLen, forkZOffset);
    frontLowerAssembly.add(frontAxleNut);
  });

  const brakeHoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.095, 0.03, 0.02),
    new THREE.Vector3(0.125, -forkLen * 0.38, 0.08),
    new THREE.Vector3(0.095, -forkLen * 0.82, 0.11),
  ]);
  forkGroup.add(new THREE.Mesh(new THREE.TubeGeometry(brakeHoseCurve, 10, 0.0055, 6, false), matteBlackMat));

  const tripleClamp = new THREE.Mesh(new THREE.BoxGeometry(forkHalfSpread * 2.42, 0.028, 0.088), alloyMat);
  tripleClamp.position.set(0, forkLen * 0.12, -forkZOffset * 0.12);
  tripleClamp.rotation.x = forkRake;
  forkGroup.add(tripleClamp);

  const lowerTripleClamp = new THREE.Mesh(new THREE.BoxGeometry(forkHalfSpread * 2.38, 0.026, 0.078), alloyMat);
  lowerTripleClamp.position.set(0, -forkLen * 0.22, forkZOffset * 0.22);
  lowerTripleClamp.rotation.x = forkRake;
  forkGroup.add(lowerTripleClamp);

  // Fork Preload Adjuster Caps + Steering Stem Nut + Ignition Switch & Key Fob
  [-forkHalfSpread, forkHalfSpread].forEach((xOff) => {
    const forkCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.022, 12),
      useGoldUsdForks ? goldForkMat : alloyMat
    );
    forkCap.position.set(xOff, forkLen * 0.16, -forkZOffset * 0.16);
    forkCap.rotation.x = forkRake;
    forkGroup.add(forkCap);

    const adjuster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.014, 6),
      isDuke || isBmw ? drlMat : chromeMat
    );
    adjuster.position.set(xOff, forkLen * 0.185, -forkZOffset * 0.185);
    adjuster.rotation.x = forkRake;
    forkGroup.add(adjuster);
  });

  const stemNut = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.018, 6), chromeMat);
  stemNut.position.set(0, forkLen * 0.162, -forkZOffset * 0.162);
  stemNut.rotation.x = forkRake;
  forkGroup.add(stemNut);

  const ignitionBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.036, 12), matteBlackMat);
  ignitionBarrel.position.set(0, forkLen * 0.145, -0.052);
  ignitionBarrel.rotation.x = -0.35;
  forkGroup.add(ignitionBarrel);

  const keyHead = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 0.006), matteBlackMat);
  keyHead.position.set(0, forkLen * 0.145 + 0.023, -0.06);
  keyHead.rotation.x = -0.35;
  forkGroup.add(keyHead);

  // Sleek Front Fender hugging tire tightly so stanchions & calipers look crisp and proportional
  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(
      wheelR + (isSport ? 0.017 : 0.022),
      wheelR + (isSport ? 0.017 : 0.022),
      frontTireThick * (isSport ? 1.04 : 1.14),
      22,
      1,
      true,
      Math.PI * (isSport ? 0.28 : 0.2),
      Math.PI * (isSport ? 0.44 : 0.5)
    ),
    frontFenderMat
  );
  frontFender.rotation.z = Math.PI / 2;
  frontFender.position.set(0, -forkLen, forkZOffset);
  frontLowerAssembly.add(frontFender);

  // Clean CNC fork-to-fender mounting brackets seated directly on lower fork sliders
  [-1, 1].forEach((side) => {
    const fenderTab = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.014, 0.048),
      matteBlackMat
    );
    fenderTab.position.set(
      side * (forkHalfSpread - 0.022),
      -forkLen + wheelR * 0.72,
      forkZOffset * (1 - (wheelR * 0.72) / forkLen) + 0.022
    );
    fenderTab.rotation.y = side * 0.14;
    frontLowerAssembly.add(fenderTab);
  });

  if (isBlueberry) {
    // Classic retro Vespa-style chrome fender crest
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, 0.07), chromeMat);
    crest.position.set(0, -forkLen + wheelR + 0.042, 0.21);
    frontLowerAssembly.add(crest);
  }

  if (isMotocross) {
    // High dirtbike motocross front fender (beak style) + racing number plate
    // High-mounted sculpted MX fender positioned cleanly below the headlight cowl
    const mxFender = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.06, yCenter: 0.0, rx: 0.072, ry: 0.015, power: 2.2 },
          { z: 0.14, yCenter: -0.012, rx: 0.078, ry: 0.017, power: 2.4 },
          { z: 0.33, yCenter: -0.048, rx: 0.066, ry: 0.013, power: 2.4 },
          { z: 0.43, yCenter: -0.078, rx: 0.034, ry: 0.008, power: 2.2 },
        ],
        14
      ),
      paintMat
    );
    mxFender.position.set(0, -0.095, 0.07);
    mxFender.castShadow = true;
    forkGroup.add(mxFender);

    // Upper racing number shield sits STRICTLY ABOVE the LED headlight cowl (zero Z-fighting)
    const mxNum =
      modelId === 'stealth_450_mx'
        ? '01'
        : modelId === 'turuncu_450_sxf'
        ? '02'
        : modelId === 'mavi_wr450f'
        ? '03'
        : modelId === 'yesil_kx450'
        ? '04'
        : '05';
    const mxPlateCanvas = document.createElement('canvas');
    mxPlateCanvas.width = 192;
    mxPlateCanvas.height = 112;
    const mpctx = mxPlateCanvas.getContext('2d');
    if (mpctx) {
      mpctx.fillStyle = modelId === 'stealth_450_mx' ? '#18181b' : '#f8fafc';
      mpctx.fillRect(0, 0, 192, 112);
      mpctx.fillStyle = modelId === 'stealth_450_mx' ? '#eab308' : '#0f172a';
      mpctx.fillRect(0, 0, 192, 16);
      mpctx.font = '900 72px system-ui, sans-serif';
      mpctx.textAlign = 'center';
      mpctx.textBaseline = 'middle';
      mpctx.fillStyle = modelId === 'stealth_450_mx' ? '#f8fafc' : '#0f172a';
      mpctx.fillText(mxNum, 96, 66);
    }
    const mxPlateTex = new THREE.CanvasTexture(mxPlateCanvas);
    mxPlateTex.colorSpace = THREE.SRGBColorSpace;
    const mxPlateFrontMat = new THREE.MeshStandardMaterial({
      map: mxPlateTex,
      roughness: 0.28,
      metalness: 0.08,
    });
    const mxPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.115, 0.02), [
      matteBlackMat,
      matteBlackMat,
      matteBlackMat,
      matteBlackMat,
      mxPlateFrontMat,
      matteBlackMat,
    ]);
    mxPlate.position.set(0, 0.145, 0.128);
    mxPlate.rotation.x = -0.24;
    forkGroup.add(mxPlate);

    const mxPlateStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.226, 0.024, 0.024),
      paintMat
    );
    mxPlateStripe.position.set(0, 0.2, 0.114);
    mxPlateStripe.rotation.x = -0.24;
    forkGroup.add(mxPlateStripe);
  }

  // Handlebars, Grips, Controls, Reservoir Cup & Cockpit
  const barHeight = isSport ? 0.116 : isMotocross ? 0.2 : isDuke ? 0.15 : isAnyScooter ? 0.155 : 0.16;
  const barWidth = isSport ? 0.56 : isMotocross ? 0.78 : isDuke ? 0.72 : isSmallScooter ? 0.58 : 0.64;
  const barZ = isSport ? -0.055 : isMotocross ? -0.045 : isMaxiScooter ? -0.07 : isDuke || isYbr ? -0.055 : -0.035;

  const gripSockets: Array<{ socket: THREE.Group; side: -1 | 1 }> = [];
  let leftGripAnchor = new THREE.Object3D();
  let rightGripAnchor = new THREE.Object3D();

  if (isSport) {
    // Fork-clamped forged billet clip-on collars + swept clip-on bars clearing nose fairing & tank at full lock
    ([-1, 1] as const).forEach((side) => {
      const collarPos = new THREE.Vector3(side * forkHalfSpread, barHeight + 0.014, -0.01);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.028, 12), matteBlackMat);
      collar.position.copy(collarPos);
      forkGroup.add(collar);

      const socket = new THREE.Group();
      socket.position.set(side * 0.242, barHeight + 0.002, barZ - 0.024);
      socket.rotation.order = 'YXZ';
      socket.rotation.set(0, -side * 0.16, -side * 0.08);
      forkGroup.add(socket);
      gripSockets.push({ socket, side });

      // Inner bar end inside grip socket bridged straight back to fork collar
      const barSpanStart = collarPos;
      const barSpanEnd = new THREE.Vector3(-side * 0.09, 0, 0).applyEuler(socket.rotation).add(socket.position);
      const spanVec = new THREE.Vector3().subVectors(barSpanEnd, barSpanStart);
      const spanLen = spanVec.length();
      const clipBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, spanLen + 0.02, 10), alloyMat);
      clipBridge.position.copy(barSpanStart).addScaledVector(spanVec, 0.5);
      clipBridge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spanVec.clone().normalize());
      forkGroup.add(clipBridge);

      const innerBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 10), alloyMat);
      innerBar.rotation.z = Math.PI / 2;
      innerBar.position.set(-side * 0.01, 0, 0);
      socket.add(innerBar);
    });
  } else {
    ([-0.044, 0.044] as const).forEach((rx) => {
      const riserStart = new THREE.Vector3(rx, 0.055, -0.018);
      const riserEnd = new THREE.Vector3(rx, barHeight + 0.028, barZ);
      const rVec = new THREE.Vector3().subVectors(riserEnd, riserStart);
      const riserClamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, rVec.length(), 0.032),
        isDuke || isPcx || isNmax ? matteBlackMat : alloyMat
      );
      riserClamp.position.copy(riserStart).addScaledVector(rVec, 0.5);
      riserClamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rVec.clone().normalize());
      forkGroup.add(riserClamp);
    });

    const centerBarSpan = barWidth * 0.64;
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, centerBarSpan, 12),
      isDuke || isPcx || isNmax ? matteBlackMat : chromeMat
    );
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, barHeight + 0.028, barZ);
    forkGroup.add(bar);

    if (isMaxiScooter) {
      // Sculpted center handlebar clamp shroud on PCX 125 / NMAX 155
      const barCover = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: barZ - 0.038, yCenter: barHeight + 0.025, rx: 0.085, ry: 0.026, power: 2.5 },
            { z: barZ + 0.038, yCenter: barHeight + 0.028, rx: 0.072, ry: 0.024, power: 2.5 },
          ],
          10
        ),
        isPcx ? alloyMat : matteBlackMat
      );
      forkGroup.add(barCover);
    }

    ([-1, 1] as const).forEach((side) => {
      const socket = new THREE.Group();
      socket.position.set(side * barWidth * 0.43, barHeight + 0.028, barZ);
      socket.rotation.set(0, -side * 0.05, 0);
      forkGroup.add(socket);
      gripSockets.push({ socket, side });

      // Coaxial steel handlebar end extending cleanly through grip socket from center bar
      const outerTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, barWidth * 0.16, 10),
        isDuke || isPcx || isNmax ? matteBlackMat : chromeMat
      );
      outerTube.rotation.z = Math.PI / 2;
      outerTube.position.set(-side * 0.02, 0, 0);
      socket.add(outerTube);
    });
  }

  const cockpitHandSleeveMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    bumpMap: fabricBump,
    bumpScale: 0.006,
    roughness: 0.68,
    metalness: 0.08,
  });
  const cockpitHandSkinMat = new THREE.MeshStandardMaterial({
    color: 0xe3b191,
    roughness: 0.54,
    metalness: 0.02,
  });
  const cockpitGloveMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    bumpMap: fabricBump,
    bumpScale: 0.007,
    roughness: 0.48,
    metalness: 0.22,
  });
  const cockpitHandsGroup = new THREE.Group();
  cockpitHandsGroup.visible = false;
  forkGroup.add(cockpitHandsGroup);

  const leverPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  const gripWrists: Array<{
    pivot: THREE.Group;
    fingerJoints: Array<{ pivot: THREE.Group; isLeverFinger: boolean }>;
    side: -1 | 1;
  }> = [];

  for (const { socket, side } of gripSockets) {
    // Coaxial Rubber Grip + Inner Flange
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.13, 14), tireMat);
    grip.rotation.z = Math.PI / 2;
    socket.add(grip);

    const gripFlange = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0045, 6, 14), tireMat);
    gripFlange.rotation.y = Math.PI / 2;
    gripFlange.position.set(-side * 0.062, 0, 0);
    socket.add(gripFlange);

    // Exact anchor inside grip socket for 3rd-person IK (+X = rider LEFT, -X = rider RIGHT)
    const gripAnchor = new THREE.Object3D();
    gripAnchor.position.set(0, 0, 0);
    socket.add(gripAnchor);
    if (side === 1) leftGripAnchor = gripAnchor;
    else rightGripAnchor = gripAnchor;

    // Sculpted switchgear housing (-X right kill switch, +X left pass trigger)
    const switchPod = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.046, 0.046), matteBlackMat);
    switchPod.position.set(-side * 0.088, 0.002, 0.004);
    socket.add(switchPod);

    const switchBtn = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 0.014, 0.014),
      side === -1 ? caliperMat : drlMat
    );
    switchBtn.position.set(-side * 0.088, 0.012, -0.02);
    socket.add(switchBtn);

    const barEnd = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.026, 10), alloyMat);
    barEnd.rotation.z = Math.PI / 2;
    barEnd.position.set(side * 0.078, 0, 0);
    socket.add(barEnd);

    // Pivoting Tapered Lever + Ball Tip sitting right in front of index/middle fingers
    const leverPivot = new THREE.Group();
    leverPivot.position.set(-side * 0.08, -0.004, 0.042);
    const lever = new THREE.Mesh(
      new THREE.BoxGeometry(0.112, 0.011, 0.016),
      isSport || isDuke ? matteBlackMat : chromeMat
    );
    lever.position.set(side * 0.056, 0, 0.002);
    lever.rotation.y = side * -0.1;
    leverPivot.add(lever);

    const leverBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.01, 8, 8),
      isSport || isDuke ? matteBlackMat : chromeMat
    );
    leverBall.position.set(side * 0.112, 0, 0.008);
    leverPivot.add(leverBall);
    socket.add(leverPivot);
    leverPivots.push({ pivot: leverPivot, side });

    // First-Person Armored Sleeve & Articulated Gloved Hand Gripping Coaxially Around the Bar
    const handRoot = new THREE.Group();
    handRoot.position.copy(socket.position);
    handRoot.quaternion.copy(socket.quaternion);

    const wristPivot = new THREE.Group();
    handRoot.add(wristPivot);

    // Palm cupped tightly across the top-rear of the 0.021m rubber grip
    const palm = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.058, yCenter: -0.003, rx: 0.036, ry: 0.019, power: 2.3 },
          { z: -0.024, yCenter: 0.014, rx: 0.044, ry: 0.019, power: 2.4 },
          { z: 0.004, yCenter: 0.024, rx: 0.045, ry: 0.014, power: 2.3 },
          { z: 0.025, yCenter: 0.019, rx: 0.043, ry: 0.012, power: 2.3 },
        ],
        12
      ),
      cockpitGloveMat
    );
    wristPivot.add(palm);

    // Carbon/Alloy dorsal knuckle armor pad
    const knuckleGuard = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.011, 0.022), carbonMat);
    knuckleGuard.position.set(0, 0.033, 0.008);
    wristPivot.add(knuckleGuard);

    // Four 2-phalanx articulated fingers ordered medial -> lateral (index & middle on -side)
    const fingerJoints: Array<{ pivot: THREE.Group; isLeverFinger: boolean }> = [];
    const fingerLens = [0.92, 1.0, 0.95, 0.82];
    for (let idx = 0; idx < 4; idx++) {
      const lenScale = fingerLens[idx];
      const fx = -side * (1.5 - idx) * 0.0185;
      const knucklePivot = new THREE.Group();
      knucklePivot.position.set(fx, 0.019, 0.022);

      // Proximal phalanx curving forward & down around front of 0.021m grip
      const proxLen = 0.031 * lenScale;
      const prox = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0082, proxLen - 0.01, 4, 8),
        cockpitGloveMat
      );
      prox.position.set(0, -proxLen * 0.42, 0.006);
      prox.rotation.x = 0.22;
      knucklePivot.add(prox);

      // Distal phalanx curling back & underneath the bottom of the rubber grip
      const distLen = 0.029 * lenScale;
      const distFinger = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0074, distLen - 0.01, 4, 8),
        cockpitGloveMat
      );
      distFinger.position.set(0, -proxLen * 0.96, -distLen * 0.34);
      distFinger.rotation.x = -1.28;
      knucklePivot.add(distFinger);

      wristPivot.add(knucklePivot);
      fingerJoints.push({ pivot: knucklePivot, isLeverFinger: idx < 2 });
    }

    // Opposable 2-segment thumb wrapping around inner-bottom side of grip toward index finger
    const thumbProx = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.024, 4, 8), cockpitGloveMat);
    thumbProx.position.set(-side * 0.038, -0.005, -0.01);
    thumbProx.rotation.z = side * 0.68;
    thumbProx.rotation.x = 0.55;
    wristPivot.add(thumbProx);

    const thumbDist = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.02, 4, 8), cockpitGloveMat);
    thumbDist.position.set(-side * 0.024, -0.023, 0.008);
    thumbDist.rotation.z = side * 1.18;
    thumbDist.rotation.x = 0.28;
    wristPivot.add(thumbDist);

    // Glove wrist cuff + long forearm sleeve extending cleanly past near-plane
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.039, 0.058, 12), cockpitGloveMat);
    cuff.rotation.x = Math.PI * 0.55;
    cuff.rotation.z = -side * 0.14;
    cuff.position.set(side * 0.01, -0.02, -0.074);
    handRoot.add(cuff);

    const sleeveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.014, -0.024, -0.088),
      new THREE.Vector3(side * 0.038, -0.082, -0.22),
      new THREE.Vector3(side * 0.068, -0.165, -0.38),
      new THREE.Vector3(side * 0.092, -0.245, -0.56),
    ]);
    const sleeve = new THREE.Mesh(new THREE.TubeGeometry(sleeveCurve, 10, 0.044, 10, false), cockpitHandSleeveMat);
    handRoot.add(sleeve);

    cockpitHandsGroup.add(handRoot);
    gripWrists.push({ pivot: wristPivot, fingerJoints, side });
  }

  // Front Brake Master Cylinder Fluid Reservoir Cup + Mounting Stay (rider RIGHT: -X)
  const resStayFrom = isSport
    ? new THREE.Vector3(-0.165, barHeight + 0.014, barZ - 0.012)
    : new THREE.Vector3(-barWidth * 0.3, barHeight + 0.028, barZ);
  const resPos = isSport
    ? new THREE.Vector3(-0.15, barHeight + 0.048, barZ + 0.004)
    : new THREE.Vector3(-barWidth * 0.265, barHeight + 0.058, barZ + 0.014);
  const resStayVec = new THREE.Vector3().subVectors(resPos, resStayFrom);
  const resStay = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, resStayVec.length(), 6),
    matteBlackMat
  );
  resStay.position.copy(resStayFrom).addScaledVector(resStayVec, 0.5);
  resStay.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), resStayVec.clone().normalize());
  forkGroup.add(resStay);

  const reservoirCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.014, 0.03, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35, transparent: true, opacity: 0.88 })
  );
  reservoirCup.position.copy(resPos);
  forkGroup.add(reservoirCup);
  const reservoirCap = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.008, 12), matteBlackMat);
  reservoirCap.position.set(resPos.x, resPos.y + 0.017, resPos.z);
  forkGroup.add(reservoirCap);

  // Model-Appropriate Live Animated High-DPI Instrument Cluster (never mirrored, never occluded)
  const dashAccentHex = isDuke ? '#f97316' : isBmw ? '#38bdf8' : isYbr ? '#38bdf8' : '#22d3ee';
  const liveDash = createLiveDashboard(
    isSmallScooter ? 'analog_retro' : isYbr ? 'analog_speedo' : 'tft',
    dashAccentHex
  );
  const liveDashRight = isYbr ? createLiveDashboard('analog_tacho', dashAccentHex) : null;

  const makeDashMat = (tex: THREE.CanvasTexture) =>
    new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.95,
      roughness: 0.14,
    });
  const dashMat = makeDashMat(liveDash.tex);
  const dashMatRight = liveDashRight ? makeDashMat(liveDashRight.tex) : dashMat;

  // Exact right-handed basis for CircleGeometry dial faces on upward +Y cylinder caps facing rider at -Z
  const roundDialQuat = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 1, 0)
    )
  );

  if (isSmallScooter) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.042, 22), chromeMat);
    pod.position.set(0, barHeight + (isBlueberry ? 0.078 : 0.068), barZ + 0.056);
    pod.rotation.x = -0.56;
    forkGroup.add(pod);
    const bezelRing = new THREE.Mesh(new THREE.RingGeometry(0.046, 0.054, 22), matteBlackMat);
    bezelRing.quaternion.copy(roundDialQuat);
    bezelRing.position.set(0, 0.022, 0);
    pod.add(bezelRing);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.047, 22), dashMat);
    dial.quaternion.copy(roundDialQuat);
    dial.position.set(0, 0.0235, 0);
    dial.renderOrder = 1;
    pod.add(dial);
  } else if (isYbr) {
    // Left pod (+X): Speedometer | Right pod (-X): Analog Tachometer
    ([0.058, -0.058] as const).forEach((gx, idx) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.048, 22), chromeMat);
      pod.position.set(gx, barHeight + 0.064, barZ + 0.078);
      pod.rotation.x = -0.56;
      forkGroup.add(pod);
      const bezelRing = new THREE.Mesh(new THREE.RingGeometry(0.039, 0.045, 22), matteBlackMat);
      bezelRing.quaternion.copy(roundDialQuat);
      bezelRing.position.set(0, 0.025, 0);
      pod.add(bezelRing);
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.04, 22), idx === 0 ? dashMat : dashMatRight);
      dial.quaternion.copy(roundDialQuat);
      dial.position.set(0, 0.0265, 0);
      dial.renderOrder = 1;
      pod.add(dial);
    });
  } else {
    const dashW = isBmw || isDuke ? 0.192 : 0.168;
    const dashBody = new THREE.Mesh(new THREE.BoxGeometry(dashW, 0.098, 0.028), matteBlackMat);
    const dashY = isMaxiScooter ? barHeight + 0.084 : isSport ? barHeight + 0.082 : barHeight + 0.08;
    const dashZ = isMaxiScooter ? barZ + 0.044 : isSport ? barZ + 0.074 : barZ + 0.072;
    dashBody.position.set(0, dashY, dashZ);
    dashBody.rotation.x = -0.5;
    forkGroup.add(dashBody);

    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(dashW - 0.016, 0.082), dashMat);
    dashScreen.position.set(0, 0, -0.0165);
    dashScreen.rotation.y = Math.PI;
    dashScreen.renderOrder = 1;
    dashBody.add(dashScreen);

    const dashHood = new THREE.Mesh(new THREE.BoxGeometry(dashW + 0.008, 0.009, 0.024), matteBlackMat);
    dashHood.position.set(0, 0.052, -0.004);
    dashBody.add(dashHood);
  }

  // Mirrors anchored cleanly onto switchPods (non-sport) or nose fairing shoulders (sportbikes)
  const mirrorGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.04,
    metalness: 0.96,
  });
  const mirrorsGroup = new THREE.Group();
  const roundMirrors: THREE.Object3D[] = [];
  const sportMirrors: THREE.Object3D[] = [];

  ([-1, 1] as const).forEach((side) => {
    const p0 = isSport
      ? new THREE.Vector3(side * (isBmw ? 0.132 : 0.124), wheelR + 0.525, 0.53)
      : new THREE.Vector3(side * (barWidth * 0.43 - 0.086), barHeight + 0.046, barZ + 0.004);
    const p1 = isSport
      ? new THREE.Vector3(side * 0.246, wheelR + 0.608, 0.495)
      : new THREE.Vector3(side * (barWidth * 0.485), barHeight + 0.175, barZ - 0.01);

    const collarBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.013, 0.016, 10),
      isSmallScooter ? chromeMat : matteBlackMat
    );
    collarBase.position.copy(p0);
    mirrorsGroup.add(collarBase);

    const stemVec = new THREE.Vector3().subVectors(p1, p0);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0068, 0.0068, stemVec.length(), 8),
      isSmallScooter ? chromeMat : matteBlackMat
    );
    stem.position.copy(p0).addScaledVector(stemVec, 0.5);
    stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), stemVec.clone().normalize());
    mirrorsGroup.add(stem);

    const roundGroup = new THREE.Group();
    roundGroup.position.copy(p1);
    const roundHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.016, 16),
      isSmallScooter ? chromeMat : matteBlackMat
    );
    roundHousing.rotation.x = Math.PI / 2;
    roundGroup.add(roundHousing);
    const roundLens = new THREE.Mesh(new THREE.CircleGeometry(0.041, 16), mirrorGlassMat);
    roundLens.position.z = -0.009;
    roundLens.rotation.y = Math.PI;
    roundGroup.add(roundLens);
    mirrorsGroup.add(roundGroup);
    roundMirrors.push(roundGroup);

    const sportGroup = new THREE.Group();
    sportGroup.position.copy(p1);
    sportGroup.rotation.z = -side * 0.12;
    const sportBlade = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.018, yCenter: 0, rx: 0.056, ry: 0.022, power: 2.3 },
          { z: 0.022, yCenter: 0.004, rx: 0.048, ry: 0.016, power: 2.3 },
        ],
        12
      ),
      matteBlackMat
    );
    sportGroup.add(sportBlade);
    const sportLens = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.032), mirrorGlassMat);
    sportLens.position.set(0, 0, -0.019);
    sportLens.rotation.y = Math.PI;
    sportGroup.add(sportLens);
    mirrorsGroup.add(sportGroup);
    sportMirrors.push(sportGroup);
  });
  (isSport ? chassisGroup : forkGroup).add(mirrorsGroup);

  // --- MODEL-SPECIFIC HEADLIGHT + HANDLEBAR COWL ---
  let headlightMesh: THREE.Mesh;
  if (isZnu) {
    // Mondial 50 ZNU: Handlebar-mounted retro round headlight + painted handlebar nacelle
    const nacelle = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.03, yCenter: barHeight + 0.02, rx: 0.135, ry: 0.055, power: 2.3 },
          { z: 0.075, yCenter: barHeight + 0.01, rx: 0.11, ry: 0.052, power: 2.2 },
        ],
        14
      ),
      paintMat
    );
    forkGroup.add(nacelle);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.095, 18), chromeMat);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(0, barHeight + 0.005, 0.095);
    forkGroup.add(housing);
    headlightMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.02, 18), headlightMat);
    headlightMesh.rotation.x = Math.PI / 2;
    headlightMesh.position.set(0, barHeight + 0.005, 0.14);
    forkGroup.add(headlightMesh);
  } else if (isBlueberry) {
    // Kuba Blueberry 50: Vespa-style sculpted painted handlebar cowl + oval retro chrome rim
    const cowl = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.04, yCenter: barHeight + 0.025, rx: 0.175, ry: 0.062, power: 2.4 },
          { z: 0.055, yCenter: barHeight + 0.02, rx: 0.14, ry: 0.068, power: 2.4 },
          { z: 0.12, yCenter: barHeight + 0.01, rx: 0.09, ry: 0.058, power: 2.2 },
        ],
        16
      ),
      paintMat
    );
    forkGroup.add(cowl);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.01, 8, 20), chromeMat);
    bezel.position.set(0, barHeight + 0.01, 0.126);
    forkGroup.add(bezel);
    headlightMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.02, 18), headlightMat);
    headlightMesh.rotation.x = Math.PI / 2;
    headlightMesh.position.set(0, barHeight + 0.01, 0.126);
    forkGroup.add(headlightMesh);
  } else if (isYbr) {
    // Yamaha YBR 125: Sleek bikini nose cowl + recessed black bezel + flush multi-reflector headlight + tinted flyscreen
    const bikini = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.015, yCenter: -0.005, rx: 0.122, ry: 0.09, power: 2.5 },
          { z: 0.115, yCenter: -0.015, rx: 0.108, ry: 0.076, power: 2.6 },
        ],
        16
      ),
      paintMat
    );
    forkGroup.add(bikini);
    const ybrBezel = new THREE.Mesh(new THREE.BoxGeometry(0.158, 0.104, 0.026), matteBlackMat);
    ybrBezel.position.set(0, -0.018, 0.124);
    ybrBezel.rotation.x = 0.1;
    forkGroup.add(ybrBezel);
    headlightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.084, 0.022), headlightMat);
    headlightMesh.position.set(0, -0.018, 0.136);
    headlightMesh.rotation.x = 0.1;
    forkGroup.add(headlightMesh);
    const flyscreen = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.075, 0.01), matteBlackMat);
    flyscreen.position.set(0, 0.078, 0.075);
    flyscreen.rotation.x = -0.52;
    forkGroup.add(flyscreen);
  } else if (isDuke) {
    // KTM Duke 390: Sharp split insectoid KISKA twin LED headlight mask (zero box-corner clipping)
    const mask = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.035, yCenter: -0.02, rx: 0.108, ry: 0.092, power: 2.4 },
          { z: 0.125, yCenter: -0.03, rx: 0.09, ry: 0.078, power: 2.6 },
          { z: 0.158, yCenter: -0.036, rx: 0.068, ry: 0.062, power: 2.4 },
        ],
        14
      ),
      matteBlackMat
    );
    forkGroup.add(mask);
    // Color-matched painted cheek shrouds framing the Duke LED mask
    ([-1, 1] as const).forEach((side) => {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.115, 0.062), paintMat);
      cheek.position.set(side * 0.096, -0.024, 0.12);
      cheek.rotation.y = side * -0.26;
      cheek.rotation.x = 0.18;
      forkGroup.add(cheek);

      const drlEdge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.102, 0.02), drlMat);
      drlEdge.position.set(side * 0.076, -0.026, 0.166);
      drlEdge.rotation.z = side * 0.18;
      drlEdge.rotation.y = side * -0.22;
      forkGroup.add(drlEdge);
    });
    // Twin split LED lens halves separated by matte-black central spine
    const rightHalf = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.092, 0.016), headlightMat);
    rightHalf.position.set(-0.033, -0.028, 0.168);
    rightHalf.rotation.y = 0.18;
    rightHalf.rotation.x = 0.18;
    forkGroup.add(rightHalf);

    headlightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.092, 0.016), headlightMat);
    headlightMesh.position.set(0.033, -0.028, 0.168);
    headlightMesh.rotation.y = -0.18;
    headlightMesh.rotation.x = 0.18;
    forkGroup.add(headlightMesh);

    const centerSpine = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.106, 0.022), matteBlackMat);
    centerSpine.position.set(0, -0.028, 0.172);
    centerSpine.rotation.x = 0.18;
    forkGroup.add(centerSpine);
  } else if (isMotocross) {
    // Motocross / Enduro: Sculpted fork-mounted LED headlight cowl sitting cleanly below the upper number plate
    const mxCowl = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.045, yCenter: 0.028, rx: 0.124, ry: 0.068, power: 2.5 },
          { z: 0.128, yCenter: 0.024, rx: 0.114, ry: 0.056, power: 2.6 },
          { z: 0.162, yCenter: 0.02, rx: 0.098, ry: 0.044, power: 2.4 },
        ],
        14
      ),
      matteBlackMat
    );
    forkGroup.add(mxCowl);

    // Side color-matched cowl wings tying headlight cleanly to fork tubes
    ([-1, 1] as const).forEach((side) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.098, 0.072), paintMat);
      wing.position.set(side * 0.112, 0.028, 0.115);
      wing.rotation.y = side * -0.22;
      wing.rotation.x = -0.16;
      forkGroup.add(wing);
    });

    // Recessed projector housing + twin stacked bright LED trail lamps + DRL brow (proud & zero overlap!)
    const mxBay = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.062, 0.018), rubberMat);
    mxBay.position.set(0, 0.024, 0.156);
    mxBay.rotation.x = -0.12;
    forkGroup.add(mxBay);

    headlightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.026, 0.022), headlightMat);
    headlightMesh.position.set(0, 0.036, 0.168);
    headlightMesh.rotation.x = -0.12;
    forkGroup.add(headlightMesh);

    const mxLowBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 14), headlightMat);
    mxLowBeam.rotation.x = Math.PI / 2 - 0.12;
    mxLowBeam.position.set(0, 0.008, 0.172);
    forkGroup.add(mxLowBeam);

    const mxDrl = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.009, 0.02), drlMat);
    mxDrl.position.set(0, 0.056, 0.164);
    mxDrl.rotation.x = -0.12;
    forkGroup.add(mxDrl);
  } else {
    // Maxi-Scooters (PCX / NMAX) & Superbikes (R25 / BMW S1000RR):
    // Clean recessed dark headlight cowling bay + twin proud LED projectors + DRL brows (zero nose-fairing Z-fighting!)
    const opticsZ0 = isMaxiScooter ? 0.54 : 0.63;
    const opticsZ1 = isMaxiScooter ? 0.625 : 0.72;
    const opticsY = wheelR + (isMaxiScooter ? 0.425 : 0.422);

    const bezelNose = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: opticsZ0 - 0.03, yCenter: opticsY, rx: isBmw ? 0.15 : isSport ? 0.138 : 0.158, ry: isSport ? 0.078 : 0.088, power: 2.5 },
          { z: opticsZ1 - 0.02, yCenter: opticsY - 0.004, rx: isBmw ? 0.128 : isSport ? 0.118 : 0.118, ry: 0.056, power: 2.4 },
        ],
        14
      ),
      matteBlackMat
    );
    chassisGroup.add(bezelNose);

    // Center Ram-Air Intake (Sport) or Painted Center Beak (Maxi) cleanly separating twin eyes
    const centerBeak = new THREE.Mesh(
      new THREE.BoxGeometry(isSport ? 0.064 : 0.044, isSport ? 0.042 : 0.058, 0.055),
      isSport ? matteBlackMat : paintMat
    );
    centerBeak.position.set(0, opticsY - 0.004, opticsZ1 + 0.004);
    centerBeak.rotation.x = 0.18;
    chassisGroup.add(centerBeak);

    if (isSport) {
      const intakeThroat = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.026, 0.022), rubberMat);
      intakeThroat.position.set(0, opticsY - 0.004, opticsZ1 + 0.024);
      chassisGroup.add(intakeThroat);
    }

    // Twin left & right angled LED projector optics mounted proud of bezelNose so lenses shine cleanly
    const eyeSpreadX = isBmw ? 0.064 : isSport ? 0.06 : 0.07;
    let mainEyeMesh: THREE.Mesh | null = null;
    ([-1, 1] as const).forEach((side) => {
      const eyePod = new THREE.Group();
      eyePod.position.set(side * eyeSpreadX, opticsY - 0.001, opticsZ1 + (isSport ? 0.008 : 0.006));
      eyePod.rotation.y = side * (isSport ? -0.2 : -0.24);
      eyePod.rotation.x = 0.06;

      const lens = new THREE.Mesh(
        new THREE.BoxGeometry(isBmw ? 0.064 : 0.06, isSport ? 0.026 : 0.032, 0.022),
        headlightMat
      );
      eyePod.add(lens);
      if (!mainEyeMesh) mainEyeMesh = lens;

      // Crisp swept DRL eyebrow strictly above/proud of each headlight pod
      const brow = new THREE.Mesh(new THREE.BoxGeometry(isSport ? 0.072 : 0.078, 0.009, 0.022), drlMat);
      brow.position.set(0, isSport ? 0.019 : 0.024, 0.002);
      brow.rotation.z = side * (isPcx ? 0.24 : 0.16);
      eyePod.add(brow);

      chassisGroup.add(eyePod);
    });
    headlightMesh = mainEyeMesh!;
  }

  // Exact per-model front lens anchor so headlightBeamMesh attaches accurately on ALL 13 bikes
  const headlightBeamAnchor = new THREE.Object3D();
  const headlightSpot = new THREE.SpotLight(0xfffbeb, 0, 38, Math.PI / 4.2, 0.52, 1.4);
  if (isMaxiScooter || isSport) {
    const anchorY = wheelR + (isMaxiScooter ? 0.425 : 0.422);
    const anchorZ = isMaxiScooter ? 0.655 : 0.745;
    headlightBeamAnchor.position.set(0, anchorY, anchorZ);
    chassisGroup.add(headlightBeamAnchor);
    headlightSpot.position.set(0, anchorY + 0.015, anchorZ);
    headlightSpot.target.position.set(0, -0.35, 15.5);
    if (enableSpotLight) {
      chassisGroup.add(headlightSpot);
      chassisGroup.add(headlightSpot.target);
    }
  } else {
    const anchorY = isZnu
      ? barHeight + 0.005
      : isBlueberry
      ? barHeight + 0.01
      : isMotocross
      ? 0.036
      : isDuke
      ? -0.028
      : -0.018;
    const anchorZ = isZnu
      ? 0.16
      : isBlueberry
      ? 0.145
      : isMotocross
      ? 0.195
      : isDuke
      ? 0.19
      : 0.158;
    headlightBeamAnchor.position.set(0, anchorY, anchorZ);
    forkGroup.add(headlightBeamAnchor);
    headlightSpot.position.set(0, anchorY, anchorZ + 0.03);
    headlightSpot.target.position.set(0, -0.65, 15);
    if (enableSpotLight) {
      forkGroup.add(headlightSpot);
      forkGroup.add(headlightSpot.target);
    }
  }

  // --- ENGINE BLOCK, CRANKCASE, RADIATOR, CHASSIS CORE & FOOTPEGS (NON-SCOOTER) ---
  if (!isAnyScooter) {
    const crankcase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.138, 0.26, 18),
      isYbr ? alloyMat : matteBlackMat
    );
    crankcase.rotation.z = Math.PI / 2;
    crankcase.position.set(0, wheelR + 0.045, -0.02);
    chassisGroup.add(crankcase);

    const oilSump = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.085, 0.24), matteBlackMat);
    oilSump.position.set(0, wheelR - 0.04, 0.01);
    chassisGroup.add(oilSump);

    // Sculpted Clutch & Alternator Stator Side Covers (IMG_2709 mechanical depth)
    const clutchCover = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.305, 18),
      isYbr ? chromeMat : isDuke ? matteBlackMat : alloyMat
    );
    clutchCover.rotation.z = Math.PI / 2;
    clutchCover.position.set(0, wheelR + 0.032, -0.01);
    chassisGroup.add(clutchCover);

    const statorAccent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.322, 16),
      isBmw || isR25 ? matteBlackMat : alloyMat
    );
    statorAccent.rotation.z = Math.PI / 2;
    statorAccent.position.set(0, wheelR + 0.032, -0.01);
    chassisGroup.add(statorAccent);

    const cyl = new THREE.Mesh(
      new THREE.BoxGeometry(isBmw ? 0.24 : isR25 ? 0.19 : 0.14, 0.22, 0.18),
      matteBlackMat
    );
    cyl.position.set(0, wheelR + 0.205, 0.065);
    cyl.rotation.x = isSport ? 0.34 : 0.16;
    chassisGroup.add(cyl);

    const valveCover = new THREE.Mesh(
      new THREE.BoxGeometry(isBmw ? 0.25 : 0.18, 0.045, 0.19),
      alloyMat
    );
    valveCover.position.set(0, wheelR + 0.31, 0.1);
    valveCover.rotation.x = isSport ? 0.34 : 0.16;
    chassisGroup.add(valveCover);

    // Closed Airbox / Battery Core under Tank-to-Seat Junction (eliminates empty triangle gap)
    const innerAirboxCore = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.44, yCenter: wheelR + 0.42, rx: 0.095, ry: 0.075, power: 2.4 },
          { z: -0.22, yCenter: wheelR + 0.32, rx: 0.118, ry: 0.125, power: 2.4 },
          { z: 0.02, yCenter: wheelR + 0.29, rx: 0.128, ry: 0.145, power: 2.4 },
          { z: 0.22, yCenter: wheelR + 0.34, rx: 0.115, ry: 0.11, power: 2.4 },
        ],
        14
      ),
      matteBlackMat
    );
    chassisGroup.add(innerAirboxCore);

    if (isYbr) {
      // Air-cooled cooling fins + carburettor + kickstarter + side battery cover
      for (let f = 0; f < 6; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.01, 0.175), alloyMat);
        fin.position.set(0, wheelR + 0.13 + f * 0.027, 0.052);
        fin.rotation.x = 0.16;
        chassisGroup.add(fin);
      }
      const carb = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.068, 12), alloyMat);
      carb.position.set(0, wheelR + 0.23, -0.08);
      carb.rotation.x = Math.PI / 2;
      chassisGroup.add(carb);

      const kickArm = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.15, 0.02), chromeMat);
      kickArm.position.set(-0.165, wheelR + 0.065, -0.095);
      kickArm.rotation.x = -0.35;
      chassisGroup.add(kickArm);

      // YBR 125 front cradle downtubes enclosing engine from steering head down to sump
      [-1, 1].forEach((side) => {
        const cradleDownTube = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(side * 0.055, wheelR + 0.48, frontZ - 0.17),
              new THREE.Vector3(side * 0.088, wheelR + 0.24, 0.29),
              new THREE.Vector3(side * 0.085, wheelR + 0.01, 0.18),
              new THREE.Vector3(side * 0.082, wheelR - 0.015, -0.1),
            ]),
            12,
            0.014,
            6,
            false
          ),
          frameMat
        );
        chassisGroup.add(cradleDownTube);
      });

      [-0.12, 0.12].forEach((xOff) => {
        const sidePanel = new THREE.Mesh(
          buildLoftedBody(
            [
              { z: -0.42, yCenter: wheelR + 0.31, rx: 0.032, ry: 0.092, power: 2.3 },
              { z: -0.22, yCenter: wheelR + 0.32, rx: 0.04, ry: 0.112, power: 2.3 },
              { z: -0.02, yCenter: wheelR + 0.33, rx: 0.036, ry: 0.105, power: 2.3 },
            ],
            14
          ),
          paintMat
        );
        sidePanel.position.x = xOff;
        chassisGroup.add(sidePanel);
      });

      // Lower steel engine skid guard bar protecting YBR crankcase
      const ybrSkidGuard = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.024, 0.28), matteBlackMat);
      ybrSkidGuard.position.set(0, wheelR - 0.075, 0.06);
      ybrSkidGuard.rotation.x = -0.1;
      chassisGroup.add(ybrSkidGuard);
    } else {
      // Liquid-cooled radiator pulled cleanly behind front tire/fender steering envelope
      const radShroud = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.185, 0.042), matteBlackMat);
      radShroud.position.set(0, wheelR + 0.205, 0.275);
      radShroud.rotation.x = -0.24;
      chassisGroup.add(radShroud);

      const radCore = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.16, 0.046), alloyMat);
      radCore.position.set(0, wheelR + 0.205, 0.275);
      radCore.rotation.x = -0.24;
      chassisGroup.add(radCore);

      const radHose = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.115, wheelR + 0.255, 0.265),
            new THREE.Vector3(-0.145, wheelR + 0.175, 0.14),
            new THREE.Vector3(-0.125, wheelR + 0.11, 0.04),
          ]),
          8,
          0.012,
          6,
          false
        ),
        matteBlackMat
      );
      chassisGroup.add(radHose);
    }

    // Cast Rearset Heel-Plate Brackets + Rider & Pillion Footpegs
    const riderPegY = wheelR - (isSport ? 0.018 : 0.042);
    const riderPegZ = isSport ? -0.1 : -0.02;
    [-1, 1].forEach((side) => {
      const pivotPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.026, 0.21, 0.13),
        isSport || isDuke ? alloyMat : matteBlackMat
      );
      pivotPlate.position.set(side * 0.135, wheelR + 0.09, -0.075);
      pivotPlate.rotation.x = 0.15;
      chassisGroup.add(pivotPlate);

      const heelGuard = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.095, 0.11),
        isSport || isDuke ? alloyMat : matteBlackMat
      );
      heelGuard.position.set(side * 0.158, riderPegY + 0.038, riderPegZ);
      chassisGroup.add(heelGuard);

      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.085, 8), alloyMat);
      peg.rotation.z = Math.PI / 2;
      peg.position.set(side * 0.195, riderPegY, riderPegZ);
      chassisGroup.add(peg);

      const pegRubber = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.065, 8), rubberMat);
      pegRubber.rotation.z = Math.PI / 2;
      pegRubber.position.set(side * 0.205, riderPegY, riderPegZ);
      chassisGroup.add(pegRubber);

      const pillionHanger = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.12, wheelR + 0.36, -0.34),
            new THREE.Vector3(side * 0.165, wheelR + 0.12, -0.39),
          ]),
          6,
          0.012,
          6,
          false
        ),
        isSport || isDuke ? alloyMat : matteBlackMat
      );
      chassisGroup.add(pillionHanger);

      const pillionPeg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.076, 8), alloyMat);
      pillionPeg.rotation.z = Math.PI / 2;
      pillionPeg.position.set(side * 0.185, wheelR + 0.115, -0.39);
      chassisGroup.add(pillionPeg);
    });

    // Geared Foot Controls: Right-side (-X) Rear Brake Pedal & Left-side (+X) Gear Shifter
    const brakePedalArm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.13), alloyMat);
    brakePedalArm.position.set(-0.168, riderPegY - 0.008, riderPegZ + 0.055);
    brakePedalArm.rotation.x = 0.2;
    chassisGroup.add(brakePedalArm);
    const brakeToePad = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.045, 8), rubberMat);
    brakeToePad.rotation.z = Math.PI / 2;
    brakeToePad.position.set(-0.188, riderPegY - 0.02, riderPegZ + 0.115);
    chassisGroup.add(brakeToePad);

    const gearShifterArm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.13), alloyMat);
    gearShifterArm.position.set(0.168, riderPegY - 0.008, riderPegZ + 0.055);
    gearShifterArm.rotation.x = 0.2;
    chassisGroup.add(gearShifterArm);
    const gearToePad = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.045, 8), rubberMat);
    gearToePad.rotation.z = Math.PI / 2;
    gearToePad.position.set(0.188, riderPegY - 0.02, riderPegZ + 0.115);
    chassisGroup.add(gearToePad);
  }

  // Exposed Frame Spars tapered cleanly into steering head so tubes never poke through tanks/shrouds
  if (isDuke) {
    ([-1, 1] as const).forEach((side) => {
      const mainSpar = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.044, wheelR + 0.49, frontZ - 0.165),
        new THREE.Vector3(side * 0.138, wheelR + 0.35, 0.08),
        new THREE.Vector3(side * 0.125, wheelR + 0.14, -0.14),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(mainSpar, 12, 0.018, 8, false), frameMat));

      const brace = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.046, wheelR + 0.34, 0.31),
        new THREE.Vector3(side * 0.132, wheelR + 0.19, 0.02),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(brace, 8, 0.013, 6, false), frameMat));

      const subRear = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.122, wheelR + 0.34, -0.12),
        new THREE.Vector3(side * 0.115, wheelR + 0.44, -0.56),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(subRear, 8, 0.014, 6, false), subframeMat));

      const subLower = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.124, wheelR + 0.18, -0.1),
        new THREE.Vector3(side * 0.116, wheelR + 0.39, -0.5),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(subLower, 8, 0.012, 6, false), subframeMat));
    });
  } else if (isSport || isYbr) {
    ([-1, 1] as const).forEach((side) => {
      const frameCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.05, wheelR + 0.49, frontZ - 0.17),
        new THREE.Vector3(side * 0.145, wheelR + 0.33, 0.08),
        new THREE.Vector3(side * 0.122, wheelR + 0.12, -0.15),
      ]);
      chassisGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(frameCurve, 12, isSport ? 0.024 : 0.015, 8, false),
          isBmw ? alloyMat : frameMat
        )
      );

      const subCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.118, wheelR + 0.35, -0.1),
        new THREE.Vector3(side * 0.11, wheelR + 0.44, -0.54),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(subCurve, 8, 0.013, 6, false), subframeMat));

      const subTie = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.122, wheelR + 0.18, -0.12),
        new THREE.Vector3(side * 0.112, wheelR + 0.38, -0.44),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(subTie, 8, 0.011, 6, false), subframeMat));
    });
  } else if (isMotocross) {
    // Full Aluminum Twin-Spar MX Perimeter Frame + Cradle Downtubes + Rear Subframe + Heavy Skid Plate
    ([-1, 1] as const).forEach((side) => {
      const mxMainSpar = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.048, wheelR + 0.51, frontZ - 0.17),
        new THREE.Vector3(side * 0.138, wheelR + 0.36, 0.16),
        new THREE.Vector3(side * 0.132, wheelR + 0.12, -0.14),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(mxMainSpar, 12, 0.024, 8, false), alloyMat));

      const mxCradle = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.048, wheelR + 0.47, frontZ - 0.18),
        new THREE.Vector3(side * 0.095, wheelR + 0.2, 0.24),
        new THREE.Vector3(side * 0.098, wheelR - 0.04, 0.1),
        new THREE.Vector3(side * 0.098, wheelR - 0.03, -0.14),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(mxCradle, 12, 0.017, 6, false), alloyMat));

      const mxSubTop = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.115, wheelR + 0.36, -0.1),
        new THREE.Vector3(side * 0.095, wheelR + 0.51, -0.62),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(mxSubTop, 8, 0.015, 6, false), alloyMat));

      const mxSubLow = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.118, wheelR + 0.17, -0.1),
        new THREE.Vector3(side * 0.098, wheelR + 0.44, -0.52),
      ]);
      chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(mxSubLow, 8, 0.013, 6, false), alloyMat));
    });

    const mxSkidPlate = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.15, yCenter: wheelR - 0.068, rx: 0.118, ry: 0.022, power: 2.8 },
          { z: 0.12, yCenter: wheelR - 0.068, rx: 0.126, ry: 0.026, power: 2.8 },
          { z: 0.26, yCenter: wheelR + 0.012, rx: 0.105, ry: 0.02, power: 2.5 },
        ],
        12
      ),
      alloyMat
    );
    chassisGroup.add(mxSkidPlate);
  }

  if (isSport || isDuke) {
    // Sculpted Under-Seat Side Fairing Infill Panels leaving open shock/linkage window so rear monoshock coil is clearly visible
    [-1, 1].forEach((side) => {
      const sideInfill = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.42, yCenter: wheelR + 0.39, rx: 0.016, ry: 0.036, power: 2.5 },
            { z: -0.26, yCenter: wheelR + 0.38, rx: 0.02, ry: 0.042, power: 2.5 },
            { z: -0.08, yCenter: wheelR + 0.35, rx: 0.018, ry: 0.048, power: 2.4 },
          ],
          12
        ),
        matteBlackMat
      );
      sideInfill.position.x = side * 0.114;
      chassisGroup.add(sideInfill);
    });
  }

  // --- DISTINCT BODYWORK PER MODEL ---
  let seatY = wheelR + 0.44;
  let seatZ = -0.22;

  if (isSmallScooter) {
    // 1) MONDIAL 50 ZNU & 2) KUBA BLUEBERRY 50 — Retro Compact Step-Through Scooters
    const apronW = isBlueberry ? 0.225 : 0.185;
    const apron = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.18, yCenter: wheelR + 0.3, rx: apronW * 0.92, ry: 0.24, power: 2.3, topPinch: 0.85 },
          { z: 0.31, yCenter: wheelR + 0.32, rx: apronW, ry: 0.25, power: 2.3, topPinch: 0.82 },
          { z: 0.43, yCenter: wheelR + 0.34, rx: apronW * 0.72, ry: 0.2, power: 2.2, topPinch: 0.8 },
          { z: 0.5, yCenter: wheelR + 0.36, rx: 0.075, ry: 0.1, power: 2.0 },
        ],
        20
      ),
      paintMat
    );
    apron.castShadow = true;
    chassisGroup.add(apron);

    // Classic Scooter Tie Grille / Horn Slats on Front Apron
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(isBlueberry ? 0.052 : 0.082, 0.14, 0.018),
      isBlueberry ? chromeMat : matteBlackMat
    );
    tie.position.set(0, wheelR + 0.35, 0.455);
    tie.rotation.x = -0.22;
    chassisGroup.add(tie);
    for (let s = 0; s < 3; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(isBlueberry ? 0.036 : 0.062, 0.01, 0.022), chromeMat);
      slat.position.set(0, wheelR + 0.385 - s * 0.028, 0.454 + s * 0.006);
      slat.rotation.x = -0.22;
      chassisGroup.add(slat);
    }

    // Inner rider-facing legshield, front wheel-well baffle & steering-neck boot (no hollow front apron)
    const innerLegshield = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.15, yCenter: wheelR + 0.25, rx: apronW * 0.86, ry: 0.21, power: 2.3 },
          { z: 0.24, yCenter: wheelR + 0.27, rx: apronW * 0.9, ry: 0.22, power: 2.3 },
        ],
        16
      ),
      isBlueberry ? trimAccentMat : matteBlackMat
    );
    chassisGroup.add(innerLegshield);

    const frontInnerBaffle = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.24, yCenter: wheelR + 0.24, rx: apronW * 0.72, ry: 0.17, power: 2.2 },
          { z: 0.42, yCenter: wheelR + 0.26, rx: apronW * 0.62, ry: 0.14, power: 2.1 },
        ],
        12
      ),
      matteBlackMat
    );
    chassisGroup.add(frontInnerBaffle);

    const neckBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.14, 10), matteBlackMat);
    neckBoot.position.set(0, wheelR + 0.52, 0.31);
    neckBoot.rotation.x = forkRake;
    chassisGroup.add(neckBoot);

    const underPan = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.45, yCenter: wheelR + 0.1, rx: 0.135, ry: 0.04, power: 2.6 },
          { z: -0.1, yCenter: wheelR + 0.005, rx: 0.165, ry: 0.028, power: 2.8 },
          { z: 0.24, yCenter: wheelR + 0.015, rx: 0.165, ry: 0.032, power: 2.8 },
        ],
        14
      ),
      matteBlackMat
    );
    chassisGroup.add(underPan);

    // Open Flat Step-Through Floorboard + Rubber Foot Grip Strips
    const floor = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.14, yCenter: wheelR + 0.03, rx: 0.175, ry: 0.036, power: 3.0 },
          { z: 0.26, yCenter: wheelR + 0.03, rx: 0.185, ry: 0.036, power: 3.0 },
        ],
        14
      ),
      isBlueberry ? trimAccentMat : matteBlackMat
    );
    chassisGroup.add(floor);

    [-0.105, 0.105].forEach((fx) => {
      const floorGrip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.01, 0.34), rubberMat);
      floorGrip.position.set(fx, wheelR + 0.068, 0.06);
      chassisGroup.add(floorGrip);
    });

    // Side floorboard skirts bridging apron seamlessly into rear cowl (zero hollow side cut)
    [-1, 1].forEach((side) => {
      const sideSkirt = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.22, yCenter: wheelR + 0.13, rx: 0.028, ry: 0.105, power: 2.5 },
            { z: 0.04, yCenter: wheelR + 0.08, rx: 0.026, ry: 0.065, power: 2.5 },
            { z: 0.27, yCenter: wheelR + 0.14, rx: 0.032, ry: 0.115, power: 2.5 },
          ],
          12
        ),
        paintMat
      );
      sideSkirt.position.x = side * (isBlueberry ? 0.18 : 0.168);
      chassisGroup.add(sideSkirt);
    });

    // Rear Teardrop Bodywork lifted above tire crown + inner wheel-arch liner (zero rear tire clipping!)
    const hipW = isBlueberry ? 0.238 : 0.19;
    const rearCowl = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.66, yCenter: wheelR + 0.355, rx: 0.105, ry: 0.065, power: 2.2 },
          { z: -0.5, yCenter: wheelR + 0.355, rx: hipW, ry: 0.112, power: 2.4, topPinch: 0.88 },
          { z: -0.24, yCenter: wheelR + 0.345, rx: hipW * 1.02, ry: 0.118, power: 2.4, topPinch: 0.88 },
          { z: -0.05, yCenter: wheelR + 0.31, rx: 0.148, ry: 0.105, power: 2.2 },
        ],
        20
      ),
      paintMat
    );
    rearCowl.castShadow = true;
    chassisGroup.add(rearCowl);

    const rearWheelArch = new THREE.Mesh(
      new THREE.CylinderGeometry(
        wheelR + 0.045,
        wheelR + 0.045,
        rearTireThick * 1.65,
        16,
        1,
        true,
        Math.PI * 0.15,
        Math.PI * 0.85
      ),
      matteBlackMat
    );
    rearWheelArch.rotation.z = Math.PI / 2;
    rearWheelArch.position.set(0, wheelR, rearZ);
    chassisGroup.add(rearWheelArch);

    // Rear splash guard / mudguard hugging rear tire
    const scooterRearHugger = new THREE.Mesh(
      new THREE.CylinderGeometry(
        wheelR + 0.032,
        wheelR + 0.032,
        rearTireThick * 1.5,
        16,
        1,
        true,
        Math.PI * 0.45,
        Math.PI * 0.62
      ),
      rearFenderMat
    );
    scooterRearHugger.rotation.z = Math.PI / 2;
    scooterRearHugger.position.set(0, wheelR, rearZ);
    chassisGroup.add(scooterRearHugger);

    // Retro Pleated / Two-Tone Scooter Saddle
    const seatMesh = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.53, yCenter: wheelR + 0.42, rx: 0.115, ry: 0.044, power: 2.4, topPinch: 0.88 },
          { z: -0.28, yCenter: wheelR + 0.4, rx: 0.15, ry: 0.048, power: 2.4, topPinch: 0.88 },
          { z: -0.06, yCenter: wheelR + 0.39, rx: 0.125, ry: 0.042, power: 2.3, topPinch: 0.86 },
        ],
        18
      ),
      seatMat
    );
    seatMesh.castShadow = true;
    chassisGroup.add(seatMesh);

    if (isZnu) {
      // Mondial ZNU: Retro chrome rear luggage carrier rack
      [-0.1, 0.1].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.24, 8), chromeMat);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(rx, wheelR + 0.44, -0.62);
        chassisGroup.add(rail);
      });
      const rearLoop = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.009, 8, 14, Math.PI), chromeMat);
      rearLoop.rotation.x = Math.PI / 2;
      rearLoop.rotation.z = Math.PI;
      rearLoop.position.set(0, wheelR + 0.44, -0.74);
      chassisGroup.add(rearLoop);
    } else {
      // Kuba Blueberry: Chrome pillion grab rail
      const grabRail = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.014, 8, 16, Math.PI), chromeMat);
      grabRail.rotation.x = Math.PI / 2;
      grabRail.rotation.z = Math.PI;
      grabRail.position.set(0, wheelR + 0.44, -0.56);
      chassisGroup.add(grabRail);
    }

    seatY = wheelR + 0.44;
    seatZ = -0.22;
  } else if (isMaxiScooter) {
    // 4) HONDA PCX 125 & 5) YAMAHA NMAX 155 — Elongated Maxi-Scooters ending cleanly behind bezelNose (zero Z-fighting)
    const apron = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.22, yCenter: wheelR + 0.36, rx: 0.205, ry: 0.27, power: 2.4, topPinch: 0.84 },
          { z: 0.38, yCenter: wheelR + 0.39, rx: isPcx ? 0.225 : 0.215, ry: 0.28, power: 2.5, topPinch: 0.8 },
          { z: 0.54, yCenter: wheelR + 0.42, rx: 0.168, ry: 0.21, power: 2.4, topPinch: 0.78 },
        ],
        20
      ),
      paintMat
    );
    apron.castShadow = true;
    chassisGroup.add(apron);

    // Smoked Windscreen (ordered after opaque cockpit dashboard so TFT is always legible)
    const screenH = isNmax ? 0.32 : 0.22;
    const screen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.21, screenH, 16, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.08,
        metalness: 0.15,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    screen.position.set(0, wheelR + (isNmax ? 0.78 : 0.71), 0.34);
    screen.rotation.x = isNmax ? -0.38 : -0.52;
    screen.renderOrder = 3;
    chassisGroup.add(screen);

    // Maxi-scooter inner legshield, front wheel-well baffle, cockpit dash surround & underbody frame pan
    const innerLegshield = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.18, yCenter: wheelR + 0.3, rx: 0.205, ry: 0.25, power: 2.4 },
          { z: 0.29, yCenter: wheelR + 0.33, rx: 0.21, ry: 0.26, power: 2.4 },
        ],
        16
      ),
      matteBlackMat
    );
    chassisGroup.add(innerLegshield);

    const frontInnerBaffle = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.3, yCenter: wheelR + 0.28, rx: 0.165, ry: 0.19, power: 2.3 },
          { z: 0.5, yCenter: wheelR + 0.31, rx: 0.14, ry: 0.16, power: 2.2 },
        ],
        12
      ),
      matteBlackMat
    );
    chassisGroup.add(frontInnerBaffle);

    const maxiDashSurround = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: 0.26, yCenter: wheelR + 0.56, rx: 0.175, ry: 0.068, power: 2.4 },
          { z: 0.44, yCenter: wheelR + 0.57, rx: 0.165, ry: 0.062, power: 2.4 },
        ],
        14
      ),
      matteBlackMat
    );
    chassisGroup.add(maxiDashSurround);

    const floor = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.14, yCenter: wheelR + 0.03, rx: 0.205, ry: 0.042, power: 3.0 },
          { z: 0.35, yCenter: wheelR + 0.03, rx: 0.215, ry: 0.042, power: 3.0 },
        ],
        14
      ),
      matteBlackMat
    );
    chassisGroup.add(floor);

    [-0.145, 0.145].forEach((fx) => {
      const heelStrip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.01, 0.42), alloyMat);
      heelStrip.position.set(fx, wheelR + 0.072, 0.1);
      chassisGroup.add(heelStrip);
    });

    const underPan = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.52, yCenter: wheelR + 0.12, rx: 0.16, ry: 0.05, power: 2.6 },
          { z: -0.12, yCenter: wheelR + 0.01, rx: 0.195, ry: 0.035, power: 2.8 },
          { z: 0.34, yCenter: wheelR + 0.02, rx: 0.195, ry: 0.038, power: 2.8 },
        ],
        14
      ),
      matteBlackMat
    );
    chassisGroup.add(underPan);

    // Full side rocker skirts uniting maxi-scooter apron, floorboard, tunnel, and rear cowl seamlessly
    [-1, 1].forEach((side) => {
      const maxiSkirt = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.28, yCenter: wheelR + 0.16, rx: 0.036, ry: 0.125, power: 2.5 },
            { z: 0.05, yCenter: wheelR + 0.095, rx: 0.034, ry: 0.078, power: 2.5 },
            { z: 0.36, yCenter: wheelR + 0.18, rx: 0.038, ry: 0.138, power: 2.5 },
          ],
          12
        ),
        paintMat
      );
      maxiSkirt.position.x = side * 0.198;
      chassisGroup.add(maxiSkirt);
    });

    // Sculpted Maxi-Scooter Center Spine Tunnel (distinctive PCX/NMAX backbone)
    const tunnel = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.06, yCenter: wheelR + 0.14, rx: 0.095, ry: 0.11, power: 2.4, topPinch: 0.76 },
          { z: 0.29, yCenter: wheelR + 0.17, rx: 0.105, ry: 0.125, power: 2.4, topPinch: 0.76 },
        ],
        14
      ),
      isNmax ? matteBlackMat : paintMat
    );
    chassisGroup.add(tunnel);

    if (isNmax) {
      // Iconic Yamaha NMAX silver/titanium boomerang side trim blades
      [-0.21, 0.21].forEach((xOff) => {
        const boomerang = new THREE.Mesh(
          buildLoftedBody(
            [
              { z: -0.25, yCenter: wheelR + 0.36, rx: 0.024, ry: 0.055, power: 2.5 },
              { z: 0.08, yCenter: wheelR + 0.18, rx: 0.026, ry: 0.045, power: 2.5 },
              { z: 0.34, yCenter: wheelR + 0.42, rx: 0.024, ry: 0.06, power: 2.5 },
            ],
            10
          ),
          trimAccentMat
        );
        boomerang.position.x = xOff;
        chassisGroup.add(boomerang);
      });
    }

    const rearCowl = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.78, yCenter: wheelR + 0.4, rx: 0.125, ry: 0.068, power: 2.5, topPinch: 0.85 },
          { z: -0.6, yCenter: wheelR + 0.385, rx: 0.215, ry: 0.12, power: 2.4, topPinch: 0.86 },
          { z: -0.26, yCenter: wheelR + 0.345, rx: 0.225, ry: 0.125, power: 2.4, topPinch: 0.86 },
          { z: -0.04, yCenter: wheelR + 0.315, rx: 0.16, ry: 0.115, power: 2.2 },
        ],
        20
      ),
      paintMat
    );
    rearCowl.castShadow = true;
    chassisGroup.add(rearCowl);

    const rearWheelArch = new THREE.Mesh(
      new THREE.CylinderGeometry(
        wheelR + 0.05,
        wheelR + 0.05,
        rearTireThick * 1.6,
        16,
        1,
        true,
        Math.PI * 0.15,
        Math.PI * 0.85
      ),
      matteBlackMat
    );
    rearWheelArch.rotation.z = Math.PI / 2;
    rearWheelArch.position.set(0, wheelR, rearZ);
    chassisGroup.add(rearWheelArch);

    // Lower rear splash mudguard apron under maxi-scooter tail
    const maxiRearSplash = new THREE.Mesh(
      new THREE.BoxGeometry(0.165, 0.15, 0.02),
      rearFenderMat
    );
    maxiRearSplash.position.set(0, wheelR + 0.18, -0.82);
    maxiRearSplash.rotation.x = 0.26;
    chassisGroup.add(maxiRearSplash);

    // Two-tier Sofa Saddle
    const seatMesh = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.64, yCenter: wheelR + 0.5, rx: 0.13, ry: 0.048, power: 2.4, topPinch: 0.86 },
          { z: -0.4, yCenter: wheelR + 0.5, rx: 0.175, ry: 0.056, power: 2.4, topPinch: 0.88 },
          { z: -0.26, yCenter: wheelR + 0.43, rx: 0.17, ry: 0.054, power: 2.4, topPinch: 0.88 },
          { z: -0.04, yCenter: wheelR + 0.41, rx: 0.135, ry: 0.046, power: 2.3, topPinch: 0.85 },
        ],
        18
      ),
      seatMat
    );
    seatMesh.castShadow = true;
    chassisGroup.add(seatMesh);

    const grabSpoiler = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.018, 8, 16, Math.PI),
      isPcx ? paintMat : matteBlackMat
    );
    grabSpoiler.rotation.x = Math.PI / 2;
    grabSpoiler.rotation.z = Math.PI;
    grabSpoiler.position.set(0, wheelR + 0.5, -0.64);
    chassisGroup.add(grabSpoiler);

    seatY = wheelR + 0.478;
    seatZ = -0.22;
  } else if (isMotocross) {
    // 9-13) FULL MOTOCROSS / ENDURO BODYWORK (high tank, sharp radiator shrouds, flat gripper seat, side plates & high rear fender)
    const mxTank = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.06, yCenter: wheelR + 0.45, rx: 0.082, ry: 0.062, power: 2.4 },
          { z: 0.12, yCenter: wheelR + 0.51, rx: 0.118, ry: 0.092, power: 2.4, topPinch: 0.72 },
          { z: 0.28, yCenter: wheelR + 0.54, rx: 0.126, ry: 0.102, power: 2.4, topPinch: 0.72 },
          { z: 0.42, yCenter: wheelR + 0.51, rx: 0.086, ry: 0.068, power: 2.2 },
        ],
        18
      ),
      paintMat
    );
    mxTank.castShadow = true;
    chassisGroup.add(mxTank);

    const mxCap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.018, 12), matteBlackMat);
    mxCap.position.set(0, wheelR + 0.642, 0.25);
    mxCap.rotation.x = -0.12;
    chassisGroup.add(mxCap);

    // Aggressive Forward-Swept Twin Radiator Shrouds
    [-1, 1].forEach((side) => {
      const shroud = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: 0.05, yCenter: wheelR + 0.44, rx: 0.018, ry: 0.082, power: 2.4 },
            { z: 0.24, yCenter: wheelR + 0.43, rx: 0.028, ry: 0.132, power: 2.5 },
            { z: 0.44, yCenter: wheelR + 0.42, rx: 0.026, ry: 0.115, power: 2.5 },
            { z: 0.56, yCenter: wheelR + 0.45, rx: 0.014, ry: 0.058, power: 2.3 },
          ],
          14
        ),
        paintMat
      );
      shroud.position.x = side * 0.145;
      shroud.rotation.y = side * -0.06;
      shroud.castShadow = true;
      chassisGroup.add(shroud);

      // MX White Racing Side Number Plates sealing the rear subframe triangle cleanly
      const mxSidePlate = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.58, yCenter: wheelR + 0.46, rx: 0.016, ry: 0.056, power: 2.4 },
            { z: -0.34, yCenter: wheelR + 0.41, rx: 0.026, ry: 0.095, power: 2.5 },
            { z: -0.1, yCenter: wheelR + 0.37, rx: 0.022, ry: 0.082, power: 2.4 },
          ],
          12
        ),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.08, side: THREE.DoubleSide })
      );
      mxSidePlate.position.x = side * 0.128;
      chassisGroup.add(mxSidePlate);
    });

    // Long Flat MX Gripper Saddle bridging forward high onto the tank
    const mxSeat = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.58, yCenter: wheelR + 0.51, rx: 0.084, ry: 0.036, power: 2.4, topPinch: 0.85 },
          { z: -0.26, yCenter: wheelR + 0.485, rx: 0.094, ry: 0.038, power: 2.4, topPinch: 0.85 },
          { z: 0.08, yCenter: wheelR + 0.5, rx: 0.086, ry: 0.034, power: 2.4, topPinch: 0.84 },
          { z: 0.24, yCenter: wheelR + 0.555, rx: 0.068, ry: 0.022, power: 2.2 },
        ],
        16
      ),
      seatMat
    );
    mxSeat.castShadow = true;
    chassisGroup.add(mxSeat);

    // High-Swept Dirtbike Rear Fender & Sub-Fender Mud Flap
    const mxRearFender = new THREE.Mesh(
      buildLoftedBody(
        [
          { z: -0.92, yCenter: wheelR + 0.565, rx: 0.048, ry: 0.012, power: 2.4 },
          { z: -0.74, yCenter: wheelR + 0.545, rx: 0.088, ry: 0.018, power: 2.5 },
          { z: -0.54, yCenter: wheelR + 0.495, rx: 0.105, ry: 0.028, power: 2.5 },
          { z: -0.34, yCenter: wheelR + 0.455, rx: 0.102, ry: 0.032, power: 2.4 },
        ],
        14
      ),
      paintMat
    );
    mxRearFender.castShadow = true;
    chassisGroup.add(mxRearFender);

    const mxMudFlap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.018), matteBlackMat);
    mxMudFlap.position.set(0, wheelR + 0.34, -0.44);
    mxMudFlap.rotation.x = 0.22;
    chassisGroup.add(mxMudFlap);

    seatY = wheelR + 0.518;
    seatZ = -0.2;
  } else {
    // 3) YAMAHA YBR 125, 6) YAMAHA R25, 7) KTM DUKE 390, 8) BMW S 1000 RR
    const tankStations: LoftStationZ[] = isDuke
      ? [
          { z: -0.06, yCenter: wheelR + 0.41, rx: 0.088, ry: 0.068, power: 2.4 },
          { z: 0.09, yCenter: wheelR + 0.48, rx: 0.148, ry: 0.112, power: 2.5, topPinch: 0.78 },
          { z: 0.23, yCenter: wheelR + 0.505, rx: 0.172, ry: 0.128, power: 2.6, topPinch: 0.76 },
          { z: 0.34, yCenter: wheelR + 0.475, rx: 0.135, ry: 0.098, power: 2.4, topPinch: 0.8 },
          { z: 0.405, yCenter: wheelR + 0.435, rx: 0.072, ry: 0.052, power: 2.1 },
        ]
      : isSport
      ? [
          { z: -0.08, yCenter: wheelR + 0.42, rx: 0.095, ry: 0.075, power: 2.3 },
          { z: 0.07, yCenter: wheelR + 0.49, rx: isBmw ? 0.18 : 0.16, ry: 0.125, power: 2.4, topPinch: 0.78 },
          { z: 0.23, yCenter: wheelR + 0.51, rx: isBmw ? 0.21 : 0.188, ry: 0.142, power: 2.5, topPinch: 0.76 },
          { z: 0.37, yCenter: wheelR + 0.48, rx: 0.155, ry: 0.112, power: 2.3, topPinch: 0.8 },
          { z: 0.44, yCenter: wheelR + 0.44, rx: 0.075, ry: 0.055, power: 2.1 },
        ]
      : [
          // Slim classic YBR 125 commuter tank
          { z: -0.08, yCenter: wheelR + 0.4, rx: 0.085, ry: 0.068, power: 2.3 },
          { z: 0.07, yCenter: wheelR + 0.46, rx: 0.145, ry: 0.112, power: 2.3, topPinch: 0.82 },
          { z: 0.22, yCenter: wheelR + 0.475, rx: 0.16, ry: 0.118, power: 2.3, topPinch: 0.82 },
          { z: 0.36, yCenter: wheelR + 0.45, rx: 0.128, ry: 0.095, power: 2.3, topPinch: 0.84 },
          { z: 0.42, yCenter: wheelR + 0.41, rx: 0.07, ry: 0.052, power: 2.1 },
        ];

    const tank = new THREE.Mesh(buildLoftedBody(tankStations, 22), paintMat);
    tank.castShadow = true;
    chassisGroup.add(tank);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.015, 14), chromeMat);
    cap.position.set(0, wheelR + (isDuke || isBmw ? 0.63 : 0.595), 0.22);
    cap.rotation.x = -0.12;
    chassisGroup.add(cap);

    if (isYbr) {
      // YBR 125 Rubber Tank Knee Grips + Chrome Rear Rack
      [-0.148, 0.148].forEach((kx) => {
        const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.07, 0.18), rubberMat);
        kneePad.position.set(kx, wheelR + 0.45, 0.14);
        chassisGroup.add(kneePad);
      });
      [-0.115, 0.115].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.28, 8), chromeMat);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(rx, wheelR + 0.46, -0.66);
        chassisGroup.add(rail);
      });
      const rearLoop = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.01, 8, 14, Math.PI), chromeMat);
      rearLoop.rotation.x = Math.PI / 2;
      rearLoop.rotation.z = Math.PI;
      rearLoop.position.set(0, wheelR + 0.46, -0.8);
      chassisGroup.add(rearLoop);
    }

    if (isDuke) {
      // KTM Duke 390 sculpted side shrouds hugging tank outside fork/radiator clearance
      ([-1, 1] as const).forEach((side) => {
        const shroud = new THREE.Mesh(
          buildLoftedBody(
            [
              { z: 0.11, yCenter: wheelR + 0.37, rx: 0.02, ry: 0.088, power: 2.5 },
              { z: 0.24, yCenter: wheelR + 0.4, rx: 0.028, ry: 0.112, power: 2.6 },
              { z: 0.365, yCenter: wheelR + 0.425, rx: 0.013, ry: 0.052, power: 2.2 },
            ],
            12
          ),
          paintMat
        );
        shroud.position.x = side * 0.168;
        shroud.rotation.y = side * -0.07;
        chassisGroup.add(shroud);
      });

      const dukeBellyPan = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.16, yCenter: wheelR - 0.015, rx: 0.132, ry: 0.056, power: 2.5, bottomFlat: 0.6 },
            { z: 0.14, yCenter: wheelR + 0.018, rx: 0.142, ry: 0.072, power: 2.5, bottomFlat: 0.6 },
            { z: 0.3, yCenter: wheelR + 0.058, rx: 0.105, ry: 0.048, power: 2.3 },
          ],
          14
        ),
        matteBlackMat
      );
      chassisGroup.add(dukeBellyPan);

      const dukeCoreInfill = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.34, yCenter: wheelR + 0.34, rx: 0.118, ry: 0.095, power: 2.4 },
            { z: 0.08, yCenter: wheelR + 0.35, rx: 0.132, ry: 0.115, power: 2.4 },
            { z: 0.34, yCenter: wheelR + 0.36, rx: 0.112, ry: 0.092, power: 2.4 },
          ],
          12
        ),
        matteBlackMat
      );
      chassisGroup.add(dukeCoreInfill);
    }

    if (isSport) {
      // Full Supersport Nose Fairing ending cleanly at headlight bay (zero Z-fighting with twin LED pods) + Aero Brow Hood
      const noseFairing = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: 0.24, yCenter: wheelR + 0.42, rx: isBmw ? 0.186 : 0.172, ry: 0.145, power: 2.4, topPinch: 0.82 },
            { z: 0.44, yCenter: wheelR + 0.432, rx: isBmw ? 0.194 : 0.18, ry: 0.146, power: 2.5, topPinch: 0.78 },
            { z: 0.625, yCenter: wheelR + 0.426, rx: isBmw ? 0.156 : 0.144, ry: 0.104, power: 2.4, topPinch: 0.76 },
          ],
          22
        ),
        paintMat
      );
      noseFairing.castShadow = true;
      chassisGroup.add(noseFairing);

      // Sleek sculpted upper painted brow hood arching cleanly OVER the twin headlights
      const noseBrowHood = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: 0.56, yCenter: wheelR + 0.495, rx: isBmw ? 0.142 : 0.132, ry: 0.032, power: 2.4, topPinch: 0.78 },
            { z: 0.68, yCenter: wheelR + 0.478, rx: isBmw ? 0.128 : 0.118, ry: 0.022, power: 2.3 },
            { z: 0.745, yCenter: wheelR + 0.452, rx: 0.088, ry: 0.014, power: 2.1 },
          ],
          18
        ),
        paintMat
      );
      noseBrowHood.castShadow = true;
      chassisGroup.add(noseBrowHood);

      const frontInnerBaffle = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: 0.34, yCenter: wheelR + 0.35, rx: 0.088, ry: 0.072, power: 2.4 },
            { z: 0.56, yCenter: wheelR + 0.375, rx: 0.076, ry: 0.056, power: 2.3 },
          ],
          12
        ),
        matteBlackMat
      );
      chassisGroup.add(frontInnerBaffle);

      [-1, 1].forEach((side) => {
        const tankGrip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.075, 0.16), rubberMat);
        tankGrip.position.set(side * (isBmw ? 0.188 : 0.172), wheelR + 0.49, 0.12);
        chassisGroup.add(tankGrip);
      });

      // Matte-black Inner Fairing Cockpit Surround sealing behind windscreen
      const innerDashCowl = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: 0.34, yCenter: wheelR + 0.46, rx: isBmw ? 0.172 : 0.158, ry: 0.072, power: 2.5 },
            { z: 0.56, yCenter: wheelR + 0.47, rx: isBmw ? 0.15 : 0.138, ry: 0.064, power: 2.4 },
          ],
          16
        ),
        matteBlackMat
      );
      chassisGroup.add(innerDashCowl);

      // Sleek Lower Chin Belly Pan tucked behind front tire steering arc
      const bellyPan = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.1, yCenter: wheelR + 0.01, rx: 0.124, ry: 0.058, power: 2.4, bottomFlat: 0.55 },
            { z: 0.16, yCenter: wheelR + 0.065, rx: isBmw ? 0.148 : 0.138, ry: 0.092, power: 2.4, bottomFlat: 0.6 },
            { z: 0.29, yCenter: wheelR + 0.125, rx: 0.124, ry: 0.075, power: 2.4 },
            { z: 0.35, yCenter: wheelR + 0.175, rx: 0.078, ry: 0.045, power: 2.2 },
          ],
          18
        ),
        carbonMat
      );
      chassisGroup.add(bellyPan);

      if (isBmw) {
        // Compact, aggressive MotoGP Carbon Biplane Winglets + Shark-Gill Accent Vents tucked cleanly to fairing cheek
        [-1, 1].forEach((side) => {
          const wing = new THREE.Mesh(
            buildLoftedBody(
              [
                { z: 0.44, yCenter: wheelR + 0.39, rx: 0.046, ry: 0.008, power: 2.6 },
                { z: 0.57, yCenter: wheelR + 0.405, rx: 0.038, ry: 0.007, power: 2.6 },
              ],
              10
            ),
            carbonMat
          );
          wing.position.x = side * 0.184;
          wing.rotation.z = side * -0.12;
          chassisGroup.add(wing);

          const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.04, 0.11), carbonMat);
          endplate.position.set(side * 0.214, wheelR + 0.392, 0.505);
          endplate.rotation.x = 0.18;
          chassisGroup.add(endplate);

          for (let g = 0; g < 3; g++) {
            const gill = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.085, 0.015), trimAccentMat);
            gill.position.set(side * 0.158, wheelR + 0.28, 0.3 - g * 0.042);
            gill.rotation.x = 0.45;
            chassisGroup.add(gill);
          }
        });
      }

      // Full-Coverage Supersport Side Fairings sealing nose, tank, engine & lower belly pan cleanly
      [-1, 1].forEach((side) => {
        const sideFairing = new THREE.Mesh(
          buildLoftedBody(
            [
              { z: -0.12, yCenter: wheelR + 0.26, rx: 0.042, ry: 0.145, power: 2.5 },
              { z: 0.12, yCenter: wheelR + 0.25, rx: isBmw ? 0.058 : 0.052, ry: 0.205, power: 2.5 },
              { z: 0.36, yCenter: wheelR + 0.295, rx: isBmw ? 0.058 : 0.052, ry: 0.205, power: 2.5 },
              { z: 0.56, yCenter: wheelR + 0.365, rx: 0.038, ry: 0.135, power: 2.3 },
              { z: 0.65, yCenter: wheelR + 0.405, rx: 0.026, ry: 0.092, power: 2.2 },
            ],
            16
          ),
          paintMat
        );
        sideFairing.position.x = side * (isBmw ? 0.148 : 0.136);
        sideFairing.rotation.z = side * 0.06;
        sideFairing.castShadow = true;
        chassisGroup.add(sideFairing);

        const lowerCowlingBridge = new THREE.Mesh(
          buildLoftedBody(
            [
              { z: -0.08, yCenter: wheelR + 0.09, rx: 0.038, ry: 0.082, power: 2.5 },
              { z: 0.18, yCenter: wheelR + 0.12, rx: 0.044, ry: 0.105, power: 2.5 },
              { z: 0.34, yCenter: wheelR + 0.18, rx: 0.036, ry: 0.085, power: 2.4 },
            ],
            12
          ),
          carbonMat
        );
        lowerCowlingBridge.position.x = side * (isBmw ? 0.138 : 0.128);
        chassisGroup.add(lowerCowlingBridge);
      });

      const windscreen = new THREE.Mesh(
        new THREE.CylinderGeometry(0.132, 0.162, isBmw ? 0.24 : 0.22, 16, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
        new THREE.MeshStandardMaterial({
          color: 0x0b1220,
          roughness: 0.08,
          metalness: 0.2,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      windscreen.position.set(0, wheelR + 0.568, 0.495);
      windscreen.rotation.x = -0.72;
      windscreen.renderOrder = 3;
      chassisGroup.add(windscreen);
    }

    const seatStations: LoftStationZ[] = isYbr
      ? [
          { z: -0.58, yCenter: wheelR + 0.43, rx: 0.115, ry: 0.044, power: 2.5, topPinch: 0.9 },
          { z: -0.32, yCenter: wheelR + 0.42, rx: 0.132, ry: 0.046, power: 2.4, topPinch: 0.88 },
          { z: -0.05, yCenter: wheelR + 0.41, rx: 0.112, ry: 0.04, power: 2.3, topPinch: 0.86 },
        ]
      : [
          { z: -0.6, yCenter: wheelR + 0.47, rx: 0.105, ry: 0.036, power: 2.4, topPinch: 0.86 },
          { z: -0.38, yCenter: wheelR + 0.455, rx: 0.138, ry: 0.044, power: 2.4, topPinch: 0.86 },
          { z: -0.26, yCenter: wheelR + 0.405, rx: 0.145, ry: 0.044, power: 2.4, topPinch: 0.86 },
          { z: -0.05, yCenter: wheelR + 0.405, rx: 0.11, ry: 0.038, power: 2.3, topPinch: 0.85 },
        ];

    const seatMesh = new THREE.Mesh(buildLoftedBody(seatStations, 18), seatMat);
    seatMesh.castShadow = true;
    chassisGroup.add(seatMesh);

    if (isYbr) {
      // YBR 125 Top-Rear Fender properly hugging upper-back quadrant of rear tire + side grab frame
      const rearFender = new THREE.Mesh(
        new THREE.CylinderGeometry(
          wheelR + 0.04,
          wheelR + 0.04,
          rearTireThick * 1.55,
          18,
          1,
          true,
          Math.PI * 0.46,
          Math.PI * 0.58
        ),
        rearFenderMat
      );
      rearFender.rotation.z = Math.PI / 2;
      rearFender.position.set(0, wheelR + 0.015, rearZ);
      chassisGroup.add(rearFender);

      // Continuous painted YBR tail cowl sealing gap between seat & rear rack/taillight
      const ybrTailCowl = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.78, yCenter: wheelR + 0.435, rx: 0.092, ry: 0.042, power: 2.4 },
            { z: -0.58, yCenter: wheelR + 0.415, rx: 0.128, ry: 0.068, power: 2.4 },
            { z: -0.34, yCenter: wheelR + 0.375, rx: 0.132, ry: 0.072, power: 2.4 },
          ],
          16
        ),
        paintMat
      );
      ybrTailCowl.castShadow = true;
      chassisGroup.add(ybrTailCowl);
    } else {
      // Compact, sharp supersport / streetfighter tail cowl tighter over rear tire
      const tailCowl = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.78, yCenter: wheelR + 0.495, rx: 0.068, ry: 0.028, power: 2.5, topPinch: 0.85 },
            { z: -0.58, yCenter: wheelR + 0.465, rx: 0.132, ry: 0.054, power: 2.5, topPinch: 0.82 },
            { z: -0.34, yCenter: wheelR + 0.41, rx: 0.145, ry: 0.062, power: 2.5, topPinch: 0.85 },
            { z: -0.22, yCenter: wheelR + 0.37, rx: 0.125, ry: 0.056, power: 2.4 },
          ],
          18
        ),
        isDuke ? subframeMat : paintMat
      );
      tailCowl.castShadow = true;
      chassisGroup.add(tailCowl);

      // Undertail closed belly pan smoothly capping bottom of tail
      const undertail = new THREE.Mesh(
        buildLoftedBody(
          [
            { z: -0.76, yCenter: wheelR + 0.47, rx: 0.058, ry: 0.018, power: 2.5 },
            { z: -0.56, yCenter: wheelR + 0.425, rx: 0.112, ry: 0.026, power: 2.4 },
            { z: -0.3, yCenter: wheelR + 0.365, rx: 0.118, ry: 0.028, power: 2.4 },
          ],
          12
        ),
        matteBlackMat
      );
      chassisGroup.add(undertail);

      if (isSport) {
        // Sculpted solo seat cowl ridge + side air-curtain tail fins on R25 & S1000RR
        const soloHump = new THREE.Mesh(
          buildLoftedBody(
            [
              { z: -0.72, yCenter: wheelR + 0.515, rx: 0.065, ry: 0.024, power: 2.4 },
              { z: -0.52, yCenter: wheelR + 0.525, rx: 0.115, ry: 0.038, power: 2.4, topPinch: 0.8 },
              { z: -0.36, yCenter: wheelR + 0.48, rx: 0.105, ry: 0.025, power: 2.3 },
            ],
            14
          ),
          paintMat
        );
        chassisGroup.add(soloHump);
      } else if (isDuke) {
        // Pillion grab handles along sides of Duke 390 tail
        [-0.125, 0.125].forEach((gx) => {
          const grabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 8), matteBlackMat);
          grabBar.rotation.x = Math.PI / 2 - 0.18;
          grabBar.position.set(gx, wheelR + 0.485, -0.55);
          chassisGroup.add(grabBar);
        });
      }
    }

    seatY = isYbr ? wheelR + 0.46 : wheelR + 0.452;
    seatZ = -0.24;
  }

  // Racing / Flame Decal Striping fitted cleanly flush outside each model's bodywork
  const decalGroup = new THREE.Group();
  if (!isSmallScooter && !isMaxiScooter) {
    const centerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.008, 0.24), decalMat);
    centerStripe.position.set(0, wheelR + (isYbr ? 0.595 : 0.635), 0.22);
    centerStripe.rotation.x = -0.1;
    decalGroup.add(centerStripe);
  }

  ([-1, 1] as const).forEach((side) => {
    const sideAccent = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.032, 0.28), decalMat);
    if (isSmallScooter) {
      sideAccent.position.set(side * (isBlueberry ? 0.232 : 0.186), wheelR + 0.355, -0.36);
    } else if (isMaxiScooter) {
      sideAccent.position.set(side * 0.22, wheelR + 0.355, -0.36);
    } else if (isDuke) {
      sideAccent.position.set(side * 0.19, wheelR + 0.415, 0.23);
      sideAccent.rotation.y = side * -0.07;
    } else if (isSport) {
      sideAccent.position.set(side * (isBmw ? 0.164 : 0.154), wheelR + 0.32, 0.28);
      sideAccent.rotation.z = side * 0.11;
    } else {
      sideAccent.position.set(side * 0.158, wheelR + 0.48, 0.18);
    }
    decalGroup.add(sideAccent);
  });
  chassisGroup.add(decalGroup);

  // --- LIVERY PACKAGES, CRASH BARS, HANDGUARDS & NEON UNDERGLOW ---
  const liveryGroup = new THREE.Group();
  const liveryAccentMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.22,
    metalness: 0.45,
  });
  const liverySecondaryMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.28,
    metalness: 0.35,
  });
  ([-1, 1] as const).forEach((side) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.068, 0.46), liveryAccentMat);
    strip.position.set(
      side * (isSport ? 0.168 : isSmallScooter ? 0.2 : isMaxiScooter ? 0.225 : 0.175),
      wheelR + (isSmallScooter ? 0.37 : 0.42),
      0.14
    );
    strip.rotation.x = -0.14;
    liveryGroup.add(strip);

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.042, 0.24), liverySecondaryMat);
    badge.position.set(
      side * (isSport ? 0.172 : isSmallScooter ? 0.204 : isMaxiScooter ? 0.229 : 0.179),
      wheelR + (isSmallScooter ? 0.32 : 0.36),
      0.12
    );
    badge.rotation.x = -0.14;
    liveryGroup.add(badge);
  });
  liveryGroup.visible = false;
  chassisGroup.add(liveryGroup);

  const crashBarGroup = new THREE.Group();
  ([-1, 1] as const).forEach((side) => {
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.14, wheelR + 0.08, 0.16),
      new THREE.Vector3(side * 0.32, wheelR + 0.12, 0.12),
      new THREE.Vector3(side * 0.34, wheelR + 0.28, 0.06),
      new THREE.Vector3(side * 0.16, wheelR + 0.32, 0.04),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 14, 0.016, 8, false), chromeMat);
    crashBarGroup.add(tube);
  });
  crashBarGroup.visible = false;
  chassisGroup.add(crashBarGroup);

  const handguardsGroup = new THREE.Group();
  ([-1, 1] as const).forEach((side) => {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.048), paintMat);
    guard.position.set(side * (barWidth * 0.44), barHeight + 0.02, barZ + 0.065);
    guard.rotation.y = side * -0.25;
    handguardsGroup.add(guard);
  });
  handguardsGroup.visible = isMotocross;
  forkGroup.add(handguardsGroup);

  const underglowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const underglowBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.72), underglowMat);
  underglowBar.position.set(0, wheelR - 0.11, -0.02);
  chassisGroup.add(underglowBar);

  const underglowGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const underglowGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 2.35), underglowGlowMat);
  underglowGlow.rotation.x = -Math.PI / 2;
  underglowGlow.position.set(0, 0.032, 0.05);
  root.add(underglowGlow);

  // --- MODEL-SPECIFIC EXHAUST SYSTEMS ---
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

  const goldAnodizedMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.24,
    metalness: 0.88,
  });

  const buildCanisterLathe = (pts: Array<[number, number]>, segs = 20) => {
    const geo = new THREE.LatheGeometry(
      pts.map(([r, z]) => new THREE.Vector2(Math.max(0.001, r), z)),
      segs
    );
    // LatheGeometry revolves around +Y; rotating +PI/2 around X maps +Y -> +Z (front inlet) and -Y -> -Z (rear outlet)
    geo.rotateX(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  };

  const buildExhaustSide = (side: -1 | 1) => {
    const g = new THREE.Group();
    const exhX = side * (isAnyScooter ? 0.168 : isMotocross ? 0.156 : 0.172);
    const headerPts = isAnyScooter
      ? [
          new THREE.Vector3(side * 0.09, wheelR + 0.04, -0.14),
          new THREE.Vector3(side * 0.152, wheelR + 0.028, -0.31),
          new THREE.Vector3(exhX, wheelR + 0.088, -0.42),
        ]
      : isMotocross
      ? [
          new THREE.Vector3(side * 0.068, wheelR + 0.255, 0.21),
          new THREE.Vector3(side * 0.15, wheelR + 0.215, 0.08),
          new THREE.Vector3(side * 0.162, wheelR + 0.305, -0.16),
          new THREE.Vector3(exhX, wheelR + 0.392, -0.365),
        ]
      : [
          new THREE.Vector3(side * 0.08, wheelR + 0.235, 0.19),
          new THREE.Vector3(side * 0.142, wheelR + 0.028, 0.13),
          new THREE.Vector3(side * 0.158, wheelR + 0.0, -0.13),
          new THREE.Vector3(exhX, wheelR + 0.09, -0.32),
        ];
    const headerCurve = new THREE.CatmullRomCurve3(headerPts);
    const header = new THREE.Mesh(
      new THREE.TubeGeometry(headerCurve, 22, isMotocross ? 0.02 : 0.0185, 10, false),
      isBmw || isDuke || isMotocross ? titaniumMat : chromeMat
    );
    header.castShadow = true;
    g.add(header);

    // Subtle weld collar ring at the header-to-muffler mid-pipe joint
    const jointPt = headerPts[headerPts.length - 1];
    const jointRing = new THREE.Mesh(
      new THREE.TorusGeometry(isMotocross ? 0.023 : 0.0215, 0.0055, 8, 16),
      blueHeatMat
    );
    jointRing.position.copy(jointPt);
    jointRing.rotation.x = isMotocross ? 0.18 : 0.22;
    g.add(jointRing);

    const muffLen = isDuke || isBmw ? 0.32 : isSmallScooter ? 0.34 : isMotocross ? 0.34 : 0.39;
    const muffSweep = isYbr || isSmallScooter ? 0.06 : isMotocross ? 0.19 : 0.26;
    const muffPosY = isMotocross
      ? wheelR + 0.425
      : isYbr || isSmallScooter
      ? wheelR + 0.098
      : isDuke
      ? wheelR + 0.15
      : wheelR + 0.165;
    const muffPosZ = isMotocross ? -0.535 : isDuke || isBmw ? -0.46 : -0.51;

    // Class-accurate subframe mounting hanger & mid-pipe curved heat shield
    if (!isAnyScooter) {
      const hangerStart = isMotocross
        ? new THREE.Vector3(side * 0.112, wheelR + 0.455, -0.49)
        : new THREE.Vector3(side * 0.125, wheelR + 0.265, -0.37);
      const hangerEnd = new THREE.Vector3(exhX, muffPosY + 0.036, muffPosZ + 0.03);
      const hangerCurve = new THREE.CatmullRomCurve3([hangerStart, hangerEnd]);
      const hanger = new THREE.Mesh(new THREE.TubeGeometry(hangerCurve, 6, 0.009, 8, false), alloyMat);
      g.add(hanger);

      // Curved anodized carbon heat shield hugging the real mid-pipe cleanly (no origin scaling distortion)
      const shieldPts = isMotocross
        ? [
            new THREE.Vector3(side * 0.168, wheelR + 0.255, -0.02),
            new THREE.Vector3(side * 0.176, wheelR + 0.305, -0.14),
            new THREE.Vector3(side * 0.172, wheelR + 0.352, -0.26),
          ]
        : [
            new THREE.Vector3(side * 0.164, wheelR + 0.018, -0.04),
            new THREE.Vector3(side * 0.17, wheelR + 0.028, -0.14),
            new THREE.Vector3(side * 0.174, wheelR + 0.06, -0.24),
          ];
      const shieldCurve = new THREE.CatmullRomCurve3(shieldPts);
      const heatShield = new THREE.Mesh(
        new THREE.TubeGeometry(shieldCurve, 12, 0.0235, 8, false),
        carbonMat
      );
      g.add(heatShield);
    }

    const mufflerPod = new THREE.Group();
    mufflerPod.position.set(exhX, muffPosY, muffPosZ);
    mufflerPod.rotation.x = -muffSweep;
    g.add(mufflerPod);

    const halfL = muffLen * 0.5;
    const baffleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 });
    const boreMat = new THREE.MeshBasicMaterial({ color: 0x020617 });

    // Variant 1: Stock / Dual / Titanium — sculpted tapered oval canister
    const stdPod = new THREE.Group();
    mufflerPod.add(stdPod);

    const stdR = isBmw ? 0.048 : isMotocross ? 0.044 : 0.042;
    const stdGeo = buildCanisterLathe(
      [
        [0.02, halfL + 0.032],
        [0.024, halfL + 0.01],
        [stdR * 0.82, halfL - 0.028],
        [stdR * 0.96, 0],
        [stdR, -halfL + 0.03],
        [stdR * 0.94, -halfL],
      ],
      20
    );
    const muffler = new THREE.Mesh(
      stdGeo,
      isYbr || isPcx || isNmax ? matteBlackMat : isBmw || isMotocross ? titaniumMat : chromeMat
    );
    muffler.scale.set(0.84, 1.12, 1);
    muffler.castShadow = true;
    stdPod.add(muffler);

    const clampBand = new THREE.Mesh(
      new THREE.TorusGeometry(stdR * 0.99, 0.008, 8, 22),
      carbonMat
    );
    clampBand.scale.set(0.88, 1.15, 1.45);
    clampBand.position.z = 0.03;
    stdPod.add(clampBand);

    const clampBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.016, 8), alloyMat);
    clampBolt.position.set(0, stdR * 1.16, 0.03);
    stdPod.add(clampBolt);

    const blueCollar = new THREE.Mesh(
      new THREE.TorusGeometry(stdR * 0.97, 0.011, 8, 20),
      blueHeatMat
    );
    blueCollar.scale.set(0.85, 1.12, 1.65);
    blueCollar.position.z = halfL - 0.035;
    stdPod.add(blueCollar);

    const endCapGeo = buildCanisterLathe(
      [
        [stdR * 0.95, 0.006],
        [stdR * 0.88, -0.018],
        [stdR * 0.62, -0.044],
        [0.022, -0.046],
      ],
      18
    );
    const endCap = new THREE.Mesh(endCapGeo, carbonMat);
    endCap.scale.set(0.84, 1.12, 1);
    endCap.position.z = -halfL;
    stdPod.add(endCap);

    const dbRing = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0038, 8, 16), baffleMat);
    dbRing.position.z = -halfL - 0.044;
    stdPod.add(dbRing);

    const bore = new THREE.Mesh(new THREE.CircleGeometry(0.019, 14), boreMat);
    bore.rotation.y = Math.PI;
    bore.position.z = -halfL - 0.043;
    stdPod.add(bore);

    // Variant 2: Karbon MotoGP conical racing muffler
    const gpPod = new THREE.Group();
    gpPod.visible = false;
    mufflerPod.add(gpPod);

    const gpGeo = buildCanisterLathe(
      [
        [0.021, halfL * 0.98],
        [0.026, halfL * 0.86],
        [0.044, 0],
        [0.052, -halfL * 0.82],
        [0.048, -halfL * 0.92],
      ],
      20
    );
    const gpBody = new THREE.Mesh(gpGeo, carbonMat);
    gpBody.castShadow = true;
    gpPod.add(gpBody);

    const gpInletCollar = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.007, 8, 18), blueHeatMat);
    gpInletCollar.position.z = halfL * 0.84;
    gpPod.add(gpInletCollar);

    const gpClamp = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.007, 8, 20), goldAnodizedMat);
    gpClamp.position.z = -0.01;
    gpPod.add(gpClamp);

    const gpTip = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 10, 20), titaniumMat);
    gpTip.position.z = -halfL * 0.92;
    gpPod.add(gpTip);

    const gpBore = new THREE.Mesh(new THREE.CircleGeometry(0.036, 14), boreMat);
    gpBore.rotation.y = Math.PI;
    gpBore.position.z = -halfL * 0.92 - 0.006;
    gpPod.add(gpBore);

    // Variant 3: SC Shorty compact megaphone
    const shortyPod = new THREE.Group();
    shortyPod.visible = false;
    shortyPod.position.z = 0.05;
    shortyPod.rotation.x = -0.06;
    mufflerPod.add(shortyPod);

    const sHalf = 0.115;
    const shortyGeo = buildCanisterLathe(
      [
        [0.021, sHalf + 0.02],
        [0.03, sHalf - 0.015],
        [0.048, -sHalf * 0.3],
        [0.054, -sHalf],
        [0.049, -sHalf - 0.008],
      ],
      20
    );
    const shortyBody = new THREE.Mesh(shortyGeo, titaniumMat);
    shortyBody.castShadow = true;
    shortyPod.add(shortyBody);

    const shortyHeatBand = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.007, 8, 20), blueHeatMat);
    shortyHeatBand.position.z = -sHalf * 0.35;
    shortyPod.add(shortyHeatBand);

    const shortyLip = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.007, 8, 20), carbonMat);
    shortyLip.position.z = -sHalf - 0.006;
    shortyPod.add(shortyLip);

    const shortyBore = new THREE.Mesh(new THREE.CircleGeometry(0.04, 14), boreMat);
    shortyBore.rotation.y = Math.PI;
    shortyBore.position.z = -sHalf - 0.008;
    shortyPod.add(shortyBore);

    // Variant 4: Pro Tam Sistem (sculpted hexagonal carbon-titanium twin-exit pod)
    const proPod = new THREE.Group();
    proPod.visible = false;
    mufflerPod.add(proPod);

    const proGeo = buildCanisterLathe(
      [
        [0.022, halfL + 0.035],
        [0.032, halfL],
        [0.05, halfL - 0.045],
        [0.054, 0],
        [0.052, -halfL + 0.025],
        [0.046, -halfL],
      ],
      6
    );
    const proBody = new THREE.Mesh(proGeo, carbonMat);
    proBody.scale.set(0.84, 1.14, 1);
    proBody.castShadow = true;
    proPod.add(proBody);

    const proInlet = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.008, 8, 16), blueHeatMat);
    proInlet.position.z = halfL + 0.002;
    proPod.add(proInlet);

    const proStrap = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.008, 8, 6), titaniumMat);
    proStrap.scale.set(0.86, 1.15, 1.45);
    proStrap.position.z = 0.02;
    proPod.add(proStrap);

    const proCap = new THREE.Mesh(
      buildCanisterLathe(
        [
          [0.047, 0.005],
          [0.042, -0.022],
          [0.028, -0.044],
        ],
        6
      ),
      titaniumMat
    );
    proCap.scale.set(0.84, 1.14, 1);
    proCap.position.z = -halfL;
    proPod.add(proCap);

    [-0.014, 0.014].forEach((ty) => {
      const tip = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0032, 8, 14), baffleMat);
      tip.position.set(0, ty, -halfL - 0.044);
      proPod.add(tip);
      const tipBore = new THREE.Mesh(new THREE.CircleGeometry(0.011, 10), boreMat);
      tipBore.rotation.y = Math.PI;
      tipBore.position.set(0, ty, -halfL - 0.043);
      proPod.add(tipBore);
    });

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.22, 10), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = -halfL - 0.14;
    flame.visible = false;
    mufflerPod.add(flame);

    chassisGroup.add(g);
    return {
      group: g,
      header,
      stdPod,
      gpPod,
      shortyPod,
      proPod,
      muffler,
      blueCollar,
      flame,
      muffLen,
    };
  };

  const stockExhaust = buildExhaustSide(-1); // RIGHT (-X), opposite left-side chain/CVT
  const leftExhaust = buildExhaustSide(1);   // LEFT (+X), dual exhaust upgrade

  // Contoured Rear LED Taillight & Snug Realistic TR Plate tucked cleanly under actual fender
  const tailLightY = isSmallScooter
    ? wheelR + 0.355
    : isMaxiScooter
    ? wheelR + 0.39
    : isYbr
    ? wheelR + 0.43
    : isMotocross
    ? wheelR + 0.532
    : wheelR + 0.485;
  const tailLightZ = isSmallScooter
    ? -0.655
    : isMaxiScooter
    ? -0.765
    : isYbr
    ? rearZ - 0.175
    : isMotocross
    ? -0.845
    : -0.765;

  const taillightHousing = new THREE.Mesh(
    buildLoftedBody(
      [
        { z: tailLightZ - 0.012, yCenter: tailLightY, rx: 0.06, ry: 0.018, power: 2.6 },
        { z: tailLightZ + 0.024, yCenter: tailLightY + 0.004, rx: 0.072, ry: 0.023, power: 2.6 },
      ],
      12
    ),
    matteBlackMat
  );
  chassisGroup.add(taillightHousing);

  const taillightMesh = new THREE.Mesh(
    buildLoftedBody(
      [
        { z: tailLightZ - 0.018, yCenter: tailLightY, rx: 0.052, ry: 0.012, power: 2.6 },
        { z: tailLightZ + 0.012, yCenter: tailLightY + 0.002, rx: 0.06, ry: 0.016, power: 2.6 },
      ],
      12
    ),
    taillightMat
  );
  chassisGroup.add(taillightMesh);

  // Realistic compact TR motorcycle plate mounted snugly beneath the fender / tail-tidy bracket
  const plateY = isSmallScooter
    ? wheelR + 0.255
    : isMaxiScooter
    ? wheelR + 0.285
    : isYbr
    ? wheelR + 0.315
    : isMotocross
    ? wheelR + 0.428
    : wheelR + 0.36;
  const plateZ = isMotocross
    ? -0.895
    : isSmallScooter || isMaxiScooter || isYbr
    ? rearZ - wheelR * 0.85 - 0.06
    : rearZ - wheelR * 0.78 - 0.05;

  [-1, 1].forEach((side) => {
    const strut = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.036, tailLightY - 0.01, tailLightZ + 0.035),
          new THREE.Vector3(side * 0.036, (tailLightY + plateY) * 0.5 + 0.02, (tailLightZ + plateZ) * 0.5),
          new THREE.Vector3(side * 0.038, plateY + 0.045, plateZ + 0.012),
        ]),
        8,
        0.0085,
        6,
        false
      ),
      matteBlackMat
    );
    chassisGroup.add(strut);
  });

  const plateGroup = new THREE.Group();
  plateGroup.position.set(0, plateY, plateZ);
  plateGroup.rotation.x = isMotocross ? 0.42 : 0.24;
  chassisGroup.add(plateGroup);

  const plateBacker = new THREE.Mesh(new THREE.BoxGeometry(0.224, 0.146, 0.01), matteBlackMat);
  plateGroup.add(plateBacker);

  const plateLightHousing = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.02), matteBlackMat);
  plateLightHousing.position.set(0, 0.078, -0.008);
  plateGroup.add(plateLightHousing);

  const plateLightLedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf0f9ff,
    emissiveIntensity: 1.5,
  });
  const plateLightLed = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.006, 0.008), plateLightLedMat);
  plateLightLed.position.set(0, 0.072, -0.014);
  plateGroup.add(plateLightLed);

  const { tex: plateTex, canvas: plateCanvas } = createPlateTexture(initialMods.plateText);
  let lastPlateText = normalizePlateText(initialMods.plateText);
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plateTex,
    emissiveMap: plateTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.65,
    roughness: 0.45,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const plateFace = new THREE.Mesh(new THREE.PlaneGeometry(0.212, 0.136), plateMat);
  plateFace.position.set(0, 0, -0.009);
  plateFace.rotation.y = Math.PI;
  plateGroup.add(plateFace);

  const tailGlowMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tailGlowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.065), tailGlowMat);
  tailGlowMesh.position.set(0, tailLightY + 0.03, tailLightZ - 0.036);
  tailGlowMesh.rotation.y = Math.PI;
  chassisGroup.add(tailGlowMesh);

  const riderSeatAnchor = new THREE.Object3D();
  riderSeatAnchor.position.set(0, seatY, seatZ);
  chassisGroup.add(riderSeatAnchor);

  const ridePose: RidePoseStyle = isSmallScooter
    ? 'retro_scooter'
    : isMaxiScooter
    ? 'scooter'
    : isYbr
    ? 'commuter'
    : isMotocross
    ? 'motocross'
    : isDuke
    ? 'naked'
    : isBmw
    ? 'superbike'
    : 'sport';

  const applyMods = (mods: BikeMods) => {
    paintMat.color.set(mods.paintColor);
    if (!isBmw && !isDuke) {
      frontFenderMat.color.set(mods.paintColor);
    }
    seatMat.color.set(mods.seatColor);
    rimMat.color.set(mods.rimType === 'gold' ? '#eab308' : mods.rimColor);

    rimStyleGroups.classic.forEach((g) => (g.visible = mods.rimType === 'classic'));
    rimStyleGroups.sport.forEach((g) => (g.visible = mods.rimType === 'sport'));
    rimStyleGroups.gold.forEach((g) => (g.visible = mods.rimType === 'gold'));

    mirrorsGroup.visible = mods.mirrorType !== 'none';
    roundMirrors.forEach((m) => (m.visible = mods.mirrorType === 'round'));
    sportMirrors.forEach((m) => (m.visible = mods.mirrorType === 'sport'));

    const isDualSide = mods.exhaustType === 'dual' || mods.exhaustType === 'pro_race';
    const isGp = mods.exhaustType === 'carbon_gp';
    const isShorty = mods.exhaustType === 'sc_shorty';
    const isProRace = mods.exhaustType === 'pro_race';
    const isTi = mods.exhaustType === 'titanium';

    leftExhaust.group.visible = isDualSide;

    [stockExhaust, leftExhaust].forEach((exh, idx) => {
      const isLeftExtra = idx === 1;
      exh.stdPod.visible = !isGp && !isShorty && !isProRace;
      exh.gpPod.visible = isGp;
      exh.shortyPod.visible = isShorty;
      exh.proPod.visible = isProRace;

      exh.header.material =
        isProRace || isShorty || isGp || isTi || isBmw || isDuke || isMotocross ? titaniumMat : chromeMat;

      exh.blueCollar.visible = !isLeftExtra && isTi;
      exh.muffler.material = isTi
        ? titaniumMat
        : isYbr || isPcx || isNmax
        ? matteBlackMat
        : chromeMat;
      exh.muffler.scale.set(isTi ? 0.9 : 0.84, isTi ? 1.18 : 1.12, 1);

      exh.flame.position.z = isShorty
        ? -0.2
        : isProRace
        ? -exh.muffLen * 0.55 - 0.18
        : -exh.muffLen * 0.5 - 0.16;
    });
    if (mods.exhaustFlameColor) {
      flameMat.color.set(mods.exhaustFlameColor);
    } else {
      flameMat.color.setHex(isProRace || isShorty ? 0x38bdf8 : 0xf97316);
    }

    decalGroup.visible = mods.decalType !== 'none';
    decalMat.color.set(mods.decalType === 'flame' ? '#f97316' : '#fef08a');

    // Livery package overlays
    const liv = mods.liveryType ?? 'factory';
    liveryGroup.visible = liv !== 'factory';
    if (liv === 'stealth_carbon') {
      liveryAccentMat.color.set('#3f3f46');
      liverySecondaryMat.color.set('#18181b');
    } else if (liv === 'race_46') {
      liveryAccentMat.color.set('#facc15');
      liverySecondaryMat.color.set('#0f172a');
    } else if (liv === 'neon_street') {
      liveryAccentMat.color.set('#22d3ee');
      liverySecondaryMat.color.set('#a855f7');
    } else if (liv === 'turkish_special') {
      liveryAccentMat.color.set('#ef4444');
      liverySecondaryMat.color.set('#f8fafc');
    }

    // Protective guard accessories
    const guard = mods.guardAccessory ?? 'none';
    crashBarGroup.visible = guard === 'crash_bar' || guard === 'full_kit';
    handguardsGroup.visible = isMotocross || guard === 'handguards' || guard === 'full_kit';

    // Neon underglow chassis bar & ground halo
    const hasNeon = Boolean(mods.underglowEnabled && mods.neonColor && mods.neonColor !== 'none');
    if (hasNeon && mods.neonColor) {
      underglowMat.color.set(mods.neonColor);
      underglowMat.opacity = 0.92;
      underglowGlowMat.color.set(mods.neonColor);
      underglowGlowMat.opacity = 0.28;
    } else {
      underglowMat.opacity = 0;
      underglowGlowMat.opacity = 0;
    }

    caliperMat.color.set(
      mods.brakeLevel > 0 || isBmw || isDuke || isMotocross
        ? 0xdc2626
        : isR25
        ? 0xd97706
        : 0x475569
    );

    const nextPlate = normalizePlateText(mods.plateText);
    if (nextPlate !== lastPlateText) {
      lastPlateText = nextPlate;
      drawPlateCanvas(plateCanvas, nextPlate);
      plateTex.needsUpdate = true;
    }
  };

  const updateSuspension = (frontComp: number, rearComp: number) => {
    frontLowerAssembly.position.set(
      0,
      frontComp * Math.cos(forkRake),
      frontComp * Math.sin(forkRake)
    );
    const gaiterScaleY = Math.max(0.55, Math.min(1.22, 1 - frontComp * 4.2));
    for (const g of forkGaiters) {
      g.scale.set(1 + frontComp * 1.1, gaiterScaleY, 1 + frontComp * 1.1);
    }

    const swingAngle = rearComp * 1.55;
    rearSwingarmGroup.rotation.x = swingAngle;

    const coilScaleY = Math.max(0.62, Math.min(1.22, 1 - rearComp * 2.8));
    for (const sh of rearShockAnimators) {
      sh.coil.scale.set(1 + rearComp * 0.45, coilScaleY, 1 + rearComp * 0.45);
      sh.lowerBody.position.y = sh.baseLowerY + rearComp * 0.65;
      sh.group.rotation.x = sh.baseTiltX + rearComp * 0.55;
    }
  };

  let lastLightKey = '';
  const setLights = (headlightOn: boolean, braking: boolean, xenon: boolean) => {
    const key = `${headlightOn ? 1 : 0}${braking ? 1 : 0}${xenon ? 1 : 0}`;
    if (key === lastLightKey) return;
    lastLightKey = key;
    headlightMat.emissive.set(xenon ? 0x93c5fd : 0xfef08a);
    headlightMat.emissiveIntensity = headlightOn ? 2.9 : 0.15;
    drlMat.emissiveIntensity = headlightOn ? 2.1 : 0.4;
    if (enableSpotLight) {
      headlightSpot.color.set(xenon ? 0xdbeafe : 0xfffbeb);
      headlightSpot.intensity = headlightOn ? 7.5 : 0;
    }
    taillightMat.emissiveIntensity = braking ? 3.8 : headlightOn ? 1.35 : 0.3;
    tailGlowMat.opacity = braking ? 0.36 : headlightOn ? 0.2 : 0.04;
    plateLightLedMat.emissiveIntensity = headlightOn ? 2.4 : 0.6;
    plateMat.emissiveIntensity = headlightOn ? 1.05 : 0.72;
  };

  const setSignals = (_leftLit: boolean, _rightLit: boolean) => {
    // Turn signals intentionally removed per user request
  };

  const setBackfire = (intensity: number) => {
    const show = intensity > 0.05;
    stockExhaust.flame.visible = show;
    leftExhaust.flame.visible = show && leftExhaust.group.visible;
    if (show) {
      flameMat.opacity = Math.min(0.98, intensity);
      const base = 0.8 + intensity * 0.65;
      const flickerLen = base * (0.9 + Math.random() * 0.35);
      stockExhaust.flame.scale.set(base * 0.92, flickerLen, base * 0.92);
      leftExhaust.flame.scale.set(base * 0.92, flickerLen, base * 0.92);
    }
  };

  let lastCockpitClothingKey = '';
  const setCockpitHands: MotorcycleRig['setCockpitHands'] = (
    visible,
    throttleOn,
    brakingOn,
    clothing
  ) => {
    cockpitHandsGroup.visible = visible;
    if (!visible) return;
    if (clothing) {
      const clothKey = `${clothing.jacketStyle}|${clothing.jacketColor}|${clothing.innerShirtColor ?? ''}|${clothing.helmetType}`;
      if (clothKey !== lastCockpitClothingKey) {
        lastCockpitClothingKey = clothKey;
        cockpitHandSleeveMat.color.set(
          clothing.jacketStyle === 'tshirt'
            ? 0xe3b191
            : clothing.jacketStyle === 'vest'
            ? clothing.innerShirtColor ?? 0xe2e8f0
            : clothing.jacketColor
        );
        const useBareHands = clothing.helmetType !== 'full';
        for (const gw of gripWrists) {
          gw.pivot.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh && mesh.material !== carbonMat) {
              mesh.material = useBareHands ? cockpitHandSkinMat : cockpitGloveMat;
            }
          });
        }
      }
    }
    const throttleTwist = throttleOn ? -0.24 : 0;
    const leverPull = brakingOn ? 0.24 : 0;
    for (const gw of gripWrists) {
      gw.pivot.rotation.x = gw.side === -1 ? throttleTwist : 0;
      for (const fj of gw.fingerJoints) {
        // Two-finger braking reach on index & middle fingers while ring/pinky keep gripping bar
        fj.pivot.rotation.x = brakingOn && fj.isLeverFinger ? -0.58 : 0.04;
      }
    }
    for (const lp of leverPivots) {
      lp.pivot.rotation.y = lp.side * leverPull;
    }
  };

  applyMods(initialMods);

  return {
    root,
    wheeliePivot,
    chassisGroup,
    forkGroup,
    frontWheel,
    rearWheel,
    riderSeatAnchor,
    leftGripAnchor,
    rightGripAnchor,
    headlightMesh,
    headlightSpot,
    headlightBeamAnchor,
    taillightMesh,
    ridePose,
    wheelRadius: wheelR,
    applyMods,
    updateSuspension,
    setLights,
    setSignals,
    setBackfire,
    updateDashboard: (speedKmh, rpmRatio, gear, fuelPct, headlightOn, leftLit, rightLit) => {
      liveDash.update(speedKmh, rpmRatio, gear, fuelPct, headlightOn, leftLit, rightLit);
      liveDashRight?.update(speedKmh, rpmRatio, gear, fuelPct, headlightOn, leftLit, rightLit);
    },
    setCockpitHands,
    dispose: () => {
      riderSeatAnchor.clear();
      disposeRigObject(root, contactTex);
    },
  };
}

// ============================================================================
// CLASSIC TURKISH YELLOW TAXI SEDAN (34 TKS 01)
// ============================================================================
export interface TaxiRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
  roofSignMat: THREE.MeshStandardMaterial;
  setLights: (headlightOn: boolean, braking: boolean) => void;
  setWheelSpin: (spinRad: number) => void;
  dispose: () => void;
}

export function buildTurkishTaxiModel(contactTex?: THREE.Texture): TaxiRig {
  const root = new THREE.Group();

  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.22,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.6,
    metalness: 0.2,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.85,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.5,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.72 });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde68a,
    emissiveIntensity: 0.6,
    roughness: 0.12,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });

  // Ground contact shadow
  if (contactTex) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 4.9),
      new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity: 0.5, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    root.add(sh);
  }

  // Lower body shell (forward = +Z)
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.58, 4.18), yellowMat);
  lowerBody.position.set(0, 0.62, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  root.add(lowerBody);

  // Cabin greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 2.05), yellowMat);
  cabin.position.set(0, 1.15, -0.15);
  cabin.castShadow = true;
  root.add(cabin);

  // Front & rear dark tinted windshields + side glass
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 0.08), glassMat);
  frontGlass.position.set(0, 1.12, 0.88);
  frontGlass.rotation.x = -0.2;
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.4, 0.08), glassMat);
  rearGlass.position.set(0, 1.12, -1.16);
  rearGlass.rotation.x = 0.22;
  const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 1.68), glassMat);
  sideGlassL.position.set(-0.77, 1.14, -0.15);
  const sideGlassR = sideGlassL.clone();
  sideGlassR.position.x = 0.77;
  root.add(frontGlass, rearGlass, sideGlassL, sideGlassR);

  // Front grille + chrome bumpers
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.08), blackMat);
  grille.position.set(0, 0.56, 2.09);
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 0.18), blackMat);
  frontBumper.position.set(0, 0.38, 2.08);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 0.18), blackMat);
  rearBumper.position.set(0, 0.38, -2.08);
  root.add(grille, frontBumper, rearBumper);

  // Black checkered taxi stripe along both doors
  const checkerCanvas = document.createElement('canvas');
  checkerCanvas.width = 256;
  checkerCanvas.height = 32;
  const cctx = checkerCanvas.getContext('2d');
  if (cctx) {
    cctx.fillStyle = '#facc15';
    cctx.fillRect(0, 0, 256, 32);
    cctx.fillStyle = '#111827';
    for (let i = 0; i < 16; i++) {
      cctx.fillRect(i * 16, i % 2 === 0 ? 0 : 16, 16, 16);
    }
  }
  const checkerTex = new THREE.CanvasTexture(checkerCanvas);
  checkerTex.colorSpace = THREE.SRGBColorSpace;
  const checkerMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.45 });
  const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 2.4), checkerMat);
  stripeL.position.set(-0.885, 0.68, -0.05);
  const stripeR = stripeL.clone();
  stripeR.position.x = 0.885;
  root.add(stripeL, stripeR);

  // Side mirrors
  ([-1, 1] as const).forEach((s) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.12), blackMat);
    mirror.position.set(s * 0.94, 0.94, 0.62);
    root.add(mirror);
  });

  // Illuminated TAKSİ roof lightbox
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 96;
  const sctx = signCanvas.getContext('2d');
  if (sctx) {
    sctx.fillStyle = '#fef08a';
    sctx.fillRect(0, 0, 256, 96);
    sctx.strokeStyle = '#0f172a';
    sctx.lineWidth = 8;
    sctx.strokeRect(4, 4, 248, 88);
    sctx.fillStyle = '#0f172a';
    sctx.font = '900 58px sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('TAKSİ', 128, 51);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const roofSignMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0xfde047,
    emissiveMap: signTex,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });
  const roofSign = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.26), roofSignMat);
  roofSign.position.set(0, 1.54, -0.05);
  root.add(roofSign);

  // Turkish plates (34 TKS 01)
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 256;
  plateCanvas.height = 64;
  const pctx = plateCanvas.getContext('2d');
  if (pctx) {
    pctx.fillStyle = '#f8fafc';
    pctx.fillRect(0, 0, 256, 64);
    pctx.fillStyle = '#1d4ed8';
    pctx.fillRect(0, 0, 32, 64);
    pctx.fillStyle = '#ffffff';
    pctx.font = 'bold 18px sans-serif';
    pctx.fillText('TR', 5, 50);
    pctx.strokeStyle = '#0f172a';
    pctx.lineWidth = 5;
    pctx.strokeRect(2, 2, 252, 60);
    pctx.fillStyle = '#0f172a';
    pctx.font = '900 32px sans-serif';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText('34 TKS 01', 144, 34);
  }
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35 });
  const plateF = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.03), plateMat);
  plateF.position.set(0, 0.42, 2.17);
  const plateR = plateF.clone();
  plateR.position.z = -2.17;
  root.add(plateF, plateR);

  // Headlights & Taillights
  ([-0.6, 0.6] as const).forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headlightMat);
    hl.position.set(x, 0.62, 2.09);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), taillightMat);
    tl.position.set(x, 0.66, -2.09);
    root.add(hl, tl);
  });

  // 4 Spinning Wheels
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.255, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const wheelCoords: Array<[number, number, number]> = [
    [-0.86, 0.33, 1.32],
    [0.86, 0.33, 1.32],
    [-0.86, 0.33, -1.32],
    [0.86, 0.33, -1.32],
  ];
  wheelCoords.forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    const hub = new THREE.Mesh(rimGeo, rimMat);
    w.add(hub);
    root.add(w);
    wheels.push(w);
  });

  return {
    root,
    wheels,
    headlightMats: [headlightMat],
    taillightMats: [taillightMat],
    roofSignMat,
    setLights: (headlightOn, braking) => {
      headlightMat.emissiveIntensity = headlightOn ? 2.4 : 0.35;
      taillightMat.emissiveIntensity = braking ? 2.8 : headlightOn ? 1.15 : 0.3;
      roofSignMat.emissiveIntensity = headlightOn ? 1.35 : 0.6;
    },
    setWheelSpin: (spinRad) => {
      for (let i = 0; i < wheels.length; i++) {
        wheels[i].rotation.x = spinRad;
      }
    },
    dispose: () => {
      disposeRigObject(root, contactTex);
    },
  };
}


