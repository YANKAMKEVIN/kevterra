/**
 * Maillage d'un tronçon : faces visibles uniquement, éclairage lissé et
 * occlusion ambiante par sommet. Fonction pure (testable, déplaçable en worker).
 */
import { BLOCKS, B, EMIT, OPAQUE, TILE_INDEX } from '../world/blocks';
import { CHUNK, HEIGHT } from '../world/constants';
import { computeLight } from './light';
import { PAD, RVOL, ridx } from './region';

export const ATLAS_COLS = 16;

export interface MeshPart { pos: Float32Array; uv: Float32Array; light: Float32Array; index: Uint32Array }
export interface ChunkMesh { solid: MeshPart; water: MeshPart }

class Buf {
  pos = new Float32Array(4096 * 3);
  uv = new Float32Array(4096 * 2);
  light = new Float32Array(4096 * 3);
  index = new Uint32Array(6144);
  v = 0;
  i = 0;
  reset(): void { this.v = 0; this.i = 0; }
  ensure(nv: number): void {
    if ((this.v + nv) * 3 <= this.pos.length) return;
    const grow = <T extends Float32Array | Uint32Array>(a: T, n: number): T => {
      const b = new (a.constructor as { new(n: number): T })(Math.max(n, a.length * 2));
      b.set(a);
      return b;
    };
    const cap = (this.v + nv) * 2;
    this.pos = grow(this.pos, cap * 3);
    this.uv = grow(this.uv, cap * 2);
    this.light = grow(this.light, cap * 3);
    this.index = grow(this.index, cap * 2);
  }
  vert(x: number, y: number, z: number, u: number, v: number, sky: number, blk: number, ao: number): void {
    const k = this.v++;
    this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
    this.uv[k * 2] = u; this.uv[k * 2 + 1] = v;
    this.light[k * 3] = sky; this.light[k * 3 + 1] = blk; this.light[k * 3 + 2] = ao;
  }
  quad(flip: boolean): void {
    const b = this.v - 4;
    if (this.i + 6 > this.index.length) this.ensure(8);
    const ix = this.index;
    if (flip) { ix[this.i++] = b + 1; ix[this.i++] = b + 2; ix[this.i++] = b + 3; ix[this.i++] = b + 1; ix[this.i++] = b + 3; ix[this.i++] = b; }
    else { ix[this.i++] = b; ix[this.i++] = b + 1; ix[this.i++] = b + 2; ix[this.i++] = b; ix[this.i++] = b + 2; ix[this.i++] = b + 3; }
  }
  out(): MeshPart {
    return {
      pos: this.pos.slice(0, this.v * 3), uv: this.uv.slice(0, this.v * 2),
      light: this.light.slice(0, this.v * 3), index: this.index.slice(0, this.i),
    };
  }
}

// Faces : normale, 4 coins (CCW vus de l'extérieur), uv des coins, ombrage directionnel.
interface Face { n: [number, number, number]; c: [number, number, number][]; shade: number }
const FACES: Face[] = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.8 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.8 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.55 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.68 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.68 },
];
const UVS = [[0, 0], [1, 0], [1, 1], [0, 1]];

const solidBuf = new Buf();
const waterBuf = new Buf();
const sky = new Uint8Array(RVOL);
const blk = new Uint8Array(RVOL);

function tileUV(tile: number, u: number, v: number): [number, number] {
  const tx = tile % ATLAS_COLS, ty = Math.floor(tile / ATLAS_COLS);
  const e = 0.0008;
  const uu = (tx + (u === 0 ? e : 1 - e)) / ATLAS_COLS;
  const vv = 1 - (ty + (v === 0 ? 1 - e : e)) / ATLAS_COLS;
  return [uu, vv];
}

const TEX: number[][] = BLOCKS.map((d) => d.tex.map((t) => TILE_INDEX.get(t) ?? 0));

