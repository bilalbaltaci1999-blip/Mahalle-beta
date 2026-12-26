import * as THREE from 'three';
import { DEFNE_PROFILE } from './config';
import { buildCharacterModel, CharacterRig } from './models';
import { resolveCircleAABB } from './physics';
import { groundHeightAt } from './world';
import { AABB, ClothingConfig, InputState, InteractionPrompt, SaveData } from './types';

export interface WorldSystemsResult {
  interaction: InteractionPrompt | null;
  activeCarPos: { x: number; y: number; z: number; rotY: number; speed: number } | null;
}

export interface CourierOrder {
  id: string;
  itemLabel: string;
  pickupLabel: string;
  pickupPos: { x: number; z: number };
  destLabel: string;
  destPos: { x: number; z: number };
  rewardMoney: number;
  rewardXp: number;
  timeTotalSec: number;
  timeRemainingSec: number;
  phase: 'pickup' | 'deliver';
  paid: boolean;
}

interface HeistSpotDef {
  id: string;
  title: string;
  subtitle: string;
  x: number;
  z: number;
  rotY: number;
  lootMoney: number;
  rewardXp: number;
  crackDurationSec: number;
  escapeRequiredM: number;
  cooldownSec: number;
  group: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
}

interface GangMember {
  rig: CharacterRig;
  x: number;
  z: number;
  rotY: number;
  angle: number;
  orbitR: number;
  speed: number;
  dir: number;
}

interface GangZoneDef {
  id: string;
  name: string;
  colorHex: string;
  colorNum: number;
  x: number;
  z: number;
  radius: number;
  rewardMoney: number;
  rewardXp: number;
  raidDurationSec: number;
  cooldownSec: number;
  group: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  crateMesh: THREE.Group;
  members: GangMember[];
}

interface PatrolZabita {
  id: string;
  rig: CharacterRig;
  waypoints: Array<{ x: number; z: number }>;
  wpIndex: number;
  x: number;
  z: number;
  rotY: number;
  speed: number;
  idleTimer: number;
}

export type CarBodyStyle = 'sedan' | 'hatchback' | 'panelvan' | 'suv';

export interface DrivableCar {
  id: string;
  name: string;
  style: CarBodyStyle;
  colorHex: number;
  root: THREE.Group;
  wheels: THREE.Mesh[];
  frontWheelPivots: THREE.Group[];
  headlightMats: THREE.MeshStandardMaterial[];
  brakeLightMats: THREE.MeshStandardMaterial[];
  reverseLightMats: THREE.MeshStandardMaterial[];
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  steerAngle: number;
  wheelSpin: number;
  radius: number;
  maxSpeed: number;
  accel: number;
  brakeDecel: number;
}

interface AmbientPigeon {
  root: THREE.Group;
  head: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  state: 'ground' | 'flight';
  phase: number;
  scaredTimer: number;
}

const COURIER_HUB_POS = { x: -4.0, z: -26.0 };

const COURIER_ROUTES: Array<{
  itemLabel: string;
  pickupLabel: string;
  pickupPos: { x: number; z: number };
  destLabel: string;
  destPos: { x: number; z: number };
  rewardMoney: number;
  rewardXp: number;
  timeTotalSec: number;
}> = [
  {
    itemLabel: 'Sıcak Esnaf Menüsü',
    pickupLabel: 'Yıldız Bakkal Önü',
    pickupPos: { x: 22.0, z: 11.4 },
    destLabel: 'Sahaf & Çiçekçi',
    destPos: { x: 16.5, z: -25.2 },
    rewardMoney: 340,
    rewardXp: 55,
    timeTotalSec: 95,
  },
  {
    itemLabel: 'Kedi Maması Paketi',
    pickupLabel: 'Patiler Pet Shop',
    pickupPos: { x: 39.8, z: -34.2 },
    destLabel: 'Çay Bahçesi Girişi',
    destPos: { x: 56.5, z: 132.5 },
    rewardMoney: 480,
    rewardXp: 70,
    timeTotalSec: 120,
  },
  {
    itemLabel: 'Acil Buji & Balata',
    pickupLabel: 'Sanayi Tamirhanesi',
    pickupPos: { x: -124.5, z: 11.2 },
    destLabel: 'Merkez Meydan Durağı',
    destPos: { x: -2.0, z: -12.0 },
    rewardMoney: 520,
    rewardXp: 75,
    timeTotalSec: 125,
  },
  {
    itemLabel: 'Demli Çay & Poğaça',
    pickupLabel: 'Kıraathane',
    pickupPos: { x: 24.0, z: -19.5 },
    destLabel: 'Kuzey Apartman Girişi',
    destPos: { x: -64.0, z: -116.0 },
    rewardMoney: 460,
    rewardXp: 65,
    timeTotalSec: 120,
  },
  {
    itemLabel: 'Elektrikli El Aleti',
    pickupLabel: 'Sanayi Deposu',
    pickupPos: { x: -112.0, z: -24.0 },
    destLabel: 'Sahil Parkı Bankları',
    destPos: { x: 64.0, z: 114.0 },
    rewardMoney: 590,
    rewardXp: 90,
    timeTotalSec: 140,
  },
];

// Reusable math temporaries to keep update() allocation-free
const _tmpBoxColor = new THREE.Color();

function createParcelLabelTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c49a6c';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#8b5e34';
    ctx.fillRect(54, 0, 20, 128);
    ctx.fillRect(0, 54, 128, 20);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(14, 14, 42, 32);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(18, 20, 34, 6);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(18, 30, 26, 4);
    ctx.fillRect(18, 37, 22, 4);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHubSignTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 96;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KURYE MERKEZİ', 128, 44);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('PAKET AL · DAĞIT', 128, 74);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(label: string, colorHex: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 80;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 80);
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, 14, 80);
    ctx.fillRect(242, 0, 14, 80);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label.toUpperCase(), 128, 48);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface CarSharedResources {
  trimMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  interiorMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshStandardMaterial;
  headlightGeo: THREE.BoxGeometry;
  tailGeo: THREE.BoxGeometry;
  revGeo: THREE.BoxGeometry;
  plateGeo: THREE.BoxGeometry;
  seatGeo: THREE.BoxGeometry;
  steerWheelGeo: THREE.TorusGeometry;
  shadowMat: THREE.MeshBasicMaterial;
}

