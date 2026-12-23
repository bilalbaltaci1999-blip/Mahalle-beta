import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DEFAULT_BIKE_MODS, MOTORCYCLES } from './config';
import { buildMotorcycleModel, MotorcycleRig } from './models';
import { BikeMods, GarageCameraPreset, GarageTheme, SaveData } from './types';

interface PadTransform {
  x: number;
  z: number;
  rotY: number;
}

export interface GarageStageBounds {
  centerXRatio: number;
  centerYRatio: number;
  widthRatio: number;
  heightRatio: number;
}

const OUTER_PADS: PadTransform[] = [
  { x: -7.8, z: -2.0, rotY: 0.92 },
  { x: -6.8, z: -3.9, rotY: 0.72 },
  { x: -5.3, z: -5.4, rotY: 0.52 },
  { x: -3.5, z: -6.3, rotY: 0.34 },
  { x: -1.6, z: -6.8, rotY: 0.16 },
  { x: 0.3, z: -6.9, rotY: -0.02 },
  { x: 2.2, z: -6.6, rotY: -0.2 },
  { x: 4.0, z: -6.0, rotY: -0.38 },
  { x: 5.7, z: -5.0, rotY: -0.58 },
  { x: 7.0, z: -3.5, rotY: -0.78 },
  { x: 8.0, z: -1.6, rotY: -0.98 },
  { x: 8.3, z: 0.5, rotY: -1.16 },
];

function createShowroomFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#252b36';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle matte epoxy concrete micro-grain
    for (let i = 0; i < 1600; i++) {
      const x = (i * 197) % 512;
      const y = (i * 331) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(x, y, 3, 3);
    }

    // Large architectural porcelain tile seams (2x2 per repeat)
    ctx.strokeStyle = 'rgba(12, 16, 24, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 509, 509);
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.moveTo(0, 256);
    ctx.lineTo(512, 256);
    ctx.stroke();

    // Subtle inner tile highlight edge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(4, 4, 248, 248);
    ctx.strokeRect(260, 4, 248, 248);
    ctx.strokeRect(4, 260, 248, 248);
    ctx.strokeRect(260, 260, 248, 248);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 8);
  return tex;
}

function createBannerSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 1024, 256);

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 1000, 232);

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(36, 44, 14, 168);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 58px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 76, 102);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 28px sans-serif';
    ctx.fillText(subtitle, 78, 174);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSpecPosterTexture(title: string, lines: string[], accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 384, 512);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 384, 22);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 364, 492);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(title, 32, 92);

    ctx.fillStyle = accent;
    ctx.fillRect(32, 114, 96, 5);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 24px sans-serif';
    lines.forEach((line, idx) => {
      ctx.fillText(line, 32, 176 + idx * 52);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class GarageShowroom {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public autoRotate = false;

  private isSoftwareGl: boolean;
  private bikesById = new Map<string, MotorcycleRig>();
  private heroBikeId: string;
  private currentTheme: GarageTheme;

  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;

  private floorMat!: THREE.MeshStandardMaterial;
  private wallMat!: THREE.MeshStandardMaterial;
  private trimMat!: THREE.MeshStandardMaterial;
  private turntableRingMat!: THREE.MeshStandardMaterial;
  private ceilingLightMat!: THREE.MeshStandardMaterial;

  private ownedTextures: THREE.Texture[] = [];
  private envTex: THREE.Texture | null = null;
  private ownsEnvTex = false;

  // Camera orbit state
  private yaw = 0.62;
  private targetYaw = 0.62;
  private pitch = 0.2;
  private targetPitch = 0.2;
  private distance = 2.95;
  private targetDistance = 2.95;

  private readonly lookTarget = new THREE.Vector3(0, 0.62, 0);
  private stageBounds: GarageStageBounds = {
    centerXRatio: 0.5,
    centerYRatio: 0.48,
    widthRatio: 0.9,
    heightRatio: 0.65,
  };
  private lastOffsetKey = '';
  private previewSmokePool: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    scale: number;
  }> = [];
  private previewFlameTimer = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean,
    contactTex: THREE.Texture,
    aspect: number,
    saveData: SaveData,
    initialBikeId: string,
    initialMods: BikeMods,
    sharedEnvTex?: THREE.Texture | null
  ) {
    this.isSoftwareGl = isSoftwareGl;
    this.heroBikeId = initialBikeId;
    this.currentTheme = saveData.garageTheme;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x161b24);
    this.scene.fog = new THREE.Fog(0x161b24, 15, 32);

    this.camera = new THREE.PerspectiveCamera(44, Math.max(0.4, aspect), 0.12, 60);

    if (sharedEnvTex) {
      this.envTex = sharedEnvTex;
      this.scene.environment = sharedEnvTex;
      this.scene.environmentIntensity = 0.68;
      this.ownsEnvTex = false;
    } else {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene.environment = this.envTex;
        this.scene.environmentIntensity = 0.68;
        this.ownsEnvTex = true;
        pmrem.dispose();
      } catch {
        this.envTex = null;
      }
    }

    this.buildArchitecture();
    this.buildLighting();
    this.buildAllBikes(contactTex, saveData, initialBikeId, initialMods);
    this.applyTheme(saveData.garageTheme);
    this.update(0.016, aspect);
  }

  private buildArchitecture(): void {
    const floorTex = createShowroomFloorTexture();
    this.ownedTextures.push(floorTex);

    this.floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.1,
    });
    this.wallMat = new THREE.MeshStandardMaterial({
      color: 0x222938,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.55,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0x0f141e,
      roughness: 0.88,
      metalness: 0.08,
    });
    this.ceilingLightMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 1.55,
      roughness: 0.25,
    });

    const roomW = 22;
    const roomD = 19;
    const roomH = 4.9;

    // Floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Ceiling
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = roomH;
    this.scene.add(ceiling);

    // Ceiling structural ribs + recessed LED light panels
    for (let z = -5.2; z <= 3.6; z += 4.4) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.6, 0.24, 0.35), ceilingMat);
      beam.position.set(0, roomH - 0.12, z);
      this.scene.add(beam);
    }

    const panelCoords: Array<[number, number, number, number]> = [
      [0, -0.4, 3.6, 1.3],
      [-4.6, -2.5, 2.4, 0.9],
      [4.6, -2.5, 2.4, 0.9],
    ];
    for (const [px, pz, pw, pd] of panelCoords) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.16, 0.08, pd + 0.16), this.trimMat);
      housing.position.set(px, roomH - 0.06, pz);
      this.scene.add(housing);

      const diffuser = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), this.ceilingLightMat);
      diffuser.rotation.x = Math.PI / 2;
      diffuser.position.set(px, roomH - 0.11, pz);
      this.scene.add(diffuser);
    }

    // Perimeter walls (inward facing)
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomH), this.wallMat);
    backWall.position.set(0, roomH / 2, -roomD / 2);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomH), this.wallMat);
    frontWall.rotation.y = Math.PI;
    frontWall.position.set(0, roomH / 2, roomD / 2);
    this.scene.add(frontWall);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(roomD, roomH), this.wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-roomW / 2, roomH / 2, 0);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(roomD, roomH), this.wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(roomW / 2, roomH / 2, 0);
    this.scene.add(rightWall);

    // Baseboard & architectural dado rail around perimeter
    const wallSpecs: Array<[number, number, number, number, number]> = [
      [0, -roomD / 2 + 0.04, roomW, 0.16, 0.08],
      [0, roomD / 2 - 0.04, roomW, 0.16, 0.08],
      [-roomW / 2 + 0.04, 0, 0.08, 0.16, roomD],
      [roomW / 2 - 0.04, 0, 0.08, 0.16, roomD],
    ];
    for (const [wx, wz, ww, wh, wd] of wallSpecs) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), this.trimMat);
      base.position.set(wx, wh / 2, wz);
      this.scene.add(base);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.07, wd), this.trimMat);
      rail.position.set(wx, 1.15, wz);
      this.scene.add(rail);
    }

    // Corner columns
    const colPositions: Array<[number, number]> = [
      [-roomW / 2 + 0.25, -roomD / 2 + 0.25],
      [roomW / 2 - 0.25, -roomD / 2 + 0.25],
      [-roomW / 2 + 0.25, roomD / 2 - 0.25],
      [roomW / 2 - 0.25, roomD / 2 - 0.25],
    ];
    for (const [cx, cz] of colPositions) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, roomH, 0.5), this.trimMat);
      col.position.set(cx, roomH / 2, cz);
      this.scene.add(col);
    }

    // Illuminated Showroom Back Wall Header Sign
    const bannerTex = createBannerSignTexture(
      'MAHALLE SİMÜLATÖR GALERİ',
      '13 ÖZEL MOTOSİKLET · SERVİS & MODİFİYE'
    );
    this.ownedTextures.push(bannerTex);
    const signFrame = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.38, 0.12), this.trimMat);
    signFrame.position.set(0, 3.25, -roomD / 2 + 0.08);
    this.scene.add(signFrame);

    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.24),
      new THREE.MeshStandardMaterial({
        map: bannerTex,
        emissiveMap: bannerTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.35,
        roughness: 0.35,
      })
    );
    signFace.position.set(0, 3.25, -roomD / 2 + 0.15);
    this.scene.add(signFace);

    // Spec/Showroom Wall Posters (left & right of main sign)
    const leftPosterTex = createSpecPosterTexture(
      'SCOOTER & ŞEHİR',
      ['Mondial 50 ZNU', 'Kuba Blueberry 50', 'Yamaha YBR 125', 'Honda PCX 125', 'Yamaha NMAX 155'],
      '#38bdf8'
    );
    const rightPosterTex = createSpecPosterTexture(
      'SPORT & NAKED',
      ['Yamaha R25', 'KTM Duke 390', 'BMW S 1000 RR', 'Özel Amortisör', 'Performans Ayarı'],
      '#f59e0b'
    );
    this.ownedTextures.push(leftPosterTex, rightPosterTex);

    const posterSpecs: Array<[number, THREE.CanvasTexture]> = [
      [-5.6, leftPosterTex],
      [5.6, rightPosterTex],
    ];
    for (const [px, ptex] of posterSpecs) {
      const pFrame = new THREE.Mesh(new THREE.BoxGeometry(1.58, 2.08, 0.08), this.trimMat);
      pFrame.position.set(px, 2.45, -roomD / 2 + 0.06);
      this.scene.add(pFrame);

      const pFace = new THREE.Mesh(
        new THREE.PlaneGeometry(1.46, 1.94),
        new THREE.MeshStandardMaterial({ map: ptex, roughness: 0.42 })
      );
      pFace.position.set(px, 2.45, -roomD / 2 + 0.11);
      this.scene.add(pFace);
    }

    // Subtle Side Wall Workshop Decor (Tool Cabinet on Left Wall, Spare Tires Rack on Right Wall)
    const cabinetMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.35 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.65 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.05 });

    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, 2.0), cabinetMat);
    cabinet.position.set(-roomW / 2 + 0.4, 0.575, 4.6);
    this.scene.add(cabinet);
    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 2.06), darkSteelMat);
    benchTop.position.set(-roomW / 2 + 0.4, 1.18, 4.6);
    this.scene.add(benchTop);

    // Display tire rack on right wall
    const rackGroup = new THREE.Group();
    rackGroup.position.set(roomW / 2 - 0.38, 1.55, 4.6);
    const rackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8), darkSteelMat);
    rackBar.rotation.x = Math.PI / 2;
    rackGroup.add(rackBar);
    for (let z = -0.6; z <= 0.6; z += 0.4) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.085, 10, 20), rubberMat);
      tire.rotation.y = Math.PI / 2;
      tire.position.set(-0.08, -0.06, z);
      rackGroup.add(tire);
    }
    this.scene.add(rackGroup);

    // Central Hero Turntable Pedestal (top y = 0.075)
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.28,
      metalness: 0.55,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.68, 0.075, 48), pedestalMat);
    pedestal.position.set(0, 0.0375, 0);
    pedestal.receiveShadow = true;
    this.scene.add(pedestal);

    this.turntableRingMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    });
    const turntableRing = new THREE.Mesh(
      new THREE.RingGeometry(1.51, 1.56, 48),
      this.turntableRingMat
    );
    turntableRing.rotation.x = -Math.PI / 2;
    turntableRing.position.set(0, 0.077, 0);
    this.scene.add(turntableRing);

    // 7 Outer Exhibition Pads (top y = 0.045)
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x171e2b,
      roughness: 0.42,
      metalness: 0.38,
    });
    const padRingMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.18,
      roughness: 0.4,
    });
    const padBaseGeo = new THREE.CylinderGeometry(1.22, 1.3, 0.045, 32);
    const padTrimGeo = new THREE.RingGeometry(1.18, 1.22, 32);
    for (const pad of OUTER_PADS) {
      const padBase = new THREE.Mesh(padBaseGeo, padMat);
      padBase.position.set(pad.x, 0.0225, pad.z);
      padBase.receiveShadow = true;
      this.scene.add(padBase);

      const padTrim = new THREE.Mesh(padTrimGeo, padRingMat);
      padTrim.rotation.x = -Math.PI / 2;
      padTrim.position.set(pad.x, 0.047, pad.z);
      this.scene.add(padTrim);
    }
  }

  private buildLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xe2e8f0, 0x334155, 0.72);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    this.keyLight.position.set(4.5, 6.2, 5.2);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(512, 512);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    const sd = 8;
    this.keyLight.shadow.camera.left = -sd;
    this.keyLight.shadow.camera.right = sd;
    this.keyLight.shadow.camera.top = sd;
    this.keyLight.shadow.camera.bottom = -sd;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xbae6fd, 0.72);
    this.rimLight.position.set(-5.0, 4.2, -5.5);
    this.scene.add(this.rimLight);

    // Fast, crisp front fill light (replaces expensive RectAreaLight LTC shaders)
    this.fillLight = new THREE.DirectionalLight(0xf8fafc, 0.65);
    this.fillLight.position.set(2.5, 3.8, 6.2);
    this.scene.add(this.fillLight);
  }

  private buildAllBikes(
    contactTex: THREE.Texture,
    saveData: SaveData,
    heroBikeId: string,
    heroMods: BikeMods
  ): void {
    for (const spec of MOTORCYCLES) {
      const mods =
        spec.id === heroBikeId
          ? heroMods
          : saveData.bikeModsById[spec.id] ?? DEFAULT_BIKE_MODS(spec.defaultColor);
      const rig = buildMotorcycleModel(spec.bikeClass, mods, contactTex, false, spec.id);
      rig.root.traverse((obj) => {
        obj.userData.castsShadow = obj.castShadow;
      });
      rig.setLights(true, false, mods.headlightType === 'xenon');
      this.bikesById.set(spec.id, rig);
      this.scene.add(rig.root);
    }
    this.layoutBikes(heroBikeId);
  }

  private layoutBikes(heroBikeId: string): void {
    this.heroBikeId = heroBikeId;
    let padIdx = 0;
    for (const spec of MOTORCYCLES) {
      const rig = this.bikesById.get(spec.id);
      if (!rig) continue;
      const isHero = spec.id === heroBikeId;
      rig.root.traverse((obj) => {
        obj.castShadow = Boolean(obj.userData.castsShadow) && isHero && !this.isSoftwareGl;
      });
      if (isHero) {
        rig.root.position.set(0, 0.075, 0);
        rig.root.rotation.set(0, 0, 0);
        rig.chassisGroup.rotation.set(0, 0, 0);
        rig.forkGroup.rotation.y = 0.08;
      } else {
        const pad = OUTER_PADS[padIdx % OUTER_PADS.length];
        padIdx++;
        rig.root.position.set(pad.x, 0.045, pad.z);
        rig.root.rotation.set(0, pad.rotY, 0);
        rig.chassisGroup.rotation.set(0, 0, 0);
        rig.forkGroup.rotation.y = 0;
      }
    }
  }

  public setHeroBike(bikeId: string, mods: BikeMods, saveData: SaveData): void {
    if (this.heroBikeId !== bikeId) {
      // Restore previous hero bike to its saved mods before placing on outer pad
      const prevRig = this.bikesById.get(this.heroBikeId);
      const prevSpec = MOTORCYCLES.find((b) => b.id === this.heroBikeId);
      if (prevRig && prevSpec) {
        const saved = saveData.bikeModsById[prevSpec.id] ?? DEFAULT_BIKE_MODS(prevSpec.defaultColor);
        prevRig.applyMods(saved);
        prevRig.setLights(true, false, saved.headlightType === 'xenon');
      }
      this.layoutBikes(bikeId);
    }
    this.updateHeroMods(bikeId, mods);
  }

  public updateHeroMods(bikeId: string, mods: BikeMods): void {
    const rig = this.bikesById.get(bikeId);
    if (!rig) return;
    rig.applyMods(mods);
    rig.setLights(true, false, mods.headlightType === 'xenon');
    if (mods.underglowEnabled && mods.neonColor && mods.neonColor !== 'none') {
      this.turntableRingMat.color.set(mods.neonColor);
      this.turntableRingMat.emissive.set(mods.neonColor);
      this.turntableRingMat.emissiveIntensity = 1.25;
    } else {
      const themeHex = this.currentTheme === 'modern' ? 0x38bdf8 : this.currentTheme === 'industrial' ? 0xf97316 : 0xf59e0b;
      this.turntableRingMat.color.setHex(themeHex);
      this.turntableRingMat.emissive.setHex(themeHex);
      this.turntableRingMat.emissiveIntensity = 0.55;
    }
  }

  public applyTheme(theme: GarageTheme): void {
    this.currentTheme = theme;
    const bg = this.scene.background instanceof THREE.Color ? this.scene.background : new THREE.Color();
    this.scene.background = bg;
    if (theme === 'classic') {
      bg.setHex(0x282523);
      (this.scene.fog as THREE.Fog).color.setHex(0x282523);
      this.wallMat.color.setHex(0x3e3934);
      this.trimMat.color.setHex(0x57534e);
      this.floorMat.color.setHex(0xf3efe9);
      this.keyLight.color.setHex(0xfff5e4);
      this.keyLight.intensity = 1.48;
      this.rimLight.color.setHex(0xfde68a);
      this.hemiLight.intensity = 0.78;
      this.turntableRingMat.color.setHex(0xf59e0b);
      this.turntableRingMat.emissive.setHex(0xf59e0b);
      this.ceilingLightMat.emissive.setHex(0xfef3c7);
      this.fillLight.color.setHex(0xfff7ed);
    } else if (theme === 'modern') {
      bg.setHex(0x161d29);
      (this.scene.fog as THREE.Fog).color.setHex(0x161d29);
      this.wallMat.color.setHex(0x263142);
      this.trimMat.color.setHex(0x334155);
      this.floorMat.color.setHex(0xe2e8f0);
      this.keyLight.color.setHex(0xf8fafc);
      this.keyLight.intensity = 1.55;
      this.rimLight.color.setHex(0x7dd3fc);
      this.hemiLight.intensity = 0.76;
      this.turntableRingMat.color.setHex(0x38bdf8);
      this.turntableRingMat.emissive.setHex(0x38bdf8);
      this.ceilingLightMat.emissive.setHex(0xe0f2fe);
      this.fillLight.color.setHex(0xf0f9ff);
    } else {
      // industrial
      bg.setHex(0x141316);
      (this.scene.fog as THREE.Fog).color.setHex(0x141316);
      this.wallMat.color.setHex(0x1e2026);
      this.trimMat.color.setHex(0x27272a);
      this.floorMat.color.setHex(0xd6d3d1);
      this.keyLight.color.setHex(0xfdba74);
      this.keyLight.intensity = 1.42;
      this.rimLight.color.setHex(0x94a3b8);
      this.hemiLight.intensity = 0.62;
      this.turntableRingMat.color.setHex(0xf97316);
      this.turntableRingMat.emissive.setHex(0xf97316);
      this.ceilingLightMat.emissive.setHex(0xfed7aa);
      this.fillLight.color.setHex(0xffedd5);
    }
  }

  public getTheme(): GarageTheme {
    return this.currentTheme;
  }

  public dragOrbit(dx: number, dy: number): void {
    this.targetYaw -= dx * 0.0085;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.006, 0.08, 0.62);
  }

  public zoomBy(delta: number): void {
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + delta, 1.95, 4.35);
  }

  public setStageBounds(bounds: GarageStageBounds): void {
    this.stageBounds = {
      centerXRatio: THREE.MathUtils.clamp(bounds.centerXRatio, 0.12, 0.9),
      centerYRatio: THREE.MathUtils.clamp(bounds.centerYRatio, 0.12, 0.88),
      widthRatio: THREE.MathUtils.clamp(bounds.widthRatio, 0.18, 1),
      heightRatio: THREE.MathUtils.clamp(bounds.heightRatio, 0.18, 1),
    };
  }

  public setPreset(preset: GarageCameraPreset): void {
    if (preset === 'three_quarter') {
      this.targetYaw = 0.62;
      this.targetPitch = 0.2;
      this.targetDistance = 2.95;
    } else if (preset === 'front') {
      this.targetYaw = 0.05;
      this.targetPitch = 0.15;
      this.targetDistance = 2.65;
    } else if (preset === 'side') {
      this.targetYaw = Math.PI / 2;
      this.targetPitch = 0.12;
      this.targetDistance = 2.9;
    } else if (preset === 'cockpit') {
      this.targetYaw = Math.PI;
      this.targetPitch = 0.42;
      this.targetDistance = 1.95;
    } else {
      // rear (close, readable framing for license plate customization)
      this.targetYaw = Math.PI - 0.12;
      this.targetPitch = 0.14;
      this.targetDistance = 2.15;
    }
  }

  public toggleAutoRotate(): boolean {
    this.autoRotate = !this.autoRotate;
    return this.autoRotate;
  }

  public triggerSmokePreview(smokeColorHex: string, style: string): void {
    const heroRig = this.bikesById.get(this.heroBikeId);
    if (!heroRig) return;

    if (this.previewSmokePool.length === 0) {
      const geo = new THREE.SphereGeometry(0.11, 8, 6);
      for (let i = 0; i < 12; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xd1d5db,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false;
        this.scene.add(mesh);
        this.previewSmokePool.push({
          mesh,
          mat,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 0,
          maxLife: 1,
          scale: 1,
        });
      }
    }

    const parsedColor = new THREE.Color(smokeColorHex || '#d1d5db');
    const spread = style === 'drift_cloud' ? 1.55 : style === 'thick' ? 1.25 : 0.9;
    const baseScale = style === 'drift_cloud' ? 1.85 : style === 'thick' ? 1.45 : style === 'minimal' ? 0.65 : 1.0;

    // Emit behind rear wheel/exhaust tip of hero bike
    const originX = 0.24;
    const originY = 0.44;
    const originZ = -1.02;

    this.previewFlameTimer = 0.34;
    let spawned = 0;
    for (const p of this.previewSmokePool) {
      if (spawned >= (style === 'minimal' ? 3 : 8)) break;
      p.mat.color.copy(parsedColor);
      p.mat.opacity = style === 'minimal' ? 0.35 : 0.65;
      p.mesh.visible = true;
      p.mesh.position.set(
        originX + (Math.random() - 0.5) * 0.14,
        originY + (Math.random() - 0.5) * 0.08,
        originZ - spawned * 0.06
      );
      p.vx = (Math.random() - 0.5) * 0.45 * spread;
      p.vy = 0.42 + Math.random() * 0.38;
      p.vz = -(1.25 + Math.random() * 0.95);
      p.life = 0;
      p.maxLife = 0.72 + Math.random() * 0.55;
      p.scale = baseScale * (0.75 + Math.random() * 0.45);
      p.mesh.scale.setScalar(0.55 * p.scale);
      spawned++;
    }
  }

  public update(dt: number, aspect: number): void {
    const safeAspect = Math.max(0.42, aspect);
    const fullH = 1000;
    const fullW = Math.round(fullH * safeAspect);
    const stageCx = this.stageBounds.centerXRatio * fullW;
    const stageCy = this.stageBounds.centerYRatio * fullH;
    const offsetX = fullW * 0.5 - stageCx;
    const offsetY = fullH * 0.5 - stageCy;
    const offsetKey = `${fullW}:${Math.round(offsetX)}:${Math.round(offsetY)}`;

    if (Math.abs(this.camera.aspect - safeAspect) > 0.005 || this.lastOffsetKey !== offsetKey) {
      this.lastOffsetKey = offsetKey;
      this.camera.aspect = safeAspect;
      if (Math.abs(offsetX) > 2 || Math.abs(offsetY) > 2) {
        this.camera.setViewOffset(fullW, fullH, offsetX, offsetY, fullW, fullH);
      } else {
        this.camera.clearViewOffset();
      }
      this.camera.updateProjectionMatrix();
    }

    if (this.autoRotate) {
      this.targetYaw += dt * 0.42;
    }

    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 9, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 9, dt);
    this.distance = THREE.MathUtils.damp(this.distance, this.targetDistance, 9, dt);

    // Auto-fit entire hero motorcycle + pedestal cleanly inside the unobstructed stage rect
    const halfTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const stageWidthUnits = Math.max(0.24, this.stageBounds.widthRatio * safeAspect);
    const stageHeightUnits = Math.max(0.24, this.stageBounds.heightRatio);
    const minDistForHeight = 1.62 / (2 * halfTan * stageHeightUnits);
    const minDistForWidth = 2.65 / (2 * halfTan * stageWidthUnits);
    const fitScale = THREE.MathUtils.clamp(
      Math.max(minDistForHeight, minDistForWidth) / 2.95,
      1.0,
      3.8
    );
    const effDist = this.distance * fitScale;

    const horiz = Math.cos(this.pitch) * effDist;
    const camY = THREE.MathUtils.clamp(this.lookTarget.y + Math.sin(this.pitch) * effDist, 0.42, 4.35);
    const camX = THREE.MathUtils.clamp(Math.sin(this.yaw) * horiz, -9.6, 9.6);
    const camZ = THREE.MathUtils.clamp(Math.cos(this.yaw) * horiz, -8.2, 8.2);

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.lookTarget);

    const heroRig = this.bikesById.get(this.heroBikeId);
    if (heroRig) {
      const idleRpm = 0.14 + Math.sin(performance.now() * 0.0028) * 0.05;
      heroRig.updateDashboard(0, idleRpm, 0, 100, true, false, false);
      if (this.previewFlameTimer > 0) {
        this.previewFlameTimer = Math.max(0, this.previewFlameTimer - dt);
        heroRig.setBackfire(this.previewFlameTimer / 0.34);
      } else {
        heroRig.setBackfire(0);
      }
    }

    for (const p of this.previewSmokePool) {
      if (!p.mesh.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy += 0.25 * dt;
      p.mesh.scale.setScalar((0.55 + t * 2.15) * p.scale);
      p.mat.opacity = (1 - t) * 0.58;
    }
  }

  public dispose(): void {
    this.bikesById.forEach((rig) => rig.dispose());
    this.bikesById.clear();

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) geometries.add(mesh.geometry);
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m) materials.add(m);
        }
      }
    });

    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    this.ownedTextures.forEach((t) => t.dispose());
    this.ownedTextures = [];
    if (this.ownsEnvTex && this.envTex) {
      this.envTex.dispose();
    }
    this.envTex = null;
  }
}
