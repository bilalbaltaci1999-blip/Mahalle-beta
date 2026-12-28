import * as THREE from 'three';
import { buildCharacterModel, CharacterRig, NpcAppearanceOptions } from './models';
import { DEFAULT_CLOTHING } from './config';
import { BikePhysicsState, resolveCircleAABB } from './physics';
import { AABB, ClothingConfig } from './types';
import { groundHeightAt } from './world';

type NpcState = 'walk' | 'flee' | 'stagger' | 'fall' | 'getup' | 'fight' | 'dead';

interface PedestrianNPC {
  rig: CharacterRig;
  x: number;
  z: number;
  spawnX: number;
  spawnZ: number;
  rotY: number;
  speed: number;
  loopIndex: number;
  wpIndex: number;
  state: NpcState;
  stateTimer: number;
  stateDuration: number;
  scaredTimer: number;
  knockVx: number;
  knockVz: number;
  hitCount: number;
  hitCooldown: number;
  hp: number;
  maxHp: number;
  isFemale: boolean;
  isTough: boolean;
  willFight: boolean;
  thudPlayed: boolean;
  fightAttackTimer: number;
  fightAttackDuration: number;
  fightAttackImpactDone: boolean;
  fightCooldown: number;
  staggerVariant: number;
}

interface ZabitaOfficer {
  rig: CharacterRig;
  x: number;
  z: number;
  rotY: number;
  attackCooldown: number;
  catchCooldown: number;
  swingTimer: number;
}

interface NpcArchetype {
  faceVariant: number;
  hairStyle: NpcAppearanceOptions['hairStyle'];
  hairColor: string;
  jacketStyle: ClothingConfig['jacketStyle'];
  jacketColors: string[];
  pantsColors: string[];
  shoeColors: string[];
  capColors?: string[];
  heightMin: number;
  heightMax: number;
  buildMin: number;
  buildMax: number;
  sunglassesChance: number;
  isFemale: boolean;
  isTough: boolean;
  maxHp: number;
  speedMin: number;
  speedMax: number;
}

