import { AABB, BikeMods, InputState, MotorcycleSpec, SuspensionMode } from './types';
import { EXHAUST_OPTIONS, WORLD_HALF_SIZE } from './config';
import { getSurfaceType, groundHeightAt } from './world';

export interface PlayerPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  grounded: boolean;
  onBike: boolean;
  fallTimer: number;
}

export interface BikePhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  rotY: number;
  speed: number; // signed forward speed m/s
  steerAngle: number;
  leanAngle: number;
  wheelieAngle: number; // radians, 0..0.75
  wheelieVel: number;
  suspensionOffset: number;
  suspensionVel: number;
  frontComp: number; // +m = front telescopic fork compressed
  frontCompVel: number;
  rearComp: number; // +m = rear shock absorber compressed
  rearCompVel: number;
  pitchAngle: number; // rad (+ = brake nose-dive, - = throttle squat)
  wheelSpin: number;
  rearWheelSpin?: number;
  isDrifting: boolean;
  isBurnout?: boolean;
  isRevving?: boolean;
  driftIntensity: number;
  grounded: boolean;
  airtimeSec?: number;
  tippedOver: boolean;
  tipTimer: number;
  cleanRideAccumM: number;
}

export interface PhysicsStepEvents {
  crashed: boolean;
  impactSpeed: number;
  damageTaken: number;
  fuelUsed: number;
  distanceDeltaM: number;
  skidIntensity: number;
  isBurnout: boolean;
  isRevving: boolean;
  isAeroTuck: boolean;
  isStoppie: boolean;
  airtimeSec: number;
  rpmRatio: number;
  gear: number;
  gearChanged: 'up' | 'down' | null;
  decelPop: boolean;
  surfaceType: 'asphalt' | 'dirt' | 'offroad';
}

export interface WalkableRoofZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

const COLLIDER_GRID_CELL_SIZE = 16;
const COLLIDER_GRID_MIN_COUNT = 48;
type ColliderGrid = { length: number; cells: Map<string, number[]>; always: number[] };
const colliderGridCache = new WeakMap<AABB[], ColliderGrid>();
const colliderCandidateIndices: number[] = [];
const colliderCandidateSet = new Set<number>();

function getColliderCandidateIndices(x: number, z: number, radius: number, colliders: AABB[]): number[] | null {
  if (colliders.length < COLLIDER_GRID_MIN_COUNT) return null;
  let grid = colliderGridCache.get(colliders);
  if (!grid || grid.length !== colliders.length) {
    const cells = new Map<string, number[]>();
    const always: number[] = [];
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      if (![box.minX, box.maxX, box.minZ, box.maxZ].every(Number.isFinite)) continue;
      const minX = Math.floor(box.minX / COLLIDER_GRID_CELL_SIZE);
      const maxX = Math.floor(box.maxX / COLLIDER_GRID_CELL_SIZE);
      const minZ = Math.floor(box.minZ / COLLIDER_GRID_CELL_SIZE);
      const maxZ = Math.floor(box.maxZ / COLLIDER_GRID_CELL_SIZE);
      if ((maxX - minX + 1) * (maxZ - minZ + 1) > 4096) { always.push(i); continue; }
      for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          const key = `${cx},${cz}`;
          const bucket = cells.get(key);
          if (bucket) bucket.push(i); else cells.set(key, [i]);
        }
      }
    }
    grid = { length: colliders.length, cells, always };
    colliderGridCache.set(colliders, grid);
  }
  const qr = Math.max(0, radius) + 3;
  const minX = Math.floor((x - qr) / COLLIDER_GRID_CELL_SIZE);
  const maxX = Math.floor((x + qr) / COLLIDER_GRID_CELL_SIZE);
  const minZ = Math.floor((z - qr) / COLLIDER_GRID_CELL_SIZE);
  const maxZ = Math.floor((z + qr) / COLLIDER_GRID_CELL_SIZE);
  colliderCandidateIndices.length = 0;
  colliderCandidateSet.clear();
  for (let i = 0; i < grid.always.length; i++) {
    const index = grid.always[i]; colliderCandidateSet.add(index); colliderCandidateIndices.push(index);
  }
  for (let cx = minX; cx <= maxX; cx++) {
    for (let cz = minZ; cz <= maxZ; cz++) {
      const bucket = grid.cells.get(`${cx},${cz}`);
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const index = bucket[i];
        if (!colliderCandidateSet.has(index)) { colliderCandidateSet.add(index); colliderCandidateIndices.push(index); }
      }
    }
  }
  colliderCandidateIndices.sort((a, b) => a - b);
  return colliderCandidateIndices;
}

