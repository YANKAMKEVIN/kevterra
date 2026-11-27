/** Éclairage par propagation (ciel + blocs lumineux) sur une région rembourrée. */
import { B, EMIT, OPAQUE } from '../world/blocks';
import { HEIGHT } from '../world/constants';
import { RS, RVOL } from './region';

const queue = new Int32Array(RVOL * 2);
const STEP_Y = RS * RS;
const DIRS = [1, -1, RS, -RS, STEP_Y, -STEP_Y];

function cost(b: number): number {
  return b === B.Feuilles || b === B.FeuillesSaule || b === B.Eau || b === B.Glace ? 2 : 1;
}

function spread(blocks: Uint8Array, light: Uint8Array, head: number, tail: number): void {
  while (head < tail) {
    const i = queue[head++];
    const l = light[i];
    if (l <= 1) continue;
    const x = i % RS, z = Math.floor(i / RS) % RS, y = Math.floor(i / STEP_Y);
    for (let d = 0; d < 6; d++) {
      if ((d === 0 && x === RS - 1) || (d === 1 && x === 0) || (d === 2 && z === RS - 1) || (d === 3 && z === 0) ||
        (d === 4 && y === HEIGHT - 1) || (d === 5 && y === 0)) continue;
      const j = i + DIRS[d];
      const b = blocks[j];
      if (OPAQUE[b]) continue;
      const nl = l - cost(b);
      if (nl > light[j]) { light[j] = nl; queue[tail++] = j; }
    }
  }
}

export function computeLight(blocks: Uint8Array, sky: Uint8Array, blk: Uint8Array): void {
  sky.fill(0);
  blk.fill(0);
  // Ciel : descente verticale.
  for (let z = 0; z < RS; z++) for (let x = 0; x < RS; x++) {
    let l = 15;
    for (let y = HEIGHT - 1; y >= 0; y--) {
      const i = (y * RS + z) * RS + x;
      const b = blocks[i];
      if (OPAQUE[b]) { l = 0; break; }
      if (b !== B.Air) l = Math.max(0, l - cost(b));
      sky[i] = l;
    }
  }
  let tail = 0;
  for (let i = 0; i < RVOL; i++) {
    const l = sky[i];
    if (l < 2) continue;
    // Ne propage que depuis les bords d'ombre.
    for (let d = 0; d < 4; d++) {
      const j = i + DIRS[d];
      if (j >= 0 && j < RVOL && sky[j] < l - 1 && !OPAQUE[blocks[j]]) { queue[tail++] = i; break; }
    }
  }
  spread(blocks, sky, 0, tail);
  tail = 0;
  for (let i = 0; i < RVOL; i++) {
    const e = EMIT[blocks[i]];
    if (e) { blk[i] = e; queue[tail++] = i; }
  }
  spread(blocks, blk, 0, tail);
}