const NPC_ARCHETYPES: NpcArchetype[] = [
  // 0: Mahalle Delikanlısı
  {
    faceVariant: 0,
    hairStyle: 'fade',
    hairColor: '#181412',
    jacketStyle: 'hoodie',
    jacketColors: ['#1e3a8a', '#18181b', '#334155', '#7c2d12', '#14532d'],
    pantsColors: ['#1d4ed8', '#18181b', '#334155'],
    shoeColors: ['#f8fafc', '#1e293b', '#e2e8f0'],
    heightMin: 0.99,
    heightMax: 1.05,
    buildMin: 0.96,
    buildMax: 1.04,
    sunglassesChance: 0.35,
    isFemale: false,
    isTough: false,
    maxHp: 100,
    speedMin: 1.55,
    speedMax: 1.9,
  },
  // 1: Esnaf Amca
  {
    faceVariant: 1,
    hairStyle: 'buzz',
    hairColor: '#3f3834',
    jacketStyle: 'vest',
    jacketColors: ['#3f6212', '#44403c', '#1e3a5f', '#713f12'],
    pantsColors: ['#27272a', '#3f3f46', '#475569'],
    shoeColors: ['#292524', '#18181b'],
    heightMin: 0.96,
    heightMax: 1.02,
    buildMin: 1.04,
    buildMax: 1.12,
    sunglassesChance: 0.1,
    isFemale: false,
    isTough: false,
    maxHp: 110,
    speedMin: 1.25,
    speedMax: 1.55,
  },
  // 2: Genç Kadın
  {
    faceVariant: 2,
    hairStyle: 'ponytail',
    hairColor: '#2c1e16',
    jacketStyle: 'leather',
    jacketColors: ['#9f1239', '#7c2d12', '#1e293b', '#0f766e', '#6d28d9'],
    pantsColors: ['#1e293b', '#1d4ed8', '#334155'],
    shoeColors: ['#f8fafc', '#e2e8f0', '#9f1239'],
    heightMin: 0.92,
    heightMax: 0.98,
    buildMin: 0.88,
    buildMax: 0.94,
    sunglassesChance: 0.25,
    isFemale: true,
    isTough: false,
    maxHp: 85,
    speedMin: 1.45,
    speedMax: 1.8,
  },
  // 3: Kavgacı / Sert Delikanlı (fights back if provoked!)
  {
    faceVariant: 3,
    hairStyle: 'cap',
    hairColor: '#111111',
    jacketStyle: 'leather',
    jacketColors: ['#090d16', '#450a0a', '#1c1917', '#1e293b'],
    pantsColors: ['#0f172a', '#18181b', '#27272a'],
    shoeColors: ['#0f172a', '#dc2626', '#f8fafc'],
    capColors: ['#18181b', '#991b1b', '#1e3a8a'],
    heightMin: 1.02,
    heightMax: 1.08,
    buildMin: 1.04,
    buildMax: 1.12,
    sunglassesChance: 0.5,
    isFemale: false,
    isTough: true,
    maxHp: 135,
    speedMin: 1.6,
    speedMax: 1.85,
  },
  // 4: Sporcu Genç
  {
    faceVariant: 4,
    hairStyle: 'wavy',
    hairColor: '#29201a',
    jacketStyle: 'tshirt',
    jacketColors: ['#b45309', '#0369a1', '#be123c', '#15803d', '#f8fafc'],
    pantsColors: ['#18181b', '#334155', '#1e3a8a'],
    shoeColors: ['#f8fafc', '#f59e0b', '#38bdf8'],
    heightMin: 0.99,
    heightMax: 1.05,
    buildMin: 0.95,
    buildMax: 1.02,
    sunglassesChance: 0.2,
    isFemale: false,
    isTough: false,
    maxHp: 100,
    speedMin: 1.65,
    speedMax: 2.0,
  },
  // 5: Mahalle Kadını
  {
    faceVariant: 5,
    hairStyle: 'wavy',
    hairColor: '#3b2416',
    jacketStyle: 'hoodie',
    jacketColors: ['#0f766e', '#a21caf', '#b45309', '#1e40af'],
    pantsColors: ['#1e293b', '#44403c', '#334155'],
    shoeColors: ['#f1f5f9', '#44403c'],
    heightMin: 0.93,
    heightMax: 0.98,
    buildMin: 0.9,
    buildMax: 0.96,
    sunglassesChance: 0.15,
    isFemale: true,
    isTough: false,
    maxHp: 85,
    speedMin: 1.35,
    speedMax: 1.65,
  },
];

export interface MeleeStrikeResult {
  hit: boolean;
  hitX: number;
  hitY: number;
  hitZ: number;
  knockedDown: boolean;
  isHeavy: boolean;
  isFemale: boolean;
  defeated: boolean;
  hitCount: number;
}

export class MahalleAIManager {
  public root = new THREE.Group();
  private peds: PedestrianNPC[] = [];
  private zabitas: ZabitaOfficer[] = [];

  public wantedStars = 0;
  public wantedCooldown = 0;
  public zabitaAlertTimer = 0;
  private pedLoops: Array<Array<{ x: number; z: number }>>;
  private colliders: AABB[];
  private contactTex: THREE.Texture;

  constructor(
    _trafficLoops: Array<Array<{ x: number; z: number }>>,
    pedLoops: Array<Array<{ x: number; z: number }>>,
    colliders: AABB[],
    contactTex: THREE.Texture,
    density: 'low' | 'medium' | 'high'
  ) {
    this.pedLoops = pedLoops;
    this.colliders = colliders;
    this.contactTex = contactTex;
    this.rebuild(density);
  }

  public isZabitaAlertActive(): boolean {
    return this.zabitaAlertTimer > 0;
  }

  public getZabitaCount(): number {
    return this.zabitas.length;
  }

  private clearZabitas(): void {
    for (const z of this.zabitas) {
      this.root.remove(z.rig.root);
      z.rig.dispose();
    }
    this.zabitas = [];
  }

