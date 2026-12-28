import { HOUSES } from './config';

export interface MapPoint {
  x: number;
  z: number;
}

export interface CityWaypoint {
  id: string;
  x: number;
  z: number;
  label: string;
  kind: 'custom' | 'poi' | 'mission';
}

export type TurnKind = 'straight' | 'left' | 'right' | 'uturn' | 'arrive';

export interface RouteResult {
  points: MapPoint[];
  totalDistanceM: number;
  nextTurn: {
    kind: TurnKind;
    distanceM: number;
    instruction: string;
  };
}

export interface MapBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'commercial' | 'residential' | 'park' | 'industrial' | 'lot' | 'beach';
  label?: string;
}

export interface MapBuildingFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  tone?: 'warm' | 'cool' | 'house';
}

export interface MapRoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  surface: 'asphalt' | 'dirt';
}

export type CityPoiCategory =
  | 'garage'
  | 'repair'
  | 'fuel'
  | 'clothes'
  | 'petshop'
  | 'shop'
  | 'tea'
  | 'park'
  | 'taxi'
  | 'house_owned'
  | 'house_sale';

export interface CityPoi {
  id: string;
  name: string;
  subtitle?: string;
  x: number;
  z: number;
  category: CityPoiCategory;
  color: string;
  houseId?: string;
  price?: number;
}

export const MAP_WORLD_BOUNDS = {
  minX: -410,
  maxX: 410,
  minZ: -410,
  maxZ: 185,
};

// Exact city road network segments matching src/game/world.ts
export const MAP_ROADS: MapRoadSegment[] = [
  // Main NS & EW avenues
  { x1: 0, z1: -120, x2: 0, z2: 132, width: 12, surface: 'asphalt' },
  { x1: -162, z1: 0, x2: 122, z2: 0, width: 12, surface: 'asphalt' },
  // Inner Ring
  { x1: -48, z1: -48, x2: -48, z2: 48, width: 10, surface: 'asphalt' },
  { x1: 48, z1: -48, x2: 48, z2: 48, width: 10, surface: 'asphalt' },
  { x1: -48, z1: -48, x2: 48, z2: -48, width: 10, surface: 'asphalt' },
  { x1: -48, z1: 48, x2: 48, z2: 48, width: 10, surface: 'asphalt' },
  // Outer Boulevard Loop
  { x1: -112, z1: -112, x2: 112, z2: -112, width: 12, surface: 'asphalt' },
  { x1: -112, z1: 126, x2: 112, z2: 126, width: 14, surface: 'asphalt' },
  { x1: -112, z1: -112, x2: -112, z2: 126, width: 12, surface: 'asphalt' },
  { x1: 112, z1: -112, x2: 112, z2: 126, width: 12, surface: 'asphalt' },
  // Western Industrial spur
  { x1: -156, z1: 22, x2: -112, z2: 22, width: 11, surface: 'asphalt' },
  // Eastern rural dirt road loop
  { x1: 112, z1: -68, x2: 166, z2: -68, width: 8, surface: 'dirt' },
  { x1: 166, z1: -68, x2: 166, z2: 44, width: 8, surface: 'dirt' },
  { x1: 112, z1: 44, x2: 166, z2: 44, width: 8, surface: 'dirt' },
  { x1: 112, z1: 0, x2: 166, z2: 0, width: 8, surface: 'dirt' },
  // Expanded Outer Turkish Neighborhood Boulevards
  { x1: -248, z1: -248, x2: 248, z2: -248, width: 14, surface: 'asphalt' },
  { x1: -390, z1: -390, x2: 390, z2: -390, width: 14, surface: 'asphalt' },
  { x1: -248, z1: -248, x2: -248, z2: 126, width: 14, surface: 'asphalt' },
  { x1: 248, z1: -248, x2: 248, z2: 126, width: 14, surface: 'asphalt' },
  { x1: -390, z1: -390, x2: -390, z2: 126, width: 14, surface: 'asphalt' },
  { x1: 390, z1: -390, x2: 390, z2: 126, width: 14, surface: 'asphalt' },
  { x1: -390, z1: 126, x2: 390, z2: 126, width: 14, surface: 'asphalt' },
  // Open-world district connector roads
  { x1: 248, z1: -62, x2: 390, z2: -62, width: 9, surface: 'dirt' },
  { x1: 318, z1: -145, x2: 318, z2: 32, width: 9, surface: 'dirt' },
  { x1: 248, z1: -312, x2: 390, z2: -312, width: 11, surface: 'asphalt' },
  { x1: -115, z1: -318, x2: 115, z2: -318, width: 12, surface: 'asphalt' },
  { x1: 0, z1: -390, x2: 0, z2: -248, width: 12, surface: 'asphalt' },
  { x1: -390, z1: -24, x2: -248, z2: -24, width: 11, surface: 'asphalt' },
  { x1: -316, z1: -165, x2: -316, z2: 68, width: 11, surface: 'asphalt' },
  { x1: -390, z1: -316, x2: -248, z2: -316, width: 10, surface: 'dirt' },
  // Continuous north-city grid: these asphalt segments now match the 3D road mesh.
  { x1: -248, z1: -224, x2: 248, z2: -224, width: 10, surface: 'asphalt' },
  { x1: -248, z1: -168, x2: 248, z2: -168, width: 10, surface: 'asphalt' },
  { x1: -248, z1: 84, x2: 248, z2: 84, width: 10, surface: 'asphalt' },
  { x1: -236, z1: -224, x2: -236, z2: 126, width: 10, surface: 'asphalt' },
  { x1: -178, z1: -224, x2: -178, z2: 126, width: 10, surface: 'asphalt' },
  { x1: 178, z1: -224, x2: 178, z2: 126, width: 10, surface: 'asphalt' },
  { x1: 236, z1: -224, x2: 236, z2: 126, width: 10, surface: 'asphalt' },
  { x1: -390, z1: -390, x2: 390, z2: -390, width: 14, surface: 'asphalt' },
  { x1: -390, z1: -390, x2: -390, z2: 126, width: 14, surface: 'asphalt' },
  { x1: 390, z1: -390, x2: 390, z2: 126, width: 14, surface: 'asphalt' },
  { x1: -115, z1: -318, x2: 115, z2: -318, width: 12, surface: 'asphalt' },
  { x1: 0, z1: -390, x2: 0, z2: -248, width: 12, surface: 'asphalt' },
];

