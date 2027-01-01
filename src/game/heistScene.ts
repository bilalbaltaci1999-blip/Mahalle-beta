import * as THREE from 'three';
import { createShopSignTexture } from './textures';
import { getSurfaceType, groundHeightAt } from './world';
import { batchStaticMeshes } from './staticBatch';
import {
  ALARM_DELAY_SEC,
  carrySpeed,
  findFreeSpot,
  GARAGE_ANCHOR,
  HeistJob,
  HeistStage,
  isJobHour,
  LootSpec,
  nextJob,
  PICK_TRIES,
  rollLoot,
  suspicionStep,
  VILLA_ANCHORS,
  VILLA_COOLDOWN_SEC,
} from './heistStory';
import type { CharacterRig, NpcAppearanceOptions } from './models';
import type { AABB, ClothingConfig, InteractionPrompt } from './types';

export interface HeistHud {
  stage: HeistStage;
  title: string;
  objective: string;
  picking: boolean;
  pin: number;
  pins: number;
  loaded: number;
  lootValue: number;
  carrying: string | null;
  suspicion: number;
  dialog: { speaker: string; text: string; last: boolean; offer: boolean } | null;
}

export type HeistEvent =
  | { kind: 'notify'; text: string; tone: 'info' | 'success' | 'warn' }
  | { kind: 'waypoint'; point: { x: number; z: number; label: string } | null }
  | { kind: 'wanted'; level: number; x: number; z: number }
  | { kind: 'sound'; name: 'door' | 'pickup' | 'alarm' | 'talk' }
  | { kind: 'cooldown' }
  | { kind: 'payout'; money: number; title: string };

export type NpcFactory = (clothing: ClothingConfig, look: NpcAppearanceOptions) => CharacterRig;

type Loot = LootSpec & { value: number; mesh: THREE.Mesh; home: THREE.Vector3; state: 'house' | 'carried' | 'loaded' };

interface Villa {
  x: number;
  z: number;
  door: THREE.Mesh;
  doorCollider: AABB;
  spots: THREE.Vector3[];
  panel: THREE.Mesh;
  owner: CharacterRig;
  ownerPos: THREE.Vector3;
}

const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

export class HeistScene {
  public readonly root = new THREE.Group();
  /** Soygun minibüsünün park yeri; boş arsa bulunamazsa null (özellik kapalı kalır). */
  public readonly vanSpot: { x: number; z: number; rotY: number } | null = null;

  private stage: HeistStage = 'idle';
  private job: HeistJob | null = null;
  private prep = { mask: false, gloves: false, bag: false, plate: false };
  private picking = false;
  private pin = 0;
  private misses = 0;
  private loot: Loot[] = [];
  private carried: Loot | null = null;
  private suspicion = 0;
  private alarm = false;
  private disarmed = false;
  private inside = 0;
  private dialog: { speaker: string; lines: string[]; index: number; offer: boolean; at: { x: number; z: number } } | null = null;
  private announced = false;
  private moving = { x: 0, z: 0 };

