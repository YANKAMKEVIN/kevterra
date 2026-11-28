/** Empreinte stable d'un maillage de tronçon (FNV-1a sur les octets de chaque tableau). */
import { ChunkMesh, MeshPart } from '../src/render/mesher';

function fnv(h: number, bytes: Uint8Array): number {
  for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function part(p: MeshPart): string {
  let h = 2166136261;
  for (const a of [p.pos, p.uv, p.light, p.index]) h = fnv(h, new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  return `${p.index.length / 6}q:${h.toString(16)}`;
}
export function meshPrint(m: ChunkMesh): string {
  return `${part(m.solid)}|${part(m.water)}`;
}