// District blocks styled cleanly for City Map & Circular Radar
export const MAP_BLOCKS: MapBlock[] = [
  // Inner 4 Mahalle blocks
  { x: -24, z: -24, w: 36, d: 36, kind: 'commercial', label: 'ÇARŞI MAH.' },
  { x: 24, z: -24, w: 36, d: 36, kind: 'commercial', label: 'MEYDAN MAH.' },
  { x: -24, z: 24, w: 36, d: 36, kind: 'industrial', label: 'SANAYİ MAH.' },
  { x: 24, z: 24, w: 36, d: 36, kind: 'park', label: 'ÇINARLI MAH.' },

  // Outer Residential & Villa Mahalle rings
  { x: -80, z: -80, w: 50, d: 50, kind: 'residential', label: 'SİTELER MAH.' },
  { x: -24, z: -80, w: 40, d: 50, kind: 'residential', label: 'MERKEZ MAH.' },
  { x: 24, z: -80, w: 40, d: 50, kind: 'park' },
  { x: 80, z: -80, w: 50, d: 50, kind: 'park', label: 'VİLLALAR MAH.' },

  { x: -80, z: -24, w: 50, d: 36, kind: 'residential' },
  { x: -80, z: 24, w: 50, d: 36, kind: 'residential' },
  { x: 80, z: -24, w: 50, d: 36, kind: 'residential' },
  { x: 80, z: 24, w: 50, d: 36, kind: 'residential' },

  { x: -80, z: 86, w: 50, d: 62, kind: 'lot', label: 'EĞİTİM MAH.' },
  { x: -24, z: 86, w: 40, d: 62, kind: 'residential' },
  { x: 24, z: 86, w: 40, d: 62, kind: 'park' },
  { x: 80, z: 86, w: 50, d: 62, kind: 'residential' },

  // Outer Mahalle Districts
  { x: 0, z: -135, w: 196, d: 28, kind: 'commercial', label: 'KUZEY ÇARŞI MAH.' },
  { x: -146, z: -72, w: 56, d: 48, kind: 'lot', label: 'OTOPARK MAH.' },
  { x: -146, z: 24, w: 54, d: 50, kind: 'industrial', label: 'BATI SANAYİ MAH.' },
  { x: 140, z: -12, w: 44, d: 96, kind: 'park', label: 'ZEYTİNLİK MAH.' },
  { x: 0, z: 141, w: 280, d: 16, kind: 'beach', label: 'SAHİL MAH.' },
  // Expanded Open World Districts
  { x: 318, z: -60, w: 112, d: 168, kind: 'park', label: 'ANADOLU KÖYÜ' },
  { x: 318, z: -314, w: 116, d: 110, kind: 'residential', label: 'ÇAMLICA VİLLALARI' },
  { x: 0, z: -318, w: 224, d: 106, kind: 'industrial', label: 'KUZEY LOJİSTİK' },
  { x: -316, z: -42, w: 112, d: 215, kind: 'industrial', label: 'BATI TEST & SANAYİ' },
  { x: -318, z: -316, w: 110, d: 106, kind: 'park', label: 'ZİRVE TEPESİ' },
  { x: -176, z: -318, w: 112, d: 114, kind: 'residential', label: 'BATI SİTELERİ' },
  { x: 176, z: -318, w: 112, d: 114, kind: 'residential', label: 'DOĞU KONUTLARI' },
  { x: 320, z: -196, w: 114, d: 78, kind: 'residential', label: 'TEPE MAH.' },
  { x: -320, z: -182, w: 114, d: 102, kind: 'industrial', label: 'SANAYİ SİTELERİ' },
  { x: 320, z: 74, w: 114, d: 58, kind: 'residential', label: 'SAHİL SİTELERİ' },
  { x: -320, z: 86, w: 114, d: 48, kind: 'residential', label: 'BATI SAHİL MAH.' },
  // Newly connected northern residential districts between the existing boulevard lanes.
  { x: -176, z: -196, w: 92, d: 42, kind: 'residential', label: 'KUZEY BATI SİTELERİ' },
  { x: 176, z: -196, w: 92, d: 42, kind: 'residential', label: 'KUZEY DOĞU SİTELERİ' },
  { x: -176, z: -140, w: 92, d: 42, kind: 'commercial', label: 'KUZEY ÇARŞI BATI' },
  { x: 176, z: -140, w: 92, d: 42, kind: 'commercial', label: 'KUZEY ÇARŞI DOĞU' },
  { x: -176, z: 28, w: 92, d: 92, kind: 'residential', label: 'GÜNEY BATI MAHALLESİ' },
  { x: 176, z: 28, w: 92, d: 92, kind: 'residential', label: 'GÜNEY DOĞU MAHALLESİ' },
];

