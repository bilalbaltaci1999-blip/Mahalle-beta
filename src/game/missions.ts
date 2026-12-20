import * as THREE from 'three';
import { MISSIONS } from './config';
import { MissionObjective } from './types';
import { groundHeightAt } from './world';

export class MissionManager {
  public activeMission: MissionObjective | null = null;
  public stepIndex = 0;
  public timeRemainingSec: number | null = null;
  public elapsedSec = 0;
  public cleanDistanceStartM = 0;
  public beaconGroup = new THREE.Group();
  private beaconRing: THREE.Mesh;
  private beaconColumn: THREE.Mesh;
  private pulseTime = 0;

  constructor() {
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 2.35, 32),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.y = 0.14;

    this.beaconColumn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.3, 14, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    this.beaconColumn.position.y = 7;

    this.beaconGroup.add(this.beaconRing, this.beaconColumn);
    this.beaconGroup.visible = false;
  }

  public startMission(missionId: string, currentCleanAccumM: number): MissionObjective | null {
    const found = MISSIONS.find((m) => m.id === missionId);
    if (!found) return null;

    this.activeMission = found;
    this.stepIndex = 0;
    this.elapsedSec = 0;
    this.timeRemainingSec = found.timeLimitSec ?? null;
    this.cleanDistanceStartM = currentCleanAccumM;
    this.syncBeacon();
    return found;
  }

  public cancelMission(): void {
    this.activeMission = null;
    this.stepIndex = 0;
    this.elapsedSec = 0;
    this.timeRemainingSec = null;
    this.beaconGroup.visible = false;
  }

  public getTargetPos(): { x: number; z: number } | null {
    if (!this.activeMission || this.activeMission.waypoints.length === 0) return null;
    const wp = this.activeMission.waypoints[this.stepIndex];
    return wp ? { x: wp.x, z: wp.z } : null;
  }

  private syncBeacon(): void {
    if (!this.activeMission || this.activeMission.waypoints.length === 0) {
      this.beaconGroup.visible = false;
      return;
    }
    const wp = this.activeMission.waypoints[this.stepIndex];
    if (!wp) {
      this.beaconGroup.visible = false;
      return;
    }
    this.beaconGroup.visible = true;
    this.beaconGroup.position.set(wp.x, groundHeightAt(wp.x, wp.z), wp.z);
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    currentCleanAccumM: number,
    crashedThisFrame: boolean
  ): {
    status: 'idle' | 'active' | 'completed' | 'failed';
    completedMission?: MissionObjective;
    elapsedSec?: number;
    failReason?: string;
    distanceToTargetM: number;
    cleanDistanceM: number;
  } {
    if (!this.activeMission) {
      return { status: 'idle', distanceToTargetM: 0, cleanDistanceM: 0 };
    }

    this.pulseTime += dt;
    this.elapsedSec += dt;
    if (this.beaconGroup.visible) {
      const s = 1 + Math.sin(this.pulseTime * 4) * 0.08;
      this.beaconRing.scale.set(s, s, 1);
    }

    if (this.timeRemainingSec !== null) {
      this.timeRemainingSec -= dt;
      if (this.timeRemainingSec <= 0) {
        this.cancelMission();
        return {
          status: 'failed',
          failReason: 'Süre doldu! Görev başarısız oldu.',
          distanceToTargetM: 0,
          cleanDistanceM: 0,
        };
      }
    }

    if (this.activeMission.type === 'cleanride') {
      if (crashedThisFrame) {
        this.cleanDistanceStartM = currentCleanAccumM;
      }
      const cleanDist = Math.max(0, currentCleanAccumM - this.cleanDistanceStartM);
      const target = this.activeMission.targetDistanceM ?? 400;
      if (cleanDist >= target) {
        const done = this.activeMission;
        const elapsed = this.elapsedSec;
        this.cancelMission();
        return {
          status: 'completed',
          completedMission: done,
          elapsedSec: elapsed,
          distanceToTargetM: 0,
          cleanDistanceM: target,
        };
      }
      return { status: 'active', distanceToTargetM: 0, cleanDistanceM: cleanDist };
    }

    const wp = this.activeMission.waypoints[this.stepIndex];
    if (!wp) {
      const done = this.activeMission;
      const elapsed = this.elapsedSec;
      this.cancelMission();
      return {
        status: 'completed',
        completedMission: done,
        elapsedSec: elapsed,
        distanceToTargetM: 0,
        cleanDistanceM: 0,
      };
    }

    const dist = Math.hypot(wp.x - playerX, wp.z - playerZ);
    if (dist < 4.6) {
      this.stepIndex++;
      if (this.stepIndex >= this.activeMission.waypoints.length) {
        const done = this.activeMission;
        const elapsed = this.elapsedSec;
        this.cancelMission();
        return {
          status: 'completed',
          completedMission: done,
          elapsedSec: elapsed,
          distanceToTargetM: 0,
          cleanDistanceM: 0,
        };
      }
      this.syncBeacon();
    }

    return { status: 'active', distanceToTargetM: dist, cleanDistanceM: 0 };
  }

  public dispose(): void {
    this.beaconRing.geometry.dispose();
    (this.beaconRing.material as THREE.Material).dispose();
    this.beaconColumn.geometry.dispose();
    (this.beaconColumn.material as THREE.Material).dispose();
  }
}
