/** Brumes : esprits nocturnes qui dérivent vers le joueur et fuient la lumière. */
import { hash3 } from '../core/rng';
import { B } from '../world/blocks';
import { World } from '../world/world';

export interface Brume {
  id: number;
  x: number; y: number; z: number;
  hp: number;
  cooldown: number;
  /** 0 → 1 à l'apparition, décroît à la dissipation. */
  fade: number;
  fleeing: boolean;
}

export const BRUME_SPEED = 2.1;

export function nearLight(w: World, x: number, y: number, z: number, r: number): boolean {
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  for (let dy = -3; dy <= 3; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const b = w.get(bx + dx, by + dy, bz + dz);
    if (b === B.Lanterne || b === B.PhareAllume || b === B.Four) return true;
  }
  return false;
}

export function trySpawn(w: World, seed: number, n: number, px: number, py: number, pz: number): Brume | null {
  const a = hash3(seed, n, 1, 7) * Math.PI * 2;
  const d = 14 + hash3(seed, n, 2, 9) * 10;
  const x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d;
  const y = w.surfaceY(Math.floor(x), Math.floor(z), py + 12) + 2.5;
  if (nearLight(w, x, y, z, 6)) return null;
  return { id: n, x, y, z, hp: 3, cooldown: 1, fade: 0, fleeing: false };
}