function buildDrivableCarMesh(
  style: CarBodyStyle,
  colorHex: number,
  shared: CarSharedResources
): Omit<DrivableCar, 'id' | 'name' | 'x' | 'y' | 'z' | 'rotY' | 'speed' | 'steerAngle' | 'wheelSpin' | 'radius' | 'maxSpeed' | 'accel' | 'brakeDecel'> {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.24,
    metalness: 0.62,
    envMapIntensity: 1.05,
  });
  const { trimMat, glassMat, interiorMat, tireMat, rimMat, plateMat } = shared;
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xfff2b2,
    emissiveIntensity: 0.4,
    roughness: 0.15,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xdc2626,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.2,
  });

  // Dimensions tuned per Turkish neighborhood vehicle class
  const dims =
    style === 'panelvan'
      ? { w: 1.92, len: 4.35, bodyH: 0.82, cabinH: 0.92, cabinLen: 3.15, cabinZ: -0.35, wheelR: 0.34, wb: 2.75 }
      : style === 'suv'
      ? { w: 1.94, len: 4.3, bodyH: 0.78, cabinH: 0.72, cabinLen: 2.55, cabinZ: -0.3, wheelR: 0.38, wb: 2.68 }
      : style === 'hatchback'
      ? { w: 1.78, len: 3.85, bodyH: 0.62, cabinH: 0.62, cabinLen: 2.15, cabinZ: -0.32, wheelR: 0.31, wb: 2.42 }
      : { w: 1.82, len: 4.32, bodyH: 0.62, cabinH: 0.58, cabinLen: 2.05, cabinZ: -0.18, wheelR: 0.32, wb: 2.62 };

  const axleY = dims.wheelR;
  const chassisY = axleY + 0.16;

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(dims.w + 0.75, dims.len + 0.9),
    shared.shadowMat
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Lower chassis / rocker skirt
  const lowerBody = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w, dims.bodyH, dims.len),
    bodyMat
  );
  lowerBody.position.y = chassisY + dims.bodyH * 0.5;
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  root.add(lowerBody);

  // Front & rear bumpers
  const fBumper = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w + 0.04, 0.24, 0.22),
    trimMat
  );
  fBumper.position.set(0, chassisY + 0.12, dims.len * 0.5 + 0.04);
  root.add(fBumper);

  const rBumper = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w + 0.04, 0.24, 0.22),
    trimMat
  );
  rBumper.position.set(0, chassisY + 0.12, -dims.len * 0.5 - 0.04);
  root.add(rBumper);

  // Front grille
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.54, 0.22, 0.06),
    trimMat
  );
  grille.position.set(0, chassisY + dims.bodyH * 0.52, dims.len * 0.5 + 0.02);
  root.add(grille);

  // Hood slope ridge for sedan/suv/hatchback
  if (style !== 'panelvan') {
    const hood = new THREE.Mesh(
      new THREE.BoxGeometry(dims.w - 0.16, 0.07, dims.len * 0.28),
      bodyMat
    );
    hood.position.set(0, chassisY + dims.bodyH + 0.02, dims.len * 0.3);
    hood.rotation.x = 0.06;
    root.add(hood);
  }

  // Cabin base + glass greenhouse + roof
  const cabinW = dims.w - 0.16;
  const cabinTopY = chassisY + dims.bodyH + dims.cabinH;
  const cabinGlass = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW, dims.cabinH, dims.cabinLen),
    glassMat
  );
  cabinGlass.position.set(0, chassisY + dims.bodyH + dims.cabinH * 0.5, dims.cabinZ);
  root.add(cabinGlass);

  // Interior seats + dashboard + steering wheel visible through cabin glass
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW - 0.16, 0.26, 0.4),
    interiorMat
  );
  dash.position.set(0, chassisY + dims.bodyH + 0.14, dims.cabinZ + dims.cabinLen * 0.5 - 0.32);
  root.add(dash);

  const steerWheel = new THREE.Mesh(shared.steerWheelGeo, trimMat);
  steerWheel.position.set(-cabinW * 0.24, chassisY + dims.bodyH + 0.28, dims.cabinZ + dims.cabinLen * 0.5 - 0.48);
  steerWheel.rotation.x = Math.PI * 0.36;
  root.add(steerWheel);

  for (const sx of [-cabinW * 0.24, cabinW * 0.24]) {
    const seat = new THREE.Mesh(shared.seatGeo, interiorMat);
    seat.position.set(sx, chassisY + dims.bodyH + 0.18, dims.cabinZ + 0.12);
    root.add(seat);
  }

  // Solid roof + pillars
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW + 0.03, 0.09, dims.cabinLen - (style === 'panelvan' ? 0.04 : 0.16)),
    bodyMat
  );
  roof.position.set(0, cabinTopY + 0.02, dims.cabinZ - (style === 'panelvan' ? 0 : 0.04));
  roof.castShadow = true;
  root.add(roof);

  // Side pillars (A/B/C) for panelvan cargo sides or sedan silhouette
  for (const sx of [-cabinW * 0.48, cabinW * 0.48]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, dims.cabinH, 0.08), bodyMat);
    aPillar.position.set(sx, chassisY + dims.bodyH + dims.cabinH * 0.5, dims.cabinZ + dims.cabinLen * 0.47);
    root.add(aPillar);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, dims.cabinH, 0.12), bodyMat);
    cPillar.position.set(sx, chassisY + dims.bodyH + dims.cabinH * 0.5, dims.cabinZ - dims.cabinLen * 0.46);
    root.add(cPillar);
    // Side mirror
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.12), trimMat);
    mirror.position.set(sx * 1.18, chassisY + dims.bodyH + 0.16, dims.cabinZ + dims.cabinLen * 0.36);
    root.add(mirror);
  }

  // Panelvan solid metal cargo sides
  if (style === 'panelvan') {
    const cargoL = new THREE.Mesh(new THREE.BoxGeometry(0.08, dims.cabinH - 0.04, 1.95), bodyMat);
    cargoL.position.set(-cabinW * 0.49, chassisY + dims.bodyH + dims.cabinH * 0.48, dims.cabinZ - 0.55);
    root.add(cargoL);
    const cargoR = cargoL.clone();
    cargoR.position.x = cabinW * 0.49;
    root.add(cargoR);
  }

  // Turkish license plate (front & rear)
  const fPlate = new THREE.Mesh(shared.plateGeo, plateMat);
  fPlate.position.set(0, chassisY + 0.16, dims.len * 0.5 + 0.15);
  root.add(fPlate);
  const rPlate = new THREE.Mesh(shared.plateGeo, plateMat);
  rPlate.position.set(0, chassisY + 0.34, -dims.len * 0.5 - 0.04);
  root.add(rPlate);

  // Headlights, brake lights & reverse lights
  for (const sx of [-dims.w * 0.35, dims.w * 0.35]) {
    const hl = new THREE.Mesh(shared.headlightGeo, headlightMat);
    hl.position.set(sx, chassisY + dims.bodyH * 0.62, dims.len * 0.5 + 0.02);
    root.add(hl);

    const tl = new THREE.Mesh(shared.tailGeo, brakeLightMat);
    tl.position.set(sx, chassisY + dims.bodyH * 0.62, -dims.len * 0.5 - 0.02);
    root.add(tl);

    const rl = new THREE.Mesh(shared.revGeo, reverseLightMat);
    rl.position.set(sx * 0.68, chassisY + dims.bodyH * 0.48, -dims.len * 0.5 - 0.025);
    root.add(rl);
  }

  // 4 rotating wheels (front 2 sit inside steering pivots!)
  const wheels: THREE.Mesh[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const tireGeo = new THREE.CylinderGeometry(dims.wheelR, dims.wheelR, 0.24, 12);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(dims.wheelR * 0.58, dims.wheelR * 0.58, 0.255, 8);
  rimGeo.rotateZ(Math.PI / 2);

  const zFront = dims.wb * 0.5;
  const zRear = -dims.wb * 0.5;
  const xOff = dims.w * 0.5 - 0.08;

  for (const isFront of [true, false]) {
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(tireGeo, tireMat);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      wheel.add(rim);
      wheels.push(wheel);

      const pivot = new THREE.Group();
      pivot.position.set(side * xOff, axleY, isFront ? zFront : zRear);
      pivot.add(wheel);
      root.add(pivot);
      if (isFront) frontWheelPivots.push(pivot);
    }
  }

  return {
    style,
    colorHex,
    root,
    wheels,
    frontWheelPivots,
    headlightMats: [headlightMat],
    brakeLightMats: [brakeLightMat],
    reverseLightMats: [reverseLightMat],
  };
}

function createPackageMesh(tex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.34, 0.42),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.04 })
  );
  box.castShadow = true;
  g.add(box);
  g.visible = false;
  return g;
}

function buildCompositePigeon(matBody: THREE.MeshStandardMaterial, matDark: THREE.MeshStandardMaterial, matBeak: THREE.MeshStandardMaterial): AmbientPigeon {
  const root = new THREE.Group();

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matBody);
  body.scale.set(0.85, 0.82, 1.35);
  body.position.y = 0.14;
  root.add(body);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.19, 5), matDark);
  tail.rotation.x = -Math.PI * 0.45;
  tail.position.set(0, 0.13, -0.18);
  root.add(tail);

  const head = new THREE.Group();
  head.position.set(0, 0.21, 0.12);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.058, 7, 6), matDark);
  head.add(skull);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 4), matBeak);
  beak.rotation.x = Math.PI * 0.5;
  beak.position.set(0, -0.005, 0.068);
  head.add(beak);
  root.add(head);

  const wingGeo = new THREE.BoxGeometry(0.22, 0.018, 0.12);
  const leftWing = new THREE.Group();
  leftWing.position.set(-0.075, 0.17, 0.01);
  const lwMesh = new THREE.Mesh(wingGeo, matBody);
  lwMesh.position.x = -0.1;
  leftWing.add(lwMesh);
  root.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.075, 0.17, 0.01);
  const rwMesh = new THREE.Mesh(wingGeo, matBody);
  rwMesh.position.x = 0.1;
  rightWing.add(rwMesh);
  root.add(rightWing);

  return {
    root,
    head,
    leftWing,
    rightWing,
    homeX: 0,
    homeZ: 0,
    x: 0,
    y: 0.08,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rotY: 0,
    state: 'ground',
    phase: Math.random() * Math.PI * 2,
    scaredTimer: 0,
  };
}

