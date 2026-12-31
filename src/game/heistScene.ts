import * as THREE from 'three';
import { createShopSignTexture } from './textures';
import { getSurfaceType, groundHeightAt } from './world';
import {
  findFreeSpot,
  GARAGE_ANCHOR,
  HEIST_JOBS,
  HeistJob,
  HeistStage,
  isJobHour,
  nextJob,
  PICK_TRIES,
} from './heistStory';
import type { AABB, InteractionPrompt } from './types';

interface House {
  x: number;
  z: number;
  door: THREE.Mesh;
  doorCollider: AABB;
  items: Array<{ name: string; value: number; mesh: THREE.Mesh; x: number; z: number }>;
}

export interface HeistHud {
  stage: HeistStage;
  title: string;
  objective: string;
  picking: boolean;
  pin: number;
  pins: number;
  lootValue: number;
}

export type HeistEvent =
  | { kind: 'notify'; text: string; tone: 'info' | 'success' | 'warn' }
  | { kind: 'waypoint'; point: { x: number; z: number; label: string } | null }
  | { kind: 'wanted'; level: number; x: number; z: number }
  | { kind: 'payout'; money: number; title: string };

export class HeistScene {
  public readonly root = new THREE.Group();
  /** Soygun minibüsünün park yeri; boş arsa bulunamazsa null (özellik kapalı kalır). */
  public readonly vanSpot: { x: number; z: number; rotY: number } | null = null;

