/**
 * Messages échangés avec les fils de travail (Web Workers) : maillage d'une région de blocs,
 * ou génération des blocs d'un tronçon. Le même code tourne dans le worker et, en repli, sur
 * le fil principal : la géométrie et le terrain produits sont donc identiques.
 */
import { Generator } from '../world/generator';
import { ChunkMesh, meshRegion } from './mesher';

export interface MeshRequest { kind: 'mesh'; id: number; region: Uint8Array }
export interface GenRequest { kind: 'gen'; id: number; seed: number; cx: number; cz: number }
export type WorkerRequest = MeshRequest | GenRequest;

export interface MeshResponse { kind: 'mesh'; id: number; mesh: ChunkMesh; region: Uint8Array }
export interface GenResponse { kind: 'gen'; id: number; blocks: Uint8Array }
export type WorkerResponse = MeshResponse | GenResponse;

/** Générateur gardé d'un message à l'autre : sa construction (relief, sites des phares, îles) coûte. */
let cached: Generator | null = null;
function generator(seed: number): Generator {
  if (!cached || cached.seed !== seed) cached = new Generator(seed);
  return cached;
}

export function runMeshJob(req: MeshRequest): MeshResponse {
  return { kind: 'mesh', id: req.id, mesh: meshRegion(req.region), region: req.region };
}

export function runGenJob(req: GenRequest): GenResponse {
  return { kind: 'gen', id: req.id, blocks: generator(req.seed).generate(req.cx, req.cz) };
}

export function runJob(req: WorkerRequest): WorkerResponse {
  return req.kind === 'gen' ? runGenJob(req) : runMeshJob(req);
}

/** Tampons à transférer (sans copie) avec la réponse. */
export function responseTransfer(r: WorkerResponse): ArrayBuffer[] {
  if (r.kind === 'gen') return [r.blocks.buffer as ArrayBuffer];
  const { solid, water } = r.mesh;
  return [solid.pos, solid.uv, solid.light, solid.index, water.pos, water.uv, water.light, water.index, r.region]
    .map((a) => a.buffer as ArrayBuffer);
}
