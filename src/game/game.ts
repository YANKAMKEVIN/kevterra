/**
 * Simulation de jeu, indépendante du rendu : le navigateur, les tests et le bot
 * pilotent exactement le même code.
 */
import { BLOCKS, B } from '../world/blocks';
import { HEIGHT } from '../world/constants';
import { World } from '../world/world';
import { Herd } from './animals';
import { CHEST_SLOTS, chestKey, openChest, transferStack } from './chests';
import { Station, Recipe, craft, recipeById } from './crafting';
import type { GameEvent, HurtCause, Input, SimState } from './events';
import { Farm } from './farm';
import { useAct2 } from './interact';
import { Inventory, HOTBAR, Stack } from './inventory';
import { item } from './items';
import { breakBlock, mineTick } from './mining';
import { Brume } from './mobs';
import { moveStep } from './movement';
import { updateBrumes } from './night';
import { Body, Hit, EYE_H, collides, raycast } from './physics';
import { ACTE1_PHARES, PHARES, Perk } from './phares';
import { ALL_QUESTS, CHAPTERS, DEFIS, currentChapter, progress } from './quests';

export { emptyInput } from './events';
export type { GameEvent, HurtCause, Input } from './events';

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
  /** Premier geste (marcher) déjà appris : la main fantôme ne revient plus (guide.ts). */
  guideDone = false;
  readonly farm = new Farm();
  readonly herd: Herd;

  private lastHurt = -100;
  private regenTimer = 0;
  private readonly st: SimState = { peakY: 0, lastBlocked: false, attackCd: 0, spawnTimer: 3, brumeCounter: 0 };
  private diedThisNight = false;
  private wasNight = false;
  private questTimer = 0;
  private unloadTimer = 0;

  constructor(readonly seed: number) {
    this.world = new World(seed);
    this.herd = new Herd(seed);
    const s = this.world.gen.spawn;
    this.body = { x: s.x + 0.5, y: this.standY(s.x, s.z, s.y + 3), z: s.z + 0.5, vx: 0, vy: 0, vz: 0, onGround: false, inWater: false, headInWater: false };
    this.st.peakY = this.body.y;
    this.wasNight = this.isNight();
  }

  /**
   * Hauteur où poser le joueur dans la colonne (x, z) : sur le sol, ou plus haut si le
   * feuillage d'un arbre voisin l'y emprisonnerait (sinon il ne peut plus bouger).
   */
  standY(x: number, z: number, fromY: number): number {
    let y = this.world.surfaceY(x, z, fromY) + 1;
    while (y < HEIGHT - 2 && collides(this.world, x + 0.5, y, z + 0.5)) y++;
    return y;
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
    moveStep(this, this.st, dt, input);
    this.st.attackCd -= dt;
    if (input.mine) mineTick(this, this.st, dt, REACH); else this.mining = null;
    if (input.use) this.use();
    this.updateTime();
    updateBrumes(this, this.st, dt);
    this.farm.update(this.world, dt, this.time);
    this.herd.spawnNear(this.world, this.body.x, this.body.y, this.body.z, this.isNight(), dt);
    this.herd.update(this.world, dt, this.time, this.body.x, this.body.z, this.inv.slots[this.selected]?.item === 'ble');
    this.regen(dt);
    this.questTimer -= dt;
    if (this.questTimer <= 0) { this.questTimer = 0.5; this.checkQuests(); }
    this.unloadTimer -= dt;
    if (this.unloadTimer <= 0) { this.unloadTimer = 5; this.world.unloadFar(this.body.x, this.body.z, 12); }
  }

  breakBlock(x: number, y: number, z: number): void {
    breakBlock(this, x, y, z);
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
  static readonly CHEST_SLOTS = CHEST_SLOTS;
  chest(x: number, y: number, z: number): { key: string; slots: (Stack | null)[] } {
    const key = chestKey(x, y, z);
    return { key, slots: openChest(this.chests, key) };
  }

  /** Déplace une pile entière entre le sac et un coffre. */
  transfer(key: string, fromChest: boolean, slot: number): void {
    transferStack(this.chests, this.inv, key, fromChest, slot);
  }

  /** Casse un coffre : son contenu revient dans le sac. */
  emptyChest(key: string): void {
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
    this.st.peakY = y;
  }

  hurt(n: number, cause: HurtCause = 'chute'): void {
    if (n <= 0 || this.health <= 0) return;
    this.health -= n;
    this.lastHurt = this.time;
    this.emit({ t: 'hurt', amount: n });
    if (this.health <= 0) this.die(cause);
  }

  private die(cause: HurtCause): void {
    this.emit({ t: 'death', cause });
    this.diedThisNight = true;
    let best = this.world.gen.spawn;
    let bd = Infinity;
    this.world.gen.sites.forEach((s, i) => {
      const d = Math.hypot(s.x - this.body.x, s.z - this.body.z);
      if (this.lit[i] && d < bd) { bd = d; best = { x: s.x + 2, y: s.y + 1, z: s.z }; }
    });
    const y = this.standY(best.x, best.z, best.y + 3);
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