  private stage: HeistStage = 'idle';
  private job: HeistJob | null = null;
  private masked = false;
  private plated = false;
  private picking = false;
  private pin = 0;
  private misses = 0;
  private bag = 0;
  private readonly garage: { x: number; z: number } | null;
  private readonly houses = new Map<string, House>();
  private readonly mask: THREE.Mesh;
  private readonly plateCovers = new THREE.Group();
  private readonly materials = new Map<number, THREE.MeshStandardMaterial>();
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);

  constructor(private readonly colliders: AABB[], private readonly emit: (e: HeistEvent) => void) {
    const isRoad = (x: number, z: number) => getSurfaceType(x, z) !== 'offroad';
    this.garage = findFreeSpot(colliders, GARAGE_ANCHOR, 8, 10, isRoad);
    if (this.garage) {
      this.buildGarage(this.garage.x, this.garage.z);
      this.vanSpot = { x: this.garage.x + 1.5, z: this.garage.z + 4.5, rotY: 0 };
    }
    for (const job of HEIST_JOBS) {
      const spot = findFreeSpot(colliders, job.anchor, 7, 7, isRoad);
      if (spot) this.houses.set(job.id, this.buildHouse(spot.x, spot.z, job));
    }

    const black = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.9 });
    this.mask = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.13, 12, 1, true), black);
    this.mask.position.y = 1.58;
    this.mask.visible = false;
    for (const z of [2.45, -2.45]) {
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.05), black);
      cover.position.set(0, 0.62, z);
      this.plateCovers.add(cover);
    }
    this.plateCovers.visible = false;
  }

  public attach(playerRoot: THREE.Object3D, vanRoot: THREE.Object3D | null): void {
    playerRoot.add(this.mask);
    vanRoot?.add(this.plateCovers);
  }

  private box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, solid = false): THREE.Mesh {
    let material = this.materials.get(color);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color, roughness: 0.82 });
      this.materials.set(color, material);
    }
    const m = new THREE.Mesh(this.unitBox, material);
    m.scale.set(w, h, d);
    const gy = groundHeightAt(x, z);
    m.position.set(x, gy + y, z);
    m.receiveShadow = true;
    this.root.add(m);
    if (solid) {
      this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, maxY: gy + y + h / 2 });
    }
    return m;
  }

  private buildGarage(x: number, z: number): void {
    this.box(x, 1.8, z - 6, 12, 3.6, 0.4, 0x374151, true);
    this.box(x - 6, 1.8, z - 2, 0.4, 3.6, 8, 0x374151, true);
    this.box(x + 6, 1.8, z - 2, 0.4, 3.6, 8, 0x374151, true);
    this.box(x, 3.75, z - 2, 12.6, 0.3, 8.6, 0x1f2937);
    this.box(x - 3.5, 0.55, z - 5, 3, 1.1, 1, 0x78350f, true);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 1.2),
      new THREE.MeshBasicMaterial({ map: createShopSignTexture('GECE GARAJI', 'USTA KAPIDA', '#111827', '#facc15', 4) })
    );
    sign.position.set(x, groundHeightAt(x, z) + 3.2, z + 2.35);
    this.root.add(sign);
  }

  private buildHouse(x: number, z: number, job: HeistJob): House {
    const wall = 0xe6d6bc;
    // Tavan yok: üçüncü şahıs kamera içeriyi görebilsin.
    this.box(x, 1.3, z - 4, 9, 2.6, 0.3, wall, true);
    this.box(x - 4.5, 1.3, z, 0.3, 2.6, 8, wall, true);
    this.box(x + 4.5, 1.3, z, 0.3, 2.6, 8, wall, true);
    this.box(x - 2.8, 1.3, z + 4, 3.4, 2.6, 0.3, wall, true);
    this.box(x + 2.8, 1.3, z + 4, 3.4, 2.6, 0.3, wall, true);
    const door = this.box(x, 1.2, z + 4, 2.2, 2.4, 0.18, 0x5c3d28, true);
    const doorCollider = this.colliders[this.colliders.length - 1];
    const spots: Array<[number, number]> = [[-3, -2.8], [3, -2.8], [0, -1]];
    const items = job.loot.map((loot, i) => {
      const [ox, oz] = spots[i % spots.length];
      const mesh = this.box(x + ox, 0.45, z + oz, 0.8, 0.9, 0.6, 0xb45309);
      mesh.visible = false;
      return { ...loot, mesh, x: x + ox, z: z + oz };
    });
    return { x, z, door, doorCollider, items };
  }

  public getHud(): HeistHud | null {
    if (!this.job || this.stage === 'idle') return null;
    const objective = {
      prep: !this.masked ? 'Minibüsün bagajından maskeni tak' : 'Bagajdan plakayı kapat',
      drive: 'Soygun minibüsüne bin, işaretli eve sür, inip kapıya yaklaş',
      pick: 'Kapıyı maymuncukla aç',
      loot: 'Eşyaları topla, sonra garaja dön',
      return: 'Minibüsle Gece Garajı\'na dön',
    }[this.stage];
    return {
      stage: this.stage,
      title: this.job.title,
      objective,
      picking: this.picking,
      pin: this.pin,
      pins: this.job.pins,
      lootValue: this.bag,
    };
  }

  public findPrompt(px: number, pz: number, inVehicle: boolean, timeOfDay: number, done: number): InteractionPrompt | null {
    if (inVehicle || !this.garage) return null;
    const near = (x: number, z: number, r: number) => Math.hypot(px - x, pz - z) <= r;
    const prompt = (id: string, title: string, subtitle: string, actionLabel: string): InteractionPrompt => ({
      id, type: 'heist_story', title, subtitle, actionLabel,
    });

    if (this.stage === 'idle' && near(this.garage.x, this.garage.z - 3, 3.2)) {
      const job = nextJob(done);
      return isJobHour(timeOfDay)
        ? prompt('hs_take', 'Gece Garajı', job.title, 'İşi Al')
        : prompt('hs_closed', 'Gece Garajı', 'Usta 20:00 - 04:00 arası iş veriyor', 'Kapıyı Çal');
    }
    if (this.stage === 'prep' && this.vanSpot && near(this.vanSpot.x, this.vanSpot.z - 2.9, 1.8)) {
      return this.masked
        ? prompt('hs_plate', 'Minibüs Bagajı', 'Plaka bandı', 'Plakayı Kapat')
        : prompt('hs_mask', 'Minibüs Bagajı', 'Kar maskesi', 'Maskeyi Tak');
    }
    const house = this.job ? this.houses.get(this.job.id) : undefined;
    if (!house) return null;
    if ((this.stage === 'drive' || this.stage === 'pick') && !this.picking && near(house.x, house.z + 5, 2.6)) {
      return prompt('hs_pick', 'Kilitli Kapı', `${this.job!.pins} pimli kilit`, 'Maymuncuk Kullan');
    }
    if (this.stage === 'loot' || this.stage === 'return') {
      const item = house.items.find((it) => it.mesh.visible && near(it.x, it.z, 1.5));
      if (item) return prompt(`hs_item_${house.items.indexOf(item)}`, item.name, `${item.value} ₺`, 'Çantaya At');
    }
    return null;
  }

  public interact(id: string, done: number): void {
    const say = (text: string, tone: 'info' | 'success' | 'warn' = 'info') => this.emit({ kind: 'notify', text, tone });
    if (id === 'hs_closed') return say('Usta: "Gündüz iş konuşulmaz. Akşam sekizden sonra gel."');
    if (id === 'hs_take') {
      const job = nextJob(done);
      if (!this.houses.has(job.id)) return say('Bu iş şu an müsait değil.', 'warn');
      this.reset();
      this.job = job;
      this.stage = 'prep';
      return say(job.brief);
    }
    const house = this.job ? this.houses.get(this.job.id) : undefined;
    if (!this.job || !house) return;
    if (id === 'hs_mask') {
      this.masked = this.mask.visible = true;
      say('Maske takıldı.', 'success');
    } else if (id === 'hs_plate') {
      this.plated = this.plateCovers.visible = true;
      this.stage = 'drive';
      this.emit({ kind: 'waypoint', point: { x: house.x, z: house.z + 8, label: this.job.title } });
      say('Plaka kapandı. Minibüse bin, hedef haritada.', 'success');
    } else if (id === 'hs_pick') {
      this.stage = 'pick';
      this.picking = true;
    } else if (id.startsWith('hs_item_')) {
      const item = house.items[Number(id.slice(8))];
      if (!item?.mesh.visible) return;
      item.mesh.visible = false;
      this.bag += item.value;
      this.stage = 'return';
      this.emit({ kind: 'waypoint', point: { x: this.garage!.x, z: this.garage!.z + 8, label: 'Gece Garajı' } });
      say(`${item.name} çantada (+${item.value} ₺)`, 'success');
    }
  }

  public resolvePick(success: boolean): void {
    const house = this.job ? this.houses.get(this.job.id) : undefined;
    if (!this.picking || !this.job || !house) return;
    if (success) {
      this.pin += 1;
      if (this.pin < this.job.pins) return;
      this.picking = false;
      this.stage = 'loot';
      house.door.visible = false;
      house.doorCollider.disabled = true;
      house.items.forEach((it) => (it.mesh.visible = true));
      this.emit({ kind: 'waypoint', point: null });
      this.emit({ kind: 'notify', text: 'Kapı açıldı. İçeri gir.', tone: 'success' });
      return;
    }
    this.misses += 1;
    if (this.misses === PICK_TRIES) {
      this.emit({ kind: 'wanted', level: this.job.wanted, x: house.x, z: house.z });
      this.emit({ kind: 'notify', text: 'Alarm çaldı! Zabıta yolda.', tone: 'warn' });
    }
  }

  public cancelPick(): void {
    this.picking = false;
  }

  public update(px: number, pz: number, inVehicle: boolean): void {
    if (!this.job || !this.garage) return;
    const house = this.houses.get(this.job.id);
    if (this.picking && house && Math.hypot(px - house.x, pz - (house.z + 5)) > 3.5) this.picking = false;
    if (this.stage === 'return' && inVehicle && Math.hypot(px - this.garage.x, pz - (this.garage.z + 5)) < 7) {
      this.emit({ kind: 'payout', money: this.bag, title: this.job.title });
      this.reset();
    }
  }

  public fail(): void {
    if (this.stage === 'idle') return;
    this.reset();
    this.emit({ kind: 'notify', text: 'Soygun suya düştü. Garajdan yeniden iş alabilirsin.', tone: 'warn' });
  }

  private reset(): void {
    this.houses.forEach((h) => {
      h.door.visible = true;
      h.doorCollider.disabled = false;
      h.items.forEach((it) => (it.mesh.visible = false));
    });
    if (this.stage !== 'idle') this.emit({ kind: 'waypoint', point: null });
    this.stage = 'idle';
    this.job = null;
    this.masked = this.plated = this.picking = false;
    this.mask.visible = this.plateCovers.visible = false;
    this.pin = this.misses = this.bag = 0;
  }
}
