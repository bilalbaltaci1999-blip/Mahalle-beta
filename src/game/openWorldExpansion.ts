import * as THREE from 'three';
import { createShopSignTexture } from './textures';
import { batchStaticMeshes, StaticBatchResult } from './staticBatch';
import { AABB, InteractionPrompt, SaveData } from './types';

interface RegionalChunk {
  id: string;
  cx: number;
  cz: number;
  radius: number;
  group: THREE.Group;
  visible: boolean;
}

interface SecretCrateEntry {
  id: string;
  label: string;
  x: number;
  z: number;
  y: number;
  mesh: THREE.Group;
  glowMat: THREE.MeshStandardMaterial;
  beacon: THREE.Mesh;
}

interface ExpansionHotspot {
  x: number;
  z: number;
  radius: number;
  prompt: InteractionPrompt;
}

const CHUNK_LOAD_DIST = 250;
const CHUNK_UNLOAD_DIST = 278;

function makeWedgeGeometry(
  width: number,
  length: number,
  height: number,
  ascendTowardsNegZ: boolean
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const zLow = ascendTowardsNegZ ? hl : -hl;
  const zHigh = ascendTowardsNegZ ? -hl : hl;

  // 6 vertices of triangular prism wedge
  const positions = new Float32Array([
    // Top sloped face (2 tris)
    -hw, 0, zLow, hw, 0, zLow, hw, height, zHigh,
    -hw, 0, zLow, hw, height, zHigh, -hw, height, zHigh,
    // Back vertical face (2 tris)
    -hw, 0, zHigh, -hw, height, zHigh, hw, height, zHigh,
    -hw, 0, zHigh, hw, height, zHigh, hw, 0, zHigh,
    // Left triangular side
    -hw, 0, zLow, -hw, height, zHigh, -hw, 0, zHigh,
    // Right triangular side
    hw, 0, zLow, hw, 0, zHigh, hw, height, zHigh,
    // Bottom face (hidden on ground, omitted)
  ]);

  const uvs = new Float32Array([
    // Top sloped face
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
    // Back face
    0, 0, 0, 1, 1, 1,
    0, 0, 1, 1, 1, 0,
    // Left side
    0, 0, 1, 1, 1, 0,
    // Right side
    0, 0, 1, 0, 1, 1,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  // Ensure winding yields outward normals regardless of slope direction
  if (!ascendTowardsNegZ) {
    for (let i = 0; i < geo.attributes.position.count; i += 3) {
      const a = i + 1;
      const b = i + 2;
      for (const attr of [geo.attributes.position, geo.attributes.uv]) {
        const ax = attr.getX(a);
        const ay = attr.getY(a);
        const az = attr.getZ(a);
        attr.setXYZ(a, attr.getX(b), attr.getY(b), attr.getZ(b));
        attr.setXYZ(b, ax, ay, az);
      }
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createChevronRampTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2c313a';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle asphalt grit lines
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect((i * 47) % 256, (i * 83) % 512, 8, 2);
  }

  // Yellow side rails
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 18, 512);
  ctx.fillRect(238, 0, 18, 512);

  // Direction chevrons
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let y = 90; y < 480; y += 110) {
    ctx.beginPath();
    ctx.moveTo(56, y + 36);
    ctx.lineTo(128, y - 22);
    ctx.lineTo(200, y + 36);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class OpenWorldExpansion {
  public readonly root = new THREE.Group();
  private readonly chunks: RegionalChunk[] = [];
  private readonly hotspots: ExpansionHotspot[] = [];
  private readonly secretCrates: SecretCrateEntry[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly worldColliders: AABB[];
  private animTime = 0;
  private lastStreamX = 1e9;
  private lastStreamZ = 1e9;
  private readonly batches: StaticBatchResult[] = [];

  // Shared materials
  private matAsphalt: THREE.MeshStandardMaterial;
  private matDirt: THREE.MeshStandardMaterial;
  private matWhitePlaster: THREE.MeshStandardMaterial;
  private matCreamPlaster: THREE.MeshStandardMaterial;
  private matStoneWall: THREE.MeshStandardMaterial;
  private matTerracotta: THREE.MeshStandardMaterial;
  private matDarkWood: THREE.MeshStandardMaterial;
  private matShutterBlue: THREE.MeshStandardMaterial;
  private matShutterGreen: THREE.MeshStandardMaterial;
  private matSteelGray: THREE.MeshStandardMaterial;
  private matSteelDark: THREE.MeshStandardMaterial;
  private matGlass: THREE.MeshStandardMaterial;
  private matWater: THREE.MeshStandardMaterial;
  private matFoliageOlive: THREE.MeshStandardMaterial;
  private matFoliageCypress: THREE.MeshStandardMaterial;
  private matFoliagePine: THREE.MeshStandardMaterial;
  private matTrunk: THREE.MeshStandardMaterial;
  private matHay: THREE.MeshStandardMaterial;
  private matTire: THREE.MeshStandardMaterial;
  private matRedPaint: THREE.MeshStandardMaterial;
  private matBluePaint: THREE.MeshStandardMaterial;
  private matOrangePaint: THREE.MeshStandardMaterial;
  private matEmeraldPaint: THREE.MeshStandardMaterial;
  private matYellowPaint: THREE.MeshStandardMaterial;
  private matConcrete: THREE.MeshStandardMaterial;
  private matTravertine: THREE.MeshStandardMaterial;
  private matRamp: THREE.MeshStandardMaterial;
  private matCrateWood: THREE.MeshStandardMaterial;
  private matCrateGold: THREE.MeshStandardMaterial;
  private matBeacon: THREE.MeshBasicMaterial;
  private matHillEarth: THREE.MeshStandardMaterial;
  private matHillGreen: THREE.MeshStandardMaterial;
  private matLantern: THREE.MeshStandardMaterial;

  // Shared reusable geometries
  private geoUnitBox: THREE.BoxGeometry;
  private geoCyl8: THREE.CylinderGeometry;
  private geoCone8: THREE.ConeGeometry;
  private geoTorusTire: THREE.TorusGeometry;

  constructor(colliders: AABB[]) {
    this.worldColliders = colliders;
    this.root.name = 'OpenWorldExpansion';

    // Track reusable base geometries
    this.geoUnitBox = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    this.geoCyl8 = this.trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 8));
    this.geoCone8 = this.trackGeo(new THREE.ConeGeometry(0.7, 1, 8));
    this.geoTorusTire = this.trackGeo(new THREE.TorusGeometry(0.45, 0.22, 6, 12));

    // Shared PBR materials
    this.matAsphalt = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x343841,
        roughness: 0.92,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    this.matDirt = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9b7a54,
        roughness: 0.96,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    this.matWhitePlaster = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.88, metalness: 0.02 })
    );
    this.matCreamPlaster = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe6d6bc, roughness: 0.88, metalness: 0.02 })
    );
    this.matTravertine = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xdccbb2, roughness: 0.78, metalness: 0.04 })
    );
    this.matStoneWall = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8f887b, roughness: 0.94, metalness: 0.02 })
    );
    this.matTerracotta = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb65236, roughness: 0.82, metalness: 0.04 })
    );
    this.matDarkWood = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.86, metalness: 0.03 })
    );
    this.matShutterBlue = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2c6391, roughness: 0.75, metalness: 0.08 })
    );
    this.matShutterGreen = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2f6f52, roughness: 0.75, metalness: 0.08 })
    );
    this.matSteelGray = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6c7480, roughness: 0.56, metalness: 0.52 })
    );
    this.matSteelDark = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2f3540, roughness: 0.58, metalness: 0.45 })
    );
    this.matGlass = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        roughness: 0.14,
        metalness: 0.3,
        transparent: true,
        opacity: 0.62,
      })
    );
    this.matWater = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        roughness: 0.12,
        metalness: 0.18,
        emissive: 0x0369a1,
        emissiveIntensity: 0.25,
      })
    );
    this.matFoliageOlive = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x5c7248, roughness: 0.94, metalness: 0 })
    );
    this.matFoliageCypress = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2d4c32, roughness: 0.94, metalness: 0 })
    );
    this.matFoliagePine = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x355c3c, roughness: 0.92, metalness: 0 })
    );
    this.matTrunk = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x5e422c, roughness: 0.95, metalness: 0 })
    );
    this.matHay = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc9a54d, roughness: 0.98, metalness: 0 })
    );
    this.matTire = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.92, metalness: 0.05 })
    );
    this.matRedPaint = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.58, metalness: 0.22 })
    );
    this.matBluePaint = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.58, metalness: 0.28 })
    );
    this.matOrangePaint = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.56, metalness: 0.24 })
    );
    this.matEmeraldPaint = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.56, metalness: 0.24 })
    );
    this.matYellowPaint = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5, metalness: 0.2 })
    );
    this.matConcrete = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb4b8be, roughness: 0.9, metalness: 0.04 })
    );
    const rampTex = this.trackTex(createChevronRampTexture());
    this.matRamp = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: rampTex,
        roughness: 0.78,
        metalness: 0.08,
      })
    );
    this.matCrateWood = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x85532a, roughness: 0.85, metalness: 0.06 })
    );
    this.matCrateGold = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        roughness: 0.28,
        metalness: 0.7,
        emissive: 0xd97706,
        emissiveIntensity: 0.55,
      })
    );
    this.matBeacon = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.matHillEarth = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6b604f, roughness: 0.98, metalness: 0 })
    );
    this.matHillGreen = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4b5d3f, roughness: 0.98, metalness: 0 })
    );
    this.matLantern = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );

    // Build natural perimeter hills (always visible for skyline framing)
    this.buildPerimeterRidges();

    // Build 5 streamable regional district chunks
    this.buildAnadoluKoyu();
    this.buildCamlicaVillalari();
    this.buildKuzeyLojistik();
    this.buildBatiTestPisti();
    this.buildZirveTepesi();

    // Fill all 6 previously empty outer urban sectors with ultra-fast instanced Turkish apartment blocks
    this.buildOuterUrbanCity();

    // Bölge parçaları hareketsiz: tek tek çizmek yerine malzemeye göre birleştir (çok daha az draw call).
    for (const chunk of this.chunks) {
      const batch = batchStaticMeshes(chunk.group, [chunk.group], new Set());
      batch.geometries.forEach((g) => this.trackGeo(g));
      this.batches.push(batch);
    }

    // Build 6 collectible secret crates across the open world
    this.buildSecretCrates();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.textures.push(t);
    return t;
  }

  private addBox(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = false,
    castShadow = false,
    receiveShadow = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(this.geoUnitBox, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    if (collide) {
      this.worldColliders.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        maxY: y + h * 0.5,
      });
    }
    return m;
  }

  private addRoadStrip(
    parent: THREE.Group,
    x: number,
    z: number,
    w: number,
    d: number,
    mat: THREE.Material
  ): void {
    const m = new THREE.Mesh(this.geoUnitBox, mat);
    m.position.set(x, 0.02, z);
    m.scale.set(w, 0.04, d);
    m.receiveShadow = true;
    m.castShadow = false;
    parent.add(m);
  }

  private addSignBoard(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    title: string,
    subtitle: string,
    bgColor: string,
    textColor = '#ffffff'
  ): void {
    const tex = this.trackTex(createShopSignTexture(title, subtitle, bgColor, textColor, 4));
    const mat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.45,
        metalness: 0.12,
        emissive: new THREE.Color(bgColor),
        emissiveIntensity: 0.22,
      })
    );
    const geo = this.trackGeo(new THREE.PlaneGeometry(w, h));
    const face = new THREE.Mesh(geo, mat);
    face.position.set(x, y, z);
    face.rotation.y = rotY;
    parent.add(face);
  }

  private addTree(
    parent: THREE.Group,
    x: number,
    z: number,
    kind: 'olive' | 'cypress' | 'pine',
    scale = 1
  ): void {
    const trunk = new THREE.Mesh(this.geoCyl8, this.matTrunk);
    const crownH = kind === 'cypress' ? 7.2 * scale : kind === 'pine' ? 5.6 * scale : 3.2 * scale;
    const trunkH = kind === 'cypress' ? 1.4 * scale : 2.1 * scale;
    trunk.position.set(x, trunkH * 0.5, z);
    trunk.scale.set(0.45 * scale, trunkH, 0.45 * scale);
    parent.add(trunk);

    const crown = new THREE.Mesh(
      kind === 'olive' ? this.geoUnitBox : this.geoCone8,
      kind === 'cypress'
        ? this.matFoliageCypress
        : kind === 'pine'
          ? this.matFoliagePine
          : this.matFoliageOlive
    );
    if (kind === 'olive') {
      crown.position.set(x, trunkH + 1.2 * scale, z);
      crown.scale.set(3.2 * scale, 2.2 * scale, 3.0 * scale);
    } else if (kind === 'cypress') {
      crown.position.set(x, trunkH + crownH * 0.45, z);
      crown.scale.set(1.4 * scale, crownH, 1.4 * scale);
    } else {
      crown.position.set(x, trunkH + crownH * 0.42, z);
      crown.scale.set(3.1 * scale, crownH, 3.1 * scale);
    }
    crown.castShadow = false;
    crown.receiveShadow = true;
    parent.add(crown);
  }

  private addVillageHouse(
    parent: THREE.Group,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    shutterMat: THREE.Material
  ): void {
    const body = this.addBox(parent, x, h * 0.5, z, w, h, d, this.matWhitePlaster, true, true, true);
    void body;
    // Terracotta hipped roof
    const roof = new THREE.Mesh(this.geoCone8, this.matTerracotta);
    roof.position.set(x, h + 1.4, z);
    roof.rotation.y = Math.PI * 0.25;
    roof.scale.set(Math.max(w, d) * 0.85, 2.8, Math.max(w, d) * 0.85);
    roof.castShadow = false;
    roof.receiveShadow = true;
    parent.add(roof);
    // Stone plinth
    this.addBox(parent, x, 0.45, z, w + 0.2, 0.9, d + 0.2, this.matStoneWall, false, false, true);
    // Door + shutters
    this.addBox(parent, x, 1.15, z + d * 0.5 + 0.06, 1.2, 2.2, 0.12, this.matDarkWood);
    this.addBox(parent, x - w * 0.26, h * 0.62, z + d * 0.5 + 0.06, 1.1, 1.2, 0.1, shutterMat);
    this.addBox(parent, x + w * 0.26, h * 0.62, z + d * 0.5 + 0.06, 1.1, 1.2, 0.1, shutterMat);
  }

  private buildPerimeterRidges(): void {
    const ridgeGroup = new THREE.Group();
    ridgeGroup.name = 'PerimeterRidges';
    const placements: Array<[number, number, number, number, boolean]> = [
      // East hills
      [445, -310, 48, 34, true],
      [452, -190, 56, 40, false],
      [448, -60, 50, 32, true],
      [456, 65, 52, 30, false],
      // North hills
      [-310, -452, 62, 42, true],
      [-155, -458, 70, 48, false],
      [0, -454, 68, 44, true],
      [165, -458, 72, 46, false],
      [325, -450, 62, 38, true],
      // West hills
      [-450, -320, 54, 44, false],
      [-458, -170, 58, 38, true],
      [-452, -20, 52, 34, false],
      [-448, 92, 48, 28, true],
    ];
    for (const [x, z, radius, height, isGreen] of placements) {
      const hill = new THREE.Mesh(this.geoCone8, isGreen ? this.matHillGreen : this.matHillEarth);
      hill.position.set(x, height * 0.44 - 2, z);
      hill.scale.set(radius * 1.35, height, radius * 1.15);
      hill.rotation.y = ((x * 0.13 + z * 0.07) % Math.PI);
      hill.castShadow = false;
      hill.receiveShadow = true;
      ridgeGroup.add(hill);
    }
    this.root.add(ridgeGroup);
  }

  private buildAnadoluKoyu(): void {
    const group = new THREE.Group();
    group.name = 'Chunk_AnadoluKoyu';

    // Dirt crossroad strips matching getSurfaceType
    this.addRoadStrip(group, 319, -62, 150, 9.6, this.matDirt);
    this.addRoadStrip(group, 318, -57, 9.6, 186, this.matDirt);

    // 5 Turkish whitewashed village houses
    this.addVillageHouse(group, 290, -96, 11, 8.5, 4.4, this.matShutterBlue);
    this.addVillageHouse(group, 346, -98, 12, 9, 4.6, this.matShutterGreen);
    this.addVillageHouse(group, 288, -24, 10.5, 8.5, 4.2, this.matShutterGreen);
    this.addVillageHouse(group, 348, -26, 11.5, 9, 4.5, this.matShutterBlue);
    this.addVillageHouse(group, 292, -138, 10, 8, 4.0, this.matShutterBlue);

    // Small village mosque + slim minaret
    this.addBox(group, 350, 3.1, -136, 13, 6.2, 11, this.matCreamPlaster, true, true, true);
    const dome = new THREE.Mesh(this.geoCone8, this.matSteelGray);
    dome.position.set(350, 7.2, -136);
    dome.scale.set(5.4, 2.6, 5.4);
    group.add(dome);
    const minaret = new THREE.Mesh(this.geoCyl8, this.matWhitePlaster);
    minaret.position.set(357.5, 9.5, -131);
    minaret.scale.set(1.4, 19, 1.4);
    group.add(minaret);
    const spire = new THREE.Mesh(this.geoCone8, this.matSteelGray);
    spire.position.set(357.5, 20.6, -131);
    spire.scale.set(1.2, 3.4, 1.2);
    group.add(spire);
    this.worldColliders.push({ minX: 356.2, maxX: 358.8, minZ: -132.3, maxZ: -129.7, maxY: 19 });

    // Stone courtyard walls
    this.addBox(group, 290, 0.75, -83, 18, 1.5, 0.7, this.matStoneWall, true);
    this.addBox(group, 346, 0.75, -85, 18, 1.5, 0.7, this.matStoneWall, true);
    this.addBox(group, 348, 0.75, -12, 16, 1.5, 0.7, this.matStoneWall, true);

    // Köy Çeşmesi (Village Fountain — interactive free water & energy!)
    this.addBox(group, 318, 0.9, -52, 4.2, 1.8, 1.4, this.matStoneWall, true);
    this.addBox(group, 318, 0.35, -51, 3.6, 0.7, 1.1, this.matWater, false);
    this.addSignBoard(group, 318, 2.6, -51.1, 4.8, 1.1, 0, 'KÖY ÇEŞMESİ', 'ÜCRETSİZ SU', '#047857');
    this.hotspots.push({
      x: 318,
      z: -56.5,
      radius: 4.8,
      prompt: {
        id: 'exp_village_fountain',
        type: 'village_fountain',
        title: 'Anadolu Köyü Çeşmesi',
        subtitle: 'Taze kaynak suyu iç · Susuzluk & Enerji yenilenir',
        actionLabel: 'Su İç',
      },
    });

    // Hay bales & welcome sign
    this.addBox(group, 355, 0.7, -15, 2.6, 1.4, 1.8, this.matHay, true);
    this.addBox(group, 358, 0.7, -13, 2.2, 1.4, 1.8, this.matHay, true);
    this.addSignBoard(group, 258, 2.8, -54, 6.2, 1.5, -Math.PI * 0.5, 'ANADOLU KÖYÜ', 'HOŞ GELDİNİZ', '#7c2d12');

    // Olive & cypress groves
    const oliveCoords: Array<[number, number, number]> = [
      [272, -108, 1.1],
      [274, -40, 1.0],
      [332, -82, 0.95],
      [366, -78, 1.2],
      [366, -42, 1.05],
      [276, 12, 1.1],
      [340, 14, 1.15],
      [368, -118, 1.25],
    ];
    for (const [tx, tz, sc] of oliveCoords) {
      this.addTree(group, tx, tz, 'olive', sc);
    }
    this.addTree(group, 341, -128, 'cypress', 1.15);
    this.addTree(group, 360, -142, 'cypress', 1.2);

    this.chunks.push({
      id: 'village',
      cx: 318,
      cz: -62,
      radius: 95,
      group,
      visible: true,
    });
    this.root.add(group);
  }

  private buildCamlicaVillalari(): void {
    const group = new THREE.Group();
    group.name = 'Chunk_CamlicaVillalari';

    // Paved villa boulevard connector matching getSurfaceType
    this.addRoadStrip(group, 319, -312, 150, 11.4, this.matAsphalt);

    // Estate entrance gate pillars
    this.addBox(group, 260, 2.8, -320, 2.2, 5.6, 2.2, this.matTravertine, true);
    this.addBox(group, 260, 2.8, -304, 2.2, 5.6, 2.2, this.matTravertine, true);
    this.addBox(group, 260, 5.9, -312, 2.4, 1.2, 18.5, this.matDarkWood, false);
    this.addSignBoard(
      group,
      258.7,
      5.9,
      -312,
      9.5,
      1.6,
      -Math.PI * 0.5,
      'ÇAMLICA VİLLALARI',
      'ÖZEL SİTE',
      '#4c1d95'
    );

    // 4 modern 2-story Turkish villas with pools & glass balconies
    const villas: Array<[number, number, number]> = [
      [294, -342, 1],
      [348, -342, 1],
      [294, -282, -1],
      [348, -282, -1],
    ];
    for (const [vx, vz, poolDir] of villas) {
      // Main volume
      this.addBox(group, vx, 3.6, vz, 15, 7.2, 12, this.matTravertine, true, true, true);
      // Cantilevered upper floor accent
      this.addBox(group, vx + 1.2, 5.6, vz + poolDir * 1.4, 13.5, 3.2, 10, this.matWhitePlaster);
      // Glass balcony rail
      this.addBox(group, vx + 1.2, 4.4, vz + poolDir * 6.5, 11.5, 1.0, 0.25, this.matGlass);
      // Flat roof parapet
      this.addBox(group, vx, 7.45, vz, 15.6, 0.5, 12.6, this.matSteelDark);
      // Swimming pool
      this.addBox(group, vx - 1.5, 0.08, vz + poolDir * 12.5, 10.5, 0.16, 5.8, this.matWater);
      this.addBox(group, vx - 1.5, 0.04, vz + poolDir * 12.5, 12, 0.08, 7.2, this.matConcrete);
      // Low garden perimeter wall behind villa
      this.addBox(group, vx, 0.9, vz - poolDir * 9.5, 22, 1.8, 0.7, this.matWhitePlaster, true);
    }

    // Cypress boulevard lining
    for (let x = 276; x <= 372; x += 24) {
      this.addTree(group, x, -320.5, 'cypress', 1.15);
      this.addTree(group, x, -303.5, 'cypress', 1.15);
    }

    this.chunks.push({
      id: 'villas',
      cx: 320,
      cz: -312,
      radius: 90,
      group,
      visible: true,
    });
    this.root.add(group);
  }

  private buildKuzeyLojistik(): void {
    const group = new THREE.Group();
    group.name = 'Chunk_KuzeyLojistik';

    // Large logistics asphalt yard
    this.addRoadStrip(group, 0, -317, 240, 50, this.matAsphalt);

    // 3 corrugated steel warehouses (A / B / C)
    const warehouses: Array<[number, string, string]> = [
      [14, 'DEPO A', '#1e3a8a'],
      [54, 'DEPO B', '#0f766e'],
      [94, 'DEPO C', '#9a3412'],
    ];
    for (const [wx, label, color] of warehouses) {
      this.addBox(group, wx, 4.8, -334, 28, 9.6, 15, this.matSteelGray, true, true, true);
      // Roll-up dock doors
      this.addBox(group, wx - 6, 2.3, -326.4, 5.2, 4.6, 0.2, this.matSteelDark);
      this.addBox(group, wx + 6, 2.3, -326.4, 5.2, 4.6, 0.2, this.matSteelDark);
      this.addSignBoard(group, wx, 7.6, -326.3, 9.2, 2.0, 0, label, 'LOJİSTİK', color);
    }

    // Stacked shipping containers (colorful industrial silhouette)
    this.addBox(group, 82, 1.35, -304, 12, 2.7, 3.0, this.matBluePaint, true);
    this.addBox(group, 82, 4.05, -304, 12, 2.7, 3.0, this.matOrangePaint);
    this.addBox(group, 98, 1.35, -304, 12, 2.7, 3.0, this.matEmeraldPaint, true);
    this.addBox(group, 34, 1.35, -304, 12, 2.7, 3.0, this.matRedPaint, true);
    this.addBox(group, 34, 4.05, -304, 12, 2.7, 3.0, this.matBluePaint);

    // Kuzey Otoyol Petrol Canopy + Fuel Pumps
    this.addBox(group, -56, 5.2, -314, 22, 0.9, 12, this.matYellowPaint);
    this.addBox(group, -56, 5.72, -314, 22.4, 0.3, 12.4, this.matRedPaint);
    this.addBox(group, -64, 2.6, -314, 0.8, 5.2, 0.8, this.matWhitePlaster, true);
    this.addBox(group, -48, 2.6, -314, 0.8, 5.2, 0.8, this.matWhitePlaster, true);
    this.addBox(group, -59, 1.1, -314, 1.4, 2.2, 0.9, this.matRedPaint, true);
    this.addBox(group, -53, 1.1, -314, 1.4, 2.2, 0.9, this.matRedPaint, true);
    this.addSignBoard(group, -56, 5.3, -307.9, 13, 1.8, 0, 'OTOYOL PETROL', 'YAKIT · 120 ₺', '#b91c1c');
    this.hotspots.push({
      x: -56,
      z: -308,
      radius: 7.2,
      prompt: {
        id: 'exp_north_fuel',
        type: 'fuel',
        title: 'Kuzey Otoyol Petrol',
        subtitle: 'Motosiklet deposunu tamamen doldur (120 ₺)',
        actionLabel: 'Yakıt Al (120 ₺)',
      },
    });

    // Kuzey Oto Yıkama Bay (next to petrol)
    this.addBox(group, -32, 4.0, -314, 9.5, 0.6, 10, this.matBluePaint);
    this.addBox(group, -36.5, 2.0, -314, 0.5, 4.0, 10, this.matWhitePlaster, true);
    this.addBox(group, -27.5, 2.0, -314, 0.5, 4.0, 10, this.matWhitePlaster, true);
    this.addSignBoard(group, -32, 4.2, -308.9, 8.2, 1.4, 0, 'OTO YIKAMA', 'PARLAKLIK · 50 ₺', '#0284c7');
    this.hotspots.push({
      x: -32,
      z: -308,
      radius: 5.5,
      prompt: {
        id: 'exp_north_wash',
        type: 'car_wash',
        title: 'Kuzey Oto Yıkama',
        subtitle: 'Çamur & kiri temizle, parlat (+25 XP · 50 ₺)',
        actionLabel: 'Yıkat (50 ₺)',
      },
    });

    // Tall industrial floodlight masts
    for (const lx of [-86, -12, 68]) {
      const pole = new THREE.Mesh(this.geoCyl8, this.matSteelDark);
      pole.position.set(lx, 7, -340);
      pole.scale.set(0.45, 14, 0.45);
      group.add(pole);
      this.addBox(group, lx, 14.2, -339.2, 2.8, 0.6, 0.6, this.matLantern);
    }

    this.chunks.push({
      id: 'logistics',
      cx: 0,
      cz: -318,
      radius: 130,
      group,
      visible: true,
    });
    this.root.add(group);
  }

  private buildBatiTestPisti(): void {
    const group = new THREE.Group();
    group.name = 'Chunk_BatiTestPisti';

    // Asphalt test yard & connector road matching getSurfaceType
    this.addRoadStrip(group, -315, -30, 82, 172, this.matAsphalt);
    this.addRoadStrip(group, -319, -24, 150, 11.4, this.matAsphalt);

    // 2 heavy industrial garages / paint shops on the east flank
    this.addBox(group, -280, 3.8, -84, 14, 7.6, 18, this.matConcrete, true, true, true);
    this.addBox(group, -280, 3.8, -56, 14, 7.6, 18, this.matSteelGray, true, true, true);

    // Batı Oto Yıkama wash arch (driveable opening)
    this.addBox(group, -296, 4.2, -84, 10, 0.6, 10, this.matBluePaint);
    this.addBox(group, -296, 2.1, -89, 10, 4.2, 0.5, this.matWhitePlaster, true);
    this.addBox(group, -296, 2.1, -79, 10, 4.2, 0.5, this.matWhitePlaster, true);
    this.addSignBoard(
      group,
      -301.1,
      4.2,
      -84,
      8.5,
      1.5,
      -Math.PI * 0.5,
      'OTO YIKAMA & BOYA',
      'KİR TEMİZLE · 50 ₺',
      '#0369a1'
    );
    this.hotspots.push({
      x: -294,
      z: -84,
      radius: 6.2,
      prompt: {
        id: 'exp_west_wash',
        type: 'car_wash',
        title: 'Batı Oto Yıkama & Boya',
        subtitle: 'Çamur & kiri temizle, cila at (+25 XP · 50 ₺)',
        actionLabel: 'Yıkat (50 ₺)',
      },
    });

    // Batı Sanayi Modifiye Kapısı
    this.addSignBoard(
      group,
      -287.2,
      5.2,
      -56,
      9.2,
      1.8,
      -Math.PI * 0.5,
      'SANAYİ MODİFİYE',
      'BOYA & PERFORMANS',
      '#c2410c'
    );
    this.hotspots.push({
      x: -294,
      z: -56,
      radius: 6.2,
      prompt: {
        id: 'exp_west_modify',
        type: 'modify',
        title: 'Batı Ağır Sanayi Modifiye',
        subtitle: 'Motorunu boya, kaplama ve parça tak',
        actionLabel: 'Modifiye Aç',
      },
    });

    // Two EXACT physical stunt ramps matching groundHeightAt(x, z):
    // Ramp 1: x ∈ [-319.2, -312.8], z ∈ [-36, -22], height 0 -> 2.4m (ascends North / -Z)
    const ramp1Geo = this.trackGeo(makeWedgeGeometry(6.4, 14, 2.4, true));
    const ramp1 = new THREE.Mesh(ramp1Geo, this.matRamp);
    ramp1.position.set(-316, 0.01, -29);
    ramp1.castShadow = false;
    ramp1.receiveShadow = true;
    group.add(ramp1);

    // Ramp 2: x ∈ [-335.2, -328.8], z ∈ [10, 24], height 0 -> 2.2m (ascends South / +Z)
    const ramp2Geo = this.trackGeo(makeWedgeGeometry(6.4, 14, 2.2, false));
    const ramp2 = new THREE.Mesh(ramp2Geo, this.matRamp);
    ramp2.position.set(-332, 0.01, 17);
    ramp2.castShadow = false;
    ramp2.receiveShadow = true;
    group.add(ramp2);

    // Trackside tire barrier clusters (non-blocking margins)
    for (let z = -96; z <= 32; z += 16) {
      const tire = new THREE.Mesh(this.geoTorusTire, this.matTire);
      tire.position.set(-352, 0.3, z);
      tire.rotation.x = Math.PI * 0.5;
      group.add(tire);
      const tire2 = new THREE.Mesh(this.geoTorusTire, this.matRedPaint);
      tire2.position.set(-352, 0.72, z);
      tire2.rotation.x = Math.PI * 0.5;
      group.add(tire2);
    }

    this.chunks.push({
      id: 'west_industrial',
      cx: -316,
      cz: -36,
      radius: 120,
      group,
      visible: true,
    });
    this.root.add(group);
  }

  private buildZirveTepesi(): void {
    const group = new THREE.Group();
    group.name = 'Chunk_ZirveTepesi';

    // Dirt trail connector matching getSurfaceType
    this.addRoadStrip(group, -319, -316, 150, 10.5, this.matDirt);

    // Wooden overlook deck
    this.addBox(group, -318, 0.25, -330, 16, 0.5, 11, this.matDarkWood, false, false, true);
    // Railing posts
    for (const rx of [-325, -318, -311]) {
      this.addBox(group, rx, 1.0, -335.2, 0.35, 1.5, 0.35, this.matDarkWood);
    }
    this.addBox(group, -318, 1.55, -335.2, 14.6, 0.18, 0.25, this.matDarkWood);

    // Stone cairn & warm lantern post
    this.addBox(group, -308, 0.65, -327, 2.2, 1.3, 2.2, this.matStoneWall, true);
    const lPost = new THREE.Mesh(this.geoCyl8, this.matDarkWood);
    lPost.position.set(-325, 2.1, -326);
    lPost.scale.set(0.28, 3.8, 0.28);
    group.add(lPost);
    const lantern = new THREE.Mesh(this.geoUnitBox, this.matLantern);
    lantern.position.set(-325, 4.1, -326);
    lantern.scale.set(0.55, 0.65, 0.55);
    group.add(lantern);

    this.addSignBoard(group, -318, 2.8, -322.5, 6.2, 1.4, 0, 'ZİRVE TEPESİ', 'SEYİR NOKTASI', '#14532d');

    // Pine forest cluster
    const pines: Array<[number, number, number]> = [
      [-342, -336, 1.3],
      [-336, -302, 1.15],
      [-296, -336, 1.25],
      [-288, -300, 1.1],
      [-352, -318, 1.35],
      [-308, -346, 1.2],
      [-330, -348, 1.3],
    ];
    for (const [tx, tz, sc] of pines) {
      this.addTree(group, tx, tz, 'pine', sc);
    }

    this.chunks.push({
      id: 'nw_peak',
      cx: -318,
      cz: -316,
      radius: 90,
      group,
      visible: true,
    });
    this.root.add(group);
  }

  private buildOuterUrbanCity(): void {
    const sectors: Array<{
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      cols: number;
      rows: number;
      minH: number;
      maxH: number;
      isCommercial?: boolean;
    }> = [
      // Batı Siteleri — denser blocks between the outer boulevards
      { minX: -224, maxX: -128, minZ: -368, maxZ: -268, cols: 4, rows: 4, minH: 13, maxH: 25 },
      // Doğu Konutları
      { minX: 128, maxX: 224, minZ: -368, maxZ: -268, cols: 4, rows: 4, minH: 12, maxH: 24 },
      // Tepe Mahallesi — apartment streets
      { minX: 270, maxX: 370, minZ: -228, maxZ: -164, cols: 4, rows: 3, minH: 11, maxH: 20 },
      // Sanayi Siteleri — workshops and commercial blocks
      { minX: -370, maxX: -270, minZ: -228, maxZ: -138, cols: 4, rows: 3, minH: 9, maxH: 16, isCommercial: true },
      // Sahil Siteleri (keep secret_south_coast at (296, 114) clear)
      { minX: 270, maxX: 370, minZ: 52, maxZ: 96, cols: 5, rows: 2, minH: 12, maxH: 22 },
      // Batı Sahil Mahallesi
      { minX: -370, maxX: -270, minZ: 68, maxZ: 104, cols: 5, rows: 2, minH: 12, maxH: 20 },
      // New low-rise blocks between the southern neighbourhood roads
      { minX: 128, maxX: 224, minZ: 92, maxZ: 118, cols: 4, rows: 1, minH: 8, maxH: 13 },
      { minX: -224, maxX: -128, minZ: 92, maxZ: 118, cols: 4, rows: 1, minH: 8, maxH: 13 },
      // Dense but low-overhead city blocks fill the new connected streets.
      { minX: -224, maxX: -128, minZ: -212, maxZ: -180, cols: 4, rows: 1, minH: 9, maxH: 16, isCommercial: true },
      { minX: 128, maxX: 224, minZ: -212, maxZ: -180, cols: 4, rows: 1, minH: 9, maxH: 16, isCommercial: true },
      { minX: -224, maxX: -128, minZ: -156, maxZ: -124, cols: 4, rows: 1, minH: 10, maxH: 18 },
      { minX: 128, maxX: 224, minZ: -156, maxZ: -124, cols: 4, rows: 1, minH: 10, maxH: 18 },
      { minX: -224, maxX: -128, minZ: -96, maxZ: 72, cols: 4, rows: 4, minH: 8, maxH: 19 },
      { minX: 128, maxX: 224, minZ: -96, maxZ: 72, cols: 4, rows: 4, minH: 8, maxH: 19 },
    ];

    interface InstBuilding {
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      colorHex: number;
      roofHex: number;
    }

    const resPalette = [0xf2e8d5, 0xe8d5b8, 0xd8c3a5, 0xcad2c5, 0xe5c1b0, 0xcbd5e1, 0xf1dec9];
    const comPalette = [0x94a3b8, 0xa8a29e, 0x7e8a9a, 0xb8b2a6];
    const buildings: InstBuilding[] = [];
    const trees: Array<{ x: number; z: number; scale: number }> = [];

    // Keep generated buildings off the existing connected road network.
    const verticalRoads: Array<{ x: number; minZ: number; maxZ: number }> = [
      { x: -248, minZ: -255, maxZ: 133 },
      { x: -236, minZ: -235, maxZ: 133 },
      { x: -178, minZ: -235, maxZ: 133 },
      { x: 178, minZ: -235, maxZ: 133 },
      { x: 236, minZ: -235, maxZ: 133 },
      { x: 248, minZ: -255, maxZ: 133 },
    ];
    const horizontalRoads: Array<{ z: number; minX: number; maxX: number }> = [
      { z: -248, minX: -255, maxX: 255 },
      { z: -224, minX: -255, maxX: 255 },
      { z: -168, minX: -255, maxX: 255 },
      { z: -112, minX: -255, maxX: 255 },
      { z: 84, minX: -245, maxX: 245 },
      { z: 126, minX: -396, maxX: 396 },
    ];

    let seed = 1;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (const s of sectors) {
      const spanX = s.maxX - s.minX;
      const spanZ = s.maxZ - s.minZ;
      const stepX = spanX / s.cols;
      const stepZ = spanZ / s.rows;
      for (let r = 0; r < s.rows; r++) {
        for (let c = 0; c < s.cols; c++) {
          const cx = s.minX + stepX * (c + 0.5);
          const cz = s.minZ + stepZ * (r + 0.5);
          const w = Math.max(10, Math.min(18, stepX * (0.56 + rand() * 0.14)));
          const d = Math.max(10, Math.min(18, stepZ * (0.56 + rand() * 0.14)));
          const overlapsVerticalRoad = verticalRoads.some(
            road =>
              Math.abs(cx - road.x) < w * 0.5 + 5.5 &&
              cz + d * 0.5 > road.minZ &&
              cz - d * 0.5 < road.maxZ
          );
          const overlapsHorizontalRoad = horizontalRoads.some(
            road =>
              Math.abs(cz - road.z) < d * 0.5 + 5.5 &&
              cx + w * 0.5 > road.minX &&
              cx - w * 0.5 < road.maxX
          );
          if (overlapsVerticalRoad || overlapsHorizontalRoad) continue;

          const h = s.minH + rand() * (s.maxH - s.minH);
          const pal = s.isCommercial ? comPalette : resPalette;
          const colorHex = pal[Math.floor(rand() * pal.length)];
          const roofHex = s.isCommercial ? 0x475569 : rand() > 0.45 ? 0xa34b32 : 0x64748b;
          buildings.push({ x: cx, z: cz, w, d, h, colorHex, roofHex });

          this.worldColliders.push({
            minX: cx - w * 0.5,
            maxX: cx + w * 0.5,
            minZ: cz - d * 0.5,
            maxZ: cz + d * 0.5,
            maxY: h,
          });

          // Compact street tree tucked neatly beside corner (non-blocking)
          if (rand() > 0.35) {
            trees.push({
              x: cx + w * 0.5 + 2.6,
              z: cz + (rand() > 0.5 ? d * 0.35 : -d * 0.35),
              scale: 0.85 + rand() * 0.45,
            });
          }
        }
      }
    }

    const bCount = buildings.length;
    if (bCount === 0) return;

    // 1. Instanced apartment bodies (1 draw call for entire outer metropolis)
    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.04 })
    );
    const bodyInst = new THREE.InstancedMesh(this.geoUnitBox, bodyMat, bCount);
    bodyInst.castShadow = false;
    bodyInst.receiveShadow = true;

    // 2. Instanced rooftop parapets/caps (1 draw call)
    const roofMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.08 })
    );
    const roofInst = new THREE.InstancedMesh(this.geoUnitBox, roofMat, bCount);
    roofInst.castShadow = false;
    roofInst.receiveShadow = false;

    // 3. Instanced warm-lit upper window band strips (1 draw call)
    const winMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xd97706,
        emissiveIntensity: 0.32,
        roughness: 0.35,
        metalness: 0.25,
      })
    );
    const winInst = new THREE.InstancedMesh(this.geoUnitBox, winMat, bCount);
    winInst.castShadow = false;
    winInst.receiveShadow = false;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < bCount; i++) {
      const b = buildings[i];
      dummy.position.set(b.x, b.h * 0.5, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);
      color.setHex(b.colorHex);
      bodyInst.setColorAt(i, color);

      dummy.position.set(b.x, b.h + 0.55, b.z);
      dummy.scale.set(b.w + 0.6, 1.1, b.d + 0.6);
      dummy.updateMatrix();
      roofInst.setMatrixAt(i, dummy.matrix);
      color.setHex(b.roofHex);
      roofInst.setColorAt(i, color);

      dummy.position.set(b.x, b.h * 0.56, b.z);
      dummy.scale.set(b.w + 0.16, Math.max(2.2, b.h * 0.16), b.d + 0.16);
      dummy.updateMatrix();
      winInst.setMatrixAt(i, dummy.matrix);
    }

    bodyInst.instanceMatrix.needsUpdate = true;
    if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
    roofInst.instanceMatrix.needsUpdate = true;
    if (roofInst.instanceColor) roofInst.instanceColor.needsUpdate = true;
    winInst.instanceMatrix.needsUpdate = true;

    this.root.add(bodyInst, roofInst, winInst);

    // 4. Instanced avenue trees (2 draw calls: trunks + crowns)
    if (trees.length > 0) {
      const trunkInst = new THREE.InstancedMesh(this.geoCyl8, this.matTrunk, trees.length);
      const crownInst = new THREE.InstancedMesh(this.geoCone8, this.matFoliagePine, trees.length);
      trunkInst.castShadow = false;
      crownInst.castShadow = false;
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        dummy.position.set(t.x, 1.3 * t.scale, t.z);
        dummy.scale.set(0.45 * t.scale, 2.6 * t.scale, 0.45 * t.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 4.4 * t.scale, t.z);
        dummy.scale.set(2.4 * t.scale, 5.2 * t.scale, 2.4 * t.scale);
        dummy.updateMatrix();
        crownInst.setMatrixAt(i, dummy.matrix);
      }
      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      this.root.add(trunkInst, crownInst);
    }
  }

  private buildSecretCrates(): void {
    const defs: Array<{ id: string; label: string; x: number; z: number; y?: number }> = [
      { id: 'secret_village', label: 'Köy Gizli Sandığı', x: 356, z: -12 },
      { id: 'secret_villas', label: 'Çamlıca Gizli Sandığı', x: 354, z: -348 },
      { id: 'secret_logistics', label: 'Lojistik Gizli Sandığı', x: 84, z: -312 },
      { id: 'secret_west_test', label: 'Test Pisti Gizli Sandığı', x: -344, z: 38 },
      { id: 'secret_nw_peak', label: 'Zirve Gizli Sandığı', x: -322, z: -330, y: 0.5 },
      { id: 'secret_south_coast', label: 'Doğu Sahil Sandığı', x: 296, z: 114 },
    ];

    const beaconGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 0.9, 9.5, 8, 1, true));
    for (const d of defs) {
      const crateGroup = new THREE.Group();
      const baseY = (d.y ?? 0) + 0.55;
      crateGroup.position.set(d.x, baseY, d.z);

      const body = new THREE.Mesh(this.geoUnitBox, this.matCrateWood);
      body.scale.set(1.05, 0.85, 1.05);
      crateGroup.add(body);

      const band = new THREE.Mesh(this.geoUnitBox, this.matCrateGold);
      band.scale.set(1.12, 0.22, 1.12);
      crateGroup.add(band);

      const lid = new THREE.Mesh(this.geoUnitBox, this.matCrateGold);
      lid.position.y = 0.44;
      lid.scale.set(1.08, 0.14, 1.08);
      crateGroup.add(lid);

      const beacon = new THREE.Mesh(beaconGeo, this.matBeacon);
      beacon.position.y = 4.6;
      crateGroup.add(beacon);

      this.root.add(crateGroup);
      this.secretCrates.push({
        id: d.id,
        label: d.label,
        x: d.x,
        z: d.z,
        y: baseY,
        mesh: crateGroup,
        glowMat: this.matCrateGold,
        beacon,
      });
    }
  }

  public findInteraction(px: number, pz: number, save: SaveData): InteractionPrompt | null {
    const collected = save.collectedSecretIds ?? [];
    // Prioritize uncollected secret crates when player gets right up to one
    for (const sc of this.secretCrates) {
      if (collected.includes(sc.id)) continue;
      const dx = sc.x - px;
      const dz = sc.z - pz;
      if (dx * dx + dz * dz <= 4.6 * 4.6) {
        return {
          id: `exp_${sc.id}`,
          type: 'secret_crate',
          secretId: sc.id,
          title: sc.label,
          subtitle: 'Gizli keşif ödülü · +350 ₺ · +85 XP',
          actionLabel: 'Sandığı Aç',
        };
      }
    }

    for (const hs of this.hotspots) {
      const dx = hs.x - px;
      const dz = hs.z - pz;
      if (dx * dx + dz * dz <= hs.radius * hs.radius) {
        return hs.prompt;
      }
    }
    return null;
  }

  public update(dt: number, px: number, pz: number, save: SaveData): void {
    this.animTime += dt;

    // Regional LOD chunk streaming with hysteresis (avoid toggling every frame)
    const moveSq = (px - this.lastStreamX) * (px - this.lastStreamX) + (pz - this.lastStreamZ) * (pz - this.lastStreamZ);
    if (moveSq > 64) {
      this.lastStreamX = px;
      this.lastStreamZ = pz;
      for (const ch of this.chunks) {
        const dx = ch.cx - px;
        const dz = ch.cz - pz;
        const dist = Math.sqrt(dx * dx + dz * dz) - ch.radius;
        if (!ch.visible && dist <= CHUNK_LOAD_DIST) {
          ch.visible = true;
          ch.group.visible = true;
        } else if (ch.visible && dist >= CHUNK_UNLOAD_DIST) {
          ch.visible = false;
          ch.group.visible = false;
        }
      }
    }

    for (const batch of this.batches) batch.updateDetailVisibility(px, pz);

    // Animate uncollected secret crates & hide collected ones
    const collected = save.collectedSecretIds ?? [];
    for (const sc of this.secretCrates) {
      const isCollected = collected.includes(sc.id);
      if (isCollected) {
        if (sc.mesh.visible) sc.mesh.visible = false;
        continue;
      }
      const dx = sc.x - px;
      const dz = sc.z - pz;
      const distSq = dx * dx + dz * dz;
      const shouldShow = distSq <= 290 * 290;
      sc.mesh.visible = shouldShow;
      if (shouldShow) {
        sc.mesh.rotation.y = this.animTime * 1.15;
        sc.mesh.position.y = sc.y + Math.sin(this.animTime * 2.6 + sc.x * 0.1) * 0.16;
      }
    }
  }

  public dispose(): void {
    const disposedGeo = new Set<THREE.BufferGeometry>();
    for (const g of this.geometries) {
      if (!disposedGeo.has(g)) {
        disposedGeo.add(g);
        g.dispose();
      }
    }
    const disposedMat = new Set<THREE.Material>();
    for (const m of this.materials) {
      if (!disposedMat.has(m)) {
        disposedMat.add(m);
        m.dispose();
      }
    }
    const disposedTex = new Set<THREE.Texture>();
    for (const t of this.textures) {
      if (!disposedTex.has(t)) {
        disposedTex.add(t);
        t.dispose();
      }
    }
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
    this.root.clear();
  }
}
