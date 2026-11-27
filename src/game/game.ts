/**
 * Simulation de jeu, indépendante du rendu : le navigateur, les tests et le bot
 * pilotent exactement le même code.
 */
import { BLOCKS, B } from '../world/blocks';
import { HEIGHT } from '../world/constants';
import { World } from '../world/world';
import { Herd } from './animals';
import { Station, Recipe, craft, recipeById } from './crafting';
import { Farm } from './farm';
import { useAct2 } from './interact';
import { Inventory, HOTBAR, Stack } from './inventory';
import { item, MINING_SPEED } from './items';
import { Brume, BRUME_SPEED, nearLight, trySpawn } from './mobs';
import { Body, EYE_H, Hit, collides, moveBody, raycast } from './physics';
import { ACTE1_PHARES, PHARES, Perk } from './phares';
import { ALL_QUESTS, CHAPTERS, DEFIS, currentChapter, progress } from './quests';

export interface Input {
  /** Avant/arrière et pas latéral, dans [-1, 1]. */
  forward: number;
  strafe: number;
  yaw: number;
  pitch: number;
  jump: boolean;
  sprint: boolean;
  /** Maintenu pour miner / frapper. */
  mine: boolean;
  /** Impulsion : utiliser / poser. */
  use: boolean;
  slot: number;
}

export const emptyInput = (): Input => ({ forward: 0, strafe: 0, yaw: 0, pitch: 0, jump: false, sprint: false, mine: false, use: false, slot: 0 });

export type GameEvent =
  | { t: 'toast'; text: string; tone?: 'info' | 'good' | 'warn' }
  | { t: 'quest'; id: string; titre: string }
  | { t: 'chapter'; index: number }
  | { t: 'break'; x: number; y: number; z: number; block: number }
  | { t: 'place'; x: number; y: number; z: number; block: number }
  | { t: 'hurt'; amount: number }
  | { t: 'death' }
  | { t: 'phare'; index: number }
  | { t: 'brume'; x: number; y: number; z: number }
  | { t: 'craft'; out: string }
  | { t: 'eat' }
  | { t: 'chest'; key: string }
  | { t: 'dawn' }
  | { t: 'lainard'; x: number; y: number; z: number }
  | { t: 'end' }
  | { t: 'finale' };

export const DAY_LENGTH = 600;
export const MAX_HEALTH = 20;
export const REACH = 5;

export class Game {
  readonly world: World;
  readonly body: Body;
  yaw = 0;
  pitch = 0;
  health = MAX_HEALTH;
  inv = new Inventory();
  selected = 0;
  stats: Record<string, number> = {};
  done = new Set<string>();
  lit: boolean[] = PHARES.map(() => false);
  time = DAY_LENGTH * 0.04;
  brumes: Brume[] = [];
  mining: { x: number; y: number; z: number; progress: number; total: number } | null = null;
  events: GameEvent[] = [];
  autoJump = true;
  /** Contenu des coffres posés, par position « x,y,z ». */
  chests = new Map<string, (Stack | null)[]>();
  ended = false;
  /** Acte II terminé (Phare céleste rallumé). */
  finished = false;
  readonly farm = new Farm();
  readonly herd: Herd;

  private lastHurt = -100;
  private lastBlocked = false;
  private regenTimer = 0;
  private attackCd = 0;
  private spawnTimer = 3;
  private brumeCounter = 0;
  private peakY: number;
  private diedThisNight = false;
  private wasNight = false;
  private questTimer = 0;
  private unloadTimer = 0;

  constructor(readonly seed: number) {
    this.world = new World(seed);
    this.herd = new Herd(seed);
    const s = this.world.gen.spawn;
    this.body = { x: s.x + 0.5, y: this.world.surfaceY(s.x, s.z, s.y + 3) + 1, z: s.z + 0.5, vx: 0, vy: 0, vz: 0, onGround: false, inWater: false, headInWater: false };
    this.peakY = this.body.y;
    this.wasNight = this.isNight();
  }

