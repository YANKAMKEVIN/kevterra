/** Emplacement des cinq phares, déterminé uniquement par la graine. */
import { Biome } from './biomes';
import { SEA } from './constants';
import { Terrain } from './terrain';

export interface Site { x: number; y: number; z: number }

export const PHARE_BIOMES: readonly Biome[] = [Biome.Prairie, Biome.Desert, Biome.Toundra, Biome.Marais, Biome.Montagnes];
const MIN_R = [36, 110, 150, 150, 200];

function spiralFind(t: Terrain, cx: number, cz: number, minR: number, ok: (x: number, z: number) => boolean): { x: number; z: number } | null {
  for (let r = minR; r < 1400; r += 8) {
    const steps = Math.max(8, Math.floor((2 * Math.PI * r) / 10));
    const off = (t.seed % 997) / 997;
    for (let s = 0; s < steps; s++) {
      const a = ((s + off) / steps) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(a) * r);
      const z = Math.round(cz + Math.sin(a) * r);
      if (ok(x, z)) return { x, z };
    }
  }
  return null;
}

export function findSpawn(t: Terrain): Site {
  const ok = (x: number, z: number) => {
    const c = t.column(x, z);
    return (c.biome === Biome.Prairie || c.biome === Biome.Foret) && c.h > SEA + 1;
  };
  const p = spiralFind(t, 0, 0, 0, ok) ?? { x: 0, z: 0 };
  return { x: p.x, y: t.column(p.x, p.z).h + 1, z: p.z };
}

/** Le site doit être bien à l'intérieur du biome (5 points testés). */
function solidBiome(t: Terrain, x: number, z: number, b: Biome): boolean {
  for (const [dx, dz] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) {
    const c = t.column(x + dx, z + dz);
    if (c.biome !== b) return false;
    if (b !== Biome.Marais && c.h <= SEA) return false;
  }
  return true;
}

export function findSites(t: Terrain, spawn: Site): Site[] {
  const out: Site[] = [];
  PHARE_BIOMES.forEach((b, i) => {
    let p = spiralFind(t, spawn.x, spawn.z, MIN_R[i], (x, z) => solidBiome(t, x, z, b));
    if (!p) p = { x: spawn.x + 60 * (i + 1), z: spawn.z };
    if (b === Biome.Montagnes) {
      // Grimpe vers le sommet local.
      let best = p;
      for (let dx = -24; dx <= 24; dx += 3) for (let dz = -24; dz <= 24; dz += 3) {
        if (t.column(p.x + dx, p.z + dz).h > t.column(best.x, best.z).h) best = { x: p.x + dx, z: p.z + dz };
      }
      p = best;
    }
    const y = Math.max(SEA + 1, t.column(p.x, p.z).h);
    out.push({ x: p.x, y, z: p.z });
  });
  return out;
}