export function getDefneRoutineForTime(timeOfDay: number): {
  label: string;
  x: number;
  z: number;
  rotY: number;
} {
  const mins = (((timeOfDay % 1) + 1) % 1) * 1440;
  // 09:00 - 17:00 => Pet Shop
  if (mins >= 540 && mins < 1020) {
    return { label: "Pet Shop'ta", x: 39.8, z: -34.0, rotY: Math.PI };
  }
  // 17:00 - 21:30 => Çay Bahçesi
  if (mins >= 1020 && mins < 1290) {
    return { label: "Çay Bahçesi'nde", x: 56.5, z: 132.5, rotY: -Math.PI * 0.45 };
  }
  // 21:30 - 09:00 => Sahaf & Çiçekçi (home)
  return {
    label: 'Sahaf Önünde',
    x: DEFNE_PROFILE.homePos.x,
    z: DEFNE_PROFILE.homePos.z,
    rotY: DEFNE_PROFILE.homePos.rotY,
  };
}

export class WorldSystemsManager {
  public readonly root = new THREE.Group();
  public readonly parcelMesh: THREE.Group;

  private readonly parcelTex: THREE.CanvasTexture;
  private readonly hubSignTex: THREE.CanvasTexture;
  private readonly extraTextures: THREE.CanvasTexture[] = [];

  private readonly hubRing: THREE.Mesh;
  private readonly deliveryBeacon: THREE.Group;

  private activeOrder: CourierOrder | null = null;
  private courierCooldown = 0;
  private routeCursor = 0;

  private readonly heists: HeistSpotDef[] = [];
  private activeHeistId: string | null = null;
  private heistPhase: 'cracking' | 'escape' | null = null;
  private heistProgress = 0;

  private readonly gangs: GangZoneDef[] = [];
  private activeGangId: string | null = null;
  private gangRaidProgress = 0;

  private readonly patrolZabitas: PatrolZabita[] = [];
  public readonly cars: DrivableCar[] = [];
  public activeCarId: string | null = null;

  private readonly pigeons: AmbientPigeon[] = [];

  // Smooth Defne routine tracking
  private defneX = DEFNE_PROFILE.homePos.x;
  private defneZ = DEFNE_PROFILE.homePos.z;
  private defneRotY = DEFNE_PROFILE.homePos.rotY;
  private defneLabel = 'Sahaf Önünde';
  private defneInitialized = false;

  private pulseTime = 0;
  private worldPinsCache: Array<{
    id: string;
    kind: 'courier_hub' | 'heist' | 'gang' | 'car';
    label: string;
    x: number;
    z: number;
    color: string;
    radius?: number;
    cooldownSec?: number;
  }> = [];
  private worldPinsLastMs = 0;
  private worldPinsDirty = true;

