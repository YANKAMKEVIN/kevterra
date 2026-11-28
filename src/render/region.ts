/** Extraction d'une région rembourrée autour d'un tronçon (pour l'éclairage et les faces). */
import { CHUNK, HEIGHT, idx } from '../world/constants';
import { World } from '../world/world';

export const PAD = 8;
export const RS = CHUNK + PAD * 2;
export const RVOL = RS * RS * HEIGHT;
export const ridx = (x: number, y: number, z: number): number => (y * RS + z) * RS + x;

export function extractRegion(w: World, cx: number, cz: number, out: Uint8Array = new Uint8Array(RVOL)): Uint8Array {
  for (let ncz = -1; ncz <= 1; ncz++) for (let ncx = -1; ncx <= 1; ncx++) {
    const c = w.getChunk(cx + ncx, cz + ncz);
    const ox = ncx * CHUNK + PAD, oz = ncz * CHUNK + PAD;
    const lx0 = Math.max(0, -ox), lx1 = Math.min(CHUNK, RS - ox);
    const lz0 = Math.max(0, -oz), lz1 = Math.min(CHUNK, RS - oz);
    if (lx0 >= lx1 || lz0 >= lz1) continue;
    for (let y = 0; y < HEIGHT; y++) for (let z = lz0; z < lz1; z++) {
      const src = idx(lx0, y, z);
      const dst = ridx(ox + lx0, y, oz + z);
      out.set(c.blocks.subarray(src, src + (lx1 - lx0)), dst);
    }
  }
  return out;
}
