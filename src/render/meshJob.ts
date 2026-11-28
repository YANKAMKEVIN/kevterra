/**
 * Message échangé avec le fil de maillage. Le même code tourne dans le worker et,
 * en repli, sur le fil principal : la géométrie produite est donc identique.
 */
import { ChunkMesh, meshRegion } from './mesher';

export interface MeshRequest { id: number; region: Uint8Array }
export interface MeshResponse { id: number; mesh: ChunkMesh; region: Uint8Array }

export function runMeshJob(req: MeshRequest): MeshResponse {
  return { id: req.id, mesh: meshRegion(req.region), region: req.region };
}

/** Tampons à transférer (sans copie) avec la réponse. */
export function responseTransfer(r: MeshResponse): ArrayBuffer[] {
  const { solid, water } = r.mesh;
  return [solid.pos, solid.uv, solid.light, solid.index, water.pos, water.uv, water.light, water.index, r.region]
    .map((a) => a.buffer as ArrayBuffer);
}