export function resolveCircleAABB(
  x: number,
  z: number,
  radius: number,
  colliders: AABB[],
  entityY?: number,
  isBike = false
): { x: number; z: number; hit: boolean; nx: number; nz: number } {
  let outX = Number.isFinite(x) ? x : 0;
  let outZ = Number.isFinite(z) ? z : -14;
  let hit = false;
  let hitNx = 0;
  let hitNz = 0;

  const candidateIndices = getColliderCandidateIndices(outX, outZ, radius, colliders);
  const candidateCount = candidateIndices ? candidateIndices.length : colliders.length;
  for (let i = 0; i < candidateCount; i++) {
    const box = colliders[candidateIndices ? candidateIndices[i] : i];
    if (box.disabled) continue;
    if (box.bikeOnly && !isBike) continue;
    if (
      typeof entityY === 'number' &&
      (entityY >= box.maxY - 0.35 || (typeof box.minY === 'number' && entityY + 1.65 < box.minY))
    ) {
      continue;
    }
    const closestX = Math.max(box.minX, Math.min(outX, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(outZ, box.maxZ));
    const dx = outX - closestX;
    const dz = outZ - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      hit = true;
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        outX += nx * push;
        outZ += nz * push;
        hitNx = nx;
        hitNz = nz;
      } else {
        // Inside box center fallback: push out nearest edge
        const dLeft = Math.abs(outX - box.minX);
        const dRight = Math.abs(box.maxX - outX);
        const dTop = Math.abs(outZ - box.minZ);
        const dBot = Math.abs(box.maxZ - outZ);
        const m = Math.min(dLeft, dRight, dTop, dBot);
        if (m === dLeft) {
          outX = box.minX - radius;
          hitNx = -1;
        } else if (m === dRight) {
          outX = box.maxX + radius;
          hitNx = 1;
        } else if (m === dTop) {
          outZ = box.minZ - radius;
          hitNz = -1;
        } else {
          outZ = box.maxZ + radius;
          hitNz = 1;
        }
      }
    }
  }

  // Clamp within playable bounds (south ends at expanded coastal promenade wall)
  const limit = WORLD_HALF_SIZE - 4;
  const southLimit = 186.0;
  if (outX < -limit) {
    outX = -limit;
    hit = true;
    hitNx = 1;
  } else if (outX > limit) {
    outX = limit;
    hit = true;
    hitNx = -1;
  }
  if (outZ < -limit) {
    outZ = -limit;
    hit = true;
    hitNz = 1;
  } else if (outZ > southLimit) {
    outZ = southLimit;
    hit = true;
    hitNz = -1;
  }

  return { x: outX, z: outZ, hit, nx: hitNx, nz: hitNz };
}

const SAFE_ROAD_NODES: Array<{ x: number; z: number; rotY: number }> = [
  { x: 0, z: -14, rotY: 0 },
  { x: 0, z: 18, rotY: 0 },
  { x: -24, z: 0, rotY: Math.PI / 2 },
  { x: 24, z: 0, rotY: -Math.PI / 2 },
  { x: 0, z: -48, rotY: Math.PI / 2 },
  { x: 0, z: 48, rotY: Math.PI / 2 },
  { x: -48, z: 0, rotY: 0 },
  { x: 48, z: 0, rotY: 0 },
  { x: 0, z: -112, rotY: Math.PI / 2 },
  { x: 0, z: 126, rotY: Math.PI / 2 },
  { x: -112, z: 0, rotY: 0 },
  { x: 112, z: 0, rotY: 0 },
  { x: 112, z: 112, rotY: 0 },
  { x: 112, z: -112, rotY: Math.PI },
  { x: -112, z: 112, rotY: 0 },
  { x: -112, z: -112, rotY: Math.PI },
  { x: -146, z: -60, rotY: 0 },
  { x: 145, z: 0, rotY: Math.PI / 2 },
  // Expanded outer Turkish boulevard rescue nodes
  { x: 0, z: -248, rotY: Math.PI / 2 },
  { x: -248, z: 0, rotY: 0 },
  { x: 248, z: 0, rotY: 0 },
  { x: 0, z: 168, rotY: Math.PI / 2 },
  { x: -200, z: 168, rotY: Math.PI / 2 },
  { x: 200, z: 168, rotY: Math.PI / 2 },
  { x: -248, z: -248, rotY: Math.PI },
  { x: 248, z: -248, rotY: Math.PI },
];