  // ————— Temps —————
  get phase(): number { return (this.time / DAY_LENGTH) % 1; }
  /** Hauteur du soleil dans [-1, 1]. */
  sunHeight(): number { return Math.sin(this.phase * Math.PI * 2); }
  isNight(): boolean { return this.sunHeight() < -0.12; }
  get day(): number { return Math.floor(this.time / DAY_LENGTH) + 1; }

  has(p: Perk): boolean { return this.lit[p]; }

  stat(k: string, n = 1): void { this.stats[k] = (this.stats[k] ?? 0) + n; }

  emit(e: GameEvent): void {
    this.events.push(e);
    if (this.events.length > 200) this.events.shift();
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ————— Regard —————
  eye(): [number, number, number] { return [this.body.x, this.body.y + EYE_H, this.body.z]; }
  lookDir(): [number, number, number] {
    const cp = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  }
  target(): Hit | null {
    const [ox, oy, oz] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    return raycast(this.world, ox, oy, oz, dx, dy, dz, REACH);
  }

  stationsNear(): Set<Station> {
    const s = new Set<Station>();
    const bx = Math.floor(this.body.x), by = Math.floor(this.body.y), bz = Math.floor(this.body.z);
    for (let dy = -3; dy <= 4; dy++) for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const b = this.world.get(bx + dx, by + dy, bz + dz);
      if (b === B.Etabli) s.add('etabli');
      else if (b === B.Four) s.add('four');
    }
    return s;
  }

  craft(r: Recipe | string): boolean {
    const rec = typeof r === 'string' ? recipeById(r) : r;
    if (!rec) return false;
    if (!craft(this.inv, rec, this.stationsNear())) return false;
    this.stat(`fabrique:${rec.out}`, rec.n);
    this.emit({ t: 'craft', out: rec.out });
    this.checkQuests();
    return true;
  }

  // ————— Boucle —————
  tick(dt: number, input: Input): void {
    if (this.ended && this.health <= 0) return;
    this.time += dt;
    this.yaw = input.yaw;
    this.pitch = Math.max(-1.55, Math.min(1.55, input.pitch));
    this.selected = Math.max(0, Math.min(HOTBAR - 1, input.slot));
    this.move(dt, input);
    this.attackCd -= dt;
    if (input.mine) this.mineTick(dt); else this.mining = null;
    if (input.use) this.use();
    this.updateTime();
    this.updateBrumes(dt);
    this.farm.update(this.world, dt, this.time);
    this.herd.spawnNear(this.world, this.body.x, this.body.y, this.body.z, this.isNight(), dt);
    this.herd.update(this.world, dt, this.time, this.body.x, this.body.z, this.inv.slots[this.selected]?.item === 'ble');
    this.regen(dt);
    this.questTimer -= dt;
    if (this.questTimer <= 0) { this.questTimer = 0.5; this.checkQuests(); }
    this.unloadTimer -= dt;
    if (this.unloadTimer <= 0) { this.unloadTimer = 5; this.world.unloadFar(this.body.x, this.body.z, 12); }
  }

