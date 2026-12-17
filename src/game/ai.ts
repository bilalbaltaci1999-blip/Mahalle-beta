import * as THREE from 'three';
import { buildCharacterModel, CharacterRig } from './models';
import { DEFAULT_CLOTHING } from './config';
import { BikePhysicsState, resolveCircleAABB } from './physics';
import { AABB } from './types';
import { groundHeightAt } from './world';

interface PedestrianNPC {
  rig: CharacterRig;
  x: number;
  z: number;
  rotY: number;
  speed: number;
  loopIndex: number;
  wpIndex: number;
  scaredTimer: number;
}

export class MahalleAIManager {
  public root = new THREE.Group();
  private peds: PedestrianNPC[] = [];

  public wantedStars = 0;
  public wantedCooldown = 0;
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

  private disposeEntities(): void {
    for (const p of this.peds) p.rig.dispose();
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.peds = [];
  }

  public rebuild(density: 'low' | 'medium' | 'high'): void {
    this.disposeEntities();

    const pedCount = density === 'low' ? 6 : density === 'medium' ? 11 : 16;
    const jacketPalette = ['#1e3a8a', '#991b1b', '#3f6212', '#7c2d12', '#334155', '#b45309'];
    const pantsPalette = ['#1d4ed8', '#18181b', '#52525b'];

    for (let i = 0; i < pedCount; i++) {
      if (this.pedLoops.length === 0) break;
      const loopIndex = i % this.pedLoops.length;
      const loop = this.pedLoops[loopIndex];
      if (!loop || loop.length === 0) continue;
      const wpIndex = i % loop.length;
      const wp = loop[wpIndex];
      const rig = buildCharacterModel(
        {
          ...DEFAULT_CLOTHING,
          helmetType: 'none',
          jacketStyle: i % 2 === 0 ? 'hoodie' : 'tshirt',
          jacketColor: jacketPalette[i % jacketPalette.length],
          pantsColor: pantsPalette[i % pantsPalette.length],
        },
        this.contactTex,
        true
      );
      rig.root.position.set(wp.x, 0.08, wp.z);
      this.root.add(rig.root);

      this.peds.push({
        rig,
        x: wp.x,
        z: wp.z,
        rotY: 0,
        speed: 1.5 + (i % 3) * 0.25,
        loopIndex,
        wpIndex: (wpIndex + 1) % loop.length,
        scaredTimer: 0,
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
  }

  public reactToHorn(playerX: number, playerZ: number): void {
    for (const p of this.peds) {
      const d = Math.hypot(p.x - playerX, p.z - playerZ);
      if (d < 12) {
        p.scaredTimer = 2.4;
      }
    }
  }

  public update(
    dt: number,
    bike: BikePhysicsState,
    playerOnBike: boolean,
    _isNight: boolean,
    _nsGreen: boolean,
    _onTrafficHit: (impactSpeed: number) => void,
    _onPoliceBust: () => void
  ): void {
    // Update Pedestrians (Car-free open neighborhood roads)
    for (const p of this.peds) {
      const loop = this.pedLoops[p.loopIndex];
      if (!loop || loop.length === 0) continue;
      const target = loop[p.wpIndex % loop.length];
      if (!target) continue;
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const dist = Math.hypot(dx, dz);

      if (p.scaredTimer > 0) p.scaredTimer -= dt;

      if (dist < 1.2) {
        p.wpIndex = (p.wpIndex + 1) % loop.length;
      } else {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - p.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.rotY += diff * Math.min(1, dt * 6);

        const moveSpeed = p.scaredTimer > 0 ? p.speed * 2.1 : p.speed;
        p.x += Math.sin(p.rotY) * moveSpeed * dt;
        p.z += Math.cos(p.rotY) * moveSpeed * dt;

        // Keep pedestrians out of buildings
        const pCol = resolveCircleAABB(p.x, p.z, 0.42, this.colliders);
        p.x = pCol.x;
        p.z = pCol.z;

        // Distance LOD: only run limb animation when close to player (saves mobile CPU)
        if (Math.hypot(p.x - bike.x, p.z - bike.z) < 65) {
          p.rig.animate(dt, p.scaredTimer > 0 ? 'run' : 'walk', 0.9, 0, 0);
        }
      }

      p.rig.root.position.set(p.x, groundHeightAt(p.x, p.z) + 0.08, p.z);
      p.rig.root.rotation.y = p.rotY;

      // Avoid bike cleanly
      const bdx = bike.x - p.x;
      const bdz = bike.z - p.z;
      const bd = Math.hypot(bdx, bdz);
      if (bd < 1.35 && bd > 0.01) {
        p.x -= (bdx / bd) * (1.35 - bd);
        p.z -= (bdz / bd) * (1.35 - bd);
        p.scaredTimer = 2.5;
        if (Math.hypot(bike.vx, bike.vz) > 4.5 && playerOnBike) {
          this.addWantedHeat(1, bike.x, bike.z);
        }
      }
    }

    // Heat cooldown ticks down cleanly without spawning cars
    if (this.wantedStars > 0) {
      this.wantedCooldown -= dt;
      if (this.wantedCooldown <= 0) {
        this.clearWanted();
      }
    }
  }
}