// Accurate 2D building footprints mirroring 3D world placement
export const MAP_BUILDINGS: MapBuildingFootprint[] = [
  // NW Block
  { x: -24, z: -24, w: 11, d: 9, tone: 'warm' },
  { x: -14, z: -33, w: 9, d: 9, tone: 'cool' },
  { x: -34, z: -34, w: 10, d: 10, tone: 'cool' },
  // NE Block
  { x: 24, z: -26, w: 12, d: 9, tone: 'warm' },
  { x: 34, z: -16, w: 8.5, d: 8.5, tone: 'cool' },
  { x: 16, z: -35, w: 9, d: 9, tone: 'cool' },
  { x: 34, z: -36, w: 8.5, d: 8, tone: 'warm' },
  // SW Block
  { x: -28, z: 20, w: 11, d: 9, tone: 'cool' },
  { x: -22, z: 34, w: 11, d: 7, tone: 'warm' },
  // SE Block
  { x: 24, z: 18, w: 11, d: 8.5, tone: 'warm' },
  // Outer ring apartments
  { x: -64, z: -18, w: 12, d: 12, tone: 'cool' },
  { x: -64, z: 18, w: 12, d: 12, tone: 'warm' },
  { x: 64, z: -18, w: 12, d: 12, tone: 'cool' },
  { x: 64, z: 18, w: 12, d: 12, tone: 'cool' },
  { x: -20, z: -64, w: 14, d: 10, tone: 'warm' },
  { x: 20, z: -64, w: 14, d: 10, tone: 'cool' },
  { x: -20, z: 64, w: 14, d: 10, tone: 'warm' },
  { x: 20, z: 64, w: 14, d: 10, tone: 'cool' },
  // North city center
  { x: 16, z: -134, w: 18, d: 12, tone: 'cool' },
  { x: -22, z: -135, w: 16, d: 12, tone: 'cool' },
  { x: 56, z: -135, w: 15, d: 11, tone: 'warm' },
  { x: -58, z: -135, w: 15, d: 11, tone: 'warm' },
  // West industrial
  { x: -148, z: 36, w: 20, d: 12, tone: 'cool' },
  { x: -158, z: 10, w: 14, d: 10, tone: 'cool' },
  // East countryside
  { x: 146, z: -24, w: 11, d: 9, tone: 'warm' },
  { x: 146, z: 28, w: 10, d: 8.5, tone: 'warm' },
  { x: 130, z: 16, w: 10, d: 6.5, tone: 'warm' },
  // Coastal tea garden
  { x: 58, z: 139, w: 8.8, d: 6.5, tone: 'warm' },
  // 6 Purchasable Houses (enlarged footprint)
  ...HOUSES.map((h) => ({
    x: h.position.x,
    z: h.position.z,
    w: 16,
    d: 13.4,
    tone: 'house' as const,
  })),
];

