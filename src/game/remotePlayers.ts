import * as THREE from 'three';
import { DEFAULT_BIKE_MODS, MOTORCYCLES } from './config';
import {
  buildCharacterModel,
  buildMotorcycleModel,
  buildTurkishTaxiModel,
  CharacterRig,
  MotorcycleRig,
  TaxiRig,
} from './models';
import { AOI_RADIUS_M, NetAppearance, NetPlayerState } from './netProtocol';
import { BikeModelId, ClothingConfig } from './types';

interface RemoteEntity {
  id: string;
  group: THREE.Group;
  charRig: CharacterRig;
  bikeRig: MotorcycleRig;
  taxiRig: TaxiRig;
  nameSprite: THREE.Sprite;
  nameTex: THREE.CanvasTexture;
  bikeId: string;
  bikeColor: string;
  appearanceKey: string;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotY: number;
  targetSpeed: number;
  targetLean: number;
  targetWheelie: number;
  curX: number;
  curY: number;
  curZ: number;
  curRotY: number;
  curLean: number;
  curWheelie: number;
  wheelSpin: number;
  onBike: boolean;
  inTaxi: boolean;
  headlightOn: boolean;
  turnSignal: 'off' | 'left' | 'right';
  isBurnout: boolean;
  isDrifting: boolean;
  animState: NetPlayerState['animState'];
  isSmoking: boolean;
  smokeTimeSec: number;
  lastUpdateMs: number;
}