export function findNearestSafeRoadPos(
  x: number,
  z: number,
  colliders: AABB[]
): { x: number; z: number; y: number; rotY: number } {
  const safeX = Number.isFinite(x) ? x : 0;
  const safeZ = Number.isFinite(z) ? z : -14;
  let best = SAFE_ROAD_NODES[0];
  let bestDist = Infinity;
  for (const node of SAFE_ROAD_NODES) {
    const d = Math.hypot(node.x - safeX, node.z - safeZ);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  const resolved = resolveCircleAABB(best.x, best.z, 0.85, colliders, undefined, true);
  return {
    x: resolved.x,
    z: resolved.z,
    y: groundHeightAt(resolved.x, resolved.z),
    rotY: best.rotY,
  };
}

export function stepCharacterPhysics(
  player: PlayerPhysicsState,
  input: InputState,
  cameraYaw: number,
  colliders: AABB[],
  dt: number,
  roofZones: WalkableRoofZone[] = []
): { animState: 'idle' | 'walk' | 'run' | 'jump' | 'fall'; speedFactor: number } {
  if (player.fallTimer > 0) {
    player.fallTimer = Math.max(0, player.fallTimer - dt);
    return { animState: 'fall', speedFactor: 0 };
  }

  const mag = Math.hypot(input.moveX, input.moveY);
  const slowWalking = Boolean(input.slowWalk) || (mag > 0.05 && mag < 0.52);
  const sprinting = input.sprint && !slowWalking && mag > 0.2;
  const maxWalkSpeed = sprinting ? 7.8 : slowWalking ? 2.45 : 4.8;

  if (mag > 0.05) {
    // Camera-relative movement: camera forward XZ is (sin(cameraYaw), cos(cameraYaw))
    const fwdX = Math.sin(cameraYaw);
    const fwdZ = Math.cos(cameraYaw);
    const rightX = -Math.cos(cameraYaw);
    const rightZ = Math.sin(cameraYaw);

    const wishX = rightX * input.moveX + fwdX * input.moveY;
    const wishZ = rightZ * input.moveX + fwdZ * input.moveY;
    const wishLen = Math.hypot(wishX, wishZ) || 1;
    const nx = wishX / wishLen;
    const nz = wishZ / wishLen;

    const targetSpeed = maxWalkSpeed * Math.min(1, mag);
    player.vx += (nx * targetSpeed - player.vx) * Math.min(1, dt * 15);
    player.vz += (nz * targetSpeed - player.vz) * Math.min(1, dt * 15);

    const desiredYaw = Math.atan2(nx, nz);
    let diff = desiredYaw - player.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    player.rotY += diff * Math.min(1, dt * 14);
  } else {
    player.vx *= Math.max(0, 1 - dt * 16);
    player.vz *= Math.max(0, 1 - dt * 16);
  }

  if (input.jump && player.grounded) {
    player.vy = 5.4;
    player.grounded = false;
  }

  player.vy -= 20 * dt;
  player.x += player.vx * dt;
  player.z += player.vz * dt;
  player.y += player.vy * dt;

  const col = resolveCircleAABB(player.x, player.z, 0.42, colliders, player.y);
  player.x = col.x;
  player.z = col.z;

  let gh = groundHeightAt(player.x, player.z);
  for (let i = 0; i < roofZones.length; i++) {
    const rz = roofZones[i];
    if (
      player.x >= rz.minX &&
      player.x <= rz.maxX &&
      player.z >= rz.minZ &&
      player.z <= rz.maxZ &&
      player.y >= rz.y - 0.55
    ) {
      gh = Math.max(gh, rz.y);
    }
  }
  if (!Number.isFinite(player.y) || player.y <= gh) {
    player.y = gh;
    player.vy = 0;
    player.grounded = true;
  } else {
    player.grounded = false;
  }

  const horizSpeed = Math.hypot(player.vx, player.vz);
  if (!player.grounded) return { animState: 'jump', speedFactor: 1 };
  if (horizSpeed > 0.4) {
    return {
      animState: sprinting ? 'run' : 'walk',
      speedFactor: horizSpeed / maxWalkSpeed,
    };
  }
  return { animState: 'idle', speedFactor: 0 };
}

let physicsSimTime = 0;
let prevGearTracked = 1;
let shiftDipTimer = 0;
let decelPopCooldown = 0;
let prevThrottleHeld = false;

export function stepMotorcyclePhysics(
  bike: BikePhysicsState,
  spec: MotorcycleSpec,
  mods: BikeMods,
  fuel: number,
  health: number,
  input: InputState,
  playerOnBike: boolean,
  colliders: AABB[],
  sensitivity: number,
  dt: number,
  weatherGripMult = 1.0,
  wheelRadius = 0.3,
  suspensionMode: SuspensionMode = 'balanced'
): PhysicsStepEvents {
  const initialSurface = getSurfaceType(bike.x, bike.z);
  const events: PhysicsStepEvents = {
    crashed: false,
    impactSpeed: 0,
    damageTaken: 0,
    fuelUsed: 0,
    distanceDeltaM: 0,
    skidIntensity: 0,
    isBurnout: false,
    isRevving: false,
    isAeroTuck: false,
    isStoppie: false,
    airtimeSec: 0,
    rpmRatio: 0.15,
    gear: 1,
    gearChanged: null,
    decelPop: false,
    surfaceType: initialSurface,
  };

  // Below-world or NaN recovery safeguard
  if (!Number.isFinite(bike.x) || !Number.isFinite(bike.z) || !Number.isFinite(bike.y) || bike.y < -2.5) {
    const safe = findNearestSafeRoadPos(bike.x, bike.z, colliders);
    bike.x = safe.x;
    bike.y = safe.y;
    bike.z = safe.z;
    bike.vx = 0;
    bike.vy = 0;
    bike.vz = 0;
    bike.speed = 0;
  }

  // Recovery from tip-over
  if (bike.tippedOver) {
    bike.tipTimer -= dt;
    bike.vx *= Math.max(0, 1 - dt * 6);
    bike.vz *= Math.max(0, 1 - dt * 6);
    if (bike.tipTimer <= 0) {
      bike.tippedOver = false;
      bike.leanAngle = 0;
      bike.wheelieAngle = 0;
    }
    return events;
  }

  physicsSimTime += Math.min(0.1, Math.max(0, dt));

  // Upgrade multipliers from Modifiye + Exhaust + Aero-Tuck (balanced realistic curves)
  const exhaustBonusPct = EXHAUST_OPTIONS.find((e) => e.value === mods.exhaustType)?.powerBonusPct ?? 0;
  const isAeroTuck = playerOnBike && Boolean(input.aeroTuck);
  const aeroSpeedMult = isAeroTuck ? 1.09 : 1.0;
  const aeroAccelMult = isAeroTuck ? 1.07 : 1.0;

  events.isAeroTuck = isAeroTuck;

  const specialLv = Math.max(0, Math.min(3, mods.specialModLevel ?? 0));
  const sp = spec.specialMod;
  const spSpeedAddMs = ((sp?.speedBonusKmh ?? 0) * specialLv) / 3.6;
  const spAccelAdd = (sp?.accelBonus ?? 0) * specialLv;
  const spBrakeAdd = (sp?.brakeBonus ?? 0) * specialLv;
  const spGripAdd = (sp?.gripBonus ?? 0) * specialLv;

  const engineSpeedMult = 1 + mods.engineLevel * 0.055 + exhaustBonusPct * 0.004;
  const engineAccelMult = (1 + mods.engineLevel * 0.088) * (1 + Math.min(0.14, exhaustBonusPct / 145));
  const brakeMult = 1 + mods.brakeLevel * 0.14;
  const suspMult = 1 + mods.suspensionLevel * 0.14;
  const tireMult = 1 + mods.tireLevel * 0.1;

  // Weight, throttle crispness & chassis stability from bike spec
  const weightRatio = Math.max(0.6, Math.min(1.6, spec.weight / 135));
  const throttleResp = Number.isFinite(spec.throttleResponse) ? spec.throttleResponse : 1.0;
  const stabilityFactor = Number.isFinite(spec.stability) ? spec.stability : 1.0;

  // Health & fuel penalties (gentle, never frustratingly bricked)
  const healthFactor = health < 25 ? 0.65 : 1.0;
  const fuelFactor = fuel <= 0.1 ? 0.35 : 1.0; // Limp mode if out of fuel so player can reach Mahalle Petrol

  const maxFwdSpeed = Math.min(
    75, // Hard safety ceiling (~270 km/h) aligned with multiplayer netProtocol
    ((spec.maxSpeedKmh / 3.6) * engineSpeedMult + spSpeedAddMs) * healthFactor * fuelFactor * aeroSpeedMult
  );
  if (shiftDipTimer > 0) shiftDipTimer = Math.max(0, shiftDipTimer - dt);
  if (decelPopCooldown > 0) decelPopCooldown = Math.max(0, decelPopCooldown - dt);
  const shiftTorqueScale = shiftDipTimer > 0 ? 0.62 : 1.0;
  const accel =
    (spec.acceleration * engineAccelMult + spAccelAdd) *
    healthFactor *
    fuelFactor *
    aeroAccelMult *
    shiftTorqueScale;
  const brakeForce = (spec.braking + spBrakeAdd) * brakeMult;

  const surface = getSurfaceType(bike.x, bike.z);
  events.surfaceType = surface;
  const surfaceMult = surface === 'asphalt' ? 1.0 : surface === 'dirt' ? 0.88 : 0.78;
  const surfaceGrip = surfaceMult * (spec.grip + spGripAdd) * tireMult * weatherGripMult;

  const fwdX = Math.sin(bike.rotY);
  const fwdZ = Math.cos(bike.rotY);
  const rightX = -Math.cos(bike.rotY);
  const rightZ = Math.sin(bike.rotY);

  // Current decomposed velocities
  let fwdVel = bike.vx * fwdX + bike.vz * fwdZ;
  let latVel = bike.vx * rightX + bike.vz * rightZ;

  const wantsWheelieDrive = playerOnBike && input.wheelie && !input.brake && !input.burnout && !input.rev;
  const wantsBurnout =
    playerOnBike &&
    bike.grounded &&
    Math.abs(fwdVel) < 5.5 &&
    ((input.throttle && input.brake) ||
      (input.throttle && input.drift) ||
      Boolean(input.burnout));
  const wantsRev =
    playerOnBike &&
    !wantsBurnout &&
    bike.grounded &&
    Math.abs(fwdVel) < 6.5 &&
    Boolean(input.rev);
  const effectiveThrottle = !wantsBurnout && !wantsRev && (input.throttle || wantsWheelieDrive) && !input.brake;
  bike.isBurnout = wantsBurnout;
  bike.isRevving = wantsRev;
  events.isBurnout = wantsBurnout;
  events.isRevving = wantsRev;

  if (playerOnBike) {
    if (wantsBurnout) {
      // Standing burnout: hold bike planted while rear tire screams & spins fast
      fwdVel *= Math.max(0, 1 - dt * 11);
      latVel *= Math.max(0, 1 - dt * 11);
      if (Math.abs(fwdVel) < 0.08) fwdVel = 0;
      if (Math.abs(latVel) < 0.08) latVel = 0;
      events.fuelUsed = dt * 0.42;
    } else if (wantsRev) {
      // Clutch-pulled neutral ara gaz: bike coasts/sits naturally while engine hits redline
      fwdVel *= Math.max(0, 1 - dt * 2.2);
      latVel *= Math.max(0, 1 - dt * 10);
      if (Math.abs(fwdVel) < 0.18) fwdVel = 0;
      if (Math.abs(latVel) < 0.15) latVel = 0;
      events.fuelUsed = dt * 0.22;
    } else if (effectiveThrottle) {
      // Torque boost at low speed shaped by model throttleResponse & weight
      const launchBoost = Math.abs(fwdVel) < 11 ? 1.24 + throttleResp * 0.16 : 1.04;
      const respScale = 0.78 + throttleResp * 0.28;
      fwdVel += accel * launchBoost * respScale * dt;
      events.fuelUsed = dt * (0.24 + weightRatio * 0.08);
    } else if (input.brake) {
      if (fwdVel > 0.6) {
        // Weight-scaled deceleration curve
        const effBrake = brakeForce * (1.1 - (weightRatio - 1) * 0.1);
        fwdVel = Math.max(0, fwdVel - effBrake * dt);
      } else {
        // Reverse maneuver (heavier bikes back up slightly slower)
        const revSpeed = Math.max(-5.5, -4.6 - (1 / weightRatio) * 0.8);
        fwdVel = Math.max(revSpeed, fwdVel - (7.8 / Math.sqrt(weightRatio)) * dt);
      }
    } else {
      // Engine braking + rolling drag
      fwdVel *= Math.max(0, 1 - dt * (0.72 + weightRatio * 0.12));
      if (Math.abs(fwdVel) < 0.22 && bike.grounded) {
        fwdVel = 0;
      }
    }

    // Gentle off-road top-speed drag while keeping rural exploration smooth
    const surfaceSpeedCap = surface === 'offroad' ? maxFwdSpeed * 0.88 : surface === 'dirt' ? maxFwdSpeed * 0.95 : maxFwdSpeed;
    fwdVel = Math.max(-6, Math.min(surfaceSpeedCap, fwdVel));

    // Speed-dependent progressive steering (agile neighborhood turns, planted highway stability)
    const rawX = Math.abs(input.moveX) > 0.04 ? input.moveX : 0;
    const shapedX = Math.sign(rawX) * Math.pow(Math.abs(rawX), 1.15);
    const speedAbs = Math.abs(fwdVel);
    const highSpeedLockScale = 1 - Math.min(0.58, Math.max(0, (speedAbs - 16) / (38 + stabilityFactor * 8)));
    const maxSteer = (0.58 / Math.pow(weightRatio, 0.08)) * highSpeedLockScale;
    const steerInput = -shapedX * sensitivity;
    const targetSteer = Math.max(-maxSteer, Math.min(maxSteer, steerInput * maxSteer));
    const steerSpeed = 14 + (1 / weightRatio) * 2.5;
    bike.steerAngle += (targetSteer - bike.steerAngle) * Math.min(1, dt * steerSpeed);

    const speedRatio = Math.min(1, speedAbs / 12);
    const reverseSign = fwdVel >= -0.2 ? 1 : -1;
    const driftTurnMult = input.drift && speedAbs > 6 ? 1.38 : 1.0;
    const yawRate =
      bike.steerAngle * spec.handling * (0.72 + speedRatio * 0.55) * driftTurnMult * reverseSign;

    if (wantsBurnout && Math.abs(bike.steerAngle) > 0.08) {
      // Allow spinning a doughnut / swinging the tail in place during burnout
      bike.rotY += bike.steerAngle * spec.handling * 0.72 * dt;
    } else if (speedAbs > 0.15) {
      bike.rotY += yawRate * dt;
    } else if (Math.abs(bike.steerAngle) > 0.12 && (effectiveThrottle || input.brake)) {
      bike.rotY += bike.steerAngle * spec.handling * 0.42 * (input.brake ? -1 : 1) * dt;
    }

    // Drift / Controlled Slide physics
    const wantsDrift = !wantsBurnout && input.drift && Math.abs(fwdVel) > 6.5 && Math.abs(bike.steerAngle) > 0.08;
    bike.isDrifting = wantsDrift;
    const latGrip = wantsDrift ? 2.4 * surfaceGrip : 9.8 * surfaceGrip * stabilityFactor;
    latVel *= Math.max(0, 1 - latGrip * dt);
    if (wantsDrift) {
      // Kick out rear slightly during drift
      latVel -= bike.steerAngle * Math.abs(fwdVel) * 0.35 * dt;
      fwdVel *= Math.max(0, 1 - dt * 0.35);
    }

    // Wheelie (Tek Teker): controlled street balance angle (never flips over or clips tires underground)
    if (wantsWheelieDrive && !wantsBurnout && bike.grounded && fwdVel >= -0.25) {
      const targetAngle = 0.56; // ~32 deg realistic street wheelie balance point
      const liftGain = 1.45 + Math.min(1.25, spec.acceleration / 16);
      const angleErr = targetAngle - bike.wheelieAngle;
      bike.wheelieVel += (angleErr * 7.8 * liftGain - bike.wheelieVel * 6.2) * dt;
    } else {
      // Gravity & balance spring returns front wheel smoothly
      bike.wheelieVel -= (bike.wheelieAngle * 14.5 + bike.wheelieVel * 5.8) * dt;
    }
    bike.wheelieAngle += bike.wheelieVel * dt;
    if (bike.wheelieAngle < 0) {
      bike.wheelieAngle = 0;
      bike.wheelieVel = 0;
    }
    if (bike.wheelieAngle > 0.68) {
      bike.wheelieAngle = 0.68;
      if (bike.wheelieVel > 0) bike.wheelieVel = 0;
    }

    // Bank the chassis according to lateral acceleration (speed × yaw rate).
    const lateralAcceleration = fwdVel * yawRate;
    const physicallyRequiredLean = -Math.atan2(lateralAcceleration, 9.81);
    const targetLean = wantsBurnout
      ? Math.sin(physicsSimTime * 32) * 0.012 - bike.steerAngle * 0.12
      : wantsRev
      ? Math.sin(physicsSimTime * 48) * 0.008
      : Math.abs(fwdVel) > 1.2
      ? Math.max(-0.62, Math.min(0.62, physicallyRequiredLean * (wantsDrift ? 0.82 : 1.0)))
      : 0;
    const cappedLean = Math.max(-0.62, Math.min(0.62, targetLean));
    bike.leanAngle += (cappedLean - bike.leanAngle) * Math.min(1, dt * (6.2 + stabilityFactor * 1.6));

    events.skidIntensity = wantsBurnout
      ? 1.0
      : wantsDrift
      ? Math.min(1, Math.abs(latVel) / 6 + 0.35)
      : input.brake && fwdVel > 10
      ? 0.55
      : Math.min(1, Math.max(0, (Math.abs(latVel) - 3.2) / 6));
  } else {
    // Parked / Coasting
    fwdVel *= Math.max(0, 1 - dt * 3.6);
    latVel *= Math.max(0, 1 - dt * 11);
    if (bike.grounded && Math.hypot(fwdVel, latVel) < 0.25) {
      fwdVel = 0;
      latVel = 0;
    }
    bike.steerAngle += (0 - bike.steerAngle) * Math.min(1, dt * 8);
    bike.leanAngle += (0 - bike.leanAngle) * Math.min(1, dt * 8);
    bike.wheelieAngle = Math.max(0, bike.wheelieAngle - dt * 2.5);
    bike.isDrifting = false;
    bike.isBurnout = false;
    bike.isRevving = false;
  }

  // Anti-creep stationary lock when no drive input and grounded
  if (
    bike.grounded &&
    (!playerOnBike || (!effectiveThrottle && !input.brake)) &&
    Math.abs(fwdVel) < 0.18 &&
    Math.abs(latVel) < 0.18
  ) {
    fwdVel = 0;
    latVel = 0;
  }

  // Reconstruct world velocity using updated heading
  const nFwdX = Math.sin(bike.rotY);
  const nFwdZ = Math.cos(bike.rotY);
  const nRightX = -Math.cos(bike.rotY);
  const nRightZ = Math.sin(bike.rotY);

  bike.vx = nFwdX * fwdVel + nRightX * latVel;
  bike.vz = nFwdZ * fwdVel + nRightZ * latVel;
  bike.speed = fwdVel;

  // Integrate position with velocity-based swept sub-stepping (prevents wall tunneling at 200+ km/h)
  const prevX = bike.x;
  const prevZ = bike.z;
  const totalDisp = Math.hypot(bike.vx * dt, bike.vz * dt);
  const substeps = totalDisp < 0.0001 ? 1 : Math.max(1, Math.min(20, Math.ceil(totalDisp / 0.28)));
  const subDt = dt / substeps;
  let maxImpactThisStep = 0;

  for (let step = 0; step < substeps; step++) {
    bike.x += bike.vx * subDt;
    bike.z += bike.vz * subDt;

    const col = resolveCircleAABB(bike.x, bike.z, 0.72, colliders, undefined, true);
    if (col.hit) {
      bike.x = col.x;
      bike.z = col.z;
      const vn = bike.vx * col.nx + bike.vz * col.nz;
      if (vn < 0) {
        const impact = -vn;
        if (impact > maxImpactThisStep) maxImpactThisStep = impact;
        bike.vx -= (1 + 0.25) * vn * col.nx;
        bike.vz -= (1 + 0.25) * vn * col.nz;
        bike.vx *= 0.78;
        bike.vz *= 0.78;
      }
    }
  }

  if (maxImpactThisStep > 7.5 && playerOnBike) {
    events.crashed = true;
    events.impactSpeed = maxImpactThisStep;
    events.damageTaken = Math.min(18, (maxImpactThisStep - 6.5) * 1.35);
    bike.cleanRideAccumM = 0;
    if (maxImpactThisStep > 24) {
      bike.tippedOver = true;
      bike.tipTimer = 1.1;
    }
  }

  // Terrain height & suspension reaction (ramps, curbs & speed bumps!)
  const prevGroundH = groundHeightAt(prevX, prevZ);
  const gh = groundHeightAt(bike.x, bike.z);
  const slopeUp = gh - prevGroundH;

  const suspModeStiffness =
    suspensionMode === 'soft' ? 0.72 : suspensionMode === 'sport' ? 1.38 : 1.0;
  const suspModeDamping =
    suspensionMode === 'soft' ? 0.76 : suspensionMode === 'sport' ? 1.28 : 1.0;

  if (bike.grounded && slopeUp > 0.035 && Math.abs(fwdVel) > 4.5) {
    // Strictly cap tiny curb/bump hops so bikes never catapult or fly over the map
    const launchVy = Math.min(1.6, (slopeUp / Math.max(0.012, dt)) * 0.28);
    bike.vy = Math.min(1.5, Math.max(bike.vy, launchVy));
    const bumpKick = Math.min(0.055, slopeUp * 0.4);
    bike.frontCompVel += bumpKick * 10;
    bike.rearCompVel += bumpKick * 8;
    bike.suspensionOffset -= Math.min(0.08, slopeUp * 0.42);
  }

  bike.vy = Math.min(1.5, bike.vy - 22.0 * dt);
  bike.y += bike.vy * dt;
  // Hard anti-fly clamp: keep tires planted to ground height across all surfaces
  const maxAllowedY = gh + 0.4;
  if (bike.y > maxAllowedY) {
    bike.y = maxAllowedY;
    if (bike.vy > 0) bike.vy = 0;
  }

  if (bike.y <= gh) {
    const landingImpact = -bike.vy;
    if (!bike.grounded && landingImpact > 2.2) {
      const impactScale = 0.85 + weightRatio * 0.18;
      bike.suspensionVel -= landingImpact * 0.36 * impactScale;
      bike.frontCompVel += landingImpact * 0.28 * impactScale;
      bike.rearCompVel += landingImpact * 0.32 * impactScale;
    }
    bike.y = gh;
    bike.vy = 0;
    bike.grounded = true;
    bike.airtimeSec = 0;
    events.airtimeSec = 0;
  } else {
    bike.grounded = false;
    bike.airtimeSec = (bike.airtimeSec ?? 0) + dt;
    events.airtimeSec = bike.airtimeSec;
  }

  // Independent Front Telescopic Fork & Rear Amortisör (Shock Absorber) Dynamics
  const absFwd = Math.abs(fwdVel);
  const isBrakingFwd = playerOnBike && input.brake && fwdVel > 1.8 && bike.grounded;
  const isAccelFwd = playerOnBike && effectiveThrottle && bike.grounded && absFwd < maxFwdSpeed * 0.96;

  // Dynamic weight transfer targets
  const transferWeightScale = 0.84 + weightRatio * 0.16;
  const brakeDiveTarget = isBrakingFwd ? Math.min(0.088, (fwdVel / 18) * 0.078 * transferWeightScale) : 0;
  const accelSquatTarget = isAccelFwd
    ? Math.min(0.06, ((1 - absFwd / Math.max(12, maxFwdSpeed)) * 0.052 + 0.014) * transferWeightScale)
    : 0;
  const wheelieRearSquat = bike.wheelieAngle > 0.03 ? Math.min(0.064, bike.wheelieAngle * 0.09) : 0;
  const wheelieFrontExtend = bike.wheelieAngle > 0.03 ? -Math.min(0.042, bike.wheelieAngle * 0.055) : 0;

  // Subtle surface ripple (cobblestone / dirt / off-road excites shocks naturally)
  const rippleAmp =
    !bike.grounded || absFwd < 1.5
      ? 0
      : surface === 'offroad'
      ? 0.018
      : surface === 'dirt'
      ? 0.01
      : 0.003;
  const ripplePhase = bike.wheelSpin * 1.45;
  const frontRipple = Math.sin(ripplePhase) * rippleAmp;
  const rearRipple = Math.sin(ripplePhase - 1.35) * rippleAmp;

  const frontTarget = (wantsBurnout ? 0.032 : brakeDiveTarget) + wheelieFrontExtend - accelSquatTarget * 0.42 + frontRipple;
  const rearTarget = (wantsBurnout ? 0.012 + Math.sin(physicsSimTime * 50) * 0.008 : wantsRev ? 0.006 + Math.sin(physicsSimTime * 65) * 0.005 : accelSquatTarget) + wheelieRearSquat - brakeDiveTarget * 0.34 + rearRipple;

  const kFront = 110 * spec.suspensionStiffness * suspMult * suspModeStiffness;
  const cFront = 15.5 * suspModeDamping * (0.9 + weightRatio * 0.1);
  const kRear = 98 * spec.suspensionStiffness * suspMult * suspModeStiffness;
  const cRear = 14.2 * suspModeDamping * (0.9 + weightRatio * 0.1);

  const fForce = -kFront * (bike.frontComp - frontTarget) - cFront * bike.frontCompVel;
  bike.frontCompVel += fForce * dt;
  bike.frontComp += bike.frontCompVel * dt;
  bike.frontComp = Math.max(-0.045, Math.min(0.095, bike.frontComp));

  const rForce = -kRear * (bike.rearComp - rearTarget) - cRear * bike.rearCompVel;
  bike.rearCompVel += rForce * dt;
  bike.rearComp += bike.rearCompVel * dt;
  bike.rearComp = Math.max(-0.032, Math.min(0.085, bike.rearComp));

  // Derive overall chassis vertical travel & pitch from front/rear shock travel (+ stoppie rear lift on hard front brake)
  const isStoppie = isBrakingFwd && fwdVel > 7.5 && !wantsBurnout;
  events.isStoppie = isStoppie;
  const avgShockDrop = (bike.frontComp + bike.rearComp) * 0.5;
  const stoppiePitch = isStoppie ? Math.min(0.28, (fwdVel - 7.5) * 0.016) : 0;
  const targetPitch = (bike.frontComp - bike.rearComp) * 0.85 + stoppiePitch;
  bike.pitchAngle += (targetPitch - bike.pitchAngle) * Math.min(1, dt * 18);

  // Spring-damper main chassis bounce centered cleanly at rest equilibrium
  const k = 95 * spec.suspensionStiffness * suspMult * suspModeStiffness;
  const c = 14 * suspModeDamping;
  const restOffset = -avgShockDrop * 0.32;
  const suspForce = -k * (bike.suspensionOffset - restOffset) - c * bike.suspensionVel;
  bike.suspensionVel += suspForce * dt;
  bike.suspensionOffset += bike.suspensionVel * dt;
  bike.suspensionOffset = Math.max(-0.12, Math.min(0.1, bike.suspensionOffset));

  // Wheel rotation scaled accurately by tire radius; rear wheel spins furiously during standing burnout
  const spinDelta = (fwdVel / Math.max(0.22, wheelRadius)) * dt;
  bike.wheelSpin += spinDelta;
  bike.rearWheelSpin = (bike.rearWheelSpin ?? bike.wheelSpin) + (wantsBurnout ? (42 + Math.sin(physicsSimTime * 40) * 8) * dt : spinDelta);

  // Distance & smooth gear/RPM telemetry (CVT for scooters, 5-speed for city/MX, 6-speed for sport/naked)
  const moved = Math.hypot(bike.x - prevX, bike.z - prevZ);
  events.distanceDeltaM = moved;
  if (playerOnBike && !events.crashed) {
    bike.cleanRideAccumM += moved;
  }

  const absSpeed = Math.abs(fwdVel);
  const speedNorm = Math.min(1, absSpeed / Math.max(1, maxFwdSpeed));
  const isCvt = spec.bikeClass === 'starter' || spec.bikeClass === 'scooter';
  const maxGear = isCvt ? 1 : spec.bikeClass === 'sport' || spec.bikeClass === 'naked' ? 6 : 5;
  let gear = 1;
  let rawRpm = 0.2;
  if (wantsBurnout) {
    gear = 1;
    rawRpm = Math.max(0.76, Math.min(0.99, 0.86 + Math.sin(physicsSimTime * 36) * 0.08));
  } else if (wantsRev) {
    gear = 0;
    rawRpm = Math.max(0.78, Math.min(0.99, 0.88 + Math.sin(physicsSimTime * 42) * 0.07));
  } else if (!playerOnBike) {
    gear = 1;
    rawRpm = 0;
  } else if (isCvt) {
    gear = 1;
    rawRpm = Math.max(0.18, Math.min(0.96, 0.2 + Math.pow(speedNorm, 0.82) * 0.72 + (effectiveThrottle ? 0.06 : 0)));
  } else {
    const scaled = speedNorm * maxGear;
    gear = Math.min(maxGear, Math.max(1, Math.floor(scaled) + 1));
    const bandMin = (gear - 1) / maxGear;
    const bandMax = gear / maxGear;
    const inGear = (speedNorm - bandMin) / Math.max(0.01, bandMax - bandMin);
    rawRpm = Math.max(0.2, Math.min(0.97, 0.26 + inGear * 0.66 + (effectiveThrottle ? 0.06 : 0)));
  }
  if (playerOnBike && !isCvt && !wantsBurnout && !wantsRev && gear !== prevGearTracked) {
    if (gear > prevGearTracked && absSpeed > 3.5) {
      events.gearChanged = 'up';
      shiftDipTimer = 0.09; // Crisp clutch/torque shift dip
    } else if (gear < prevGearTracked && absSpeed > 3.5) {
      events.gearChanged = 'down';
    }
    prevGearTracked = gear;
  } else if (!playerOnBike) {
    prevGearTracked = 1;
  }

  // Subtle realistic high-RPM exhaust deceleration burble/pop on throttle lift
  if (
    playerOnBike &&
    !wantsBurnout &&
    prevThrottleHeld &&
    !effectiveThrottle &&
    rawRpm > 0.56 &&
    mods.exhaustType !== 'stock' &&
    decelPopCooldown <= 0
  ) {
    events.decelPop = true;
    decelPopCooldown = 0.72 + Math.random() * 0.45;
  }
  prevThrottleHeld = playerOnBike && effectiveThrottle;

  events.gear = gear;
  events.rpmRatio = rawRpm;

  return events;
}