  public spawnZabitaSquad(nearX: number, nearZ: number): void {
    this.zabitaAlertTimer = 18;
    this.wantedStars = Math.max(this.wantedStars, 2);
    this.wantedCooldown = Math.max(this.wantedCooldown, 20);
    if (this.zabitas.length >= 2) return;

    const needed = 2 - this.zabitas.length;
    for (let i = 0; i < needed; i++) {
      const angle = (i === 0 ? 0.8 : -1.2) + Math.random() * 0.4;
      const dist = 18 + i * 6;
      const rawX = nearX + Math.sin(angle) * dist;
      const rawZ = nearZ + Math.cos(angle) * dist;
      const col = resolveCircleAABB(rawX, rawZ, 0.45, this.colliders);
      const rig = buildCharacterModel(
        {
          ...DEFAULT_CLOTHING,
          helmetType: 'none',
          sunglasses: false,
          jacketStyle: 'vest',
          jacketColor: '#1e3a8a', // Zabıta navy blue uniform
          innerShirtColor: '#facc15', // Reflective yellow trim
          pantsColor: '#0f172a',
          shoeColor: '#111827',
        },
        this.contactTex,
        true,
        {
          faceVariant: 1 + i,
          hairStyle: 'cap',
          hairColor: '#111827',
          capColor: '#0f172a',
          heightScale: 1.03,
          buildScale: 1.06,
        }
      );
      rig.root.position.set(col.x, groundHeightAt(col.x, col.z) + 0.08, col.z);
      this.root.add(rig.root);
      this.zabitas.push({
        rig,
        x: col.x,
        z: col.z,
        rotY: Math.atan2(nearX - col.x, nearZ - col.z),
        attackCooldown: 0.9,
        catchCooldown: 2.2,
        swingTimer: 0,
      });
    }
  }

  private disposeEntities(): void {
    for (const p of this.peds) p.rig.dispose();
    for (const z of this.zabitas) z.rig.dispose();
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.peds = [];
    this.zabitas = [];
  }

  public rebuild(density: 'low' | 'medium' | 'high'): void {
    this.disposeEntities();

    // A small crowd keeps the neighborhood alive without restoring the costly full crowd.
    const pedCount = density === 'high' ? 4 : density === 'medium' ? 2 : 0;

    for (let i = 0; i < pedCount; i++) {
      if (this.pedLoops.length === 0) break;
      const loopIndex = i % this.pedLoops.length;
      const loop = this.pedLoops[loopIndex];
      if (!loop || loop.length === 0) continue;
      const wpIndex = i % loop.length;
      const wp = loop[wpIndex];

      const arch = NPC_ARCHETYPES[i % NPC_ARCHETYPES.length];
      const frac = ((i * 37) % 100) / 100;
      const heightScale = arch.heightMin + (arch.heightMax - arch.heightMin) * frac;
      const buildScale = arch.buildMin + (arch.buildMax - arch.buildMin) * (((i * 53) % 100) / 100);
      const hasShades = frac < arch.sunglassesChance;

      const appearance: NpcAppearanceOptions = {
        faceVariant: arch.faceVariant,
        hairStyle: arch.hairStyle,
        hairColor: arch.hairColor,
        capColor: arch.capColors ? arch.capColors[i % arch.capColors.length] : undefined,
        heightScale,
        buildScale,
        sunglasses: hasShades,
        isFemale: arch.isFemale,
      };

      const rig = buildCharacterModel(
        {
          ...DEFAULT_CLOTHING,
          helmetType: 'none',
          sunglasses: false,
          jacketStyle: arch.jacketStyle,
          jacketColor: arch.jacketColors[i % arch.jacketColors.length],
          pantsColor: arch.pantsColors[i % arch.pantsColors.length],
          shoeColor: arch.shoeColors[i % arch.shoeColors.length],
        },
        this.contactTex,
        true,
        appearance
      );

      rig.root.position.set(wp.x, groundHeightAt(wp.x, wp.z) + 0.08, wp.z);
      this.root.add(rig.root);

      this.peds.push({
        rig,
        x: wp.x,
        z: wp.z,
        spawnX: wp.x,
        spawnZ: wp.z,
        rotY: 0,
        speed: arch.speedMin + (arch.speedMax - arch.speedMin) * frac,
        loopIndex,
        wpIndex: (wpIndex + 1) % loop.length,
        state: 'walk',
        stateTimer: 0,
        stateDuration: 0,
        scaredTimer: 0,
        knockVx: 0,
        knockVz: 0,
        hitCount: 0,
        hitCooldown: 0,
        hp: arch.maxHp,
        maxHp: arch.maxHp,
        isFemale: arch.isFemale,
        isTough: arch.isTough,
        willFight: true, // Struck NPCs fight back!
        thudPlayed: false,
        fightAttackTimer: 0,
        fightAttackDuration: 0.52,
        fightAttackImpactDone: false,
        fightCooldown: 0.6,
        staggerVariant: 0,
      });
    }
  }