  private move(dt: number, input: Input): void {
    const b = this.body;
    const prevX = b.x, prevZ = b.z;
    let speed = input.sprint ? 5.6 : 4.3;
    if (this.has(Perk.Vitesse)) speed *= 1.15;
    if (b.inWater) speed *= 0.6;
    const len = Math.hypot(input.forward, input.strafe);
    const f = len > 1 ? input.forward / len : input.forward;
    const s = len > 1 ? input.strafe / len : input.strafe;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const tx = (-sin * f + cos * s) * speed;
    const tz = (-cos * f - sin * s) * speed;
    const k = b.onGround ? 1 : b.inWater ? 0.15 : 0.12;
    b.vx += (tx - b.vx) * Math.min(1, k * (b.onGround ? 1 : 60 * dt));
    b.vz += (tz - b.vz) * Math.min(1, k * (b.onGround ? 1 : 60 * dt));
    if (b.inWater) {
      b.vy -= 10 * dt;
      b.vy *= 1 - 2.5 * dt;
      if (input.jump) b.vy = Math.min(b.vy + 30 * dt, 3.4);
      // Pied au fond (eau peu profonde) : on peut sauter franchement.
      if (input.jump && b.onGround) b.vy = 7;
      // Sortie de l'eau : élan pour escalader une berge.
      if (input.jump && this.lastBlocked && len > 0.1) b.vy = Math.max(b.vy, 6.8);
    } else {
      b.vy -= 27 * dt;
      if (input.jump && b.onGround) b.vy = 8.6;
      // Planeur (faveur du Phare céleste) : chute lente en maintenant Sauter.
      if (input.jump && !b.onGround && b.vy < -2.2 && this.has(Perk.Planeur)) { b.vy = -2.2; this.peakY = b.y; this.stat('vol', dt); }
    }
    b.vy = Math.max(b.vy, -40);
    const wasGround = b.onGround;
    const blocked = moveBody(this.world, b, dt);
    this.lastBlocked = blocked;
    if (blocked && this.autoJump && b.onGround && len > 0.1) {
      const nx = b.x + Math.sign(tx) * 0.45 * (Math.abs(tx) > 0.1 ? 1 : 0);
      const nz = b.z + Math.sign(tz) * 0.45 * (Math.abs(tz) > 0.1 ? 1 : 0);
      if (!collides(this.world, nx, b.y + 1.05, nz) && !collides(this.world, b.x, b.y + 1.05, b.z)) b.vy = 8.6;
    }
    if (b.inWater || b.onGround) {
      if (b.onGround && !wasGround && !b.inWater) {
        const fall = this.peakY - b.y;
        if (fall > 3.5 && !this.has(Perk.Chute)) this.hurt(Math.floor(fall - 3));
      }
      this.peakY = b.y;
    } else this.peakY = Math.max(this.peakY, b.y);
    if (b.y < -10) { b.y = HEIGHT; this.hurt(4); }
    this.stat('distance', Math.hypot(b.x - prevX, b.z - prevZ));
    const fy = Math.floor(b.y);
    if (fy > (this.stats.altitude ?? 0)) this.stats.altitude = fy;
    if (fy <= 3) this.stats.profondeur = 1;
    if (fy <= 9) this.stats.abysse = 1;
  }

  private mineTick(dt: number): void {
    const [ox, oy, oz] = this.eye();
    const [dx, dy, dz] = this.lookDir();
    // Les brumes d'abord.
    if (this.attackCd <= 0) {
      for (const m of this.brumes) {
        const rx = m.x - ox, ry = m.y - oy, rz = m.z - oz;
        const along = rx * dx + ry * dy + rz * dz;
        if (along < 0 || along > REACH) continue;
        const perp = Math.hypot(rx - dx * along, ry - dy * along, rz - dz * along);
        if (perp < 0.8) {
          this.attackCd = 0.35;
          m.hp -= 1 + this.inv.bestTier() * 0.5;
          if (m.hp <= 0) this.killBrume(m);
          this.mining = null;
          return;
        }
      }
    }
    const hit = raycast(this.world, ox, oy, oz, dx, dy, dz, REACH);
    if (!hit) { this.mining = null; return; }
    const def = BLOCKS[hit.block];
    if (!isFinite(def.hardness)) { this.mining = null; return; }
    const m = this.mining;
    if (!m || m.x !== hit.x || m.y !== hit.y || m.z !== hit.z) {
      const tier = this.inv.bestTier();
      let total = def.hardness / MINING_SPEED[tier];
      if (this.has(Perk.Minage)) total /= 1.35;
      this.mining = { x: hit.x, y: hit.y, z: hit.z, progress: 0, total: Math.max(0.05, total) };
      return;
    }
    m.progress += dt;
    if (m.progress >= m.total) {
      this.breakBlock(hit.x, hit.y, hit.z);
      this.mining = null;
    }
  }

