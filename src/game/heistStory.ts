/** Gece Garajı soygun hikâyesi: three/React bağımlılığı olmayan kurallar. */
import type { AABB } from './types';

export type HeistStage = 'idle' | 'prep' | 'drive' | 'pick' | 'loot' | 'return';

export interface HeistJob {
  id: string;
  title: string;
  brief: string;
  pins: number;
  wanted: number;
  anchor: { x: number; z: number };
  loot: Array<{ name: string; value: number }>;
}

export const HEIST_JOBS: HeistJob[] = [
  {
    id: 'job_tefeci',
    title: '1. Bölüm: Tefecinin Evi',
    brief: 'Usta: "Tefeci Rıza esnafın senetlerini evinde tutuyor. Gir, ne bulursan al, sessizce dön."',
    pins: 2,
    wanted: 1,
    anchor: { x: 170, z: -60 },
    loot: [{ name: 'Senet Kutusu', value: 600 }, { name: 'Eski Televizyon', value: 350 }, { name: 'Saat', value: 450 }],
  },
  {
    id: 'job_muteahhit',
    title: '2. Bölüm: Müteahhidin Kasası',
    brief: 'Usta: "Rıza yalnız değilmiş. Ortağı müteahhit, paranın izini saklıyor."',
    pins: 3,
    wanted: 2,
    anchor: { x: -170, z: 60 },
    loot: [{ name: 'Laptop', value: 900 }, { name: 'Tablo', value: 700 }, { name: 'Para Çantası', value: 1100 }],
  },
  {
    id: 'job_baron',
    title: '3. Bölüm: Büyük Hesap',
    brief: 'Usta: "Son iş. Mahalleyi satmaya kalkan adamın evi. Dikkatli ol, zabıta uyanık."',
    pins: 4,
    wanted: 3,
    anchor: { x: 60, z: -190 },
    loot: [{ name: 'Tapu Dosyası', value: 1500 }, { name: 'Mücevher Kutusu', value: 1800 }, { name: 'Antika Vazo', value: 900 }],
  },
];

export const GARAGE_ANCHOR = { x: -60, z: 82 };
export const JOB_OPEN_HOUR = 20;
export const JOB_CLOSE_HOUR = 4;
export const PICK_TRIES = 3;

/** timeOfDay: 0..1 (0 = gece yarısı). */
export function isJobHour(timeOfDay: number): boolean {
  const hour = (((timeOfDay % 1) + 1) % 1) * 24;
  return hour >= JOB_OPEN_HOUR || hour < JOB_CLOSE_HOUR;
}

export function nextJob(done: number): HeistJob {
  return HEIST_JOBS[Math.max(0, Math.floor(done)) % HEIST_JOBS.length];
}

/** İbre 0..1 arasında gidip gelir. */
export function needlePos(elapsedSec: number, pinIndex: number): number {
  const speed = 0.8 + pinIndex * 0.18;
  const t = (elapsedSec * speed) % 2;
  return t <= 1 ? t : 2 - t;
}

export function isPickHit(pos: number): boolean {
  return Math.abs(pos - 0.5) <= 0.12;
}

/** Çarpışma kutularıyla ve yolla çakışmayan, tercih edilen noktaya en yakın boş arsa. */
export function findFreeSpot(
  colliders: ReadonlyArray<AABB>,
  anchor: { x: number; z: number },
  halfW: number,
  halfD: number,
  isRoad: (x: number, z: number) => boolean
): { x: number; z: number } | null {
  const free = (x: number, z: number): boolean => {
    if (Math.abs(x) > 370 || z > 110 || z < -370) return false;
    if (colliders.some((c) => c.maxX > x - halfW && c.minX < x + halfW && c.maxZ > z - halfD && c.minZ < z + halfD)) {
      return false;
    }
    for (let dx = -halfW; dx <= halfW; dx += 2) {
      for (let dz = -halfD; dz <= halfD; dz += 2) if (isRoad(x + dx, z + dz)) return false;
    }
    return true;
  };
  for (let r = 0; r <= 100; r += 4) {
    for (let dx = -r; dx <= r; dx += 4) {
      for (let dz = -r; dz <= r; dz += 4) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (free(anchor.x + dx, anchor.z + dz)) return { x: anchor.x + dx, z: anchor.z + dz };
      }
    }
  }
  return null;
}
