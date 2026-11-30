/** Monde : tronçons générés à la demande + modifications du joueur (seules elles sont sauvegardées). */
import { B, SOLID } from './blocks';
import { CHUNK, CHUNK_VOL, HEIGHT, chunkKey, idx } from './constants';
import { Generator } from './generator';

export interface Chunk {
  cx: number;
  cz: number;
  blocks: Uint8Array;
  /** Version incrémentée à chaque modification (pour le remaillage). */
  rev: number;
}

export type ChangeListener = (x: number, y: number, z: number, cx: number, cz: number) => void;

export class World {
  readonly gen: Generator;
  readonly chunks = new Map<string, Chunk>();
  /** Modifications : clé de tronçon → (index → bloc). */
  readonly edits = new Map<string, Map<number, number>>();
  private listeners: ChangeListener[] = [];

  constructor(readonly seed: number) {
    this.gen = new Generator(seed);
  }

  onChange(fn: ChangeListener): void {
    this.listeners.push(fn);
  }

  getChunk(cx: number, cz: number): Chunk {
    const k = chunkKey(cx, cz);
    let c = this.chunks.get(k);
    if (!c) {
      const blocks = this.gen.generate(cx, cz);
      const e = this.edits.get(k);
      if (e) for (const [i, b] of e) blocks[i] = b;
      c = { cx, cz, blocks, rev: 0 };
      this.chunks.set(k, c);
    }
    return c;
  }

  /**
   * Installe un tronçon généré ailleurs (worker). Les modifications du joueur y sont appliquées,
   * comme dans `getChunk`. Sans effet si le tronçon est déjà là : renvoie alors `false`.
   */
  provide(cx: number, cz: number, blocks: Uint8Array): boolean {
    const k = chunkKey(cx, cz);
    if (this.chunks.has(k) || blocks.length !== CHUNK_VOL) return false;
    const e = this.edits.get(k);
    if (e) for (const [i, b] of e) blocks[i] = b;
    this.chunks.set(k, { cx, cz, blocks, rev: 0 });
    return true;
  }

  hasChunk(cx: number, cz: number): boolean {
    return this.chunks.has(chunkKey(cx, cz));
  }

  /** Libère les tronçons lointains (les modifications restent dans `edits`). */
  unloadFar(px: number, pz: number, radius: number): void {
    const pcx = Math.floor(px / CHUNK), pcz = Math.floor(pz / CHUNK);
    for (const [k, c] of this.chunks) {
      if (Math.abs(c.cx - pcx) > radius || Math.abs(c.cz - pcz) > radius) this.chunks.delete(k);
    }
  }

  get(x: number, y: number, z: number): number {
    if (y < 0) return B.Socle;
    if (y >= HEIGHT) return B.Air;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const c = this.getChunk(cx, cz);
    return c.blocks[idx(x - cx * CHUNK, y, z - cz * CHUNK)];
  }

  isSolid(x: number, y: number, z: number): boolean {
    return SOLID[this.get(x, y, z)] === 1;
  }

  set(x: number, y: number, z: number, b: number): void {
    if (y < 0 || y >= HEIGHT) return;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const c = this.getChunk(cx, cz);
    const i = idx(x - cx * CHUNK, y, z - cz * CHUNK);
    if (c.blocks[i] === b) return;
    c.blocks[i] = b;
    c.rev++;
    const k = chunkKey(cx, cz);
    let e = this.edits.get(k);
    if (!e) { e = new Map(); this.edits.set(k, e); }
    e.set(i, b);
    for (const fn of this.listeners) fn(x, y, z, cx, cz);
  }

  /** Hauteur du premier bloc solide en descendant depuis `fromY` (sous les îles du ciel si besoin). */
  surfaceY(x: number, z: number, fromY = HEIGHT - 1): number {
    for (let y = Math.min(HEIGHT - 1, Math.floor(fromY)); y > 0; y--) if (this.isSolid(x, y, z)) return y;
    return 0;
  }
}
