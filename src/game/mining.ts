/** Minage : frapper les brumes visées, puis creuser le bloc visé ; casse et butin. */
import { BLOCKS, B } from '../world/blocks';
import type { SimState } from './events';
import type { Game } from './game';
import { MINING_SPEED } from './items';
import { killBrume } from './night';
import { raycast } from './physics';
import { Perk } from './phares';

/** Bonus de vitesse de la faveur « Minage ». */
export const MINING_PERK = 1.35;

/** Durée (s) pour casser un bloc de dureté donnée avec la pioche de rang `tier`. */
export function miningTime(hardness: number, tier: number, perk: boolean): number {
  let total = hardness / MINING_SPEED[tier];
  if (perk) total /= MINING_PERK;
  return Math.max(0.05, total);
}

export function mineTick(g: Game, st: SimState, dt: number, reach: number): void {
  const [ox, oy, oz] = g.eye();
  const [dx, dy, dz] = g.lookDir();
  // Les brumes d'abord.
  if (st.attackCd <= 0) {
    for (const m of g.brumes) {
      const rx = m.x - ox, ry = m.y - oy, rz = m.z - oz;
      const along = rx * dx + ry * dy + rz * dz;
      if (along < 0 || along > reach) continue;
      const perp = Math.hypot(rx - dx * along, ry - dy * along, rz - dz * along);
      if (perp < 0.8) {
        st.attackCd = 0.35;
        m.hp -= 1 + g.inv.bestTier() * 0.5;
        if (m.hp <= 0) killBrume(g, m);
        g.mining = null;
        return;
      }
    }
  }
  const hit = raycast(g.world, ox, oy, oz, dx, dy, dz, reach);
  if (!hit) { g.mining = null; return; }
  const def = BLOCKS[hit.block];
  if (!isFinite(def.hardness)) { g.mining = null; return; }
  const m = g.mining;
  if (!m || m.x !== hit.x || m.y !== hit.y || m.z !== hit.z) {
    const total = miningTime(def.hardness, g.inv.bestTier(), g.has(Perk.Minage));
    g.mining = { x: hit.x, y: hit.y, z: hit.z, progress: 0, total };
    return;
  }
  m.progress += dt;
  if (m.progress >= m.total) {
    breakBlock(g, hit.x, hit.y, hit.z);
    g.mining = null;
  }
}

/** Casse le bloc (x, y, z) : l'eau voisine le remplace, le butin va au sac, les plantes posées dessus tombent. */
export function breakBlock(g: Game, x: number, y: number, z: number): void {
  const w = g.world;
  const b = w.get(x, y, z);
  const def = BLOCKS[b];
  if (!isFinite(def.hardness) || b === B.Air) return;
  const wet = w.get(x + 1, y, z) === B.Eau || w.get(x - 1, y, z) === B.Eau || w.get(x, y, z + 1) === B.Eau ||
    w.get(x, y, z - 1) === B.Eau || w.get(x, y + 1, z) === B.Eau;
  if (b === B.Coffre) g.emptyChest(`${x},${y},${z}`);
  w.set(x, y, z, wet ? B.Eau : B.Air);
  g.stat('casses');
  if (def.drop && g.inv.bestTier() >= def.tier) g.gain(def.drop, 1);
  if (b === B.Ble3) g.gain('graine', 1 + ((g.stats['recolte:ble'] ?? 0) % 2));
  if (b === B.HerbeHaute && (g.stats.herbes = (g.stats.herbes ?? 0) + 1) % 3 === 1) g.gain('graine', 1);
  g.emit({ t: 'break', x, y, z, block: b });
  const above = w.get(x, y + 1, z);
  if (BLOCKS[above].shape === 'cross') breakBlock(g, x, y + 1, z);
}