  public dispose(): void {
    this.disposeEntities();
  }

  public addWantedHeat(amount: number, _bikeX: number, _bikeZ: number): void {
    this.wantedStars = Math.min(3, Math.max(this.wantedStars, amount));
    this.wantedCooldown = 12 + this.wantedStars * 3;
  }

  public clearWanted(): void {
    this.wantedStars = 0;
    this.wantedCooldown = 0;
    this.zabitaAlertTimer = 0;
    this.clearZabitas();
  }

  public findNearestMeleeTarget(
    attackerX: number,
    attackerZ: number,
    attackerRotY: number,
    maxDist = 3.4
  ): { x: number; z: number; yaw: number; dist: number } | null {
    const fwdX = Math.sin(attackerRotY);
    const fwdZ = Math.cos(attackerRotY);
    let best: { x: number; z: number; yaw: number; dist: number; score: number } | null = null;

    for (const p of this.peds) {
      if (p.state === 'fall' || p.state === 'getup' || p.state === 'dead') continue;
      const dx = p.x - attackerX;
      const dz = p.z - attackerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > maxDist || dist < 0.05) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      // Forgiving 120° cone or very close proximity (<1.6m)
      if (dist > 1.6 && dot < -0.25) continue;
      const score = dist - dot * 0.9;
      if (!best || score < best.score) {
        best = { x: p.x, z: p.z, yaw: Math.atan2(dx, dz), dist, score };
      }
    }