  private garage: { x: number; z: number } | null = null;
  private villa: Villa | null = null;
  private npcs: CharacterRig[] = [];
  private yasar = { x: 0, z: 0 };
  private player: CharacterRig | null = null;
  private van: THREE.Object3D | null = null;
  private readonly gear: THREE.Object3D[] = [];
  private readonly plateCovers = new THREE.Group();
  private readonly flashlight = new THREE.SpotLight(0xfff4d6, 40, 16, 0.55, 0.5, 1.4);
  private readonly materials = new Map<number, THREE.MeshStandardMaterial>();
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);

  constructor(
    private readonly colliders: AABB[],
    private readonly emit: (e: HeistEvent) => void,
    makeNpc: NpcFactory
  ) {
    const isRoad = (x: number, z: number) => getSurfaceType(x, z) !== 'offroad';
    this.garage = findFreeSpot(colliders, GARAGE_ANCHOR, 8, 10, isRoad);
    if (this.garage) {
      this.buildGarage(this.garage.x, this.garage.z, makeNpc);
      this.vanSpot = { x: this.garage.x + 1.5, z: this.garage.z + 4.5, rotY: 0 };
    }
    for (const anchor of VILLA_ANCHORS) {
      const spot = findFreeSpot(colliders, anchor, 12, 13, isRoad);
      if (spot) {
        this.villa = this.buildVilla(spot.x, spot.z, makeNpc);
        break;
      }
    }
    const black = this.mat(0x0b0d10);
    for (const z of [2.45, -2.45]) {
      const cover = new THREE.Mesh(this.unitBox, black);
      cover.scale.set(0.56, 0.18, 0.05);
      cover.position.set(0, 0.62, z);
      this.plateCovers.add(cover);
    }
    this.plateCovers.visible = false;
    this.flashlight.visible = false;
  }

  public attach(player: CharacterRig, vanRoot: THREE.Object3D | null): void {
    this.player = player;
    this.van = vanRoot;
    vanRoot?.add(this.plateCovers);
    const black = this.mat(0x0b0d10);
    const add = (parent: THREE.Object3D, w: number, h: number, d: number, y: number, z: number, geo: THREE.BufferGeometry, name: string) => {
      const m = new THREE.Mesh(geo, black);
      m.scale.set(w, h, d);
      m.position.set(0, y, z);
      m.visible = false;
      m.name = name;
      m.userData.keepWithModel = true;
      parent.add(m);
      this.gear.push(m);
    };
    add(player.root, 0.3, 0.13, 0.3, 1.57, 0, this.unitCyl, 'mask');
    for (const arm of [player.leftArm, player.rightArm]) {
      arm.traverse((o) => {
        if (o.name === 'rig_wrist') add(o, 0.11, 0.13, 0.11, -0.05, 0, this.unitBox, 'gloves');
      });
    }
    add(player.torso, 0.36, 0.34, 0.16, 0.2, -0.22, this.unitBox, 'bag');
    this.flashlight.position.set(0.25, 1.35, 0.2);
    this.flashlight.target.position.set(0.25, 0.4, 5);
    player.root.add(this.flashlight, this.flashlight.target);
  }

  // ---------- yapı ----------

  private mat(color: number): THREE.MeshStandardMaterial {
    let m = this.materials.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
      this.materials.set(color, m);
    }
    return m;
  }

  private piece(parent: THREE.Group, x: number, y: number, z: number, w: number, h: number, d: number, color: number, solid = false, geo: THREE.BufferGeometry = this.unitBox): THREE.Mesh {
    const m = new THREE.Mesh(geo, this.mat(color));
    const gy = groundHeightAt(x, z);
    m.position.set(x, gy + y, z);
    m.scale.set(w, h, d);
    m.receiveShadow = true;
    parent.add(m);
    if (solid) {
      this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, maxY: gy + y + h / 2 });
    }
    return m;
  }

  private sign(text: string, sub: string, x: number, y: number, z: number, w: number): void {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w / 6),
      new THREE.MeshBasicMaterial({ map: createShopSignTexture(text, sub, '#111827', '#facc15', 4) })
    );
    m.position.set(x, groundHeightAt(x, z) + y, z);
    this.root.add(m);
  }

  private npc(makeNpc: NpcFactory, x: number, z: number, rotY: number, jacket: string, pants: string, look: NpcAppearanceOptions): CharacterRig {
    const rig = makeNpc(
      { jacketStyle: 'bomber', jacketColor: jacket, pantsColor: pants, shoeColor: '#18181b', helmetType: 'none', helmetColor: '#000000', sunglasses: false },
      look
    );
    rig.root.position.set(x, groundHeightAt(x, z), z);
    rig.root.rotation.y = rotY;
    rig.animate(0.016, 'idle', 0, 0, 0);
    this.root.add(rig.root);
    this.npcs.push(rig);
    return rig;
  }

  private buildGarage(x: number, z: number, makeNpc: NpcFactory): void {
    const g = this.root;
    this.piece(g, x, 0.03, z, 12, 0.06, 12, 0x3f3f46);
    this.piece(g, x, 1.8, z - 6, 12, 3.6, 0.4, 0x374151, true);
    this.piece(g, x - 6, 1.8, z - 2, 0.4, 3.6, 8, 0x374151, true);
    this.piece(g, x + 6, 1.8, z - 2, 0.4, 3.6, 8, 0x374151, true);
    this.piece(g, x, 3.75, z - 2, 12.6, 0.3, 8.6, 0x1f2937);
    this.piece(g, x - 3.5, 0.5, z - 5, 3, 1, 1, 0x78350f, true);
    for (let i = 0; i < 4; i++) this.piece(g, x - 4.4 + i * 0.6, 1.15, z - 5, 0.4, 0.28, 0.4, [0xdc2626, 0x2563eb, 0x9ca3af, 0xd97706][i]);
    for (let i = 0; i < 3; i++) this.piece(g, x + 5, 0.22 + i * 0.4, z - 4.8, 1, 0.38, 1, 0x18181b, false, this.unitCyl);
    this.sign('YAŞAR\'IN GARAJI', 'OTO & BOYA', x, 3.2, z + 2.35, 7);
    this.yasar = { x: x - 2.5, z: z - 2.5 };
    this.npc(makeNpc, this.yasar.x, this.yasar.z, 0, '#3f3f46', '#1f2937', { hairColor: '#9ca3af', hairStyle: 'buzz', buildScale: 1.12, faceVariant: 2 });
    this.npc(makeNpc, x + 4, z + 3.5, -Math.PI / 2, '#7c2d12', '#111827', { hairStyle: 'cap', capColor: '#111827', faceVariant: 4 });
  }

  private buildVilla(x: number, z: number, makeNpc: NpcFactory): Villa {
    const s = new THREE.Group();
    const p = (dx: number, y: number, dz: number, w: number, h: number, d: number, c: number, solid = false, geo?: THREE.BufferGeometry) =>
      this.piece(s, x + dx, y, z + dz, w, h, d, c, solid, geo);
    const wall = 0xefe6d2, inner = 0xd9cfc0, wood = 0x6b4226, cloth = 0x1e3a5f, white = 0xf5f5f4, metal = 0x9ca3af, green = 0x2f6b34;

    // Bahçe, araç yolu, çevre duvarı
    p(0, 0.02, 0, 23, 0.04, 24, 0x3f6b35);
    p(0, 0.05, 9.5, 4, 0.04, 6, 0x8b8f96);
    p(-11.5, 0.6, 0, 0.35, 1.2, 24, wall, true);
    p(11.5, 0.6, 0, 0.35, 1.2, 24, wall, true);
    p(0, 0.6, -12, 23, 1.2, 0.35, wall, true);
    p(-7, 0.6, 12, 9, 1.2, 0.35, wall, true);
    p(7, 0.6, 12, 9, 1.2, 0.35, wall, true);
    for (const [tx, tz] of [[-10, 10], [10, 10], [-10, -10], [10, -10]]) {
      p(tx, 0.9, tz, 0.3, 1.8, 0.3, wood);
      p(tx, 2.5, tz, 1.8, 1.8, 1.8, green, false, this.unitCyl);
    }
    for (const lx of [-2.6, 2.6]) {
      p(lx, 1.1, 11.6, 0.12, 2.2, 0.12, 0x27272a);
      const lamp = p(lx, 2.3, 11.6, 0.34, 0.34, 0.34, 0xfde68a);
      lamp.material = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    }

    // Zemin ve dış duvarlar (tavan yok: kamera içeriyi görsün)
    p(0, 0.08, -2, 18, 0.06, 14, 0xb08968);
    p(0, 1.35, -9, 18, 2.7, 0.3, wall, true);
    p(-9, 1.35, -2, 0.3, 2.7, 14, wall, true);
    p(9, 1.35, -2, 0.3, 2.7, 14, wall, true);
    p(-5.1, 1.35, 5, 7.8, 2.7, 0.3, wall, true);
    p(5.1, 1.35, 5, 7.8, 2.7, 0.3, wall, true);
    p(0, 2.85, 5, 2.6, 0.3, 0.6, 0x7c2d12);
    for (const wx of [-6.5, -3.5, 3.5, 6.5]) {
      p(wx, 1.55, 5.17, 1.7, 1.2, 0.06, 0x1e3a8a);
      p(wx, 1.55, 5.21, 0.07, 1.2, 0.03, white);
    }

    // İç duvarlar: koridor, salon, mutfak, yatak odası, banyo
    for (const side of [-1, 1]) {
      p(side * 1.6, 1.2, 3.9, 0.18, 2.4, 2.2, inner, true);
      p(side * 1.6, 1.2, -0.5, 0.18, 2.4, 3.4, inner, true);
      p(side * 1.6, 1.2, -6.9, 0.18, 2.4, 4.2, inner, true);
      p(side * 5.3, 1.2, -2.2, 7.4, 2.4, 0.18, inner, true);
    }

    // Salon
    p(-6.2, 0.4, 0, 3.2, 0.5, 1.1, cloth, true);
    p(-6.2, 0.9, -0.45, 3.2, 0.6, 0.25, cloth);
    p(-6.2, 0.35, 1.7, 1.6, 0.35, 0.8, wood, true);
    p(-6.2, 0.11, 1.4, 3.8, 0.02, 3, 0x7f1d1d);
    p(-6.2, 0.35, 4.3, 2.8, 0.55, 0.6, wood, true);
    // Mutfak
    p(8.4, 0.5, 1.4, 0.8, 1, 5.6, white, true);
    p(8.4, 1.03, 1.4, 0.86, 0.06, 5.66, 0x27272a);
    p(8.35, 1, -1.5, 1, 2, 0.9, metal, true);
    p(4.8, 0.75, 1.6, 2, 0.1, 1.2, wood, true);
    for (const cx of [3.8, 5.8]) p(cx, 0.45, 1.6, 0.5, 0.9, 0.5, wood);
    // Yatak odası
    p(-6.4, 0.35, -7, 2.4, 0.5, 3, wood, true);
    p(-6.4, 0.68, -6.9, 2.3, 0.2, 2.8, white);
    p(-6.4, 0.86, -8.1, 1.6, 0.18, 0.55, 0x93c5fd);
    p(-2.5, 1.1, -8.5, 1.4, 2.2, 0.7, wood, true);
    p(-8.4, 0.4, -3.4, 0.7, 0.8, 1.4, wood, true);
    // Banyo
    p(7.4, 0.35, -7.8, 2.6, 0.7, 1.4, white, true);
    p(7.4, 0.72, -7.8, 2.3, 0.05, 1.1, 0x7dd3fc);
    p(3, 0.45, -8.4, 1, 0.9, 0.6, white, true);
    p(3, 1.6, -8.82, 0.8, 0.9, 0.05, metal);
    p(8.4, 0.35, -3.4, 0.6, 0.7, 0.8, white, true);
    // Koridor
    p(0, 0.45, -8.4, 2.2, 0.9, 0.6, wood, true);

    const batch = batchStaticMeshes(s, [s], new Set());
    batch.updateDetailVisibility(x, z);
    this.root.add(s);

    const door = this.piece(this.root, x, 1.25, z + 5, 2.4, 2.5, 0.18, 0x5c3d28, true);
    const doorCollider = this.colliders[this.colliders.length - 1];
    const panel = this.piece(this.root, x - 1.42, 1.3, z + 3.6, 0.1, 0.4, 0.3, 0xdc2626);
    this.sign('VİLLA', 'ÖZEL MÜLK', x, 3.25, z + 5.2, 3);

    const at = (dx: number, y: number, dz: number) => new THREE.Vector3(x + dx, groundHeightAt(x + dx, z + dz) + y, z + dz);
    const spots = [
      at(-6.2, 0.9, 4.3), at(-6.2, 0.75, 1.7), at(8.4, 1.4, 2.6), at(4.8, 1.15, 1.6),
      at(-8.4, 1.15, -3.4), at(-2.5, 0.55, -7.8), at(0, 1.25, -8.4), at(3, 1.25, -8.4),
    ];
    const ownerPos = at(-4.4, 0, -6.8);
    const owner = this.npc(makeNpc, ownerPos.x, ownerPos.z, Math.PI / 2, '#93c5fd', '#475569', { hairStyle: 'buzz', buildScale: 1.15, faceVariant: 1 });
    return { x, z, door, doorCollider, spots, panel, owner, ownerPos };
  }

  // ---------- oynanış ----------

  public getMoveScale(): number {
    return this.carried ? carrySpeed(this.carried.weightKg) : 1;
  }

  private loadedValue(): number {
    return this.loot.filter((l) => l.state === 'loaded').reduce((sum, l) => sum + l.value, 0);
  }

  public getHud(): HeistHud | null {
    const dialog = this.dialog
      ? {
          speaker: this.dialog.speaker,
          text: this.dialog.lines[this.dialog.index],
          last: this.dialog.index === this.dialog.lines.length - 1,
          offer: this.dialog.offer,
        }
      : null;
    if (!dialog && (!this.job || this.stage === 'idle')) return null;
    const loaded = this.loot.filter((l) => l.state === 'loaded').length;
    const objective =
      this.stage === 'prep'
        ? `Minibüsün arkasında hazırlan (${Object.values(this.prep).filter(Boolean).length}/4)`
        : {
            idle: 'Yaşar ile konuş',
            drive: 'Minibüsle villaya git, inip kapıya yaklaş',
            pick: 'Kapıyı maymuncukla aç',
            loot: 'Eşyaları tek tek minibüsün bagajına taşı',
            return: 'Bagajı yükle veya Yaşar\'a dönüp teslim et',
          }[this.stage];
    return {
      stage: this.stage,
      title: this.job?.title ?? 'Yaşar\'ın Garajı',
      objective,
      picking: this.picking,
      pin: this.pin,
      pins: this.job?.pins ?? 0,
      loaded,
      lootValue: this.loadedValue(),
      carrying: this.carried ? `${this.carried.name} · ${this.carried.weightKg} kg · ${this.carried.value} ₺` : null,
      suspicion: this.stage === 'loot' || this.stage === 'return' ? this.suspicion : 0,
      dialog,
    };
  }

  private vanRear(): { x: number; z: number } | null {
    if (!this.van) return null;
    const r = this.van.rotation.y;
    return { x: this.van.position.x - Math.sin(r) * 2.9, z: this.van.position.z - Math.cos(r) * 2.9 };
  }

  public findPrompt(px: number, pz: number, inVehicle: boolean, timeOfDay: number, done: number, cooldownLeft: number): InteractionPrompt | null {
    if (inVehicle || !this.garage || this.dialog) return null;
    const near = (x: number, z: number, r: number) => dist(px, pz, x, z) <= r;
    const prompt = (id: string, title: string, subtitle: string, actionLabel: string): InteractionPrompt => ({
      id, type: 'heist_story', title, subtitle, actionLabel,
    });

    if (near(this.yasar.x, this.yasar.z, 2.4)) {
      if (this.stage === 'idle') {
        const sub = cooldownLeft > 0 ? `Ortalık sakinleşsin: ${cooldownLeft} sn` : isJobHour(timeOfDay) ? nextJob(done).title : 'İş saati 23:00 - 04:00';
        return prompt(cooldownLeft > 0 || !isJobHour(timeOfDay) ? 'hs_closed' : 'hs_talk', 'Yaşar', sub, 'Konuş');
      }
      if (this.stage === 'return' && !this.carried) return prompt('hs_deliver', 'Yaşar', `Bagajda ${this.loadedValue()} ₺ mal`, 'Teslim Et');
    }
    const rear = this.vanRear();
    if (this.stage === 'prep' && rear && near(rear.x, rear.z, 2)) {
      const next = !this.prep.mask ? ['mask', 'Maskeyi Tak'] : !this.prep.gloves ? ['gloves', 'Eldiven Giy'] : !this.prep.bag ? ['bag', 'Alet Çantasını Al'] : ['plate', 'Plakayı Kapat'];
      return prompt(`hs_prep_${next[0]}`, 'Minibüs Bagajı', 'Hazırlık', next[1]);
    }
    const v = this.villa;
    if (!v) return null;
    if ((this.stage === 'drive' || this.stage === 'pick') && !this.picking && near(v.x, v.z + 6, 2.4)) {
      return prompt('hs_pick', 'Kilitli Kapı', `${this.job!.pins} pimli kilit`, 'Maymuncuk Kullan');
    }
    if (this.stage !== 'loot' && this.stage !== 'return') return null;
    if (this.carried) {
      if (rear && near(rear.x, rear.z, 2.2)) return prompt('hs_load', 'Minibüs Bagajı', this.carried.name, 'Bagaja Yükle');
      return prompt('hs_drop', this.carried.name, 'Elinde taşıyorsun', 'Yere Bırak');
    }
    if (!this.disarmed && !this.alarm && near(v.panel.position.x, v.panel.position.z, 1.3)) {
      return prompt('hs_alarm', 'Alarm Paneli', 'Alet çantasıyla devre dışı bırak', 'Alarmı Kes');
    }
    const item = this.loot.find((l) => l.state === 'house' && near(l.mesh.position.x, l.mesh.position.z, 1.6));
    return item ? prompt(`hs_take_${item.id}`, item.name, `${item.weightKg} kg · ${item.value} ₺`, 'Eline Al') : null;
  }

  private say(text: string, tone: 'info' | 'success' | 'warn' = 'info'): void {
    this.emit({ kind: 'notify', text, tone });
  }

  private talk(speaker: string, lines: string[], offer: boolean, at: { x: number; z: number }): void {
    this.dialog = { speaker, lines, index: 0, offer, at };
    this.emit({ kind: 'sound', name: 'talk' });
  }

  /** Diyalogda ilerler; teklif diyaloğunun sonunda "accept" işi başlatır. */
  public advanceDialog(accept: boolean): void {
    const d = this.dialog;
    if (!d) return;
    if (d.index < d.lines.length - 1) {
      d.index += 1;
      this.emit({ kind: 'sound', name: 'talk' });
      return;
    }
    this.dialog = null;
    if (d.offer && accept && this.job) {
      this.stage = 'prep';
      const rear = this.vanRear();
      if (rear) this.emit({ kind: 'waypoint', point: { ...rear, label: 'Minibüs' } });
    } else if (d.offer) {
      this.job = null;
    }
  }

  public closeDialog(): void {
    if (this.dialog?.offer) this.job = null;
    this.dialog = null;
  }

  public interact(id: string, done: number): void {
    const v = this.villa;
    if (id === 'hs_closed') return this.talk('Yaşar', ['Gündüz iş konuşulmaz. Gece on birden sonra, ortalık sakinken gel.'], false, this.yasar);
    if (id === 'hs_talk') {
      if (!v) return this.say('Bu iş şu an müsait değil.', 'warn');
      this.reset(false);
      this.job = nextJob(done);
      return this.talk('Yaşar', this.job.brief, true, this.yasar);
    }
    if (!this.job || !v) return;
    if (id.startsWith('hs_prep_')) {
      const key = id.slice(8) as keyof typeof this.prep;
      this.prep[key] = true;
      this.gear.filter((g) => g.name === key).forEach((g) => (g.visible = true));
      if (key === 'plate') this.plateCovers.visible = true;
      this.emit({ kind: 'sound', name: 'pickup' });
      if (Object.values(this.prep).every(Boolean)) {
        this.stage = 'drive';
        this.emit({ kind: 'waypoint', point: { x: v.x, z: v.z + 14, label: 'Villa' } });
        this.talk('Bıçkın Ramo', ['Her şey tamam. Geç direksiyona, villa haritada. Dönüşte gözün aynada olsun.'], false, this.vanRear() ?? this.yasar);
      }
    } else if (id === 'hs_pick') {
      this.stage = 'pick';
      this.picking = true;
    } else if (id === 'hs_alarm') {
      this.disarmed = true;
      (v.panel.material as THREE.Material) = this.mat(0x22c55e);
      this.say('Alarm paneli devre dışı.', 'success');
    } else if (id.startsWith('hs_take_') && !this.carried) {
      const item = this.loot.find((l) => l.id === id.slice(8) && l.state === 'house');
      if (!item) return;
      item.state = 'carried';
      this.carried = item;
      this.emit({ kind: 'sound', name: 'pickup' });
    } else if (id === 'hs_drop' && this.carried && this.player) {
      const p = this.player.root.position;
      this.carried.mesh.position.set(p.x, groundHeightAt(p.x, p.z) + this.carried.size[1] / 2 + 0.08, p.z);
      this.carried.state = 'house';
      this.carried = null;
    } else if (id === 'hs_load' && this.carried) {
      this.carried.state = 'loaded';
      this.carried.mesh.visible = false;
      this.say(`${this.carried.name} bagajda (+${this.carried.value} ₺)`, 'success');
      this.carried = null;
      this.stage = 'return';
      this.emit({ kind: 'sound', name: 'door' });
      this.emit({ kind: 'waypoint', point: { ...this.yasar, label: 'Yaşar' } });
    } else if (id === 'hs_deliver' && this.stage === 'return') {
      const money = this.loadedValue();
      const title = this.job.title;
      this.reset(true);
      this.talk('Yaşar', ['Temiz iş. Paran burada, birkaç gün ortalıkta fazla görünme.'], false, this.yasar);
      this.emit({ kind: 'payout', money, title });
    }
  }

  public resolvePick(success: boolean): void {
    const v = this.villa;
    if (!this.picking || !this.job || !v) return;
    if (success) {
      this.pin += 1;
      if (this.pin < this.job.pins) return;
      this.picking = false;
      this.stage = 'loot';
      v.door.visible = false;
      v.doorCollider.disabled = true;
      this.spawnLoot(v);
      this.emit({ kind: 'sound', name: 'door' });
      this.emit({ kind: 'waypoint', point: null });
      this.say('Kapı açıldı. Sessiz ol, ev sahibi uyuyor.', 'success');
      return;
    }
    this.misses += 1;
    if (this.misses === PICK_TRIES) this.raiseAlarm('Kilit zorlanınca alarm çaldı!');
  }

  public cancelPick(): void {
    this.picking = false;
  }

  private spawnLoot(v: Villa): void {
    const spots = [...v.spots];
    this.loot = rollLoot().map((spec) => {
      const home = spots.splice(Math.floor(Math.random() * spots.length), 1)[0];
      const mesh = new THREE.Mesh(spec.id === 'vase' ? this.unitCyl : this.unitBox, this.mat(spec.color));
      mesh.scale.set(...spec.size);
      mesh.position.copy(home);
      this.root.add(mesh);
      return { ...spec, mesh, home, state: 'house' as const };
    });
  }

  private raiseAlarm(reason: string): void {
    if (this.alarm || !this.job || !this.villa) return;
    this.alarm = true;
    this.emit({ kind: 'sound', name: 'alarm' });
    this.emit({ kind: 'wanted', level: this.job.wanted, x: this.villa.x, z: this.villa.z + 14 });
    this.say(`${reason} Zabıta yolda.`, 'warn');
  }

  public update(dt: number, px: number, pz: number, inVehicle: boolean, timeOfDay: number, cooldownLeft: number): void {
    const open = isJobHour(timeOfDay);
    if (!open) this.announced = false;
    else if (!this.announced && this.garage && this.stage === 'idle' && cooldownLeft === 0) {
      this.announced = true;
      this.say('Saat 23:00. Yaşar garajda seni bekliyor (haritada minibüs).', 'info');
    }
    for (const npc of this.npcs) {
      if (dist(px, pz, npc.root.position.x, npc.root.position.z) < 40) npc.animate(dt, 'idle', 0, 0, 0);
    }
    if (this.dialog && dist(px, pz, this.dialog.at.x, this.dialog.at.z) > 7) this.closeDialog();

    const speed = dist(px, pz, this.moving.x, this.moving.z) / Math.max(dt, 0.001);
    this.moving = { x: px, z: pz };
    const v = this.villa;
    this.flashlight.visible = !!v && !!this.job && !inVehicle && dist(px, pz, v.x, v.z) < 16;

    if (this.carried && this.player) {
      const r = this.player.root.rotation.y;
      const p = this.player.root.position;
      this.carried.mesh.position.set(p.x + Math.sin(r) * 0.48, p.y + 1.05, p.z + Math.cos(r) * 0.48);
      this.carried.mesh.rotation.y = r;
      this.player.leftArm.rotation.x = -1.15;
      this.player.rightArm.rotation.x = -1.15;
    }
    if (!this.job || !v) return;
    if (this.picking && dist(px, pz, v.x, v.z + 6) > 3.5) this.picking = false;

    if ((this.stage === 'loot' || this.stage === 'return') && !this.alarm) {
      const within = Math.abs(px - v.x) < 9 && pz > v.z - 9 && pz < v.z + 5;
      if (within) {
        if (!this.disarmed) {
          this.inside += dt;
          if (this.inside > ALARM_DELAY_SEC) this.raiseAlarm('Alarm paneli kesilmedi!');
        }
        this.suspicion = suspicionStep(this.suspicion, dist(px, pz, v.ownerPos.x, v.ownerPos.z), speed > 4 && speed < 20, dt);
        if (this.suspicion >= 1) {
          v.owner.root.rotation.y = Math.atan2(px - v.ownerPos.x, pz - v.ownerPos.z);
          this.raiseAlarm('Ev sahibi uyandı: "Kim var orada?!"');
        }
      } else {
        this.suspicion = Math.max(0, this.suspicion - dt * 0.2);
      }
    }
  }

  public fail(): void {
    if (this.stage === 'idle') return;
    this.reset(true);
    this.say('Soygun suya düştü, mallar gitti. Sonra Yaşar\'dan yeniden iş al.', 'warn');
  }

  private reset(startCooldown: boolean): void {
    if (this.villa) {
      this.villa.door.visible = true;
      this.villa.doorCollider.disabled = false;
      this.villa.panel.material = this.mat(0xdc2626);
    }
    this.loot.forEach((l) => this.root.remove(l.mesh));
    this.loot = [];
    this.carried = null;
    if (this.stage !== 'idle') {
      this.emit({ kind: 'waypoint', point: null });
      if (startCooldown) this.emit({ kind: 'cooldown' });
    }
    this.stage = 'idle';
    this.job = null;
    this.dialog = null;
    this.prep = { mask: false, gloves: false, bag: false, plate: false };
    this.picking = this.alarm = this.disarmed = false;
    this.gear.forEach((g) => (g.visible = false));
    this.plateCovers.visible = false;
    this.pin = this.misses = this.suspicion = this.inside = 0;
  }

  public static readonly COOLDOWN_SEC = VILLA_COOLDOWN_SEC;
}
