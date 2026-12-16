import * as THREE from 'three';
import { buildCarModel, buildCharacterModel, CarRig, CharacterRig } from './models';
import { DEFAULT_CLOTHING } from './config';
import { BikePhysicsState, resolveCircleAABB } from './physics';
import { AABB } from './types';
import { groundHeightAt } from './world';

export interface RoadGraphNode {
  id: string;
  x: number;
  z: number;
  neighbors: string[];
  isOuter: boolean;
}

// Connected Turkish neighborhood + outer highway boulevard intersection graph
export const ROAD_GRAPH: RoadGraphNode[] = [
  // Central Avenue & Inner Ring (3x3 grid)
  { id: 'c', x: 0, z: 0, neighbors: ['n1', 's1', 'w1', 'e1'], isOuter: false },
  { id: 'n1', x: 0, z: -48, neighbors: ['c', 'nw1', 'ne1', 'n2'], isOuter: false },
  { id: 's1', x: 0, z: 48, neighbors: ['c', 'sw1', 'se1', 's2'], isOuter: false },
  { id: 'w1', x: -48, z: 0, neighbors: ['c', 'nw1', 'sw1', 'w2'], isOuter: false },
  { id: 'e1', x: 48, z: 0, neighbors: ['c', 'ne1', 'se1', 'e2'], isOuter: false },
  { id: 'nw1', x: -48, z: -48, neighbors: ['n1', 'w1'], isOuter: false },
  { id: 'ne1', x: 48, z: -48, neighbors: ['n1', 'e1'], isOuter: false },
  { id: 'sw1', x: -48, z: 48, neighbors: ['s1', 'w1'], isOuter: false },
  { id: 'se1', x: 48, z: 48, neighbors: ['s1', 'e1'], isOuter: false },

  // Outer Commercial, Industrial & Coastal Boulevard Ring
  { id: 'n2', x: 0, z: -112, neighbors: ['n1', 'nw2', 'ne2'], isOuter: true },
  { id: 's2', x: 0, z: 126, neighbors: ['s1', 'sw2', 'se2'], isOuter: true },
  { id: 'w2', x: -112, z: 0, neighbors: ['w1', 'nw2', 'sw2'], isOuter: true },
  { id: 'e2', x: 112, z: 0, neighbors: ['e1', 'ne2', 'se2'], isOuter: true },
  { id: 'nw2', x: -112, z: -112, neighbors: ['n2', 'w2'], isOuter: true },
  { id: 'ne2', x: 112, z: -112, neighbors: ['n2', 'e2'], isOuter: true },
  { id: 'sw2', x: -112, z: 126, neighbors: ['s2', 'w2'], isOuter: true },
  { id: 'se2', x: 112, z: 126, neighbors: ['s2', 'e2'], isOuter: true },
];

const ROAD_NODE_MAP = new Map<string, RoadGraphNode>(ROAD_GRAPH.map((n) => [n.id, n]));

function computeLaneTarget(from: RoadGraphNode, to: RoadGraphNode): { x: number; z: number } {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz) || 1;
  // Right-hand driving lane offset in Three.js (+fwd = (dx/len, dz/len), right = (-dz/len, dx/len))
  const rightX = -dz / len;
  const rightZ = dx / len;
  const laneOffset = 2.1;
  return {
    x: to.x + rightX * laneOffset,
    z: to.z + rightZ * laneOffset,
  };
}

