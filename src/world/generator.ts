/** Génération déterministe des blocs d'un tronçon (chunk). */
import { mulberry32, hash2 } from '../core/rng';
import { Biome } from './biomes';
import { B } from './blocks';
import { CHUNK, CHUNK_VOL, HEIGHT, SEA, idx } from './constants';
import { Islands, Island } from './islands';
import { findSites, findSpawn, Site } from './sites';
import { Terrain, Column } from './terrain';

interface Ore { block: number; maxY: number; veins: number; size: number }
const ORES: Ore[] = [
  { block: B.Charbon, maxY: 70, veins: 9, size: 6 },
  { block: B.Cuivre, maxY: 48, veins: 6, size: 5 },
  { block: B.Fer, maxY: 34, veins: 5, size: 4 },
  { block: B.Azurite, maxY: 18, veins: 3, size: 3 },
  { block: B.Gravier, maxY: 60, veins: 3, size: 7 },
  // Acte II (ajouté en dernier : ne décale pas le tirage des minerais existants).
  { block: B.Abyssite, maxY: 11, veins: 4, size: 3 },
];
/** Plafond des cavernes abyssales. */
export const ABYSS_TOP = 12;

export class Generator {
  readonly terrain: Terrain;
  readonly spawn: Site;
  readonly sites: Site[];
  readonly islands: Islands;

  constructor(readonly seed: number) {
    this.terrain = new Terrain(seed);
    this.spawn = findSpawn(this.terrain);
    this.sites = findSites(this.terrain, this.spawn);
    this.islands = new Islands(seed, this.terrain, this.spawn.x, this.spawn.z);
    const sk = this.islands.site;
    this.sites.push({ x: sk.x, y: sk.y + 1, z: sk.z });
  }