export function buildCityPois(ownedHouseIds: string[]): CityPoi[] {
  const staticPois: CityPoi[] = [
    { id: 'poi_garage', name: 'Usta Garaj & Bayi', subtitle: 'Motosiklet & Modifiye', x: -28, z: 12.5, category: 'garage', color: '#f97316' },
    { id: 'poi_repair', name: 'Usta Tamir Servisi', subtitle: 'Hasar Onarımı', x: -22, z: 12.5, category: 'repair', color: '#38bdf8' },
    { id: 'poi_repair_west', name: 'Büyük Sanayi Tamir', subtitle: 'Ağır Bakım', x: -128, z: 12, category: 'repair', color: '#38bdf8' },
    { id: 'poi_fuel', name: 'Mahalle Petrol', subtitle: 'Yakıt İstasyonu', x: -22, z: 30.5, category: 'fuel', color: '#eab308' },
    { id: 'poi_fuel_east', name: 'Doğu Petrol #2', subtitle: 'Kırsal İstasyon', x: 124, z: 14, category: 'fuel', color: '#eab308' },
    { id: 'poi_petshop', name: 'Mahalle Pet Shop', subtitle: 'Kümes & Güvercin', x: 39.8, z: -36, category: 'petshop', color: '#ec4899' },
    { id: 'poi_clothes', name: 'Moda Tekstil', subtitle: 'Kıyafet & Kask', x: -9.5, z: -33, category: 'clothes', color: '#60a5fa' },
    { id: 'poi_bakkal', name: 'Yıldız Bakkal', subtitle: 'İş İlanı & Erzak', x: -24, z: -17.5, category: 'shop', color: '#22c55e' },
    { id: 'poi_kahve', name: 'Çınar Kıraathanesi', subtitle: 'Sohbet & Görev', x: 24, z: -19.5, category: 'shop', color: '#22c55e' },
    { id: 'poi_market', name: 'Mahalle Market', subtitle: 'Teslimat Noktası', x: 24, z: 11.5, category: 'shop', color: '#22c55e' },
    { id: 'poi_taxi', name: 'Hasan Dayı Taksi Durağı', subtitle: 'Sarı Taksi · Yolcu Taşıma', x: 10.6, z: 31.5, category: 'taxi', color: '#facc15' },
    { id: 'poi_tea', name: 'Sahil Çay Bahçesi', subtitle: 'Çay & Simit Molası', x: 58, z: 133, category: 'tea', color: '#f87171' },
    { id: 'poi_park', name: 'Çınarlı Mahalle Parkı', subtitle: 'Dinlenme Meydanı', x: 28, z: 32, category: 'park', color: '#10b981' },
    { id: 'poi_north_fuel', name: 'Kuzey Otoyol Petrol', subtitle: 'Yakıt & Oto Yıkama', x: -56, z: -308, category: 'fuel', color: '#eab308' },
    { id: 'poi_west_wash', name: 'Batı Oto Yıkama & Boya', subtitle: 'Temizlik & Modifiye', x: -294, z: -84, category: 'repair', color: '#38bdf8' },
    { id: 'poi_west_test', name: 'Motor Test & Rampa Pisti', subtitle: 'Akrobasi Alanı', x: -322, z: -4, category: 'garage', color: '#f97316' },
    { id: 'poi_village', name: 'Anadolu Köyü Çeşmesi', subtitle: 'Ücretsiz Su & Enerji', x: 318, z: -58, category: 'tea', color: '#10b981' },
    { id: 'poi_villas', name: 'Çamlıca Villaları', subtitle: 'Zenginler Mahallesi', x: 318, z: -302, category: 'park', color: '#a855f7' },
    { id: 'poi_logistics', name: 'Kuzey Lojistik Depoları', subtitle: 'Depo & Konteyner Sahası', x: 46, z: -318, category: 'shop', color: '#64748b' },
  ];

  const housePois: CityPoi[] = HOUSES.map((h) => {
    const owned = ownedHouseIds.includes(h.id);
    return {
      id: `poi_${h.id}`,
      name: owned ? `Evin: ${h.name}` : `Satılık: ${h.name}`,
      subtitle: owned ? 'Çatı Terası & Kümes' : `${h.price.toLocaleString('tr-TR')} ₺`,
      x: h.spawnPos.x,
      z: h.spawnPos.z,
      category: owned ? 'house_owned' : 'house_sale',
      color: owned ? '#2563eb' : '#ef4444',
      houseId: h.id,
      price: h.price,
    };
  });

  // Sort owned houses first, then for-sale houses by price, then services
  return [
    ...housePois.filter((p) => p.category === 'house_owned'),
    ...staticPois,
    ...housePois.filter((p) => p.category === 'house_sale').sort((a, b) => (a.price ?? 0) - (b.price ?? 0)),
  ];
}