  breakBlock(x: number, y: number, z: number): void {
    const w = this.world;
    const b = w.get(x, y, z);
    const def = BLOCKS[b];
    if (!isFinite(def.hardness) || b === B.Air) return;
    const wet = w.get(x + 1, y, z) === B.Eau || w.get(x - 1, y, z) === B.Eau || w.get(x, y, z + 1) === B.Eau ||
      w.get(x, y, z - 1) === B.Eau || w.get(x, y + 1, z) === B.Eau;
    if (b === B.Coffre) this.emptyChest(`${x},${y},${z}`);
    w.set(x, y, z, wet ? B.Eau : B.Air);
    this.stat('casses');
    if (def.drop && this.inv.bestTier() >= def.tier) this.gain(def.drop, 1);
    if (b === B.Ble3) this.gain('graine', 1 + ((this.stats['recolte:ble'] ?? 0) % 2));
    if (b === B.HerbeHaute && (this.stats.herbes = (this.stats.herbes ?? 0) + 1) % 3 === 1) this.gain('graine', 1);
    this.emit({ t: 'break', x, y, z, block: b });
    const above = w.get(x, y + 1, z);
    if (BLOCKS[above].shape === 'cross') this.breakBlock(x, y + 1, z);
  }

  gain(key: string, n: number): void {
    const left = this.inv.add(key, n);
    this.stat(`recolte:${key}`, n - left);
    if (left > 0) this.emit({ t: 'toast', text: 'Sac plein !', tone: 'warn' });
  }

  private use(): void {
    const hit = this.target();
    if (hit && hit.block === B.Autel) { this.offer(hit); return; }
    if (useAct2(this, hit)) return;
    if (hit && hit.block === B.Coffre) { this.emit({ t: 'chest', key: this.chest(hit.x, hit.y, hit.z).key }); return; }
    const slot = this.inv.slots[this.selected];
    if (!slot) return;
    const d = item(slot.item);
    if (d.kind === 'nourriture') {
      if (this.health < MAX_HEALTH) {
        this.inv.takeFromSlot(this.selected);
        this.health = Math.min(MAX_HEALTH, this.health + (d.soin ?? 4));
        this.stat('mange');
        this.emit({ t: 'eat' });
      }
      return;
    }
    if (d.block === undefined || !hit) return;
    this.place(hit.px, hit.py, hit.pz, d.block);
  }

  // ————— Coffres —————
  static readonly CHEST_SLOTS = 27;
  chest(x: number, y: number, z: number): { key: string; slots: (Stack | null)[] } {
    const key = `${x},${y},${z}`;
    let slots = this.chests.get(key);
    if (!slots) { slots = new Array(Game.CHEST_SLOTS).fill(null); this.chests.set(key, slots); }
    return { key, slots };
  }

  /** Déplace une pile entière entre le sac et un coffre. */
  transfer(key: string, fromChest: boolean, slot: number): void {
    const c = this.chests.get(key);
    if (!c) return;
    if (fromChest) {
      const s = c[slot];
      if (!s) return;
      const left = this.inv.add(s.item, s.n);
      c[slot] = left > 0 ? { item: s.item, n: left } : null;
    } else {
      const s = this.inv.slots[slot];
      if (!s) return;
      let n = s.n;
      for (let i = 0; i < c.length && n > 0; i++) {
        const t = c[i];
        if (t && t.item === s.item && t.n < 64) { const k = Math.min(n, 64 - t.n); t.n += k; n -= k; }
      }
      for (let i = 0; i < c.length && n > 0; i++) if (!c[i]) { c[i] = { item: s.item, n }; n = 0; }
      if (n > 0) s.n = n; else this.inv.slots[slot] = null;
    }
  }

  private emptyChest(key: string): void {
    const c = this.chests.get(key);
    if (!c) return;
    for (const s of c) if (s) this.gain(s.item, s.n);
    this.chests.delete(key);
  }