export function meshRegion(region: Uint8Array): ChunkMesh {
  computeLight(region, sky, blk);
  solidBuf.reset();
  waterBuf.reset();
  const at = (x: number, y: number, z: number): number => (y < 0 ? B.Socle : y >= HEIGHT ? B.Air : region[ridx(x, y, z)]);
  const L = (x: number, y: number, z: number, arr: Uint8Array): number => (y >= HEIGHT ? (arr === sky ? 15 : 0) : y < 0 ? 0 : arr[ridx(x, y, z)]);

  for (let y = 0; y < HEIGHT; y++) for (let lz = 0; lz < CHUNK; lz++) for (let lx = 0; lx < CHUNK; lx++) {
    const x = lx + PAD, z = lz + PAD;
    const b = region[ridx(x, y, z)];
    if (b === B.Air) continue;
    const def = BLOCKS[b];
    if (def.shape === 'cross') { crossQuads(lx, y, lz, TEX[b][1], L(x, y, z, sky), L(x, y, z, blk)); continue; }
    const isWater = def.shape === 'liquid';
    const buf = isWater ? waterBuf : solidBuf;
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      const nx = x + F.n[0], ny = y + F.n[1], nz = z + F.n[2];
      const nb = at(nx, ny, nz);
      if (isWater) { if (nb === B.Eau || OPAQUE[nb]) continue; }
      else if (OPAQUE[nb] || nb === b) continue;
      const tile = TEX[b][f === 2 ? 0 : f === 3 ? 2 : 1];
      buf.ensure(4);
      const aos: number[] = [];
      // Un bloc lumineux éclaire sa propre face : les minerais et la lumimousse luisent dans le noir.
      const glow = EMIT[b] ? Math.min(15, EMIT[b] + 5) : 0;
      const top = isWater && f !== 3 && at(x, y + 1, z) !== B.Eau ? 0.88 : 1;
      for (let k = 0; k < 4; k++) {
        const c = F.c[k];
        // Axes tangents : les deux axes hors normale.
        let s1 = 0, s2 = 0, cr = 0, sum = 0, sumB = 0, cnt = 0;
        const ax = F.n[0] !== 0 ? [1, 2] : F.n[1] !== 0 ? [0, 2] : [0, 1];
        const d1 = [0, 0, 0], d2 = [0, 0, 0];
        d1[ax[0]] = c[ax[0]] === 1 ? 1 : -1;
        d2[ax[1]] = c[ax[1]] === 1 ? 1 : -1;
        const add = (px: number, py: number, pz: number): number => {
          const o = OPAQUE[at(px, py, pz)];
          if (!o) { sum += L(px, py, pz, sky); sumB += L(px, py, pz, blk); cnt++; }
          return o;
        };
        add(nx, ny, nz);
        s1 = add(nx + d1[0], ny + d1[1], nz + d1[2]);
        s2 = add(nx + d2[0], ny + d2[1], nz + d2[2]);
        if (!(s1 && s2)) cr = add(nx + d1[0] + d2[0], ny + d1[1] + d2[1], nz + d1[2] + d2[2]);
        const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
        aos.push(ao);
        const sk = cnt ? sum / cnt : 0, bl = Math.max(glow, cnt ? sumB / cnt : 0);
        const [u, v] = tileUV(tile, UVS[k][0], UVS[k][1]);
        const py = c[1] === 1 ? y + top : y;
        buf.vert(lx + c[0], py, lz + c[2], u, v, sk / 15, bl / 15, F.shade * (0.55 + 0.15 * ao));
      }
      buf.quad(aos[0] + aos[2] < aos[1] + aos[3]);
    }
  }
  return { solid: solidBuf.out(), water: waterBuf.out() };
}

function crossQuads(x: number, y: number, z: number, tile: number, s: number, bl: number): void {
  const buf = solidBuf;
  const quads = [
    [[0.15, 0.15], [0.85, 0.85]], [[0.85, 0.85], [0.15, 0.15]],
    [[0.15, 0.85], [0.85, 0.15]], [[0.85, 0.15], [0.15, 0.85]],
  ];
  for (const [a, b] of quads) {
    buf.ensure(4);
    const pts: [number, number, number, number, number][] = [
      [a[0], 0, a[1], 0, 0], [b[0], 0, b[1], 1, 0], [b[0], 1, b[1], 1, 1], [a[0], 1, a[1], 0, 1],
    ];
    for (const p of pts) {
      const [u, v] = tileUV(tile, p[3], p[4]);
      buf.vert(x + p[0], y + p[1], z + p[2], u, v, s / 15, bl / 15, 0.9);
    }
    buf.quad(false);
  }
}