const _seatWorld = new THREE.Vector3();
const _seatQuat = new THREE.Quaternion();
const _gripL = new THREE.Vector3();
const _gripR = new THREE.Vector3();
const _axisL = new THREE.Vector3();
const _axisR = new THREE.Vector3();

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function createNameplateTexture(name: string, isVerified: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    const label = isVerified ? `✓ ${name}` : name;
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    const textW = Math.min(228, ctx.measureText(label).width);
    const pillW = Math.max(88, textW + 28);
    const pillX = (256 - pillW) / 2;

    ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
    ctx.strokeStyle = isVerified ? 'rgba(56, 189, 248, 0.9)' : 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(pillX, 12, pillW, 40, 12);
    } else {
      const r = Math.min(12, pillW * 0.5, 20);
      ctx.moveTo(pillX + r, 12);
      ctx.lineTo(pillX + pillW - r, 12);
      ctx.quadraticCurveTo(pillX + pillW, 12, pillX + pillW, 12 + r);
      ctx.lineTo(pillX + pillW, 52 - r);
      ctx.quadraticCurveTo(pillX + pillW, 52, pillX + pillW - r, 52);
      ctx.lineTo(pillX + r, 52);
      ctx.quadraticCurveTo(pillX, 52, pillX, 52 - r);
      ctx.lineTo(pillX, 12 + r);
      ctx.quadraticCurveTo(pillX, 12, pillX + r, 12);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isVerified ? '#bae6fd' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function appearanceToClothing(a: NetAppearance): ClothingConfig {
  return {
    jacketStyle: a.jacketStyle,
    jacketColor: a.jacketColor,
    pantsStyle: a.pantsStyle,
    pantsColor: a.pantsColor,
    shoeStyle: a.shoeStyle,
    shoeColor: a.shoeColor,
    helmetType: a.helmetType,
    helmetColor: a.helmetColor,
    sunglasses: a.sunglasses,
    hairStyle: a.hairStyle,
    hairColor: a.hairColor,
  };
}

function appearanceKeyOf(a: NetAppearance): string {
  return `${a.jacketStyle}|${a.jacketColor}|${a.pantsStyle}|${a.pantsColor}|${a.shoeStyle}|${a.shoeColor}|${a.helmetType}|${a.helmetColor}|${a.sunglasses ? 1 : 0}|${a.hairStyle}|${a.hairColor}`;
}

export class RemotePlayersManager {
  public readonly root = new THREE.Group();
  private entities = new Map<string, RemoteEntity>();
  private contactTex: THREE.Texture;

  constructor(contactTex: THREE.Texture) {
    this.contactTex = contactTex;
  }

  public get count(): number {
    return this.entities.size;
  }

  private buildBikeFor(bikeId: string, bikeColor: string): MotorcycleRig {
    const spec = MOTORCYCLES.find((m) => m.id === bikeId) ?? MOTORCYCLES[0];
    const mods = DEFAULT_BIKE_MODS(bikeColor || spec.defaultColor);
    mods.paintColor = bikeColor || spec.defaultColor;
    return buildMotorcycleModel(
      spec.bikeClass,
      mods,
      this.contactTex,
      false, // Keep spotlights off on remote bikes for strong mobile FPS
      spec.id as BikeModelId
    );
  }

  public syncStates(states: NetPlayerState[]): void {
    const now = performance.now();
    const seen = new Set<string>();

    for (const st of states) {
      seen.add(st.id);
      let ent = this.entities.get(st.id);
      const aKey = appearanceKeyOf(st.appearance);

      if (!ent) {
        const group = new THREE.Group();
        const charRig = buildCharacterModel(appearanceToClothing(st.appearance), this.contactTex, true);
        const bikeRig = this.buildBikeFor(st.bikeId, st.bikeColor);
        const taxiRig = buildTurkishTaxiModel(this.contactTex);
        taxiRig.root.visible = false;

        const nameTex = createNameplateTexture(st.name, st.isVerified);
        const nameMat = new THREE.SpriteMaterial({
          map: nameTex,
          transparent: true,
          depthWrite: false,
        });
        const nameSprite = new THREE.Sprite(nameMat);
        nameSprite.scale.set(2.25, 0.56, 1);
        nameSprite.position.set(0, 2.35, 0);

        group.add(charRig.root);
        group.add(bikeRig.root);
        group.add(taxiRig.root);
        group.add(nameSprite);
        this.root.add(group);

        ent = {
          id: st.id,
          group,
          charRig,
          bikeRig,
          taxiRig,
          nameSprite,
          nameTex,
          bikeId: st.bikeId,
          bikeColor: st.bikeColor,
          appearanceKey: aKey,
          targetX: st.x,
          targetY: st.y,
          targetZ: st.z,
          targetRotY: st.rotY,
          targetSpeed: st.speed,
          targetLean: st.leanAngle,
          targetWheelie: st.wheelieAngle,
          curX: st.x,
          curY: st.y,
          curZ: st.z,
          curRotY: st.rotY,
          curLean: st.leanAngle,
          curWheelie: st.wheelieAngle,
          wheelSpin: 0,
          onBike: st.onBike,
          inTaxi: st.inTaxi,
          headlightOn: st.headlightOn,
          turnSignal: st.turnSignal,
          isBurnout: st.isBurnout,
          isDrifting: st.isDrifting,
          animState: st.animState,
          isSmoking: st.isSmoking,
          smokeTimeSec: 0,
          lastUpdateMs: now,
        };
        this.entities.set(st.id, ent);
        continue;
      }

      if (ent.appearanceKey !== aKey) {
        ent.charRig.updateClothing(appearanceToClothing(st.appearance));
        ent.appearanceKey = aKey;
      }

      if (ent.bikeId !== st.bikeId) {
        ent.group.remove(ent.bikeRig.root);
        ent.bikeRig.dispose();
        ent.bikeRig = this.buildBikeFor(st.bikeId, st.bikeColor);
        ent.group.add(ent.bikeRig.root);
        ent.bikeId = st.bikeId;
        ent.bikeColor = st.bikeColor;
      } else if (ent.bikeColor !== st.bikeColor) {
        const spec = MOTORCYCLES.find((m) => m.id === st.bikeId) ?? MOTORCYCLES[0];
        const mods = DEFAULT_BIKE_MODS(st.bikeColor || spec.defaultColor);
        mods.paintColor = st.bikeColor || spec.defaultColor;
        ent.bikeRig.applyMods(mods);
        ent.bikeColor = st.bikeColor || spec.defaultColor;
      }

      ent.targetX = st.x;
      ent.targetY = st.y;
      ent.targetZ = st.z;
      ent.targetRotY = st.rotY;
      ent.targetSpeed = st.speed;
      ent.targetLean = st.leanAngle;
      ent.targetWheelie = st.wheelieAngle;
      ent.onBike = st.onBike;
      ent.inTaxi = st.inTaxi;
      ent.headlightOn = st.headlightOn;
      ent.turnSignal = st.turnSignal;
      ent.isBurnout = st.isBurnout;
      ent.isDrifting = st.isDrifting;
      ent.animState = st.animState;
      ent.isSmoking = st.isSmoking;
      ent.lastUpdateMs = now;
    }

    // Remove entities no longer in snapshot
    for (const id of Array.from(this.entities.keys())) {
      if (!seen.has(id)) {
        this.remove(id);
      }
    }
  }

  public remove(playerId: string): void {
    const ent = this.entities.get(playerId);
    if (!ent) return;
    this.root.remove(ent.group);
    ent.charRig.dispose();
    ent.bikeRig.dispose();
    ent.taxiRig.dispose();
    ent.nameTex.dispose();
    (ent.nameSprite.material as THREE.Material).dispose();
    this.entities.delete(playerId);
  }

  public clear(): void {
    for (const id of Array.from(this.entities.keys())) {
      this.remove(id);
    }
  }

  public update(dt: number, localX: number, localZ: number, blinkOn: boolean): void {
    if (this.entities.size === 0) return;
    const damp = 1 - Math.exp(-dt * 11.5);
    const maxVisSq = (AOI_RADIUS_M + 8) * (AOI_RADIUS_M + 8);

    for (const ent of this.entities.values()) {
      const distToTarget = Math.hypot(ent.targetX - ent.curX, ent.targetZ - ent.curZ);
      if (distToTarget > 18) {
        ent.curX = ent.targetX;
        ent.curY = ent.targetY;
        ent.curZ = ent.targetZ;
        ent.curRotY = ent.targetRotY;
      } else {
        ent.curX += (ent.targetX - ent.curX) * damp;
        ent.curY += (ent.targetY - ent.curY) * damp;
        ent.curZ += (ent.targetZ - ent.curZ) * damp;
        ent.curRotY += shortestAngleDiff(ent.curRotY, ent.targetRotY) * damp;
      }
      ent.curLean += (ent.targetLean - ent.curLean) * damp;
      ent.curWheelie += (ent.targetWheelie - ent.curWheelie) * damp;

      const dSqLocal = (ent.curX - localX) ** 2 + (ent.curZ - localZ) ** 2;
      if (dSqLocal > maxVisSq) {
        ent.group.visible = false;
        continue;
      }
      ent.group.visible = true;
      ent.nameSprite.visible = dSqLocal < 65 * 65;

      const speedAbs = Math.abs(ent.targetSpeed);
      ent.wheelSpin += (ent.targetSpeed / Math.max(0.22, ent.bikeRig.wheelRadius)) * dt;

      if (ent.isSmoking) {
        ent.smokeTimeSec += dt;
      } else {
        ent.smokeTimeSec = 0;
      }

      if (ent.inTaxi) {
        ent.taxiRig.root.visible = true;
        ent.bikeRig.root.visible = false;
        ent.charRig.root.visible = false;
        ent.taxiRig.root.position.set(ent.curX, ent.curY, ent.curZ);
        ent.taxiRig.root.rotation.y = ent.curRotY;
        ent.taxiRig.setWheelSpin(ent.wheelSpin);
        ent.taxiRig.setLights(ent.headlightOn, ent.targetSpeed < -0.5);
        ent.nameSprite.position.set(ent.curX, ent.curY + 2.5, ent.curZ);
      } else if (ent.onBike) {
        ent.taxiRig.root.visible = false;
        ent.bikeRig.root.visible = true;
        ent.charRig.root.visible = true;
        ent.bikeRig.root.position.set(ent.curX, ent.curY, ent.curZ);
        ent.bikeRig.root.rotation.y = ent.curRotY;
        ent.bikeRig.wheeliePivot.rotation.x = -ent.curWheelie;
        ent.bikeRig.chassisGroup.rotation.z = ent.curLean;
        ent.bikeRig.frontWheel.rotation.x = ent.wheelSpin;
        ent.bikeRig.rearWheel.rotation.x = ent.isBurnout ? ent.wheelSpin * 2.5 : ent.wheelSpin;
        ent.bikeRig.setLights(ent.headlightOn, ent.targetSpeed < -0.4, false);
        ent.bikeRig.setSignals(
          ent.turnSignal === 'left' && blinkOn,
          ent.turnSignal === 'right' && blinkOn
        );

        ent.bikeRig.root.updateMatrixWorld(true);
        ent.bikeRig.riderSeatAnchor.getWorldPosition(_seatWorld);
        ent.bikeRig.riderSeatAnchor.getWorldQuaternion(_seatQuat);
        ent.charRig.root.position.copy(_seatWorld);
        ent.charRig.root.quaternion.copy(_seatQuat);
        const speedNorm = Math.min(1, speedAbs / 35);
        ent.charRig.animate(dt, 'ride', speedNorm, ent.curLean, ent.curWheelie, ent.bikeRig.ridePose);
        ent.charRig.setSmoking?.(false, 0, 0);
        ent.charRig.root.updateMatrixWorld(true);
        ent.bikeRig.leftGripAnchor.getWorldPosition(_gripL);
        ent.bikeRig.rightGripAnchor.getWorldPosition(_gripR);
        _axisL.set(1, 0, 0).transformDirection(ent.bikeRig.leftGripAnchor.matrixWorld);
        _axisR.set(1, 0, 0).transformDirection(ent.bikeRig.rightGripAnchor.matrixWorld);
        ent.charRig.aimArmsToGrips(_gripL, _gripR, _axisL, _axisR);
        ent.nameSprite.position.set(ent.curX, ent.curY + 2.35, ent.curZ);
      } else {
        ent.taxiRig.root.visible = false;
        ent.bikeRig.root.visible = false;
        ent.charRig.root.visible = true;
        ent.charRig.root.position.set(ent.curX, ent.curY, ent.curZ);
        ent.charRig.root.rotation.set(0, ent.curRotY, 0);
        const speedNorm = Math.min(1, speedAbs / 6);
        const safeAnim =
          ent.animState === 'wave' || ent.animState === 'phone' || ent.animState === 'carry'
            ? 'idle'
            : ent.animState;
        ent.charRig.animate(dt, safeAnim, speedNorm, 0, 0);
        ent.charRig.setSmoking?.(ent.isSmoking, ent.smokeTimeSec, Math.min(0.95, ent.smokeTimeSec / 65));
        ent.nameSprite.position.set(ent.curX, ent.curY + 2.25, ent.curZ);
      }
    }
  }

  public dispose(): void {
    this.clear();
  }
}
