/**
 * Bitişik nizam mahalle sokakları: yan yana dükkanların nereye kurulacağını hesaplar.
 * Saf veri (three.js bağımlılığı yok); çizim world.ts içinde yapılır.
 */

export type ShopKind =
  | 'bakkal'
  | 'manav'
  | 'firin'
  | 'kasap'
  | 'kirtasiye'
  | 'eczane'
  | 'zuccaciye'
  | 'kuruyemis'
  | 'terzi'
  | 'cicekci';

export type ShopFace = 'south' | 'north' | 'east' | 'west';

export interface ShopSpec {
  kind: ShopKind;
  title: string;
  subtitle: string;
  bg: string;
  fg: string;
}

export const STREET_SHOPS: ShopSpec[] = [
  { kind: 'bakkal', title: 'GÜVEN BAKKAL', subtitle: 'EKMEK · SÜT · GAZETE', bg: '#b91c1c', fg: '#fef08a' },
  { kind: 'manav', title: 'BEREKET MANAV', subtitle: 'SEBZE · MEYVE', bg: '#15803d', fg: '#fef9c3' },
  { kind: 'firin', title: 'MAHALLE FIRINI', subtitle: 'SIMİT · PİDE · POĞAÇA', bg: '#7c2d12', fg: '#fef3c7' },
  { kind: 'kasap', title: 'USTA KASAP', subtitle: 'GÜNLÜK TAZE ET', bg: '#991b1b', fg: '#fde68a' },
  { kind: 'kirtasiye', title: 'ÇINAR KIRTASİYE', subtitle: 'KİTAP · DEFTER · OYUNCAK', bg: '#0369a1', fg: '#f8fafc' },
  { kind: 'eczane', title: 'DERMAN ECZANESİ', subtitle: 'SAĞLIK · BAKIM', bg: '#047857', fg: '#ecfdf5' },
  { kind: 'zuccaciye', title: 'HANIMELİ ZÜCCACİYE', subtitle: 'ÇEYİZ · MUTFAK', bg: '#6d28d9', fg: '#ede9fe' },
  { kind: 'kuruyemis', title: 'KURUYEMİŞÇİ HACI', subtitle: 'LOKUM · ÇEKİRDEK · KAHVE', bg: '#a16207', fg: '#fef9c3' },
  { kind: 'terzi', title: 'TERZİ NEVİN', subtitle: 'PAÇA · TADİLAT', bg: '#1e3a8a', fg: '#e0f2fe' },
  { kind: 'cicekci', title: 'GÜL ÇİÇEKÇİLİK', subtitle: 'BUKET · SAKSI', bg: '#be185d', fg: '#fce7f3' },
];

export const SHOP_WIDTH = 7.6;
export const SHOP_DEPTH = 7;

export interface ShopSlot {
  x: number;
  z: number;
  /** Dünya eksenlerindeki ayak izi */
  w: number;
  d: number;
  h: number;
  face: ShopFace;
  shop: ShopSpec;
  color: string;
}

interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface Point {
  x: number;
  z: number;
}

/** Sokak ekseni: `axis: 'ew'` ise `at` z koordinatıdır, `from..to` x aralığıdır. */
interface Street {
  axis: 'ew' | 'ns';
  at: number;
  from: number;
  to: number;
  /** Yol ortasından dükkan vitrinine uzaklık */
  setback: number;
}

const STREETS: Street[] = [
  { axis: 'ew', at: 0, from: -108, to: 108, setback: 10.4 },
  { axis: 'ew', at: 84, from: -232, to: 232, setback: 7.6 },
  { axis: 'ew', at: -112, from: -108, to: 108, setback: 9 },
  { axis: 'ew', at: -168, from: -232, to: 232, setback: 7.6 },
  { axis: 'ew', at: -224, from: -232, to: 232, setback: 7.6 },
  { axis: 'ns', at: 0, from: -108, to: 110, setback: 10.4 },
  { axis: 'ns', at: 178, from: -216, to: 112, setback: 7.6 },
  { axis: 'ns', at: -178, from: -216, to: 112, setback: 7.6 },
  { axis: 'ns', at: 236, from: -216, to: 112, setback: 7.6 },
  { axis: 'ns', at: -236, from: -216, to: 112, setback: 7.6 },
];

/**
 * world.ts dışında yerleştirilen şeyler: park etmiş sürülebilir araçlar,
 * kurye noktaları, pet shop, dükkan çıkış kapıları ve başlangıç noktası.
 */
export const STREET_KEEP_CLEAR: Array<Point & { r: number }> = [
  ...(
    [
      [10.5, -24.5], [-16.5, 2], [34.5, -12], [-32, -28],
      [-4, -26], [22, 11.4], [16.5, -25.2], [39.8, -34.2], [56.5, 132.5],
      [-124.5, 11.2], [-2, -12], [24, -19.5], [-64, -116], [-112, -24], [64, 114],
      [24, 10.6], [28.5, -14.8], [-28, 11.4], [-22, 11.4], [-9.5, -31.8], [0, 12],
    ] as const
  ).map(([x, z]) => ({ x, z, r: 4 })),
];

