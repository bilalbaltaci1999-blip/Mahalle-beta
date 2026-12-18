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
  isDrifting: boolean;
  driftIntensity: number;
  grounded: boolean;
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
  rpmRatio: number;
  gear: number;
  surfaceType: 'asphalt' | 'dirt' | 'offroad';
}

export interface WalkableRoofZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export function resolveCircleAABB(
  x: number,
  z: number,
  radius: number,
  colliders: AABB[],
  entityY?: number
): { x: number; z: number; hit: boolean; nx: number; nz: number } {
  let outX = Number.isFinite(x) ? x : 0;
  let outZ = Number.isFinite(z) ? z : -14;
  let hit = false;
  let hitNx = 0;
  let hitNz = 0;

  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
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

  // Clamp within playable bounds (south ends at coastal promenade wall)
  const limit = WORLD_HALF_SIZE - 4;
  const southLimit = 147.0;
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
  const resolved = resolveCircleAABB(best.x, best.z, 0.85, colliders);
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
  const sprinting = input.sprint && mag > 0.2;
  const maxWalkSpeed = sprinting ? 7.8 : 4.8;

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
    player.vy = 6.2;
    player.grounded = false;
  }

  player.vy -= 18 * dt;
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
    rpmRatio: 0.15,
    gear: 1,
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

  // Upgrade multipliers from Modifiye + Exhaust performance bonus
  const exhaustBonusPct = EXHAUST_OPTIONS.find((e) => e.value === mods.exhaustType)?.powerBonusPct ?? 0;
  const exhaustPowerMult = 1 + exhaustBonusPct / 100;
  const engineMult = (1 + mods.engineLevel * 0.12) * exhaustPowerMult;
  const brakeMult = 1 + mods.brakeLevel * 0.15;
  const suspMult = 1 + mods.suspensionLevel * 0.14;
  const tireMult = 1 + mods.tireLevel * 0.1;

  // Weight, throttle crispness & chassis stability from bike spec
  const weightRatio = Math.max(0.6, Math.min(1.6, spec.weight / 135));
  const throttleResp = Number.isFinite(spec.throttleResponse) ? spec.throttleResponse : 1.0;
  const stabilityFactor = Number.isFinite(spec.stability) ? spec.stability : 1.0;

  // Health & fuel penalties (gentle, never frustratingly bricked)
  const healthFactor = health < 25 ? 0.65 : 1.0;
  const fuelFactor = fuel <= 0.1 ? 0.35 : 1.0; // Limp mode if out of fuel so player can reach Mahalle Petrol

  const maxFwdSpeed = (spec.maxSpeedKmh / 3.6) * engineMult * healthFactor * fuelFactor;
  const accel = spec.acceleration * engineMult * healthFactor * fuelFactor;
  const brakeForce = spec.braking * brakeMult;

  const surface = getSurfaceType(bike.x, bike.z);
  events.surfaceType = surface;
  const surfaceMult = surface === 'asphalt' ? 1.0 : surface === 'dirt' ? 0.84 : 0.72;
  const surfaceGrip = surfaceMult * spec.grip * tireMult * weatherGripMult;

  const fwdX = Math.sin(bike.rotY);
  const fwdZ = Math.cos(bike.rotY);
  const rightX = -Math.cos(bike.rotY);
  const rightZ = Math.sin(bike.rotY);

  // Current decomposed velocities
  let fwdVel = bike.vx * fwdX + bike.vz * fwdZ;
  let latVel = bike.vx * rightX + bike.vz * rightZ;

  if (playerOnBike) {
    if (input.throttle) {
      // Torque boost at low speed shaped by model throttleResponse & weight
      const launchBoost = Math.abs(fwdVel) < 8 ? 1.15 + throttleResp * 0.14 : 1.0;
      const respScale = 0.72 + throttleResp * 0.28;
      fwdVel += accel * launchBoost * respScale * dt;
      events.fuelUsed = dt * (0.24 + weightRatio * 0.08);
    } else if (input.brake) {
      if (fwdVel > 0.6) {
        // Weight-scaled deceleration curve
        const effBrake = brakeForce * (1.06 - (weightRatio - 1) * 0.12);
        fwdVel = Math.max(0, fwdVel - effBrake * dt);
      } else {
        // Reverse maneuver (heavier bikes back up slightly slower)
        const revSpeed = Math.max(-5.5, -4.6 - (1 / weightRatio) * 0.8);
        fwdVel = Math.max(revSpeed, fwdVel - (7.8 / Math.sqrt(weightRatio)) * dt);
      }
    } else {
      // Engine braking + rolling drag
      fwdVel *= Math.max(0, 1 - dt * (0.78 + weightRatio * 0.14));
      if (Math.abs(fwdVel) < 0.22 && bike.grounded) {
        fwdVel = 0;
      }
    }

    // Gentle off-road top-speed drag while keeping rural exploration smooth
    const surfaceSpeedCap = surface === 'offroad' ? maxFwdSpeed * 0.82 : surface === 'dirt' ? maxFwdSpeed * 0.92 : maxFwdSpeed;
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

    if (speedAbs > 0.15) {
      bike.rotY += yawRate * dt;
    } else if (Math.abs(bike.steerAngle) > 0.12 && (input.throttle || input.brake)) {
      bike.rotY += bike.steerAngle * spec.handling * 0.42 * (input.brake ? -1 : 1) * dt;
    }

    // Drift / Controlled Slide physics
    const wantsDrift = input.drift && Math.abs(fwdVel) > 6.5 && Math.abs(bike.steerAngle) > 0.08;
    bike.isDrifting = wantsDrift;
    const latGrip = wantsDrift ? 2.4 * surfaceGrip : 9.8 * surfaceGrip * stabilityFactor;
    latVel *= Math.max(0, 1 - latGrip * dt);
    if (wantsDrift) {
      // Kick out rear slightly during drift
      latVel -= bike.steerAngle * Math.abs(fwdVel) * 0.35 * dt;
      fwdVel *= Math.max(0, 1 - dt * 0.35);
    }

    // Wheelie (Tek Teker) physics: hold wheelie + throttle to lift & sustain unlimited high wheelie
    if (input.wheelie && !input.brake && bike.grounded) {
      if (input.throttle && fwdVel >= -0.25) {
        const targetAngle = 1.24; // ~71 deg crisp vertical balance point
        const liftGain = 1.45 + Math.min(1.5, spec.acceleration / 16);
        const angleErr = targetAngle - bike.wheelieAngle;
        bike.wheelieVel += (angleErr * 7.5 * liftGain - bike.wheelieVel * 5.2) * dt;
      } else if (fwdVel > 1.0 && bike.wheelieAngle > 0.08) {
        // Holding wheelie button while briefly coasting settles gently
        bike.wheelieVel -= (0.65 + bike.wheelieVel * 3.8) * dt;
      } else {
        bike.wheelieVel -= (bike.wheelieAngle * 10 + bike.wheelieVel * 4.8) * dt;
      }
    } else {
      // Gravity & balance spring returns front wheel smoothly
      bike.wheelieVel -= (bike.wheelieAngle * 14 + bike.wheelieVel * 5.2) * dt;
    }
    bike.wheelieAngle += bike.wheelieVel * dt;
    if (bike.wheelieAngle < 0) {
      bike.wheelieAngle = 0;
      bike.wheelieVel = 0;
    }
    if (bike.wheelieAngle > 1.32) {
      bike.wheelieAngle = 1.32;
      if (bike.wheelieVel > 0) bike.wheelieVel = 0;
    }

    // Lean angle into turns
    const targetLean =
      Math.abs(fwdVel) > 1.2
        ? -bike.steerAngle * Math.min(1, Math.abs(fwdVel) / 18) * (wantsDrift ? 1.15 : 0.88)
        : 0;
    bike.leanAngle += (targetLean - bike.leanAngle) * Math.min(1, dt * (8.5 + stabilityFactor * 2.0));

    events.skidIntensity = wantsDrift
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
  }

  // Anti-creep stationary lock when no drive input and grounded
  if (
    bike.grounded &&
    (!playerOnBike || (!input.throttle && !input.brake)) &&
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
  const substeps = totalDisp < 0.0001 ? 1 : Math.max(1, Math.min(6, Math.ceil(totalDisp / 0.45)));
  const subDt = dt / substeps;
  let maxImpactThisStep = 0;

  for (let step = 0; step < substeps; step++) {
    bike.x += bike.vx * subDt;
    bike.z += bike.vz * subDt;

    const col = resolveCircleAABB(bike.x, bike.z, 0.72, colliders);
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
    // Launch off ramp or pop over speed bump / curb (capped so small curbs never fling unrealistically)
    const launchVy = Math.min(9.2, (slopeUp / Math.max(0.008, dt)) * 0.52);
    bike.vy = Math.max(bike.vy, launchVy);
    const bumpKick = Math.min(0.065, slopeUp * 0.45);
    bike.frontCompVel += bumpKick * 12;
    bike.rearCompVel += bumpKick * 9;
    bike.suspensionOffset -= Math.min(0.11, slopeUp * 0.55);
  }

  bike.vy -= 19.5 * dt;
  bike.y += bike.vy * dt;

  if (bike.y <= gh) {
    const landingImpact = -bike.vy;
    if (!bike.grounded && landingImpact > 2.2) {
      const impactScale = 0.85 + weightRatio * 0.18;
      bike.suspensionVel -= landingImpact * 0.42 * impactScale;
      bike.frontCompVel += landingImpact * 0.34 * impactScale;
      bike.rearCompVel += landingImpact * 0.38 * impactScale;
    }
    bike.y = gh;
    bike.vy = 0;
    bike.grounded = true;
  } else {
    bike.grounded = false;
  }

  // Independent Front Telescopic Fork & Rear Amortisör (Shock Absorber) Dynamics
  const absFwd = Math.abs(fwdVel);
  const isBrakingFwd = playerOnBike && input.brake && fwdVel > 1.8 && bike.grounded;
  const isAccelFwd = playerOnBike && input.throttle && bike.grounded && absFwd < maxFwdSpeed * 0.96;

  // Dynamic weight transfer targets
  const transferWeightScale = 0.84 + weightRatio * 0.16;
  const brakeDiveTarget = isBrakingFwd ? Math.min(0.072, (fwdVel / 22) * 0.062 * transferWeightScale) : 0;
  const accelSquatTarget = isAccelFwd
    ? Math.min(0.056, ((1 - absFwd / Math.max(12, maxFwdSpeed)) * 0.048 + 0.012) * transferWeightScale)
    : 0;
  const wheelieRearSquat = bike.wheelieAngle > 0.04 ? Math.min(0.058, bike.wheelieAngle * 0.085) : 0;
  const wheelieFrontExtend = bike.wheelieAngle > 0.04 ? -Math.min(0.035, bike.wheelieAngle * 0.05) : 0;

  // Subtle surface ripple (cobblestone / dirt / off-road excites shocks naturally)
  const rippleAmp =
    !bike.grounded || absFwd < 1.5
      ? 0
      : surface === 'offroad'
      ? 0.016
      : surface === 'dirt'
      ? 0.009
      : 0.0025;
  const ripplePhase = bike.wheelSpin * 1.45;
  const frontRipple = Math.sin(ripplePhase) * rippleAmp;
  const rearRipple = Math.sin(ripplePhase - 1.35) * rippleAmp;

  const frontTarget = brakeDiveTarget + wheelieFrontExtend - accelSquatTarget * 0.3 + frontRipple;
  const rearTarget = accelSquatTarget + wheelieRearSquat - brakeDiveTarget * 0.32 + rearRipple;

  const kFront = 110 * spec.suspensionStiffness * suspMult * suspModeStiffness;
  const cFront = 15.5 * suspModeDamping * (0.9 + weightRatio * 0.1);
  const kRear = 98 * spec.suspensionStiffness * suspMult * suspModeStiffness;
  const cRear = 14.2 * suspModeDamping * (0.9 + weightRatio * 0.1);

  const fForce = -kFront * (bike.frontComp - frontTarget) - cFront * bike.frontCompVel;
  bike.frontCompVel += fForce * dt;
  bike.frontComp += bike.frontCompVel * dt;
  bike.frontComp = Math.max(-0.04, Math.min(0.095, bike.frontComp));

  const rForce = -kRear * (bike.rearComp - rearTarget) - cRear * bike.rearCompVel;
  bike.rearCompVel += rForce * dt;
  bike.rearComp += bike.rearCompVel * dt;
  bike.rearComp = Math.max(-0.032, Math.min(0.085, bike.rearComp));

  // Derive overall chassis vertical travel & pitch from front/rear shock travel
  const avgShockDrop = (bike.frontComp + bike.rearComp) * 0.5;
  const targetPitch = (bike.frontComp - bike.rearComp) * 0.85;
  bike.pitchAngle += (targetPitch - bike.pitchAngle) * Math.min(1, dt * 18);

  // Spring-damper main chassis bounce (landing / vertical shock)
  const k = 95 * spec.suspensionStiffness * suspMult * suspModeStiffness;
  const c = 14 * suspModeDamping;
  const suspForce = -k * bike.suspensionOffset - c * bike.suspensionVel;
  bike.suspensionVel += suspForce * dt;
  bike.suspensionOffset += bike.suspensionVel * dt;
  bike.suspensionOffset = Math.max(-0.12, Math.min(0.1, bike.suspensionOffset - avgShockDrop * 0.04));

  // Wheel rotation scaled accurately by tire radius
  bike.wheelSpin += (fwdVel / Math.max(0.22, wheelRadius)) * dt;

  // Distance & RPM telemetry
  const moved = Math.hypot(bike.x - prevX, bike.z - prevZ);
  events.distanceDeltaM = moved;
  if (playerOnBike && !events.crashed) {
    bike.cleanRideAccumM += moved;
  }

  const absSpeed = Math.abs(fwdVel);
  const speedNorm = Math.min(1, absSpeed / Math.max(1, maxFwdSpeed));
  const gear = Math.min(5, Math.max(1, Math.ceil(speedNorm * 5) || 1));
  const gearMin = (gear - 1) / 5;
  const gearMax = gear / 5;
  const inGear = (speedNorm - gearMin) / Math.max(0.01, gearMax - gearMin);
  events.gear = gear;
  events.rpmRatio = playerOnBike
    ? Math.max(0.16, Math.min(0.98, 0.22 + inGear * 0.72 + (input.throttle ? 0.08 : 0)))
    : 0;

  return events;
}
