/**
 * Lainards (acte II) : herbivores laineux et paisibles des prairies.
 * Nourris de blé, ils laissent une touffe de laine ; deux lainards repus
 * proches l'un de l'autre donnent naissance à un petit.
 */
import { hash3 } from '../core/rng';
import { Biome } from '../world/biomes';
import { B, SOLID } from '../world/blocks';
import { World } from '../world/world';

export interface Lainard {
  id: number;
  x: number; y: number; z: number;
  yaw: number;
  /** Secondes restantes de satiété (> 0 : repu). */
  fed: number;
  /** Délai avant la prochaine touffe de laine. */
  woolCd: number;
  /** Délai avant une nouvelle naissance. */
  loveCd: number;
  /** Âge en secondes ; adulte à partir de GROWN. */
  age: number;
  walk: number;
  /** Vitesse verticale (chutes). */
  vy: number;
}

export const MAX_LAINARDS = 6;
export const GROWN = 240;
const SPEED = 1.3;

export const isAdult = (a: Lainard): boolean => a.age >= GROWN;

const free = (w: World, x: number, y: number, z: number): boolean => !SOLID[w.get(x, y, z)] && w.get(x, y, z) !== B.Eau;

/** Sol sous (x, z) en descendant depuis y (pieds) : hauteur des pieds posés, NaN si vide sur 5 cases. */
export function groundAt(w: World, x: number, y: number, z: number): number {
  const fx = Math.floor(x), fz = Math.floor(z), fy = Math.floor(y + 0.01);
  for (let yy = fy; yy >= fy - 5; yy--) if (SOLID[w.get(fx, yy - 1, fz)]) return yy;
  return NaN;
}

/** Hauteur des pieds pour un pas vers (x, z) : marche, montée d'une case ou descente de trois ; NaN si impossible. */
export function stepTarget(w: World, x: number, feet: number, z: number): number {
  const fx = Math.floor(x), fz = Math.floor(z), fy = Math.floor(feet + 0.01);
  for (const dy of [0, 1, -1, -2, -3]) {
    const y = fy + dy;
    if (SOLID[w.get(fx, y - 1, fz)] && free(w, fx, y, fz) && free(w, fx, y + 1, fz)) return y;
  }
  return NaN;
}

export class Herd {
  list: Lainard[] = [];
  private counter = 0;
  private spawnTimer = 4;

  constructor(private seed: number) {}

  spawnNear(w: World, px: number, py: number, pz: number, night: boolean, dt: number): void {
    this.spawnTimer -= dt;
    if (night || this.spawnTimer > 0 || this.list.length >= MAX_LAINARDS) return;
    this.spawnTimer = 9;
    const n = ++this.counter;
    const a = hash3(this.seed, n, 3, 11) * Math.PI * 2, d = 14 + hash3(this.seed, n, 4, 13) * 12;
    const x = Math.floor(px + Math.cos(a) * d), z = Math.floor(pz + Math.sin(a) * d);
    const biome = w.gen.terrain.column(x, z).biome;
    if (biome !== Biome.Prairie && biome !== Biome.Foret) return;
    const y = w.surfaceY(x, z, py + 10);
    if (w.get(x, y, z) !== B.Herbe || Math.abs(y - py) > 12) return;
    this.list.push(this.make(x + 0.5, y + 1, z + 0.5, GROWN));
  }

  make(x: number, y: number, z: number, age: number): Lainard {
    const id = ++this.counter;
    return { id, x, y, z, yaw: hash3(this.seed, id, 1, 1) * 6.28, fed: 0, woolCd: 0, loveCd: 30, age, walk: 0, vy: 0 };
  }

  /** Avance la harde ; `lure` = position du joueur s'il tient du blé. */
  update(w: World, dt: number, time: number, px: number, pz: number, lure: boolean): void {
    for (const a of this.list) {
      a.age += dt; a.fed = Math.max(0, a.fed - dt); a.woolCd -= dt; a.loveCd -= dt;
      const dx = px - a.x, dz = pz - a.z, dist = Math.hypot(dx, dz);
      let speed = 0;
      if (lure && dist < 10 && dist > 1.8) { a.yaw = Math.atan2(dx, dz); speed = SPEED * 1.2; }
      else {
        a.walk -= dt;
        if (a.walk <= -3) a.walk = 1 + hash3(this.seed, a.id, Math.floor(time), 5) * 3;
        if (a.walk > 0) speed = SPEED;
        if (a.walk > 0 && a.walk < dt * 2) a.yaw += (hash3(this.seed, a.id, Math.floor(time), 9) - 0.5) * 2.5;
      }
      if (!isAdult(a)) speed *= 1.1;
      this.step(w, a, dt, speed, time);
    }
    this.list = this.list.filter((a) => Math.hypot(a.x - px, a.z - pz) < 72);
  }

  private step(w: World, a: Lainard, dt: number, speed: number, time: number): void {
    const g0 = groundAt(w, a.x, a.y, a.z);
    if (isNaN(g0) || a.y > g0 + 0.01) {
      a.vy -= 20 * dt;
      a.y += a.vy * dt;
      if (!isNaN(g0) && a.y <= g0) { a.y = g0; a.vy = 0; }
      if (a.y < 1) a.y = 1;
    }
    if (speed <= 0) return;
    const nx = a.x + Math.sin(a.yaw) * speed * dt, nz = a.z + Math.cos(a.yaw) * speed * dt;
    const same = Math.floor(nx) === Math.floor(a.x) && Math.floor(nz) === Math.floor(a.z);
    const t = same ? Math.floor(a.y + 0.01) : stepTarget(w, nx, a.y, nz);
    if (isNaN(t)) {
      // Obstacle, vide ou eau : demi-tour approximatif, varié dans le temps.
      a.yaw += Math.PI * (0.6 + 0.8 * hash3(this.seed, a.id, Math.floor(time * 3), 17));
      a.walk = Math.min(a.walk, 0.6);
      return;
    }
    a.x = nx; a.z = nz;
    if (t > a.y) a.y = t;
  }

  /** Lainard visé par un rayon (œil, direction), à portée. */
  pick(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, reach: number, keep?: (a: Lainard) => boolean): Lainard | null {
    let best: Lainard | null = null, bd = reach;
    for (const a of this.list) {
      if (keep && !keep(a)) continue;
      const s = isAdult(a) ? 1 : 0.6;
      const rx = a.x - ox, ry = a.y + 0.6 * s - oy, rz = a.z - oz;
      const along = rx * dx + ry * dy + rz * dz;
      if (along < 0 || along > bd) continue;
      const perp = Math.hypot(rx - dx * along, ry - dy * along, rz - dz * along);
      if (perp < 0.75 * s) { bd = along; best = a; }
    }
    return best;
  }

  /** Un partenaire repu et adulte à moins de 6 m, prêt à avoir un petit. */
  partner(a: Lainard): Lainard | null {
    return this.list.find((b) => b !== a && isAdult(b) && b.fed > 0 && b.loveCd <= 0 && Math.hypot(b.x - a.x, b.z - a.z) < 8) ?? null;
  }
}