  generate(cx: number, cz: number): Uint8Array {
    const out = new Uint8Array(CHUNK_VOL);
    const x0 = cx * CHUNK, z0 = cz * CHUNK;
    const t = this.terrain;
    const cols: Column[] = [];
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) cols.push(t.column(x0 + x, z0 + z));

    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
      const c = cols[z * CHUNK + x];
      this.fillColumn(out, x, z, x0 + x, z0 + z, c);
    }
    this.carveCaves(out, x0, z0, cols);
    this.carveAbyss(out, x0, z0, cols);
    this.placeOres(out, cx, cz);
    this.decorate(out, x0, z0);
    for (const isl of this.islands.near(x0, z0, x0 + CHUNK, z0 + CHUNK)) this.stampIsland(out, x0, z0, isl);
    for (const s of this.sites) this.stampAltar(out, x0, z0, s);
    return out;
  }

  private fillColumn(out: Uint8Array, x: number, z: number, wx: number, wz: number, c: Column): void {
    const h = c.h;
    const r = hash2(this.seed, wx, wz);
    out[idx(x, 0, z)] = B.Socle;
    if (r < 0.5) out[idx(x, 1, z)] = B.Socle;
    for (let y = r < 0.5 ? 2 : 1; y <= h; y++) {
      const depth = h - y;
      let b: number = B.Pierre;
      if (y < 10) b = B.Abyssale;
      else if (y < 12 && hash2(this.seed + y, wx, wz) < 0.5) b = B.Basalte;
      if (depth < 4) b = this.surfaceBlock(c, depth, y);
      out[idx(x, y, z)] = b;
    }
    for (let y = h + 1; y <= SEA; y++) {
      out[idx(x, y, z)] = c.biome === Biome.Toundra && y === SEA ? B.Glace : B.Eau;
    }
  }

  private surfaceBlock(c: Column, depth: number, y: number): number {
    const beach = c.h <= SEA + 1 && c.biome !== Biome.Marais && c.biome !== Biome.Toundra;
    switch (true) {
      case c.biome === Biome.Ocean || beach:
        return depth < 3 ? B.Sable : B.Gres;
      case c.biome === Biome.Desert:
        return depth < 3 ? B.Sable : B.Gres;
      case c.biome === Biome.Toundra:
        return depth === 0 ? B.NeigeHerbe : B.Terre;
      case c.biome === Biome.Marais:
        return depth === 0 ? (c.h <= SEA ? B.Terre : B.Mousse) : B.Terre;
      case c.biome === Biome.Montagnes:
        if (y > 66) return depth === 0 ? B.Neige : B.Pierre;
        if (y > 54) return depth === 0 && (c.h % 3 === 0) ? B.Gravier : B.Pierre;
        return depth === 0 ? B.Herbe : depth < 3 ? B.Terre : B.Pierre;
      default:
        return depth === 0 ? B.Herbe : B.Terre;
    }
  }

  private carveCaves(out: Uint8Array, x0: number, z0: number, cols: Column[]): void {
    const n = this.terrain.n, n2 = this.terrain.n2;
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
      const c = cols[z * CHUNK + x];
      const top = c.h <= SEA + 2 ? c.h - 5 : c.h - 1;
      for (let y = 3; y < top; y += 1) {
        const wx = x0 + x, wz = z0 + z;
        const a = n.noise3(wx / 42, y / 26, wz / 42);
        if (Math.abs(a) > 0.11) continue;
        const b = n2.noise3(wx / 42, y / 26, wz / 42);
        if (a * a + b * b < 0.011 * (y < 20 ? 1.6 : 1)) {
          out[idx(x, y, z)] = y < 6 ? B.Basalte : B.Air;
        }
      }
    }
  }

  /** Abysses : vastes cavernes sous l'altitude 12, tapissées de lumimousse. */
  private carveAbyss(out: Uint8Array, x0: number, z0: number, cols: Column[]): void {
    const n = this.terrain.n, n2 = this.terrain.n2;
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
      const wx = x0 + x, wz = z0 + z;
      if (n.noise2(wx / 130 + 50, wz / 130 - 30) < -0.1) continue;
      const top = Math.min(ABYSS_TOP, cols[z * CHUNK + x].h - 7);
      for (let y = 4; y <= top; y++) {
        if (n2.noise3(wx / 38, y / 8, wz / 38) > 0.26) out[idx(x, y, z)] = B.Air;
      }
      const r = hash2(this.seed ^ 0x10e, wx, wz);
      for (let y = 3; y <= top + 1; y++) {
        const i = idx(x, y, z);
        if (out[i] !== B.Abyssale) continue;
        // Tapis au sol, et quelques grappes suspendues au plafond.
        if (out[idx(x, y + 1, z)] === B.Air && r < 0.5) out[i] = B.Lumimousse;
        else if (y > 4 && out[idx(x, y - 1, z)] === B.Air && r > 0.86) out[i] = B.Lumimousse;
      }
    }
  }

  /** Île du ciel : remplissage, puis un ou deux arbres (sauf sur l'île du phare). */
  private stampIsland(out: Uint8Array, x0: number, z0: number, isl: Island): void {
    const I = this.islands;
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
      const col = I.column(isl, x0 + x, z0 + z);
      if (!col) continue;
      for (let y = col[0]; y <= col[1]; y++) out[idx(x, y, z)] = I.blockAt(x0 + x, y, z0 + z, col[1], col[0]);
    }
    if (isl === I.site) return;
    const set: SetFn = (x, y, z, b, force = false) => {
      const lx = x - x0, lz = z - z0;
      if (lx < 0 || lx >= CHUNK || lz < 0 || lz >= CHUNK || y < 1 || y >= HEIGHT) return;
      const i = idx(lx, y, lz);
      if (force || out[i] === B.Air) out[i] = b;
    };
    const trees = 1 + Math.floor(hash2(this.seed ^ 0x7ee, isl.x, isl.z) * 2);
    for (let k = 0; k < trees; k++) {
      const a = hash2(this.seed + k, isl.x, isl.z) * Math.PI * 2, d = isl.r * 0.35;
      const tx = Math.round(isl.x + Math.cos(a) * d), tz = Math.round(isl.z + Math.sin(a) * d);
      const col = I.column(isl, tx, tz);
      if (col) this.oak(set, tx, col[1] + 1, tz, hash2(this.seed, tx, tz));
    }
  }

  private placeOres(out: Uint8Array, cx: number, cz: number): void {
    const rnd = mulberry32((this.seed ^ Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663)) >>> 0);
    for (const o of ORES) {
      for (let v = 0; v < o.veins; v++) {
        let x = Math.floor(rnd() * CHUNK), y = 2 + Math.floor(rnd() * (o.maxY - 2)), z = Math.floor(rnd() * CHUNK);
        for (let s = 0; s < o.size; s++) {
          if (x >= 0 && x < CHUNK && z >= 0 && z < CHUNK && y > 1 && y < HEIGHT) {
            const i = idx(x, y, z);
            if (out[i] === B.Pierre || out[i] === B.Basalte || out[i] === B.Abyssale) out[i] = o.block;
          }
          const d = Math.floor(rnd() * 6);
          if (d === 0) x++; else if (d === 1) x--; else if (d === 2) y++; else if (d === 3) y--; else if (d === 4) z++; else z--;
        }
      }
    }
  }

  /** Arbres et plantes, y compris ceux qui débordent des tronçons voisins. */
  private decorate(out: Uint8Array, x0: number, z0: number): void {
    const t = this.terrain;
    const set = (x: number, y: number, z: number, b: number, force = false) => {
      const lx = x - x0, lz = z - z0;
      if (lx < 0 || lx >= CHUNK || lz < 0 || lz >= CHUNK || y < 1 || y >= HEIGHT) return;
      const i = idx(lx, y, lz);
      if (force || out[i] === B.Air || out[i] === B.HerbeHaute) out[i] = b;
    };
    for (let wz = z0 - 3; wz < z0 + CHUNK + 3; wz++) for (let wx = x0 - 3; wx < x0 + CHUNK + 3; wx++) {
      const c = t.column(wx, wz);
      if (c.h <= SEA && c.biome !== Biome.Marais) continue;
      const r = hash2(this.seed ^ 0xabc, wx, wz);
      const r2 = hash2(this.seed ^ 0x123, wx, wz);
      const y = c.h + 1;
      const inside = wx >= x0 && wx < x0 + CHUNK && wz >= z0 && wz < z0 + CHUNK;
      const ground = inside ? out[idx(wx - x0, c.h, wz - z0)] : B.Herbe;
      if (inside && ground !== B.Herbe && ground !== B.Mousse && ground !== B.NeigeHerbe && ground !== B.Sable) continue;
      if (c.h <= SEA && c.biome === Biome.Marais) {
        if (inside && r < 0.04) set(wx, SEA + 1, wz, B.Champignon);
        continue;
      }
      switch (c.biome) {
        case Biome.Prairie:
          if (r < 0.006) this.oak(set, wx, y, wz, r2);
          else if (inside && r < 0.13) set(wx, y, wz, r2 < 0.12 ? B.Fleur : r2 < 0.2 ? B.Buisson : B.HerbeHaute);
          break;
        case Biome.Foret:
          if (r < 0.045) { if (r2 < 0.75) this.oak(set, wx, y, wz, r2); else this.pine(set, wx, y, wz, r2); }
          else if (inside && r < 0.09) set(wx, y, wz, r2 < 0.25 ? B.Buisson : B.HerbeHaute);
          break;
        case Biome.Desert:
          if (inside && r < 0.006) for (let k = 0; k < 2 + Math.floor(r2 * 3); k++) set(wx, y + k, wz, B.Cactus);
          break;
        case Biome.Toundra:
          if (r < 0.018) this.pine(set, wx, y, wz, r2);
          else if (inside && r < 0.035) set(wx, y, wz, B.FleurBleue);
          else if (inside && t.n.noise2(wx / 9, wz / 9) > 0.55) out[idx(wx - x0, c.h, wz - z0)] = B.Glace;
          break;
        case Biome.Marais:
          if (r < 0.014) this.willow(set, wx, y, wz, r2);
          else if (inside && r < 0.06) set(wx, y, wz, r2 < 0.55 ? B.Champignon : B.HerbeHaute);
          break;
        case Biome.Montagnes:
          if (c.h < 58 && r < 0.012) this.pine(set, wx, y, wz, r2);
          break;
        default:
          break;
      }
    }
  }

  private oak(set: SetFn, x: number, y: number, z: number, r: number): void {
    const h = 4 + Math.floor(r * 3);
    for (let dy = -2; dy <= 1; dy++) {
      const rad = dy >= 0 ? 1 : 2;
      for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
        if (Math.abs(dx) === rad && Math.abs(dz) === rad && (dy >= 0 || hash2(x + dy, x + dx, z + dz) < 0.5)) continue;
        set(x + dx, y + h + dy, z + dz, B.Feuilles);
      }
    }
    for (let k = 0; k < h; k++) set(x, y + k, z, B.Tronc, true);
  }

  private pine(set: SetFn, x: number, y: number, z: number, r: number): void {
    const h = 6 + Math.floor(r * 4);
    for (let k = 2; k <= h + 1; k++) {
      const rad = k > h - 1 ? 0 : (h - k) % 3 === 0 ? 2 : 1;
      for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
        if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        set(x + dx, y + k, z + dz, B.Feuilles);
      }
    }
    for (let k = 0; k < h; k++) set(x, y + k, z, B.Tronc, true);
  }

  private willow(set: SetFn, x: number, y: number, z: number, r: number): void {
    const h = 5 + Math.floor(r * 2);
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      const d = Math.abs(dx) + Math.abs(dz);
      if (d > 4) continue;
      set(x + dx, y + h, z + dz, B.FeuillesSaule);
      if (d >= 3 && hash2(x, dx + 7 * x, dz + z) < 0.6) {
        const len = 1 + Math.floor(hash2(z, dx, dz) * 3);
        for (let k = 1; k <= len; k++) set(x + dx, y + h - k, z + dz, B.FeuillesSaule);
      }
    }
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(x + dx, y + h + 1, z + dz, B.FeuillesSaule);
    for (let k = 0; k < h; k++) set(x, y + k, z, B.TroncSaule, true);
  }

  /** Autel de phare : plateforme 9×9, piliers, autel central. */
  private stampAltar(out: Uint8Array, x0: number, z0: number, s: Site): void {
    if (s.x + 6 < x0 || s.x - 6 >= x0 + CHUNK || s.z + 6 < z0 || s.z - 6 >= z0 + CHUNK) return;
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
      const lx = s.x + dx - x0, lz = s.z + dz - z0;
      if (lx < 0 || lx >= CHUNK || lz < 0 || lz >= CHUNK) continue;
      for (let y = s.y - 6; y < s.y; y++) if (y > 0) {
        const i = idx(lx, y, lz);
        if (out[i] === B.Air || out[i] === B.Eau) out[i] = B.DalleAutel;
      }
      const edge = Math.abs(dx) === 4 || Math.abs(dz) === 4;
      out[idx(lx, s.y, lz)] = edge ? B.PilierAutel : B.DalleAutel;
      for (let y = s.y + 1; y < Math.min(HEIGHT, s.y + 12); y++) out[idx(lx, y, lz)] = B.Air;
      const corner = Math.abs(dx) === 4 && Math.abs(dz) === 4;
      if (corner) for (let k = 1; k <= 3; k++) out[idx(lx, s.y + k, lz)] = B.PilierAutel;
      if (dx === 0 && dz === 0) {
        out[idx(lx, s.y + 1, lz)] = B.DalleAutel;
        out[idx(lx, s.y + 2, lz)] = B.Autel;
      }
    }
  }
}

type SetFn = (x: number, y: number, z: number, b: number, force?: boolean) => void;