// --- EXACT ROAD NETWORK GRAPH FOR DIJKSTRA GPS ROUTING ---
interface GraphNode {
  id: number;
  x: number;
  z: number;
}

interface GraphEdge {
  to: number;
  weight: number;
}

const NODE_COORDS: Array<[number, number]> = [
  // Row z = -112 (outer north)
  [-112, -112], [-48, -112], [0, -112], [48, -112], [112, -112],
  // Row z = -68 (east dirt connector)
  [112, -68], [166, -68],
  // Row z = -48 (inner north)
  [-112, -48], [-48, -48], [0, -48], [48, -48], [112, -48],
  // Row z = 0 (main EW avenue)
  [-162, 0], [-112, 0], [-48, 0], [0, 0], [48, 0], [112, 0], [166, 0],
  // Row z = 22 (industrial spur)
  [-156, 22], [-112, 22],
  // Row z = 44 (east dirt connector)
  [112, 44], [166, 44],
  // Row z = 48 (inner south)
  [-112, 48], [-48, 48], [0, 48], [48, 48], [112, 48],
  // Row z = 126 (coastal boulevard)
  [-112, 126], [-48, 126], [0, 126], [48, 126], [112, 126],
];

const GRAPH_NODES: GraphNode[] = NODE_COORDS.map(([x, z], id) => ({ id, x, z }));
const GRAPH_ADJ: GraphEdge[][] = GRAPH_NODES.map(() => []);
const ROAD_EDGES: Array<[number, number]> = [];

function findNode(x: number, z: number): number {
  return GRAPH_NODES.findIndex((n) => n.x === x && n.z === z);
}

function linkNodes(x1: number, z1: number, x2: number, z2: number): void {
  const a = findNode(x1, z1);
  const b = findNode(x2, z2);
  if (a < 0 || b < 0) return;
  const w = Math.hypot(x2 - x1, z2 - z1);
  GRAPH_ADJ[a].push({ to: b, weight: w });
  GRAPH_ADJ[b].push({ to: a, weight: w });
  ROAD_EDGES.push([a, b]);
}

// Horizontal chains
linkNodes(-112, -112, -48, -112);
linkNodes(-48, -112, 0, -112);
linkNodes(0, -112, 48, -112);
linkNodes(48, -112, 112, -112);

linkNodes(112, -68, 166, -68);

linkNodes(-48, -48, 0, -48);
linkNodes(0, -48, 48, -48);

linkNodes(-162, 0, -112, 0);
linkNodes(-112, 0, -48, 0);
linkNodes(-48, 0, 0, 0);
linkNodes(0, 0, 48, 0);
linkNodes(48, 0, 112, 0);
linkNodes(112, 0, 166, 0);

linkNodes(-156, 22, -112, 22);
linkNodes(112, 44, 166, 44);

linkNodes(-48, 48, 0, 48);
linkNodes(0, 48, 48, 48);