    return best ? { x: best.x, z: best.z, yaw: best.yaw, dist: best.dist } : null;
  }

  public applyMeleeStrike(
    attackerX: number,
    attackerZ: number,
    attackerRotY: number,
    kind: 'punch' | 'kick',
    variant = 0
  ): MeleeStrikeResult {
    const isKick = kind === 'kick';
    const isRoundhouse = isKick && variant % 2 === 1;
    const isHookFinisher = !isKick && variant % 3 === 2;
    const isHeavy = isKick || isHookFinisher;

    const reach = isRoundhouse ? 3.15 : isKick ? 2.95 : isHookFinisher ? 2.55 : 2.38;
    const minDot = isRoundhouse ? -0.05 : isKick ? 0.12 : 0.18;
    const fwdX = Math.sin(attackerRotY);
    const fwdZ = Math.cos(attackerRotY);

    let hitAny = false;
    let bestHitX = attackerX + fwdX * 1.15;
    let bestHitZ = attackerZ + fwdZ * 1.15;
    let bestHitY = groundHeightAt(bestHitX, bestHitZ) + (isKick ? 0.98 : 1.32);
    let knockedAny = false;
    let bestIsFemale = false;
    let bestDefeated = false;
    let maxHits = 0;

    for (const p of this.peds) {
      if (p.hitCooldown > 0 || p.state === 'fall' || p.state === 'dead') continue;
      const dx = p.x - attackerX;
      const dz = p.z - attackerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > reach) continue;

      const inv = dist > 0.001 ? 1 / dist : 0;
      const nx = dist > 0.001 ? dx * inv : fwdX;
      const nz = dist > 0.001 ? dz * inv : fwdZ;
      const dot = nx * fwdX + nz * fwdZ;
      if (dist > 1.25 && dot < minDot) continue;

      // Clean hit registered!
      hitAny = true;
      p.hitCooldown = 0.22;
      p.hitCount += 1;
      p.staggerVariant = variant;
      p.fightAttackTimer = 0;
      p.fightAttackImpactDone = false;
      p.willFight = true;

      const damage = isRoundhouse ? 56 : isKick ? 46 : isHookFinisher ? 42 : 28;
      p.hp = Math.max(0, p.hp - damage);
      const defeated = p.hp <= 0;

      const shouldKnockdown = isHeavy || p.hitCount % 3 === 0 || defeated;
      const launchSpeed = isRoundhouse
        ? 10.6
        : isKick
        ? 9.4
        : isHookFinisher
        ? 8.2
        : 4.8;

      p.knockVx = nx * launchSpeed;
      p.knockVz = nz * launchSpeed;
      // Face toward attacker so fall tumbles naturally backward onto their back
      p.rotY = Math.atan2(-nx, -nz);

      if (shouldKnockdown) {
        p.state = 'fall';
        p.stateTimer = 0;
        p.stateDuration = defeated ? 1.5 : isRoundhouse ? 2.1 : isKick ? 1.9 : 1.65;
        p.thudPlayed = false;
        knockedAny = true;
      } else {
        p.state = 'stagger';
        p.stateTimer = 0;
        p.stateDuration = 0.45;
      }

      p.scaredTimer = 0;

      bestHitX = p.x;
      bestHitZ = p.z;
      bestHitY = groundHeightAt(p.x, p.z) + (isKick ? 0.96 : 1.32);
      bestIsFemale = p.isFemale;
      bestDefeated = bestDefeated || defeated;
      maxHits = Math.max(maxHits, p.hitCount);
    }

    if (hitAny) {
      if (bestDefeated) {
        // NPC died! Trigger Zabıta alert & spawn chasing Zabıta officers!
        this.spawnZabitaSquad(attackerX, attackerZ);
      } else {
        this.addWantedHeat(knockedAny ? 2 : 1, attackerX, attackerZ);
      }
      // Nearby uninvolved pedestrians scatter
      for (const p of this.peds) {
        if (Math.hypot(p.x - bestHitX, p.z - bestHitZ) < 12) {
          if (p.state === 'walk' && !p.isTough) {
            p.scaredTimer = Math.max(p.scaredTimer, 5.5);
            p.state = 'flee';
          }
        }
      }
    }

    return {
      hit: hitAny,
      hitX: bestHitX,
      hitY: bestHitY,
      hitZ: bestHitZ,
      knockedDown: knockedAny,
      isHeavy,
      isFemale: bestIsFemale,
      defeated: bestDefeated,
      hitCount: maxHits,
    };
  }

  public update(
    dt: number,
    bike: BikePhysicsState,
    playerOnBike: boolean,
    playerX: number,
    playerZ: number,
    _isNight: boolean,
    _nsGreen: boolean,
    _onTrafficHit: (impactSpeed: number) => void,
    _onPoliceBust: () => void,
    onNpcGroundThud?: () => void,
    onPlayerHit?: (fromX: number, fromZ: number) => void,
    onZabitaCatch?: () => void
  ): void {
    const focusX = playerOnBike ? bike.x : playerX;
    const focusZ = playerOnBike ? bike.z : playerZ;

    for (const p of this.peds) {
      const loop = this.pedLoops[p.loopIndex];
      if (!loop || loop.length === 0) continue;

      if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);
      if (p.scaredTimer > 0) p.scaredTimer = Math.max(0, p.scaredTimer - dt);
      if (p.fightCooldown > 0) p.fightCooldown = Math.max(0, p.fightCooldown - dt);

      // --- 0. DEAD (stays down on ground, respawns after 45s) ---
      if (p.state === 'dead') {
        p.stateTimer += dt;
        p.rig.animate(dt, 'fall', 0, 0, 0, undefined, 1, p.staggerVariant);
        p.rig.root.position.set(p.x, groundHeightAt(p.x, p.z) + 0.08, p.z);
        p.rig.root.rotation.y = p.rotY;
        if (p.stateTimer >= p.stateDuration) {
          p.hp = p.maxHp;
          p.hitCount = 0;
          p.willFight = true;
          p.state = 'walk';
          p.stateTimer = 0;
          p.x = p.spawnX;
          p.z = p.spawnZ;
        }
        continue;
      }

      // --- 1. STAGGER (light punch flinch -> fight back!) ---
      if (p.state === 'stagger') {
        p.stateTimer += dt;
        p.x += p.knockVx * dt;
        p.z += p.knockVz * dt;
        const drag = Math.max(0, 1 - dt * 7.2);
        p.knockVx *= drag;
        p.knockVz *= drag;

        const col = resolveCircleAABB(p.x, p.z, 0.44, this.colliders);
        p.x = col.x;
        p.z = col.z;

        const progress = Math.min(1, p.stateTimer / Math.max(0.01, p.stateDuration));
        p.rig.animate(dt, 'stagger', 0, 0, 0, undefined, progress, p.staggerVariant);
        p.rig.root.position.set(p.x, groundHeightAt(p.x, p.z) + 0.08, p.z);
        p.rig.root.rotation.y = p.rotY;

        if (p.stateTimer >= p.stateDuration) {
          if (p.willFight && !playerOnBike && Math.hypot(focusX - p.x, focusZ - p.z) < 16) {
            p.state = 'fight';
            p.fightCooldown = 0.45;
          } else {
            p.state = 'flee';
            p.scaredTimer = Math.max(p.scaredTimer, 6.0);
          }
        }
        continue;
      }

      // --- 2. FALL / KNOCKDOWN ---
      if (p.state === 'fall') {
        p.stateTimer += dt;
        p.x += p.knockVx * dt;
        p.z += p.knockVz * dt;
        const drag = Math.max(0, 1 - dt * 5.0);
        p.knockVx *= drag;
        p.knockVz *= drag;

        const col = resolveCircleAABB(p.x, p.z, 0.46, this.colliders);
        if (col.hit) {
          p.knockVx *= -0.25;
          p.knockVz *= -0.25;
        }
        p.x = col.x;
        p.z = col.z;

        const progress = Math.min(1, p.stateTimer / Math.max(0.01, p.stateDuration));
        if (!p.thudPlayed && progress >= 0.27) {
          p.thudPlayed = true;
          onNpcGroundThud?.();
        }
        p.rig.animate(dt, 'fall', 0, 0, 0, undefined, progress, p.staggerVariant);
        p.rig.root.position.set(p.x, groundHeightAt(p.x, p.z) + 0.08, p.z);
        p.rig.root.rotation.y = p.rotY;

        if (p.stateTimer >= p.stateDuration) {
          if (p.hp <= 0) {
            // NPC is defeated (dead) — stays down until respawn timer expires
            p.state = 'dead';
            p.stateTimer = 0;
            p.stateDuration = 45;
          } else {
            p.state = 'getup';
            p.stateTimer = 0;
            p.stateDuration = 0.72;
          }
        }
        continue;
      }

      // --- 3. SMOOTH GET-UP ---
      if (p.state === 'getup') {
        p.stateTimer += dt;
        const progress = Math.min(1, p.stateTimer / Math.max(0.01, p.stateDuration));
        p.rig.animate(dt, 'getup', 0, 0, 0, undefined, progress, 0);
        p.rig.root.position.set(p.x, groundHeightAt(p.x, p.z) + 0.08, p.z);
        p.rig.root.rotation.y = p.rotY;

        if (p.stateTimer >= p.stateDuration) {
          if (p.willFight && !playerOnBike && p.hp > 0 && Math.hypot(focusX - p.x, focusZ - p.z) < 16) {
            p.state = 'fight';
            p.fightCooldown = 0.6;
          } else {
            p.state = 'flee';
            p.scaredTimer = 8.0;
          }
        }
        continue;
      }

      // --- 4. TOUGH GUY FIGHT-BACK AI ---
      if (p.state === 'fight') {
        const dxP = focusX - p.x;
        const dzP = focusZ - p.z;
        const distP = Math.hypot(dxP, dzP);

        if (playerOnBike || distP > 15) {
          p.state = 'walk';
          continue;
        }

        const desiredYaw = Math.atan2(dxP, dzP);
        let diff = desiredYaw - p.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.rotY += diff * Math.min(1, dt * 8);

        if (p.fightAttackTimer > 0) {
          p.fightAttackTimer += dt;
          const prog = Math.min(1, p.fightAttackTimer / Math.max(0.01, p.fightAttackDuration));
          if (!p.fightAttackImpactDone && prog >= 0.36) {
            p.fightAttackImpactDone = true;
            if (distP < 2.05) {
              onPlayerHit?.(p.x, p.z);
            }
          }
          p.rig.animate(dt, 'punch', 0, 0, 0, undefined, prog, p.hitCount % 2);
          if (p.fightAttackTimer >= p.fightAttackDuration) {
            p.fightAttackTimer = 0;
            p.fightCooldown = 1.05 + Math.random() * 0.4;
          }
        } else if (distP > 1.85) {
          const chaseSpd = 2.65;
          p.x += Math.sin(p.rotY) * chaseSpd * dt;
          p.z += Math.cos(p.rotY) * chaseSpd * dt;
          const col = resolveCircleAABB(p.x, p.z, 0.42, this.colliders);
          p.x = col.x;
          p.z = col.z;
          p.rig.animate(dt, 'run', 0.8, 0, 0);
        } else {
          p.rig.animate(dt, 'guard', 0, 0, 0);
          if (p.fightCooldown <= 0) {
            p.fightAttackTimer = 0.001;
            p.fightAttackImpactDone = false;
          }
        }

        p.rig.root.position.set(p.x, groundHeightAt(p.x, p.z) + 0.08, p.z);
        p.rig.root.rotation.y = p.rotY;
        continue;
      }

      // --- 5. NORMAL WALK / FLEE ---
      const target = loop[p.wpIndex % loop.length];
      if (!target) continue;
      let moveTargetX = target.x;
      let moveTargetZ = target.z;

      if (p.scaredTimer > 0) {
        p.state = 'flee';
        // Actively run away from player!
        const awayX = p.x - focusX;
        const awayZ = p.z - focusZ;
        const awayLen = Math.hypot(awayX, awayZ);
        if (awayLen > 0.01 && awayLen < 22) {
          moveTargetX = p.x + (awayX / awayLen) * 10;
          moveTargetZ = p.z + (awayZ / awayLen) * 10;
        }
      } else {
        p.state = 'walk';
      }

      const dx = moveTargetX - p.x;
      const dz = moveTargetZ - p.z;
      const dist = Math.hypot(dx, dz);

      if (p.state === 'walk' && dist < 1.2) {
        p.wpIndex = (p.wpIndex + 1) % loop.length;
      } else if (dist > 0.1) {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - p.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.rotY += diff * Math.min(1, dt * (p.state === 'flee' ? 8.5 : 5.4));

        // Naturally ease walking speed while executing sharper corner turns
        const turnSlow = p.state === 'flee' ? 1.0 : Math.max(0.58, 1 - Math.abs(diff) * 0.28);
        const prevX = p.x;
        const prevZ = p.z;
        const moveSpeed = (p.state === 'flee' ? p.speed * 2.25 : p.speed) * turnSlow;
        p.x += Math.sin(p.rotY) * moveSpeed * dt;
        p.z += Math.cos(p.rotY) * moveSpeed * dt;

        const distFocus = Math.hypot(p.x - focusX, p.z - focusZ);
        if (distFocus < 115 || p.state === 'flee') {
          const pCol = resolveCircleAABB(p.x, p.z, 0.42, this.colliders);
          if (pCol.hit && p.state === 'flee') {
            // Slide tangentially along the wall normal instead of getting stuck running into a building
            const nx = pCol.x - p.x;
            const nz = pCol.z - p.z;
            const nLen = Math.hypot(nx, nz);
            if (nLen > 0.001) {
              const tx = -nz / nLen;
              const tz = nx / nLen;
              const awayDot = tx * (pCol.x - focusX) + tz * (pCol.z - focusZ);
              const sign = awayDot >= 0 ? 1 : -1;
              const slideYaw = Math.atan2(tx * sign, tz * sign);
              p.rotY = slideYaw;
              const slideCol = resolveCircleAABB(
                prevX + tx * sign * moveSpeed * dt,
                prevZ + tz * sign * moveSpeed * dt,
                0.42,
                this.colliders
              );
              p.x = slideCol.x;
              p.z = slideCol.z;
            } else {
              p.x = pCol.x;
              p.z = pCol.z;
            }
            p.wpIndex = (p.wpIndex + 1) % loop.length;
          } else {
            p.x = pCol.x;
            p.z = pCol.z;
          }
        }

        p.rig.root.visible = distFocus < 115;
        if (distFocus < 58) {
          p.rig.animate(dt, p.state === 'flee' ? 'run' : 'walk', p.state === 'flee' ? 1.0 : 0.88 * turnSlow, 0, 0);
          // Subtle glance toward player when passing nearby
          if (p.state === 'walk' && distFocus < 5.5) {
            const toPlayer = Math.atan2(focusX - p.x, focusZ - p.z);
            let headDelta = toPlayer - p.rotY;
            while (headDelta > Math.PI) headDelta -= Math.PI * 2;
            while (headDelta < -Math.PI) headDelta += Math.PI * 2;
            const clampedYaw = Math.max(-0.55, Math.min(0.55, headDelta));
            p.rig.head.rotation.y += (clampedYaw - p.rig.head.rotation.y) * Math.min(1, dt * 6);
          }
        }
      }

      if (p.rig.root.visible) {
        p.rig.root.position.set(p.x, groundHeightAt(p.x, p.z) + 0.08, p.z);
        p.rig.root.rotation.y = p.rotY;
      }

      // Avoid motorcycle cleanly
      const bdx = bike.x - p.x;
      const bdz = bike.z - p.z;
      const bd = Math.hypot(bdx, bdz);
      if (bd < 1.35 && bd > 0.01) {
        p.x -= (bdx / bd) * (1.35 - bd);
        p.z -= (bdz / bd) * (1.35 - bd);
        p.scaredTimer = 3.0;
        p.state = 'flee';
        if (Math.hypot(bike.vx, bike.vz) > 4.5 && playerOnBike) {
          this.addWantedHeat(1, bike.x, bike.z);
        }
      }
    }

    // --- UPDATE ZABITA OFFICERS ---
    if (this.zabitaAlertTimer > 0) {
      this.zabitaAlertTimer = Math.max(0, this.zabitaAlertTimer - dt);
      for (const z of this.zabitas) {
        if (z.attackCooldown > 0) z.attackCooldown = Math.max(0, z.attackCooldown - dt);
        if (z.catchCooldown > 0) z.catchCooldown = Math.max(0, z.catchCooldown - dt);
        const dxP = focusX - z.x;
        const dzP = focusZ - z.z;
        const distP = Math.hypot(dxP, dzP);
        if (distP > 0.05) {
          const desiredYaw = Math.atan2(dxP, dzP);
          let diff = desiredYaw - z.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          z.rotY += diff * Math.min(1, dt * 8.5);
        }
        if (distP > 1.75) {
          const chaseSpd = playerOnBike ? 6.8 : 4.4;
          z.x += Math.sin(z.rotY) * chaseSpd * dt;
          z.z += Math.cos(z.rotY) * chaseSpd * dt;
          const zCol = resolveCircleAABB(z.x, z.z, 0.44, this.colliders);
          z.x = zCol.x;
          z.z = zCol.z;
          z.rig.animate(dt, 'run', 1.0, 0, 0);
        } else {
          z.rig.animate(dt, 'punch', 0, 0, 0, undefined, 0.45, 0);
          if (z.catchCooldown <= 0) {
            z.catchCooldown = 3.5;
            onZabitaCatch?.();
            this.clearWanted();
            break;
          } else if (z.attackCooldown <= 0 && !playerOnBike) {
            z.attackCooldown = 1.25;
            onPlayerHit?.(z.x, z.z);
          }
        }
        z.rig.root.position.set(z.x, groundHeightAt(z.x, z.z) + 0.08, z.z);
        z.rig.root.rotation.y = z.rotY;
      }
      if (this.zabitaAlertTimer <= 0) {
        this.clearZabitas();
      }
    } else if (this.zabitas.length > 0) {
      this.clearZabitas();
    }

    if (this.wantedStars > 0) {
      this.wantedCooldown -= dt;
      if (this.wantedCooldown <= 0) {
        this.clearWanted();
      }
    }
  }
}
