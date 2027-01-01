/** Gece Garajı soygun hikâyesi: three/React bağımlılığı olmayan kurallar. */
import type { AABB } from './types';

export type HeistStage = 'idle' | 'prep' | 'drive' | 'pick' | 'loot' | 'return';

export interface HeistJob {
  id: string;
  title: string;
  brief: string[];
  pins: number;
  wanted: number;
}

export interface LootSpec {
  id: string;
  name: string;
  weightKg: number;
  min: number;
  max: number;
  size: [number, number, number];
  color: number;
}

export const HEIST_JOBS: HeistJob[] = [
  {
    id: 'job_tefeci',
    title: 'Villa 1: Tefecinin Evi',
    brief: [
      'Tefeci Rıza esnafın senetlerini villasında tutuyor, kendisi de orada uyuyor.',
      'Bıçkın Ramo direksiyonda. Maske, eldiven, alet çantası: hazırlıksız çıkmak yok.',
      'Koşarsan uyanır. Alarm panelini kapının dibinde bulursun.',
    ],
    pins: 2,
    wanted: 1,
  },
  {
    id: 'job_muteahhit',
    title: 'Villa 2: Müteahhidin Serveti',
    brief: ['Rıza yalnız değilmiş, ortağı müteahhit yeni mal yığmış.', 'Kilit daha sağlam, sessiz ol.'],
    pins: 3,
    wanted: 2,
  },
  {
    id: 'job_baron',
    title: 'Villa 3: Büyük Hesap',
    brief: ['Son iş. Mahalleyi satmaya kalkan adamın malları.', 'Zabıta uyanık, oyalanma.'],
    pins: 4,
    wanted: 3,
  },
];

export const LOOT: LootSpec[] = [
  { id: 'vase', name: 'Antika Vazo', weightKg: 7, min: 900, max: 1500, size: [0.4, 0.7, 0.4], color: 0x2563eb },
  { id: 'tablet', name: 'Tablet', weightKg: 1, min: 350, max: 550, size: [0.42, 0.05, 0.3], color: 0x111827 },
  { id: 'jewel', name: 'Mücevher Kutusu', weightKg: 2, min: 1100, max: 1900, size: [0.35, 0.2, 0.28], color: 0x7f1d1d },
  { id: 'camera', name: 'Kamera', weightKg: 2, min: 500, max: 850, size: [0.3, 0.22, 0.2], color: 0x27272a },
  { id: 'watch', name: 'Saat', weightKg: 0.5, min: 700, max: 1300, size: [0.18, 0.1, 0.18], color: 0xeab308 },
  { id: 'console', name: 'Oyun Konsolu', weightKg: 4, min: 450, max: 700, size: [0.45, 0.12, 0.34], color: 0xe5e7eb },
  { id: 'tv', name: 'Televizyon', weightKg: 16, min: 800, max: 1200, size: [1.1, 0.65, 0.12], color: 0x09090b },
  { id: 'painting', name: 'Yağlı Boya Tablo', weightKg: 5, min: 600, max: 1600, size: [0.8, 0.6, 0.08], color: 0x92400e },
];

export const LOOT_PER_RUN = 5;
export const VILLA_COOLDOWN_SEC = 300;
export const ALARM_DELAY_SEC = 18;

export function rollLoot(rand: () => number = Math.random): Array<LootSpec & { value: number }> {
  const pool = [...LOOT];
  const out: Array<LootSpec & { value: number }> = [];
  while (out.length < LOOT_PER_RUN && pool.length) {
    const spec = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    out.push({ ...spec, value: Math.round((spec.min + rand() * (spec.max - spec.min)) / 10) * 10 });
  }
  return out;
}

/** Ağır eşya yürüyüşü yavaşlatır. */
export function carrySpeed(weightKg: number): number {
  return Math.max(0.45, 1 - weightKg * 0.032);
}

/** 0..1 şüphe; 1 olunca ev sahibi uyanır. */
export function suspicionStep(current: number, distance: number, running: boolean, dt: number): number {
  let rise = 0;
  if (distance < 1.8) rise = 0.7;
  else if (running && distance < 8) rise = 0.55;
  else if (distance < 3.2) rise = 0.12;
  return Math.max(0, Math.min(1, current + (rise > 0 ? rise : -0.08) * dt));
}

export const GARAGE_ANCHOR = { x: -60, z: 82 };
export const VILLA_ANCHORS = [{ x: 300, z: 70 }, { x: -300, z: 90 }, { x: 150, z: -320 }, { x: -200, z: -340 }];
export const JOB_OPEN_HOUR = 23;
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