linkNodes(-112, 126, -48, 126);
linkNodes(-48, 126, 0, 126);
linkNodes(0, 126, 48, 126);
linkNodes(48, 126, 112, 126);

// Vertical chains
linkNodes(-112, -112, -112, -48);
linkNodes(-112, -48, -112, 0);
linkNodes(-112, 0, -112, 22);
linkNodes(-112, 22, -112, 48);
linkNodes(-112, 48, -112, 126);

linkNodes(-48, -48, -48, 0);
linkNodes(-48, 0, -48, 48);

linkNodes(0, -112, 0, -48);
linkNodes(0, -48, 0, 0);
linkNodes(0, 0, 0, 48);
linkNodes(0, 48, 0, 126);

linkNodes(48, -48, 48, 0);
linkNodes(48, 0, 48, 48);

linkNodes(112, -112, 112, -68);
linkNodes(112, -68, 112, -48);
linkNodes(112, -48, 112, 0);
linkNodes(112, 0, 112, 44);
linkNodes(112, 44, 112, 48);
linkNodes(112, 48, 112, 126);

linkNodes(166, -68, 166, 0);
linkNodes(166, 0, 166, 44);

function projectOntoRoadEdge(px: number, pz: number): {
  a: number;
  b: number;
  x: number;
  z: number;
  distSq: number;
} {
  let best = { a: 0, b: 1, x: 0, z: 0, distSq: Infinity };
  for (const [a, b] of ROAD_EDGES) {
    const na = GRAPH_NODES[a];
    const nb = GRAPH_NODES[b];
    const dx = nb.x - na.x;
    const dz = nb.z - na.z;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - na.x) * dx + (pz - na.z) * dz) / lenSq)) : 0;
    const cx = na.x + dx * t;
    const cz = na.z + dz * t;
    const dSq = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
    if (dSq < best.distSq) {
      best = { a, b, x: cx, z: cz, distSq: dSq };
    }
  }
  return best;
}