  /** Jette le contenu d'une case du sac. */
  discard(slot: number): void {
    if (slot >= 0 && slot < this.inv.slots.length) this.inv.slots[slot] = null;
  }

  /** Pose le bloc tenu en (x, y, z) si possible. */
  place(x: number, y: number, z: number, block: number): boolean {
    const w = this.world;
    const cur = w.get(x, y, z);
    if (y <= 0 || y >= HEIGHT) return false;
    if (cur !== B.Air && cur !== B.Eau && BLOCKS[cur].shape !== 'cross') return false;
    const def = BLOCKS[block];
    if (def.solid) {
      const b = this.body;
      const inter = x + 1 > b.x - 0.3 && x < b.x + 0.3 && z + 1 > b.z - 0.3 && z < b.z + 0.3 && y + 1 > b.y && y < b.y + 1.8;
      if (inter) return false;
    } else if (def.shape === 'cross' && !w.isSolid(x, y - 1, z)) return false;
    const slot = this.inv.slots[this.selected];
    const key = def.key;
    if (slot && slot.item === key) this.inv.takeFromSlot(this.selected);
    else if (!this.inv.remove(key, 1)) return false;
    w.set(x, y, z, block);
    this.stat('poses');
    this.stat(`pose:${key}`);
    this.emit({ t: 'place', x, y, z, block });
    return true;
  }

  siteIndexAt(x: number, y: number, z: number): number {
    return this.world.gen.sites.findIndex((s) => s.x === x && s.z === z && s.y + 2 === y);
  }

  private offer(hit: Hit): void {
    const i = this.siteIndexAt(hit.x, hit.y, hit.z);
    if (i < 0) return;
    this.lightPhare(i);
  }