/** Zabıta devriye güzergahları (worldSystems.ts ile aynı) */
export const STREET_PATROL_LOOPS: Point[][] = [
  [{ x: -12, z: -18 }, { x: 18, z: -18 }, { x: 18, z: 16 }, { x: -12, z: 16 }],
  [{ x: 30, z: -40 }, { x: 56, z: -40 }, { x: 56, z: 4 }, { x: 30, z: 4 }],
];

/** Ayar dosyalarındaki tüm { x, z } noktalarını toplar (görevler, NPC'ler, keşifler). */
export function collectPoints(value: unknown, r: number, out: Array<Point & { r: number }> = []) {
  if (!value || typeof value !== 'object') return out;
  const v = value as { x?: unknown; z?: unknown };
  if (typeof v.x === 'number' && typeof v.z === 'number') out.push({ x: v.x, z: v.z, r });
  for (const child of Object.values(value)) collectPoints(child, r, out);
  return out;
}

const COLORS = ['#e7d3b4', '#f1dfd1', '#cbd5e1', '#f3e5ab', '#e5cfc0', '#d4c3a3', '#e2e8f0', '#d6ccc2'];

/** Aynı anda kurulacak en fazla dükkan sayısı (performans bütçesi). */
const MAX_SHOPS: Record<'low' | 'medium' | 'high' | 'ultra', number> = {
  low: 70,
  medium: 130,
  high: 200,
  ultra: 260,
};

const overlaps = (a: Box, b: Box): boolean =>
  a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

export function planStreetShops(opts: {
  quality: 'low' | 'medium' | 'high' | 'ultra';
  /** Mevcut çarpışma kutuları (binalar, duvarlar, ağaçlar...) */
  obstacles: readonly Box[];
  /** Boş kalması gereken noktalar (görev, etkileşim, ev girişi...) */
  keepClear: ReadonlyArray<Point & { r: number }>;
  /** Kapalı yürüyüş/trafik güzergahları */
  loops: ReadonlyArray<ReadonlyArray<Point>>;
  isDrivable: (x: number, z: number) => boolean;
}): ShopSlot[] {
  const candidates: ShopSlot[] = [];
  const taken: Box[] = [...opts.obstacles];
  let seed = 0;

  const isFree = (box: Box): boolean => {
    // Komşu dükkanlar bitişik (yan yana) durabilsin diye kenar teması serbest
    const inner = { minX: box.minX + 0.05, maxX: box.maxX - 0.05, minZ: box.minZ + 0.05, maxZ: box.maxZ - 0.05 };
    if (taken.some((o) => overlaps(inner, o))) return false;
    if (
      opts.keepClear.some(
        (p) => p.x > box.minX - p.r && p.x < box.maxX + p.r && p.z > box.minZ - p.r && p.z < box.maxZ + p.r
      )
    ) {
      return false;
    }
    for (let x = box.minX - 1.6; x <= box.maxX + 1.6; x += 1.2) {
      for (let z = box.minZ - 1.6; z <= box.maxZ + 1.6; z += 1.2) {
        if (opts.isDrivable(x, z)) return false;
      }
    }
    for (const loop of opts.loops) {
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i];
        const b = loop[(i + 1) % loop.length];
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.2));
        for (let s = 0; s <= steps; s++) {
          const x = a.x + ((b.x - a.x) * s) / steps;
          const z = a.z + ((b.z - a.z) * s) / steps;
          if (x > box.minX - 1 && x < box.maxX + 1 && z > box.minZ - 1 && z < box.maxZ + 1) return false;
        }
      }
    }
    return true;
  };

  for (const street of STREETS) {
    for (const side of [-1, 1] as const) {
      const front = street.at + side * street.setback;
      const center = front + side * SHOP_DEPTH * 0.5;
      for (let along = street.from + SHOP_WIDTH * 0.5; along <= street.to; along += SHOP_WIDTH) {
        const ew = street.axis === 'ew';
        const x = ew ? along : center;
        const z = ew ? center : along;
        const w = ew ? SHOP_WIDTH : SHOP_DEPTH;
        const d = ew ? SHOP_DEPTH : SHOP_WIDTH;
        const box = { minX: x - w * 0.5, maxX: x + w * 0.5, minZ: z - d * 0.5, maxZ: z + d * 0.5 };
        if (!isFree(box)) continue;
        taken.push(box);
        candidates.push({
          x,
          z,
          w,
          d,
          h: 6.6 + ((seed * 7) % 4) * 1.5,
          face: ew ? (side > 0 ? 'north' : 'south') : side > 0 ? 'west' : 'east',
          shop: STREET_SHOPS[seed % STREET_SHOPS.length],
          color: COLORS[(seed * 3) % COLORS.length],
        });
        seed++;
      }
    }
  }

  // Bütçe aşılırsa merkeze yakın sokaklar öncelikli
  return candidates
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
    .slice(0, MAX_SHOPS[opts.quality]);
}