export function findNearestRoadNode(x: number, z: number): RoadGraphNode {
  let best = ROAD_GRAPH[0];
  let bestDist = Infinity;
  for (const n of ROAD_GRAPH) {
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

export function pickNextRoadNode(current: RoadGraphNode, prevId: string | null): RoadGraphNode {
  const allNeighbors: RoadGraphNode[] = [];
  for (const id of current.neighbors) {
    const nb = ROAD_NODE_MAP.get(id);
    if (nb) allNeighbors.push(nb);
  }
  const nonReverse = allNeighbors.filter((n) => n.id !== prevId);
  const pool = nonReverse.length > 0 ? nonReverse : allNeighbors;
  return pool[Math.floor(Math.random() * pool.length)] ?? current;
}

export function pickPoliceRoadTarget(
  polX: number,
  polZ: number,
  targetX: number,
  targetZ: number
): { x: number; z: number } {
  const nearestPol = findNearestRoadNode(polX, polZ);
  let bestNode = nearestPol;
  let bestScore = Math.hypot(nearestPol.x - targetX, nearestPol.z - targetZ);

  for (const nid of nearestPol.neighbors) {
    const nb = ROAD_NODE_MAP.get(nid);
    if (!nb) continue;
    const dToTarget = Math.hypot(nb.x - targetX, nb.z - targetZ);
    if (dToTarget < bestScore) {
      bestScore = dToTarget;
      bestNode = nb;
    }
  }
  return { x: bestNode.x, z: bestNode.z };
}

interface TrafficCar {
  rig: CarRig;
  x: number;
  z: number;
  rotY: number;
  speed: number;
  baseSpeed: number;
  prevNodeId: string | null;
  fromNode: RoadGraphNode;
  toNode: RoadGraphNode;
  laneX: number;
  laneZ: number;
  hornFlashTimer: number;
}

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
  private cars: TrafficCar[] = [];
  private peds: PedestrianNPC[] = [];
  private policeCar: {
    rig: CarRig;
    active: boolean;
    x: number;
    z: number;
    rotY: number;
    speed: number;
  } | null = null;

  public wantedStars = 0;
  public wantedCooldown = 0;
  private trafficLoops: Array<Array<{ x: number; z: number }>>;
  private pedLoops: Array<Array<{ x: number; z: number }>>;
  private colliders: AABB[];
  private contactTex: THREE.Texture;

  constructor(
    trafficLoops: Array<Array<{ x: number; z: number }>>,
    pedLoops: Array<Array<{ x: number; z: number }>>,
    colliders: AABB[],
    contactTex: THREE.Texture,
    density: 'low' | 'medium' | 'high'
  ) {
    this.trafficLoops = trafficLoops;
    this.pedLoops = pedLoops;
    this.colliders = colliders;
    this.contactTex = contactTex;
    this.rebuild(density);
  }

  private disposeEntities(): void {
    for (const c of this.cars) c.rig.dispose();
    for (const p of this.peds) p.rig.dispose();
    this.policeCar?.rig.dispose();
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.cars = [];
    this.peds = [];
    this.policeCar = null;
  }

  public rebuild(density: 'low' | 'medium' | 'high'): void {
    this.disposeEntities();
    void this.trafficLoops;

    const carCount = density === 'low' ? 5 : density === 'medium' ? 8 : 12;
    const pedCount = density === 'low' ? 6 : density === 'medium' ? 10 : 14;

    const carColors = [0xf8fafc, 0xdc2626, 0x0284c7, 0xfacc15, 0x334155, 0x16a34a];
    const startNodes = ROAD_GRAPH.filter((n) => n.id !== 'c');

    for (let i = 0; i < carCount; i++) {
      const fromNode = startNodes[i % startNodes.length];
      const toNode = pickNextRoadNode(fromNode, null);
      const laneTarget = computeLaneTarget(fromNode, toNode);
      const kind = i % 3 === 1 ? 'dolmus' : 'sedan';
      const rig = buildCarModel(
        kind,
        kind === 'dolmus' ? 0xf8fafc : carColors[i % carColors.length],
        this.contactTex
      );

      const dx = laneTarget.x - fromNode.x;
      const dz = laneTarget.z - fromNode.z;
      const startYaw = Math.atan2(dx, dz);
      // Spawn spaced along edge with right-hand lane offset
      const startFrac = 0.25 + ((i * 0.19) % 0.5);
      const startX = fromNode.x + (laneTarget.x - fromNode.x) * startFrac;
      const startZ = fromNode.z + (laneTarget.z - fromNode.z) * startFrac;

      rig.root.position.set(startX, 0, startZ);
      rig.root.rotation.y = startYaw;
      this.root.add(rig.root);

      const isOuter = fromNode.isOuter && toNode.isOuter;
      this.cars.push({
        rig,
        x: startX,
        z: startZ,
        rotY: startYaw,
        speed: isOuter ? 11 : 7.5,
        baseSpeed: (kind === 'dolmus' ? 7.6 : 8.8 + (i % 3) * 0.7) * (isOuter ? 1.42 : 1.0),
        prevNodeId: fromNode.id,
        fromNode,
        toNode,
        laneX: laneTarget.x,
        laneZ: laneTarget.z,
        hornFlashTimer: 0,
      });
    }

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
        this.contactTex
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

    // Police patrol car (hidden until wantedStars > 0)
    const polRig = buildCarModel('police', 0xf8fafc, this.contactTex);
    polRig.root.visible = this.wantedStars > 0;
    this.root.add(polRig.root);
    this.policeCar = {
      rig: polRig,
      active: this.wantedStars > 0,
      x: 48,
      z: 48,
      rotY: 0,
      speed: 0,
    };
  }

  public dispose(): void {
    this.disposeEntities();
  }

  public addWantedHeat(amount: number, bikeX: number, bikeZ: number): void {
    const prev = this.wantedStars;
    this.wantedStars = Math.min(3, Math.max(this.wantedStars, amount));
    this.wantedCooldown = 14 + this.wantedStars * 4;

    if (prev === 0 && this.wantedStars > 0 && this.policeCar) {
      this.policeCar.active = true;
      this.policeCar.rig.root.visible = true;
      // Spawn police on opposite street intersection
      this.policeCar.x = bikeX > 0 ? -48 : 48;
      this.policeCar.z = bikeZ > 0 ? -48 : 48;
      this.policeCar.speed = 10;
    }
  }

  public clearWanted(): void {
    this.wantedStars = 0;
    this.wantedCooldown = 0;
    if (this.policeCar) {
      this.policeCar.active = false;
      this.policeCar.rig.root.visible = false;
    }
  }

  public reactToHorn(playerX: number, playerZ: number): void {
    for (const p of this.peds) {
      const d = Math.hypot(p.x - playerX, p.z - playerZ);
      if (d < 12) {
        p.scaredTimer = 2.4;
      }
    }
    for (const c of this.cars) {
      const d = Math.hypot(c.x - playerX, c.z - playerZ);
      if (d < 16) {
        c.hornFlashTimer = 0.65;
      }
    }
  }

  public update(
    dt: number,
    bike: BikePhysicsState,
    playerOnBike: boolean,
    isNight: boolean,
    nsGreen: boolean,
    onTrafficHit: (impactSpeed: number) => void,
    onPoliceBust: () => void
  ): void {
    // Update Dynamic Intersection Traffic Cars
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (car.hornFlashTimer > 0) car.hornFlashTimer = Math.max(0, car.hornFlashTimer - dt);
      const flashBoost = car.hornFlashTimer > 0 && Math.floor(car.hornFlashTimer * 12) % 2 === 0 ? 3.2 : 0;
      car.rig.headlightsMat.emissiveIntensity = (isNight ? 2.0 : 0.35) + flashBoost;

      const dx = car.laneX - car.x;
      const dz = car.laneZ - car.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 2.2) {
        const prevId = car.fromNode.id;
        car.fromNode = car.toNode;
        car.toNode = pickNextRoadNode(car.fromNode, prevId);
        car.prevNodeId = prevId;
        const nextLane = computeLaneTarget(car.fromNode, car.toNode);
        car.laneX = nextLane.x;
        car.laneZ = nextLane.z;
      } else {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - car.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        car.rotY += diff * Math.min(1, dt * 5.2);

        let blocked = false;
        const fwdX = Math.sin(car.rotY);
        const fwdZ = Math.cos(car.rotY);

        // Obey central intersection (0,0) traffic signals
        const movingNS = Math.abs(fwdZ) > Math.abs(fwdX);
        if (movingNS && !nsGreen && Math.abs(car.x) < 7 && car.z * fwdZ < -7 && Math.abs(car.z) < 14) {
          blocked = true;
        }
        if (!movingNS && nsGreen && Math.abs(car.z) < 7 && car.x * fwdX < -7 && Math.abs(car.x) < 14) {
          blocked = true;
        }

        // Player ahead detection
        const toBikeX = bike.x - car.x;
        const toBikeZ = bike.z - car.z;
        const bikeDist = Math.hypot(toBikeX, toBikeZ);
        if (bikeDist < 7.2 && toBikeX * fwdX + toBikeZ * fwdZ > 2.0) {
          blocked = true;
        }

        // Other vehicles ahead detection
        for (let j = 0; j < this.cars.length; j++) {
          if (i === j) continue;
          const other = this.cars[j];
          const ox = other.x - car.x;
          const oz = other.z - car.z;
          const od = Math.hypot(ox, oz);
          if (od < 8.2 && ox * fwdX + oz * fwdZ > 1.8) {
            blocked = true;
            break;
          }
        }

        const isOuter = car.fromNode.isOuter && car.toNode.isOuter;
        const cruiseSpeed = car.baseSpeed * (isOuter ? 1.15 : 0.92);
        const targetSpeed = blocked ? 0 : cruiseSpeed;
        car.speed += (targetSpeed - car.speed) * Math.min(1, dt * (blocked ? 7.5 : 2.6));
        car.rig.brakeLightsMat.emissiveIntensity = blocked || car.speed < cruiseSpeed * 0.45 ? 2.8 : 0.55;

        car.x += fwdX * car.speed * dt;
        car.z += fwdZ * car.speed * dt;

        // Keep cars clear of roadside buildings
        const cCol = resolveCircleAABB(car.x, car.z, 1.15, this.colliders);
        if (cCol.hit) {
          car.x = cCol.x;
          car.z = cCol.z;
        }

        for (const w of car.rig.wheels) {
          w.rotation.x += (car.speed / 0.34) * dt;
        }
      }

      const gy = groundHeightAt(car.x, car.z);
      car.rig.root.position.set(car.x, gy, car.z);
      car.rig.root.rotation.y = car.rotY;

      // Bike <-> Car collision check
      const cdx = bike.x - car.x;
      const cdz = bike.z - car.z;
      const cdist = Math.hypot(cdx, cdz);
      if (cdist < 2.25 && cdist > 0.01) {
        const nx = cdx / cdist;
        const nz = cdz / cdist;
        const push = 2.25 - cdist;
        bike.x += nx * push;
        bike.z += nz * push;
        const relSpeed = Math.hypot(bike.vx, bike.vz);
        if (relSpeed > 5 && playerOnBike) {
          bike.vx = nx * 4;
          bike.vz = nz * 4;
          onTrafficHit(relSpeed);
          this.addWantedHeat(1, bike.x, bike.z);
        }
      }
    }

    // Update Pedestrians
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

      // Avoid bike
      const bdx = bike.x - p.x;
      const bdz = bike.z - p.z;
      const bd = Math.hypot(bdx, bdz);
      if (bd < 1.35 && bd > 0.01) {
        p.x -= (bdx / bd) * (1.35 - bd);
        p.z -= (bdz / bd) * (1.35 - bd);
        p.scaredTimer = 2.5;
        if (Math.hypot(bike.vx, bike.vz) > 4.5 && playerOnBike) {
          this.addWantedHeat(2, bike.x, bike.z);
        }
      }
    }

    // Speeding heat check (over 135 km/h inside center streets)
    if (playerOnBike && Math.abs(bike.speed) * 3.6 > 135 && Math.hypot(bike.x, bike.z) < 90) {
      if (this.wantedStars === 0) {
        this.addWantedHeat(1, bike.x, bike.z);
      }
    }

    // Update Police Pursuit with smart road-graph navigation + wall sliding
    if (this.wantedStars > 0 && this.policeCar && this.policeCar.active) {
      const pol = this.policeCar;
      const directDist = Math.hypot(bike.x - pol.x, bike.z - pol.z);
      const navTarget = directDist > 26 ? pickPoliceRoadTarget(pol.x, pol.z, bike.x, bike.z) : { x: bike.x, z: bike.z };

      const dx = navTarget.x - pol.x;
      const dz = navTarget.z - pol.z;
      const desiredYaw = Math.atan2(dx, dz);
      let diff = desiredYaw - pol.rotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      pol.rotY += diff * Math.min(1, dt * 3.8);

      const chaseSpeed = 13.5 + this.wantedStars * 2.4;
      pol.speed += (chaseSpeed - pol.speed) * Math.min(1, dt * 3.2);
      pol.x += Math.sin(pol.rotY) * pol.speed * dt;
      pol.z += Math.cos(pol.rotY) * pol.speed * dt;

      const polCol = resolveCircleAABB(pol.x, pol.z, 1.35, this.colliders);
      if (polCol.hit) {
        pol.x = polCol.x;
        pol.z = polCol.z;
        pol.rotY += (polCol.nx * Math.cos(pol.rotY) - polCol.nz * Math.sin(pol.rotY)) * dt * 2.6;
        pol.speed *= 0.72;
      }

      pol.rig.brakeLightsMat.emissiveIntensity = polCol.hit ? 2.8 : 0.6;
      pol.rig.headlightsMat.emissiveIntensity = isNight ? 2.4 : 0.8;
      pol.rig.root.position.set(pol.x, groundHeightAt(pol.x, pol.z), pol.z);
      pol.rig.root.rotation.y = pol.rotY;

      if (pol.rig.sirenBar) {
        pol.rig.sirenBar.rotation.y += dt * 14;
      }
      for (const w of pol.rig.wheels) {
        w.rotation.x += (pol.speed / 0.34) * dt;
      }

      if (directDist > 60) {
        this.wantedCooldown -= dt * 1.4;
      } else {
        this.wantedCooldown -= dt * 0.25;
      }

      if (this.wantedCooldown <= 0) {
        this.clearWanted();
      } else if (directDist < 2.6 && Math.abs(bike.speed) < 5.5) {
        this.clearWanted();
        onPoliceBust();
      }
    }
  }
}