  constructor(private readonly colliders: AABB[], contactTex: THREE.Texture) {
    this.parcelTex = createParcelLabelTexture();
    this.hubSignTex = createHubSignTexture();
    this.parcelMesh = createPackageMesh(this.parcelTex);

    // --- 1. COURIER DISPATCH HUB ---
    const hubGroup = new THREE.Group();
    hubGroup.position.set(COURIER_HUB_POS.x, 0, COURIER_HUB_POS.z);
    const kioskBase = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.1, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.25 })
    );
    kioskBase.position.y = 0.55;
    kioskBase.castShadow = true;
    kioskBase.receiveShadow = true;
    hubGroup.add(kioskBase);

    const poleL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 2.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.7 })
    );
    poleL.position.set(-0.92, 1.25, -0.46);
    hubGroup.add(poleL);
    const poleR = poleL.clone();
    poleR.position.x = 0.92;
    hubGroup.add(poleR);

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.14, 1.6),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65, metalness: 0.1 })
    );
    awning.position.set(0, 2.48, -0.05);
    awning.rotation.x = 0.16;
    awning.castShadow = true;
    hubGroup.add(awning);

    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.66, 0.1),
      new THREE.MeshStandardMaterial({ map: this.hubSignTex, roughness: 0.4 })
    );
    signMesh.position.set(0, 2.86, 0.02);
    hubGroup.add(signMesh);

    const hubStackBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.36, 0.45),
      new THREE.MeshStandardMaterial({ map: this.parcelTex, roughness: 0.85 })
    );
    hubStackBox.position.set(-0.42, 1.28, 0.05);
    hubGroup.add(hubStackBox);
    const hubStackBox2 = hubStackBox.clone();
    hubStackBox2.position.set(0.32, 1.26, -0.05);
    hubStackBox2.rotation.y = 0.4;
    hubGroup.add(hubStackBox2);

    this.hubRing = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 2.15, 28),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        depthWrite: false,
      })
    );
    this.hubRing.rotation.x = -Math.PI / 2;
    this.hubRing.position.y = 0.05;
    hubGroup.add(this.hubRing);
    this.root.add(hubGroup);

    // Floating beacon for active courier pickup / delivery spot
    this.deliveryBeacon = new THREE.Group();
    const dRing = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.95, 28),
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        depthWrite: false,
      })
    );
    dRing.rotation.x = -Math.PI / 2;
    dRing.position.y = 0.06;
    const dCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.45, 4.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    dCol.position.y = 2.3;
    this.deliveryBeacon.add(dRing, dCol);
    this.deliveryBeacon.visible = false;
    this.root.add(this.deliveryBeacon);

    // --- 2. 3 SHOP / DEPOT HEIST SAFES ---
    const heistDefs: Array<{
      id: string;
      title: string;
      subtitle: string;
      x: number;
      z: number;
      rotY: number;
      lootMoney: number;
      rewardXp: number;
      crackDurationSec: number;
      escapeRequiredM: number;
      cooldownSec: number;
    }> = [
      {
        id: 'market_kasa',
        title: 'Market Kasa Soygunu',
        subtitle: 'Kasayı zorla, alarm çalınca 48m uzaklaş',
        x: 21.8,
        z: 12.2,
        rotY: -Math.PI * 0.5,
        lootMoney: 950,
        rewardXp: 110,
        crackDurationSec: 4.5,
        escapeRequiredM: 48,
        cooldownSec: 240,
      },
      {
        id: 'kiraathane_kasa',
        title: 'Kıraathane Gece Kasası',
        subtitle: 'Arka kasayı aç ve zabıtadan kaç',
        x: 26.2,
        z: -21.2,
        rotY: Math.PI,
        lootMoney: 1250,
        rewardXp: 140,
        crackDurationSec: 5.0,
        escapeRequiredM: 52,
        cooldownSec: 270,
      },
      {
        id: 'sanayi_depo',
        title: 'Sanayi Yedek Parça Deposu',
        subtitle: 'Değerli çelik kasayı açıp uzaklaş',
        x: -124.0,
        z: 8.0,
        rotY: Math.PI * 0.5,
        lootMoney: 1800,
        rewardXp: 190,
        crackDurationSec: 5.5,
        escapeRequiredM: 58,
        cooldownSec: 320,
      },
    ];

    for (const def of heistDefs) {
      const g = new THREE.Group();
      g.position.set(def.x, groundHeightAt(def.x, def.z), def.z);
      g.rotation.y = def.rotY;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 1.15, 0.72),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.68 })
      );
      body.position.y = 0.575;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.9 })
      );
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0, 0.68, 0.37);
      g.add(dial);

      const ledMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), ledMat);
      led.position.set(0.26, 0.98, 0.37);
      g.add(led);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.4, 24),
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.62,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      g.add(ring);

      this.root.add(g);
      this.heists.push({ ...def, group: g, ledMat, ring });
    }

    // --- 3. 3 GANG TERRITORIES ---
    const gangDefs = [
      {
        id: 'sanayi_cetesi',
        name: 'Sanayi Çetesi',
        colorHex: '#f59e0b',
        colorNum: 0xf59e0b,
        jacketColor: '#78350f',
        x: -112.0,
        z: -26.0,
        radius: 13.5,
        rewardMoney: 1100,
        rewardXp: 150,
        raidDurationSec: 6.0,
        cooldownSec: 300,
      },
      {
        id: 'sahil_kartallari',
        name: 'Sahil Kartalları',
        colorHex: '#06b6d4',
        colorNum: 0x06b6d4,
        jacketColor: '#0e7490',
        x: 68.0,
        z: 120.0,
        radius: 14.0,
        rewardMoney: 1250,
        rewardXp: 165,
        raidDurationSec: 6.0,
        cooldownSec: 300,
      },
      {
        id: 'kuzey_kardesler',
        name: 'Kuzey Kardeşler',
        colorHex: '#ef4444',
        colorNum: 0xef4444,
        jacketColor: '#7f1d1d',
        x: -74.0,
        z: -136.0,
        radius: 13.5,
        rewardMoney: 1400,
        rewardXp: 185,
        raidDurationSec: 6.5,
        cooldownSec: 340,
      },
    ];

    for (const def of gangDefs) {
      const g = new THREE.Group();
      const gy = groundHeightAt(def.x, def.z);
      g.position.set(def.x, gy, def.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: def.colorNum,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.34,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(def.radius - 0.55, def.radius, 40),
        ringMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      g.add(ring);

      // Banner post
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 4.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 })
      );
      pole.position.set(2.2, 2.1, -1.6);
      pole.castShadow = true;
      g.add(pole);

      const bannerTex = createBannerTexture(def.name, def.colorHex);
      this.extraTextures.push(bannerTex);
      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.85, 0.08),
        new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.5 })
      );
      banner.position.set(2.2, 3.65, -1.6);
      g.add(banner);

      // Raid supply crate cluster at center
      const crateMesh = new THREE.Group();
      const c1 = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.72, 0.8),
        new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.86 })
      );
      c1.position.set(0, 0.36, 0);
      c1.castShadow = true;
      crateMesh.add(c1);
      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(1.14, 0.08, 0.84),
        new THREE.MeshStandardMaterial({ color: def.colorNum, roughness: 0.5 })
      );
      strap.position.set(0, 0.52, 0);
      crateMesh.add(strap);
      g.add(crateMesh);

      // 2 patrolling gang members built with shared character rig builder
      const members: GangMember[] = [];
      for (let i = 0; i < 2; i++) {
        const cloth: ClothingConfig = {
          jacketStyle: 'bomber',
          jacketColor: def.jacketColor,
          pantsColor: '#1e293b',
          shoeColor: '#0f172a',
          helmetType: 'none',
          helmetColor: '#111827',
          sunglasses: i === 0,
        };
        const rig = buildCharacterModel(cloth, contactTex, true, {
          faceVariant: (i + 1) % 3,
          hairStyle: i === 0 ? 'fade' : 'buzz',
          sunglasses: i === 0,
        });
        const angle = i * Math.PI;
        const orbitR = 5.2 + i * 1.4;
        const mx = def.x + Math.cos(angle) * orbitR;
        const mz = def.z + Math.sin(angle) * orbitR;
        rig.root.position.set(mx, groundHeightAt(mx, mz) + 0.08, mz);
        this.root.add(rig.root);
        members.push({
          rig,
          x: mx,
          z: mz,
          rotY: angle,
          angle,
          orbitR,
          speed: 0.36 + i * 0.08,
          dir: i === 0 ? 1 : -1,
        });
      }

      this.root.add(g);
      this.gangs.push({
        ...def,
        group: g,
        ringMat,
        crateMesh,
        members,
      });
    }

    // --- 4. 2 PEACEFUL PATROLLING ZABITA OFFICERS ---
    const zabitaRoutes: Array<Array<{ x: number; z: number }>> = [
      [
        { x: -12, z: -18 },
        { x: 18, z: -18 },
        { x: 18, z: 16 },
        { x: -12, z: 16 },
      ],
      [
        { x: 30, z: -40 },
        { x: 56, z: -40 },
        { x: 56, z: 4 },
        { x: 30, z: 4 },
      ],
    ];
    for (let i = 0; i < zabitaRoutes.length; i++) {
      const cloth: ClothingConfig = {
        jacketStyle: 'vest',
        jacketColor: '#1e3a5f',
        pantsColor: '#0f172a',
        shoeColor: '#111827',
        helmetType: 'none',
        helmetColor: '#0f172a',
        sunglasses: false,
      };
      const rig = buildCharacterModel(cloth, contactTex, true, {
        faceVariant: i + 2,
        hairStyle: 'cap',
        capColor: '#172554',
      });
      // Reflective vest trim + handheld radio/clipboard prop
      const vestTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.06, 0.28),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, emissive: 0x422006, emissiveIntensity: 0.2 })
      );
      vestTrim.position.set(0, 0.14, 0.01);
      rig.torso.add(vestTrim);

      const clipboard = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.24, 0.025),
        new THREE.MeshStandardMaterial({ color: i === 0 ? 0x111827 : 0x78350f, roughness: 0.6 })
      );
      clipboard.position.set(0.02, -0.44, 0.08);
      clipboard.rotation.x = -0.35;
      rig.rightArm.add(clipboard);

      const start = zabitaRoutes[i][0];
      rig.root.position.set(start.x, groundHeightAt(start.x, start.z) + 0.08, start.z);
      this.root.add(rig.root);
      this.patrolZabitas.push({
        id: `patrol_zabita_${i}`,
        rig,
        waypoints: zabitaRoutes[i],
        wpIndex: 1,
        x: start.x,
        z: start.z,
        rotY: 0,
        speed: 1.75 + i * 0.18,
        idleTimer: 0,
      });
    }

    // --- 5. 4 COMPOSITE DRIVABLE TURKISH NEIGHBORHOOD CARS ---
    const carConfigs: Array<{
      id: string;
      name: string;
      style: CarBodyStyle;
      colorHex: number;
      x: number;
      z: number;
      rotY: number;
      maxSpeed: number;
      accel: number;
    }> = [
      { id: 'car_sedan', name: 'Klasik Sedan', style: 'sedan', colorHex: 0xe7e5e4, x: 10.5, z: -24.5, rotY: 0, maxSpeed: 24, accel: 12.5 },
      { id: 'car_hatch', name: 'Mahalle Hatchback', style: 'hatchback', colorHex: 0xb91c1c, x: -16.5, z: 2.0, rotY: Math.PI * 0.5, maxSpeed: 26, accel: 14.0 },
      { id: 'car_van', name: 'Esnaf Panelvan', style: 'panelvan', colorHex: 0xf1f5f9, x: 34.5, z: -12.0, rotY: Math.PI, maxSpeed: 20, accel: 10.5 },
      { id: 'car_suv', name: 'Şehir SUV', style: 'suv', colorHex: 0x1e3a5f, x: -32.0, z: -28.0, rotY: -Math.PI * 0.5, maxSpeed: 27, accel: 13.5 },
    ];

    const sharedCarRes: CarSharedResources = {
      trimMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.58, metalness: 0.28 }),
      glassMat: new THREE.MeshStandardMaterial({
        color: 0x142233,
        roughness: 0.06,
        metalness: 0.35,
        envMapIntensity: 1.2,
        transparent: true,
        opacity: 0.72,
      }),
      interiorMat: new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.88, metalness: 0.05 }),
      tireMat: new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.9, metalness: 0.05 }),
      rimMat: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88, envMapIntensity: 1.1 }),
      plateMat: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }),
      headlightGeo: new THREE.BoxGeometry(0.32, 0.14, 0.07),
      tailGeo: new THREE.BoxGeometry(0.34, 0.13, 0.06),
      revGeo: new THREE.BoxGeometry(0.14, 0.08, 0.065),
      plateGeo: new THREE.BoxGeometry(0.46, 0.11, 0.03),
      seatGeo: new THREE.BoxGeometry(0.46, 0.46, 0.16),
      steerWheelGeo: new THREE.TorusGeometry(0.14, 0.022, 6, 12),
      shadowMat: new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.58,
      }),
    };

    for (const cfg of carConfigs) {
      const built = buildDrivableCarMesh(cfg.style, cfg.colorHex, sharedCarRes);
      const gy = groundHeightAt(cfg.x, cfg.z);
      built.root.position.set(cfg.x, gy, cfg.z);
      built.root.rotation.y = cfg.rotY;
      this.root.add(built.root);
      this.cars.push({
        id: cfg.id,
        name: cfg.name,
        ...built,
        x: cfg.x,
        y: gy,
        z: cfg.z,
        rotY: cfg.rotY,
        speed: 0,
        steerAngle: 0,
        wheelSpin: 0,
        radius: 1.45,
        maxSpeed: cfg.maxSpeed,
        accel: cfg.accel,
        brakeDecel: 22,
      });
    }

    // --- 6. ENHANCED REACTIVE GROUND PIGEONS ---
    const pBodyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78 });
    const pDarkMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });
    const pBeakMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 });
    const pigeonAnchors = [
      { x: 52.0, z: 129.0 },
      { x: 54.0, z: 130.5 },
      { x: 55.2, z: 128.4 },
      { x: -1.5, z: -21.5 },
      { x: 0.2, z: -22.2 },
      { x: 1.4, z: -20.8 },
    ];
    for (const a of pigeonAnchors) {
      const p = buildCompositePigeon(pBodyMat, pDarkMat, pBeakMat);
      p.homeX = a.x;
      p.homeZ = a.z;
      p.x = a.x;
      p.z = a.z;
      p.y = groundHeightAt(a.x, a.z) + 0.04;
      p.rotY = Math.random() * Math.PI * 2;
      p.root.position.set(p.x, p.y, p.z);
      p.root.rotation.y = p.rotY;
      this.root.add(p.root);
      this.pigeons.push(p);
    }
  }

  public getActiveOrder(): CourierOrder | null {
    return this.activeOrder;
  }

  public getCourierCooldownSec(): number {
    return Math.ceil(this.courierCooldown);
  }

  public startNextCourierOrder(): { ok: boolean; message: string; order?: CourierOrder } {
    if (this.activeOrder) {
      return { ok: false, message: 'Zaten aktif bir kurye siparişin var!' };
    }
    if (this.courierCooldown > 0) {
      return { ok: false, message: `Yeni sipariş için ${Math.ceil(this.courierCooldown)} sn bekle.` };
    }
    const route = COURIER_ROUTES[this.routeCursor % COURIER_ROUTES.length];
    this.routeCursor += 1;
    this.activeOrder = {
      id: `courier_${Date.now()}`,
      ...route,
      timeRemainingSec: route.timeTotalSec,
      phase: 'pickup',
      paid: false,
    };
    return {
      ok: true,
      message: `Sipariş alındı: ${route.itemLabel}. Önce ${route.pickupLabel} noktasından paketi al!`,
      order: this.activeOrder,
    };
  }

  public cancelCourierOrder(): boolean {
    if (!this.activeOrder) return false;
    this.activeOrder = null;
    this.parcelMesh.visible = false;
    this.deliveryBeacon.visible = false;
    this.courierCooldown = 12;
    return true;
  }

  public handleCourierPickup(px: number, pz: number): { ok: boolean; message: string } {
    if (!this.activeOrder || this.activeOrder.phase !== 'pickup') {
      return { ok: false, message: 'Alınacak aktif paket yok.' };
    }
    const d = Math.hypot(px - this.activeOrder.pickupPos.x, pz - this.activeOrder.pickupPos.z);
    if (d > 5.0) {
      return { ok: false, message: 'Önce paketi alacağın dükkâna yaklaş!' };
    }
    this.activeOrder.phase = 'deliver';
    this.parcelMesh.visible = true;
    return {
      ok: true,
      message: `Paket alındı! Şimdi ${this.activeOrder.destLabel} adresine teslim et.`,
    };
  }

  public handleCourierDeliver(
    px: number,
    pz: number
  ): { ok: boolean; message: string; rewardMoney?: number; rewardXp?: number } {
    if (!this.activeOrder) return { ok: false, message: 'Aktif sipariş yok.' };
    if (this.activeOrder.phase !== 'deliver' || this.activeOrder.paid) {
      return { ok: false, message: 'Teslimattan önce paketi teslim alma noktasından almalısın!' };
    }
    const d = Math.hypot(px - this.activeOrder.destPos.x, pz - this.activeOrder.destPos.z);
    if (d > 5.5) {
      return { ok: false, message: 'Yanlış adres! Haritadaki teslimat işaretine git.' };
    }
    this.activeOrder.paid = true;
    const rewardMoney = this.activeOrder.rewardMoney;
    const rewardXp = this.activeOrder.rewardXp;
    const itemLabel = this.activeOrder.itemLabel;
    this.activeOrder = null;
    this.parcelMesh.visible = false;
    this.deliveryBeacon.visible = false;
    this.courierCooldown = 14;
    return {
      ok: true,
      message: `${itemLabel} teslim edildi! +${rewardMoney} ₺ · +${rewardXp} XP`,
      rewardMoney,
      rewardXp,
    };
  }

  public tryStartHeist(
    heistId: string,
    save: SaveData
  ): { ok: boolean; message: string; alertPos?: { x: number; z: number } } {
    const def = this.heists.find((h) => h.id === heistId);
    if (!def) return { ok: false, message: 'Soygun hedefi bulunamadı.' };
    if (this.activeHeistId) return { ok: false, message: 'Zaten devam eden bir soygun var!' };
    const readyAt = save.heistCooldowns?.[heistId] ?? 0;
    const now = Date.now();
    if (now < readyAt) {
      const rem = Math.ceil((readyAt - now) / 1000);
      return { ok: false, message: `Bu kasa henüz kilitli. ${rem} sn sonra tekrar dene.` };
    }
    this.activeHeistId = heistId;
    this.heistPhase = 'cracking';
    this.heistProgress = 0;
    return {
      ok: true,
      message: `${def.title} başladı! Kasa açılana kadar yanında kal.`,
      alertPos: { x: def.x, z: def.z },
    };
  }

  public tryStartGangRaid(
    gangId: string,
    save: SaveData
  ): { ok: boolean; message: string; alertPos?: { x: number; z: number } } {
    const def = this.gangs.find((g) => g.id === gangId);
    if (!def) return { ok: false, message: 'Bölge bulunamadı.' };
    if (this.activeGangId) return { ok: false, message: 'Zaten bir bölge baskını sürüyor!' };
    const readyAt = save.gangCooldowns?.[gangId] ?? 0;
    const now = Date.now();
    if (now < readyAt) {
      const rem = Math.ceil((readyAt - now) / 1000);
      return { ok: false, message: `${def.name} tekrar toplanıyor (${rem} sn).` };
    }
    this.activeGangId = gangId;
    this.gangRaidProgress = 0;
    return {
      ok: true,
      message: `${def.name} bölgesine baskın başladı! Alan içinde kal.`,
      alertPos: { x: def.x, z: def.z },
    };
  }

  public toggleCar(
    carId: string | null,
    px: number,
    pz: number
  ): { entered: boolean; exited: boolean; car?: DrivableCar; exitPos?: { x: number; z: number; rotY: number }; message?: string } {
    if (this.activeCarId) {
      const current = this.cars.find((c) => c.id === this.activeCarId);
      if (!current) {
        this.activeCarId = null;
        return { entered: false, exited: true };
      }
      if (Math.abs(current.speed) > 5.5) {
        return { entered: false, exited: false, message: 'Araçtan inmek için önce yavaşla!' };
      }
      current.speed = 0;
      current.steerAngle = 0;
      const sideX = current.x - Math.cos(current.rotY) * 1.9;
      const sideZ = current.z + Math.sin(current.rotY) * 1.9;
      const safe = resolveCircleAABB(sideX, sideZ, 0.45, this.colliders);
      this.activeCarId = null;
      return {
        entered: false,
        exited: true,
        car: current,
        exitPos: { x: safe.x, z: safe.z, rotY: current.rotY },
        message: `${current.name} park edildi.`,
      };
    }

    if (!carId) return { entered: false, exited: false };
    const target = this.cars.find((c) => c.id === carId);
    if (!target) return { entered: false, exited: false };
    const d = Math.hypot(px - target.x, pz - target.z);
    if (d > 4.2) return { entered: false, exited: false, message: 'Araca biraz daha yaklaş.' };
    this.activeCarId = target.id;
    return { entered: true, exited: false, car: target, message: `${target.name} direksiyonuna geçtin.` };
  }

  public getActiveCar(): DrivableCar | null {
    if (!this.activeCarId) return null;
    return this.cars.find((c) => c.id === this.activeCarId) ?? null;
  }

  public getDefneRoutineLabel(): string {
    return this.defneLabel;
  }

  public getDefnePos(): { x: number; z: number } {
    return { x: this.defneX, z: this.defneZ };
  }

  public getWorldPins(save: SaveData): Array<{
    id: string;
    kind: 'courier_hub' | 'heist' | 'gang' | 'car';
    label: string;
    x: number;
    z: number;
    color: string;
    radius?: number;
    cooldownSec?: number;
  }> {
    const now = Date.now();
    if (!this.worldPinsDirty && !this.activeCarId && this.worldPinsCache.length > 0 && now - this.worldPinsLastMs < 1000) {
      return this.worldPinsCache;
    }
    this.worldPinsLastMs = now;
    this.worldPinsDirty = false;
    const pins: Array<{
      id: string;
      kind: 'courier_hub' | 'heist' | 'gang' | 'car';
      label: string;
      x: number;
      z: number;
      color: string;
      radius?: number;
      cooldownSec?: number;
    }> = [
      {
        id: 'courier_hub',
        kind: 'courier_hub',
        label: 'Kurye Merkezi',
        x: COURIER_HUB_POS.x,
        z: COURIER_HUB_POS.z,
        color: '#f59e0b',
      },
    ];
    for (const h of this.heists) {
      const cd = Math.max(0, Math.ceil(((save.heistCooldowns?.[h.id] ?? 0) - now) / 1000));
      pins.push({
        id: h.id,
        kind: 'heist',
        label: h.title,
        x: h.x,
        z: h.z,
        color: cd > 0 ? '#64748b' : '#ef4444',
        cooldownSec: cd,
      });
    }
    for (const g of this.gangs) {
      const cd = Math.max(0, Math.ceil(((save.gangCooldowns?.[g.id] ?? 0) - now) / 1000));
      pins.push({
        id: g.id,
        kind: 'gang',
        label: g.name,
        x: g.x,
        z: g.z,
        color: g.colorHex,
        radius: g.radius,
        cooldownSec: cd,
      });
    }
    for (const c of this.cars) {
      pins.push({
        id: c.id,
        kind: 'car',
        label: c.name,
        x: c.x,
        z: c.z,
        color: '#38bdf8',
      });
    }
    this.worldPinsCache = pins;
    return pins;
  }

  public getHudReadouts(px: number, pz: number, save: SaveData): {
    courierState: {
      phase: 'pickup' | 'deliver';
      itemLabel: string;
      pickupLabel: string;
      destLabel: string;
      distanceM: number;
      timeRemainingSec: number;
      rewardMoney: number;
      targetPos: { x: number; z: number };
    } | null;
    heistState: {
      heistId: string;
      title: string;
      phase: 'cracking' | 'escape';
      progressPct: number;
      escapeDistM: number;
      escapeRequiredM: number;
      lootMoney: number;
      targetPos: { x: number; z: number };
    } | null;
    gangState: {
      gangId: string;
      name: string;
      colorHex: string;
      phase: 'inside' | 'raiding';
      progressPct: number;
      rewardMoney: number;
      targetPos: { x: number; z: number };
    } | null;
  } {
    const courierState = this.activeOrder
      ? (() => {
          const tp = this.activeOrder.phase === 'pickup' ? this.activeOrder.pickupPos : this.activeOrder.destPos;
          return {
            phase: this.activeOrder.phase,
            itemLabel: this.activeOrder.itemLabel,
            pickupLabel: this.activeOrder.pickupLabel,
            destLabel: this.activeOrder.destLabel,
            distanceM: Math.round(Math.hypot(tp.x - px, tp.z - pz)),
            timeRemainingSec: Math.ceil(this.activeOrder.timeRemainingSec),
            rewardMoney: this.activeOrder.rewardMoney,
            targetPos: tp,
          };
        })()
      : null;

    let heistState = null;
    if (this.activeHeistId && this.heistPhase) {
      const h = this.heists.find((item) => item.id === this.activeHeistId);
      if (h) {
        heistState = {
          heistId: h.id,
          title: h.title,
          phase: this.heistPhase,
          progressPct: Math.round(Math.min(100, (this.heistProgress / h.crackDurationSec) * 100)),
          escapeDistM: Math.round(Math.hypot(px - h.x, pz - h.z)),
          escapeRequiredM: h.escapeRequiredM,
          lootMoney: h.lootMoney,
          targetPos: { x: h.x, z: h.z },
        };
      }
    }

    let gangState = null;
    for (const g of this.gangs) {
      const d = Math.hypot(px - g.x, pz - g.z);
      if (this.activeGangId === g.id) {
        gangState = {
          gangId: g.id,
          name: g.name,
          colorHex: g.colorHex,
          phase: 'raiding' as const,
          progressPct: Math.round(Math.min(100, (this.gangRaidProgress / g.raidDurationSec) * 100)),
          rewardMoney: g.rewardMoney,
          targetPos: { x: g.x, z: g.z },
        };
        break;
      }
      const cd = Math.max(0, Math.ceil(((save.gangCooldowns?.[g.id] ?? 0) - Date.now()) / 1000));
      if (d <= g.radius && cd === 0) {
        gangState = {
          gangId: g.id,
          name: g.name,
          colorHex: g.colorHex,
          phase: 'inside' as const,
          progressPct: 0,
          rewardMoney: g.rewardMoney,
          targetPos: { x: g.x, z: g.z },
        };
      }
    }

    return { courierState, heistState, gangState };
  }

  public findInteraction(
    px: number,
    pz: number,
    onBike: boolean,
    save: SaveData
  ): InteractionPrompt | null {
    const now = Date.now();

    // Car exit prompt while driving
    const activeCar = this.getActiveCar();
    if (activeCar) {
      return {
        id: `car_exit_${activeCar.id}`,
        type: 'car_toggle',
        title: activeCar.name,
        subtitle: 'İnmek için yavaşla ve E tuşuna bas',
        actionLabel: 'Araçtan İn',
        carId: activeCar.id,
      };
    }

    // Active courier pickup/deliver prompt has top priority
    if (this.activeOrder) {
      if (this.activeOrder.phase === 'pickup') {
        const d = Math.hypot(px - this.activeOrder.pickupPos.x, pz - this.activeOrder.pickupPos.z);
        if (d <= 4.4) {
          return {
            id: 'courier_pickup_prompt',
            type: 'courier_pickup',
            title: this.activeOrder.pickupLabel,
            subtitle: `${this.activeOrder.itemLabel} paketini teslim al`,
            actionLabel: 'Paketi Al',
          };
        }
      } else {
        const d = Math.hypot(px - this.activeOrder.destPos.x, pz - this.activeOrder.destPos.z);
        if (d <= 4.8) {
          return {
            id: 'courier_deliver_prompt',
            type: 'courier_deliver',
            title: this.activeOrder.destLabel,
            subtitle: `${this.activeOrder.itemLabel} teslim (+${this.activeOrder.rewardMoney} ₺)`,
            actionLabel: 'Teslim Et',
          };
        }
      }
    }

    // Courier dispatch hub prompt
    if (Math.hypot(px - COURIER_HUB_POS.x, pz - COURIER_HUB_POS.z) <= 3.2) {
      return {
        id: 'courier_hub_prompt',
        type: 'courier_hub',
        title: 'Kurye Merkezi',
        subtitle: this.activeOrder
          ? `Aktif sipariş: ${this.activeOrder.itemLabel}`
          : this.courierCooldown > 0
          ? `Yeni sipariş için ${Math.ceil(this.courierCooldown)} sn`
          : 'Paket al ve müşteriye teslim et (+340..590 ₺)',
        actionLabel: this.activeOrder ? 'Siparişi İptal Et' : 'Sipariş Al',
      };
    }

    // Heist targets (foot preferred, allow approach)
    if (!onBike) {
      for (const h of this.heists) {
        const d = Math.hypot(px - h.x, pz - h.z);
        if (d <= 2.9 && this.activeHeistId !== h.id) {
          const cd = Math.max(0, Math.ceil(((save.heistCooldowns?.[h.id] ?? 0) - now) / 1000));
          return {
            id: `heist_${h.id}`,
            type: 'heist_target',
            title: h.title,
            subtitle: cd > 0 ? `Kilitli (${cd} sn)` : `${h.subtitle} (+${h.lootMoney} ₺)`,
            actionLabel: cd > 0 ? 'Bekleniyor' : 'Kasayı Zorla',
            heistId: h.id,
          };
        }
      }
    }

    // Gang raid crate
    for (const g of this.gangs) {
      const d = Math.hypot(px - g.x, pz - g.z);
      if (d <= 3.4 && this.activeGangId !== g.id) {
        const cd = Math.max(0, Math.ceil(((save.gangCooldowns?.[g.id] ?? 0) - now) / 1000));
        return {
          id: `gang_${g.id}`,
          type: 'gang_raid',
          title: `${g.name} Bölgesi`,
          subtitle: cd > 0 ? `Toparlanıyor (${cd} sn)` : `Baskın yap ve malzemeleri al (+${g.rewardMoney} ₺)`,
          actionLabel: cd > 0 ? 'Bekleniyor' : 'Baskın Başlat',
          gangId: g.id,
        };
      }
    }

    // Nearest parked car enter prompt (on foot)
    if (!onBike) {
      for (const c of this.cars) {
        if (Math.hypot(px - c.x, pz - c.z) <= 3.6) {
          return {
            id: `car_enter_${c.id}`,
            type: 'car_toggle',
            title: c.name,
            subtitle: 'Sürülebilir mahalle aracı',
            actionLabel: 'Araca Bin',
            carId: c.id,
          };
        }
      }
    }

    return null;
  }

  public update(
    dt: number,
    px: number,
    pz: number,
    timeOfDay: number,
    headlightOn: boolean,
    input: InputState,
    save: SaveData,
    defneOnBike: boolean,
    setDefnePosition: (x: number, z: number, rotY?: number) => void,
    defneRig: CharacterRig | null,
    callbacks: {
      onNotify: (text: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
      onHeistComplete: (heistId: string, title: string, lootMoney: number, rewardXp: number, cooldownSec: number) => void;
      onHeistCancel: (message: string) => void;
      onGangRaidComplete: (gangId: string, name: string, rewardMoney: number, rewardXp: number, cooldownSec: number) => void;
      onGangRaidCancel: (message: string) => void;
      onCourierTimeout: () => void;
    }
  ): WorldSystemsResult {
    this.pulseTime += dt;

    // --- 1. COURIER TIMER & BEACON ---
    if (this.courierCooldown > 0) {
      this.courierCooldown = Math.max(0, this.courierCooldown - dt);
    }
    if (this.activeOrder) {
      this.activeOrder.timeRemainingSec = Math.max(0, this.activeOrder.timeRemainingSec - dt);
      const tp = this.activeOrder.phase === 'pickup' ? this.activeOrder.pickupPos : this.activeOrder.destPos;
      this.deliveryBeacon.visible = true;
      this.deliveryBeacon.position.set(tp.x, groundHeightAt(tp.x, tp.z), tp.z);
      this.deliveryBeacon.rotation.y += dt * 1.1;
      if (this.activeOrder.timeRemainingSec <= 0) {
        this.activeOrder = null;
        this.parcelMesh.visible = false;
        this.deliveryBeacon.visible = false;
        this.courierCooldown = 16;
        callbacks.onCourierTimeout();
      }
    } else {
      this.deliveryBeacon.visible = false;
    }
    this.hubRing.rotation.z = this.pulseTime * 0.45;

    // --- 2. HEIST STATE MACHINE ---
    const now = Date.now();
    for (const h of this.heists) {
      const cd = Math.max(0, ((save.heistCooldowns?.[h.id] ?? 0) - now) / 1000);
      if (cd > 0) {
        _tmpBoxColor.setHex(0x64748b);
      } else if (this.activeHeistId === h.id) {
        _tmpBoxColor.setHex(Math.sin(this.pulseTime * 12) > 0 ? 0xef4444 : 0xfacc15);
      } else {
        _tmpBoxColor.setHex(0xef4444);
      }
      h.ledMat.color.copy(_tmpBoxColor);
      h.ledMat.emissive.copy(_tmpBoxColor);
      h.ring.visible = cd <= 0;
    }

    if (this.activeHeistId && this.heistPhase) {
      const h = this.heists.find((item) => item.id === this.activeHeistId);
      if (!h) {
        this.activeHeistId = null;
        this.heistPhase = null;
      } else {
        const d = Math.hypot(px - h.x, pz - h.z);
        if (this.heistPhase === 'cracking') {
          if (d > 4.2) {
            this.activeHeistId = null;
            this.heistPhase = null;
            this.heistProgress = 0;
            callbacks.onHeistCancel('Kasadan uzaklaştığın için soygun yarıda kaldı!');
          } else {
            this.heistProgress += dt;
            if (this.heistProgress >= h.crackDurationSec) {
              this.heistPhase = 'escape';
              callbacks.onNotify(`Kasa açıldı! Zabıtaya yakalanmadan en az ${h.escapeRequiredM}m uzaklaş!`, 'warn');
            }
          }
        } else if (this.heistPhase === 'escape') {
          if (d >= h.escapeRequiredM) {
            const doneId = h.id;
            const doneTitle = h.title;
            const doneLoot = h.lootMoney;
            const doneXp = h.rewardXp;
            const doneCd = h.cooldownSec;
            this.activeHeistId = null;
            this.heistPhase = null;
            this.heistProgress = 0;
            callbacks.onHeistComplete(doneId, doneTitle, doneLoot, doneXp, doneCd);
          }
        }
      }
    }

    // --- 3. GANG TERRITORIES & PATROL NPCs ---
    for (const g of this.gangs) {
      const distPlayer = Math.hypot(px - g.x, pz - g.z);
      const cd = Math.max(0, ((save.gangCooldowns?.[g.id] ?? 0) - now) / 1000);
      g.ringMat.opacity = cd > 0 ? 0.14 : this.activeGangId === g.id ? 0.52 + Math.sin(this.pulseTime * 6) * 0.12 : 0.34;
      g.crateMesh.visible = cd <= 0;

      // Distance-culled member visibility & animation to preserve mobile FPS
      const isVisible = distPlayer < 110;
      const shouldAnimate = distPlayer < 62;
      for (const m of g.members) {
        m.rig.root.visible = isVisible;
        if (!isVisible) continue;
        m.angle += dt * m.speed * m.dir;
        m.x = g.x + Math.cos(m.angle) * m.orbitR;
        m.z = g.z + Math.sin(m.angle) * m.orbitR;
        m.rotY = Math.atan2(-Math.sin(m.angle) * m.dir, Math.cos(m.angle) * m.dir);
        m.rig.root.position.set(m.x, groundHeightAt(m.x, m.z) + 0.08, m.z);
        m.rig.root.rotation.y = m.rotY;
        if (shouldAnimate) {
          m.rig.animate(dt, this.activeGangId === g.id ? 'guard' : 'walk', 0.72, 0, 0);
        }
      }

      if (this.activeGangId === g.id) {
        if (distPlayer > g.radius + 2.0) {
          this.activeGangId = null;
          this.gangRaidProgress = 0;
          callbacks.onGangRaidCancel(`${g.name} bölgesinden çıktığın için baskın iptal oldu.`);
        } else {
          this.gangRaidProgress += dt;
          if (this.gangRaidProgress >= g.raidDurationSec) {
            this.activeGangId = null;
            this.gangRaidProgress = 0;
            callbacks.onGangRaidComplete(g.id, g.name, g.rewardMoney, g.rewardXp, g.cooldownSec);
          }
        }
      }
    }

    // --- 4. DEFNE'S TIME-BASED DAILY ROUTINE (smooth walk, no teleport) ---
    const routine = getDefneRoutineForTime(timeOfDay);
    this.defneLabel = routine.label;
    if (!this.defneInitialized) {
      this.defneX = routine.x;
      this.defneZ = routine.z;
      this.defneRotY = routine.rotY;
      this.defneInitialized = true;
      if (!defneOnBike) {
        setDefnePosition(this.defneX, this.defneZ, this.defneRotY);
      }
    } else if (!defneOnBike) {
      const dx = routine.x - this.defneX;
      const dz = routine.z - this.defneZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.45) {
        const walkSpd = 2.6;
        const step = Math.min(dist, walkSpd * dt);
        this.defneX += (dx / dist) * step;
        this.defneZ += (dz / dist) * step;
        this.defneRotY = Math.atan2(dx, dz);
        setDefnePosition(this.defneX, this.defneZ, this.defneRotY);
        if (defneRig && Math.hypot(this.defneX - px, this.defneZ - pz) < 62) {
          defneRig.animate(dt, 'walk', 0.78, 0, 0);
        }
      } else {
        this.defneRotY = routine.rotY;
        setDefnePosition(this.defneX, this.defneZ, this.defneRotY);
      }
    }

    // --- 5. PEACEFUL PATROLLING ZABITA ---
    for (const z of this.patrolZabitas) {
      const wp = z.waypoints[z.wpIndex % z.waypoints.length];
      if (z.idleTimer > 0) {
        z.idleTimer -= dt;
        if (Math.hypot(z.x - px, z.z - pz) < 62) {
          z.rig.animate(dt, 'idle', 0, 0, 0);
        }
        continue;
      }
      const dx = wp.x - z.x;
      const dz = wp.z - z.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.9) {
        z.wpIndex = (z.wpIndex + 1) % z.waypoints.length;
        z.idleTimer = 1.6;
      } else {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - z.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        z.rotY += diff * Math.min(1, dt * 4.5);
        z.x += Math.sin(z.rotY) * z.speed * dt;
        z.z += Math.cos(z.rotY) * z.speed * dt;
        const distZ = Math.hypot(z.x - px, z.z - pz);
        z.rig.root.visible = distZ < 110;
        if (distZ < 110) {
          const resolved = resolveCircleAABB(z.x, z.z, 0.42, this.colliders);
          z.x = resolved.x;
          z.z = resolved.z;
          z.rig.root.position.set(z.x, groundHeightAt(z.x, z.z) + 0.08, z.z);
          z.rig.root.rotation.y = z.rotY;
          if (distZ < 62) {
            z.rig.animate(dt, 'walk', 0.72, 0, 0);
          }
        }
      }
    }

    // --- 6. DRIVABLE CARS ---
    let activeCarPos: WorldSystemsResult['activeCarPos'] = null;
    for (const c of this.cars) {
      const isDriven = c.id === this.activeCarId;
      let braking = false;
      let reversing = false;

      if (isDriven) {
        const throttleAmt = input.throttle ? 1 : Math.max(0, input.moveY);
        const brakeAmt = input.brake ? 1 : Math.max(0, -input.moveY);
        const steerInput = -input.moveX;

        const targetSteer = steerInput * 0.56;
        c.steerAngle += (targetSteer - c.steerAngle) * Math.min(1, dt * 8.5);

        if (throttleAmt > 0.05) {
          c.speed = Math.min(c.maxSpeed, c.speed + c.accel * throttleAmt * dt);
        } else if (brakeAmt > 0.05) {
          if (c.speed > 0.5) {
            c.speed = Math.max(0, c.speed - c.brakeDecel * brakeAmt * dt);
            braking = true;
          } else {
            c.speed = Math.max(-7.5, c.speed - c.accel * 0.55 * brakeAmt * dt);
            reversing = true;
          }
        } else {
          // Natural rolling resistance
          c.speed *= Math.max(0, 1 - dt * 1.9);
          if (Math.abs(c.speed) < 0.08) c.speed = 0;
        }

        if (Math.abs(c.speed) > 0.25) {
          const speedFactor = Math.min(1, Math.abs(c.speed) / 6.0);
          const dirSign = c.speed >= 0 ? 1 : -1;
          c.rotY += c.steerAngle * 2.15 * speedFactor * dirSign * dt;
        }

        const nextX = c.x + Math.sin(c.rotY) * c.speed * dt;
        const nextZ = c.z + Math.cos(c.rotY) * c.speed * dt;
        const hit = resolveCircleAABB(nextX, nextZ, c.radius, this.colliders);
        if (hit.hit) {
          c.speed *= 0.35;
        }
        c.x = hit.x;
        c.z = hit.z;
        c.y = groundHeightAt(c.x, c.z);
        c.wheelSpin += (c.speed * dt) / 0.34;
        activeCarPos = { x: c.x, y: c.y, z: c.z, rotY: c.rotY, speed: c.speed };
      } else {
        c.speed = 0;
      }

      c.root.position.set(c.x, c.y, c.z);
      c.root.rotation.y = c.rotY;
      for (const p of c.frontWheelPivots) {
        p.rotation.y = c.steerAngle;
      }
      for (const w of c.wheels) {
        w.rotation.x = c.wheelSpin;
      }
      for (const m of c.headlightMats) {
        m.emissiveIntensity = isDriven && headlightOn ? 2.2 : 0.25;
      }
      for (const m of c.brakeLightMats) {
        m.emissiveIntensity = braking ? 2.4 : isDriven && headlightOn ? 0.8 : 0.2;
      }
      for (const m of c.reverseLightMats) {
        m.emissiveIntensity = reversing ? 1.9 : 0;
      }
    }

    // --- 7. REACTIVE GROUND PIGEONS ---
    for (const p of this.pigeons) {
      const distP = Math.hypot(p.x - px, p.z - pz);
      const visible = distP < 58 || p.state === 'flight';
      p.root.visible = visible;
      if (!visible || (distP > 44 && p.state === 'ground')) continue;

      p.phase += dt * (p.state === 'flight' ? 22 : 5.5);
      if (p.scaredTimer > 0) p.scaredTimer = Math.max(0, p.scaredTimer - dt);

      if (p.state === 'ground') {
        if (distP < 4.5 && p.scaredTimer <= 0) {
          p.state = 'flight';
          p.scaredTimer = 3.2;
          const awayAngle = Math.atan2(p.x - px, p.z - pz) + (Math.random() - 0.5) * 0.5;
          p.vx = Math.sin(awayAngle) * 5.2;
          p.vz = Math.cos(awayAngle) * 5.2;
          p.vy = 2.8 + Math.random() * 1.1;
          p.rotY = awayAngle;
        } else {
          p.head.rotation.x = Math.max(0, Math.sin(p.phase)) * 0.55;
          p.leftWing.rotation.z = 0;
          p.rightWing.rotation.z = 0;
        }
      } else {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.y += p.vy * dt;
        if (p.scaredTimer > 1.2) {
          p.vy -= dt * 0.8;
        } else {
          // Glide gently back toward home
          const hx = p.homeX - p.x;
          const hz = p.homeZ - p.z;
          const hd = Math.hypot(hx, hz);
          if (hd > 0.6) {
            p.vx += ((hx / hd) * 4.2 - p.vx) * Math.min(1, dt * 2.5);
            p.vz += ((hz / hd) * 4.2 - p.vz) * Math.min(1, dt * 2.5);
            p.rotY = Math.atan2(p.vx, p.vz);
          }
          const gy = groundHeightAt(p.x, p.z) + 0.04;
          p.vy = Math.max(-2.2, (gy - p.y) * 1.8);
          if (p.y <= gy + 0.06 && hd < 2.0) {
            p.y = gy;
            p.state = 'ground';
            p.vx = 0;
            p.vy = 0;
            p.vz = 0;
          }
        }
        const flap = Math.sin(p.phase) * 0.9;
        p.leftWing.rotation.z = flap;
        p.rightWing.rotation.z = -flap;
        p.head.rotation.x = 0;
      }

      p.root.position.set(p.x, p.y, p.z);
      p.root.rotation.y = p.rotY;
    }

    // Redundant per-tick findInteraction removed — GameEngine calls findInteraction() once per tick directly
    return { interaction: null, activeCarPos };
  }

  public dispose(): void {
    this.parcelTex.dispose();
    this.hubSignTex.dispose();
    for (const t of this.extraTextures) t.dispose();
    const rigRoots = new Set<THREE.Object3D>();
    for (const g of this.gangs) {
      for (const m of g.members) {
        rigRoots.add(m.rig.root);
        m.rig.dispose();
      }
    }
    for (const z of this.patrolZabitas) {
      rigRoots.add(z.rig.root);
      z.rig.dispose();
    }
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const disposeSubtree = (obj: THREE.Object3D): void => {
      if (rigRoots.has(obj)) return;
      if (obj instanceof THREE.Mesh) {
        if (!disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
      for (const child of obj.children) disposeSubtree(child);
    };
    disposeSubtree(this.root);
    disposeSubtree(this.parcelMesh);
  }
}