  lightPhare(i: number): boolean {
    const p = PHARES[i];
    if (this.lit[i]) { this.emit({ t: 'toast', text: `${p.nom} brille déjà.` }); return false; }
    if (!this.inv.has(p.offrande)) {
      this.emit({ t: 'toast', text: `Il faut une ${item(p.offrande).nom} pour cet autel.`, tone: 'warn' });
      return false;
    }
    this.inv.remove(p.offrande, 1);
    this.lit[i] = true;
    const s = this.world.gen.sites[i];
    this.world.set(s.x, s.y + 3, s.z, B.PhareAllume);
    for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) this.world.set(s.x + dx, s.y + 4, s.z + dz, B.Lanterne);
    if (p.eclat) this.gain(p.eclat, 1);
    this.stats[`phare:${i}`] = 1;
    this.emit({ t: 'phare', index: i });
    this.emit({ t: 'toast', text: `${p.nom} rallumé ! ${p.faveur}`, tone: 'good' });
    if (i === ACTE1_PHARES - 1) { this.ended = true; this.emit({ t: 'end' }); }
    if (i === ACTE1_PHARES) { this.finished = true; this.emit({ t: 'finale' }); }
    this.checkQuests();
    return true;
  }

  /** Voyage instantané d'un phare allumé à un autre. */
  canTravel(): boolean {
    return this.world.gen.sites.some((s, i) => this.lit[i] && Math.hypot(s.x - this.body.x, s.z - this.body.z) < 10);
  }
  travel(i: number): boolean {
    if (!this.lit[i] || !this.canTravel()) return false;
    const s = this.world.gen.sites[i];
    this.teleport(s.x + 2.5, s.y + 1, s.z + 0.5);
    return true;
  }
  teleport(x: number, y: number, z: number): void {
    Object.assign(this.body, { x, y, z, vx: 0, vy: 0, vz: 0 });
    this.peakY = y;
  }

  hurt(n: number): void {
    if (n <= 0 || this.health <= 0) return;
    this.health -= n;
    this.lastHurt = this.time;
    this.emit({ t: 'hurt', amount: n });
    if (this.health <= 0) this.die();
  }

  private die(): void {
    this.emit({ t: 'death' });
    this.diedThisNight = true;
    let best = this.world.gen.spawn;
    let bd = Infinity;
    this.world.gen.sites.forEach((s, i) => {
      const d = Math.hypot(s.x - this.body.x, s.z - this.body.z);
      if (this.lit[i] && d < bd) { bd = d; best = { x: s.x + 2, y: s.y + 1, z: s.z }; }
    });
    const y = this.world.surfaceY(best.x, best.z, best.y + 3) + 1;
    this.teleport(best.x + 0.5, y, best.z + 0.5);
    this.health = MAX_HEALTH;
    this.brumes = [];
    this.stat('morts');
  }

  private regen(dt: number): void {
    if (this.health >= MAX_HEALTH || this.time - this.lastHurt < 6) return;
    this.regenTimer += dt;
    if (this.regenTimer > 3) { this.regenTimer = 0; this.health++; }
  }

  private updateTime(): void {
    const night = this.isNight();
    if (this.wasNight && !night) {
      if (!this.diedThisNight) this.stat('nuits');
      this.emit({ t: 'dawn' });
    }
    if (!this.wasNight && night) this.diedThisNight = false;
    this.wasNight = night;
  }

  private updateBrumes(dt: number): void {
    const night = this.isNight();
    const b = this.body;
    const max = this.has(Perk.Nuit) ? 2 : 4;
    this.spawnTimer -= dt;
    if (night && this.spawnTimer <= 0 && this.brumes.length < max) {
      this.spawnTimer = this.has(Perk.Nuit) ? 22 : 13;
      const m = trySpawn(this.world, this.seed, ++this.brumeCounter, b.x, b.y, b.z);
      if (m) this.brumes.push(m);
    }
    const cy = b.y + 1;
    for (const m of this.brumes) {
      m.cooldown -= dt;
      if (!night || m.fleeing) { m.fade -= dt * 0.8; continue; }
      m.fade = Math.min(1, m.fade + dt);
      if ((this.brumeCounter + m.id + Math.floor(this.time * 2)) % 7 === 0 && nearLight(this.world, m.x, m.y, m.z, 4)) {
        m.fleeing = true;
        continue;
      }
      const dx = b.x - m.x, dy = cy - m.y, dz = b.z - m.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 48) { m.fade = 0; m.fleeing = true; continue; }
      const sp = BRUME_SPEED * dt / Math.max(d, 0.01);
      m.x += dx * sp; m.y += dy * sp; m.z += dz * sp;
      m.y += Math.sin(this.time * 3 + m.id) * 0.01;
      if (d < 1.2 && m.cooldown <= 0) {
        m.cooldown = 1.5;
        this.hurt(this.has(Perk.Nuit) ? 2 : 3);
        b.vx += (dx / d) * 6; b.vz += (dz / d) * 6; b.vy = 4;
      }
    }
    this.brumes = this.brumes.filter((m) => m.hp > 0 && m.fade > -0.01 && !(m.fleeing && m.fade <= 0));
  }

  private killBrume(m: Brume): void {
    m.hp = 0;
    this.stat('brumes');
    this.gain('essence_brume', m.id % 4 === 0 ? 2 : 1);
    this.emit({ t: 'brume', x: m.x, y: m.y, z: m.z });
  }

  checkQuests(): void {
    const before = currentChapter(this.done);
    for (const q of ALL_QUESTS) {
      if (!this.done.has(q.id) && progress(this.stats, q) >= q.but) {
        this.done.add(q.id);
        this.emit({ t: 'quest', id: q.id, titre: q.titre });
      }
    }
    for (const q of DEFIS) {
      if (!this.done.has(q.id) && progress(this.stats, q) >= q.but) {
        this.done.add(q.id);
        this.emit({ t: 'toast', text: `Défi accompli : ${q.titre}`, tone: 'good' });
      }
    }
    const after = currentChapter(this.done);
    if (after > before && after <= CHAPTERS.length) this.emit({ t: 'chapter', index: after });
  }

  /** Phare visé par la boussole (premier non allumé). */
  compassTarget(): number {
    return this.lit.findIndex((l) => !l);
  }
}
