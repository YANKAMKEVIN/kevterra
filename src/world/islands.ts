/**
 * Îles du ciel (acte II) : masses de nuagine qui flottent entre les altitudes
 * 66 et 84, au-dessus des plaines. Une île par cellule de 112 × 112 au plus,
 * déterminée par la seule graine ; l'une d'elles porte le Phare céleste.
 */
import { hash2, hash3 } from '../core/rng';
import { B } from './blocks';
import { Terrain } from './terrain';

export interface Island { x: number; z: number; y: number; r: number; cell: string }

export const ISLAND_CELL = 112;
const MAX_R = 13;

export class Islands {
  private cache = new Map<string, Island | null>();
  /** Cellule de l'île qui porte le Phare céleste. */
  readonly siteCell: string;
  readonly site: Island;

  constructor(readonly seed: number, private terrain: Terrain, spawnX: number, spawnZ: number) {
    const s = this.findSiteIsland(spawnX, spawnZ);
    this.siteCell = s.cell;
    this.site = s;
  }

  /** Île de la cellule (gx, gz), ou null. */
  cell(gx: number, gz: number): Island | null {
    const key = `${gx},${gz}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const isl = key === this.siteCell ? this.site : this.compute(gx, gz, false);
    this.cache.set(key, isl);
    return isl;
  }

  private compute(gx: number, gz: number, forceSite: boolean): Island | null {
    const sd = this.seed ^ 0x51a7;
    if (!forceSite && hash2(sd, gx, gz) > 0.55) return null;
    const x = gx * ISLAND_CELL + 22 + Math.floor(hash2(sd + 1, gx, gz) * 68);
    const z = gz * ISLAND_CELL + 22 + Math.floor(hash2(sd + 2, gx, gz) * 68);
    const r = forceSite ? 12 : 7 + Math.floor(hash2(sd + 3, gx, gz) * 6);
    const y = forceSite ? 78 : 72 + Math.floor(hash2(sd + 4, gx, gz) * 10);
    // Jamais au-dessus d'un relief qui l'atteindrait.
    let high = 0;
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) {
      high = Math.max(high, this.terrain.column(x + dx, z + dz).h);
    }
    if (high > y - r - 8) return null;
    return { x, z, y, r, cell: `${gx},${gz}` };
  }

  private findSiteIsland(sx: number, sz: number): Island {
    const gx0 = Math.floor(sx / ISLAND_CELL), gz0 = Math.floor(sz / ISLAND_CELL);
    let best: Island | null = null, bd = Infinity;
    for (let ring = 1; ring <= 6 && !best; ring++) {
      for (let gz = gz0 - ring; gz <= gz0 + ring; gz++) for (let gx = gx0 - ring; gx <= gx0 + ring; gx++) {
        if (Math.max(Math.abs(gx - gx0), Math.abs(gz - gz0)) !== ring) continue;
        const isl = this.compute(gx, gz, true);
        if (!isl) continue;
        const d = Math.hypot(isl.x - sx, isl.z - sz);
        if (d >= 90 && d < bd) { bd = d; best = isl; }
      }
    }
    // Repli (graines extrêmes) : une île à l'est, assez haut pour tout dominer.
    return best ?? { x: sx + 140, z: sz, y: 86, r: 12, cell: `${Math.floor((sx + 140) / ISLAND_CELL)},${gz0}` };
  }

  /** Îles dont l'emprise touche le rectangle [x0, x1) × [z0, z1). */
  near(x0: number, z0: number, x1: number, z1: number): Island[] {
    const out: Island[] = [];
    const ga = Math.floor((x0 - MAX_R - 8) / ISLAND_CELL), gb = Math.floor((x1 + MAX_R + 8) / ISLAND_CELL);
    const ha = Math.floor((z0 - MAX_R - 8) / ISLAND_CELL), hb = Math.floor((z1 + MAX_R + 8) / ISLAND_CELL);
    for (let gz = ha; gz <= hb; gz++) for (let gx = ga; gx <= gb; gx++) {
      const isl = this.cell(gx, gz);
      if (isl && isl.x + isl.r + 8 >= x0 && isl.x - isl.r - 8 < x1 && isl.z + isl.r + 8 >= z0 && isl.z - isl.r - 8 < z1) out.push(isl);
    }
    // L'île du phare de repli peut sortir de la grille.
    if (!out.includes(this.site) && this.site.x + 20 >= x0 && this.site.x - 20 < x1 && this.site.z + 20 >= z0 && this.site.z - 20 < z1) out.push(this.site);
    return out;
  }

  /**
   * Colonne d'île en (x, z) : [bas, haut] inclus, ou null.
   * Le dessus est plat au centre (pour bâtir), le dessous en cône irrégulier.
   */
  column(isl: Island, x: number, z: number): [number, number] | null {
    const n = this.terrain.n;
    const wob = 1 + 0.2 * n.noise2(x / 7 + isl.x, z / 7 - isl.z);
    const d = Math.hypot(x - isl.x, z - isl.z) / (isl.r * wob);
    if (d >= 1) return null;
    const top = isl.y + (d < 0.55 ? 1 : 0);
    const depth = Math.floor(isl.r * 0.85 * Math.sqrt(1 - d * d) + n.noise2(x / 4, z / 4) * 1.5) + 1;
    return [Math.min(top, isl.y - depth + 1), top];
  }

  /** Bloc d'une case d'île, selon la profondeur sous le dessus. */
  blockAt(x: number, y: number, z: number, top: number, bottom = -Infinity): number {
    const depth = top - y;
    if (depth === 0) return B.HerbeCeleste;
    if (depth < 3) return B.Nuagine;
    // Coque de nuagine dessous : l'île reste claire vue d'en bas.
    if (y - bottom < 2) return B.Nuagine;
    if (hash3(this.seed ^ 0xa57e, x, y, z) < 0.07) return B.Astrelite;
    // Cœur en strates (pierre veinée de nuagine) plutôt qu'en bruit.
    return (y + (hash3(this.seed ^ 0x77, x >> 2, 0, z >> 2) < 0.5 ? 0 : 1)) % 4 === 0 ? B.Nuagine : B.Pierre;
  }
}