function simplifyPolyline(pts: MapPoint[]): MapPoint[] {
  if (pts.length <= 2) return pts;
  const out: MapPoint[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = out[out.length - 1];
    const cur = pts[i];
    const next = pts[i + 1];
    const d1x = cur.x - prev.x;
    const d1z = cur.z - prev.z;
    const d2x = next.x - cur.x;
    const d2z = next.z - cur.z;
    const l1 = Math.hypot(d1x, d1z);
    const l2 = Math.hypot(d2x, d2z);
    if (l1 < 0.8) continue;
    if (l2 < 0.8) continue;
    const dot = (d1x * d2x + d1z * d2z) / (l1 * l2);
    if (dot < 0.96) {
      out.push(cur);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function computeRoadRoute(fromX: number, fromZ: number, toX: number, toZ: number): RouteResult {
  const directDist = Math.hypot(toX - fromX, toZ - fromZ);
  if (directDist < 14) {
    const distM = Math.max(1, Math.round(directDist));
    return {
      points: [{ x: fromX, z: fromZ }, { x: toX, z: toZ }],
      totalDistanceM: distM,
      nextTurn: {
        kind: 'arrive',
        distanceM: distM,
        instruction: directDist < 7 ? 'Hedefe ulaşıldı' : `Hedef ${distM} m`,
      },
    };
  }

  const startProj = projectOntoRoadEdge(fromX, fromZ);
  const endProj = projectOntoRoadEdge(toX, toZ);

  // If on the same edge segment, route directly along that road
  let pathPoints: MapPoint[] = [];
  if (
    (startProj.a === endProj.a && startProj.b === endProj.b) ||
    (startProj.a === endProj.b && startProj.b === endProj.a)
  ) {
    pathPoints = [
      { x: fromX, z: fromZ },
      { x: startProj.x, z: startProj.z },
      { x: endProj.x, z: endProj.z },
      { x: toX, z: toZ },
    ];
  } else {
    // Dijkstra over static graph + 2 virtual endpoints
    const N = GRAPH_NODES.length;
    const startId = N;
    const endId = N + 1;
    const dist = new Float64Array(N + 2).fill(Infinity);
    const prev = new Int32Array(N + 2).fill(-1);
    const visited = new Uint8Array(N + 2);

    const extraAdj: Array<Array<{ to: number; weight: number }>> = Array.from({ length: N + 2 }, () => []);
    const addBi = (u: number, v: number, w: number) => {
      extraAdj[u].push({ to: v, weight: w });
      extraAdj[v].push({ to: u, weight: w });
    };

    const sa = GRAPH_NODES[startProj.a];
    const sb = GRAPH_NODES[startProj.b];
    addBi(startId, startProj.a, Math.hypot(startProj.x - sa.x, startProj.z - sa.z));
    addBi(startId, startProj.b, Math.hypot(startProj.x - sb.x, startProj.z - sb.z));

    const ea = GRAPH_NODES[endProj.a];
    const eb = GRAPH_NODES[endProj.b];
    addBi(endId, endProj.a, Math.hypot(endProj.x - ea.x, endProj.z - ea.z));
    addBi(endId, endProj.b, Math.hypot(endProj.x - eb.x, endProj.z - eb.z));

    dist[startId] = 0;

    for (let iter = 0; iter < N + 2; iter++) {
      let u = -1;
      let bestD = Infinity;
      for (let i = 0; i < N + 2; i++) {
        if (!visited[i] && dist[i] < bestD) {
          bestD = dist[i];
          u = i;
        }
      }
      if (u < 0 || u === endId) break;
      visited[u] = 1;

      const neighbors = u < N ? [...GRAPH_ADJ[u], ...extraAdj[u]] : extraAdj[u];
      for (const edge of neighbors) {
        const nd = dist[u] + edge.weight;
        if (nd < dist[edge.to]) {
          dist[edge.to] = nd;
          prev[edge.to] = u;
        }
      }
    }

    const rev: MapPoint[] = [{ x: toX, z: toZ }, { x: endProj.x, z: endProj.z }];
    let cur = prev[endId];
    while (cur >= 0 && cur !== startId) {
      if (cur < N) {
        rev.push({ x: GRAPH_NODES[cur].x, z: GRAPH_NODES[cur].z });
      }
      cur = prev[cur];
    }
    rev.push({ x: startProj.x, z: startProj.z }, { x: fromX, z: fromZ });
    pathPoints = rev.reverse();
  }

  const simplified = simplifyPolyline(pathPoints);
  let totalDistanceM = 0;
  for (let i = 1; i < simplified.length; i++) {
    totalDistanceM += Math.hypot(
      simplified[i].x - simplified[i - 1].x,
      simplified[i].z - simplified[i - 1].z
    );
  }
  const roundedTotal = Math.max(1, Math.round(totalDistanceM));

  // Turn-by-turn instruction computed from first real corner ahead
  let nextTurn: RouteResult['nextTurn'] = {
    kind: 'straight',
    distanceM: roundedTotal,
    instruction: `Düz devam et · ${roundedTotal} m`,
  };

  if (simplified.length >= 3) {
    const p0 = simplified[0];
    const p1 = simplified[1];
    const p2 = simplified[2];
    const d1x = p1.x - p0.x;
    const d1z = p1.z - p0.z;
    const d2x = p2.x - p1.x;
    const d2z = p2.z - p1.z;
    const seg1 = Math.hypot(d1x, d1z);
    const seg2 = Math.hypot(d2x, d2z);
    const distToCorner = Math.max(5, Math.round(seg1 / 5) * 5);
    if (seg1 > 1.5 && seg2 > 1.5) {
      // Cross product in XZ top-down view (Y-up): > 0 = RIGHT, < 0 = LEFT
      const cross = (d1x * d2z - d1z * d2x) / (seg1 * seg2);
      const dot = (d1x * d2x + d1z * d2z) / (seg1 * seg2);
      if (dot < -0.65) {
        nextTurn = {
          kind: 'uturn',
          distanceM: distToCorner,
          instruction: `${distToCorner} m sonra U dönüşü`,
        };
      } else if (cross > 0.25) {
        nextTurn = {
          kind: 'right',
          distanceM: distToCorner,
          instruction: `${distToCorner} m sonra sağa`,
        };
      } else if (cross < -0.25) {
        nextTurn = {
          kind: 'left',
          distanceM: distToCorner,
          instruction: `${distToCorner} m sonra sola`,
        };
      }
    }
  } else if (roundedTotal < 35) {
    nextTurn = {
      kind: 'arrive',
      distanceM: roundedTotal,
      instruction: `Hedef ${roundedTotal} m ileride`,
    };
  }

  return {
    points: simplified,
    totalDistanceM: roundedTotal,
    nextTurn,
  };
}
