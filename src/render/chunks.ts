/** Gestion des maillages de tronçons : file de priorité, budget par image, déchargement. */
import * as THREE from 'three';
import { CHUNK, chunkKey } from '../world/constants';
import { World } from '../world/world';
import { ChunkMesh, MeshPart, meshRegion } from './mesher';
import { PAD, RVOL, extractRegion } from './region';

interface Entry { solid: THREE.Mesh | null; water: THREE.Mesh | null; dirty: boolean }

export class ChunkRenderer {
  readonly group = new THREE.Group();
  private entries = new Map<string, Entry>();
  private region = new Uint8Array(RVOL);
  radius = 5;
  meshedCount = 0;

  constructor(private world: World, private solidMat: THREE.Material, private waterMat: THREE.Material) {
    world.onChange((x, _y, z, cx, cz) => {
      const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
      this.markDirty(cx, cz, true);
      const dxs = [0, lx < PAD ? -1 : 1];
      const dzs = [0, lz < PAD ? -1 : 1];
      for (const dx of dxs) for (const dz of dzs) if (dx || dz) this.markDirty(cx + dx, cz + dz, false);
    });
  }

  private urgent: string[] = [];
  private markDirty(cx: number, cz: number, urgent: boolean): void {
    const k = chunkKey(cx, cz);
    const e = this.entries.get(k);
    if (!e) return;
    e.dirty = true;
    if (urgent) this.urgent.push(k);
  }

  /** Construit les maillages manquants dans la limite du budget (ms). */
  update(px: number, pz: number, budgetMs: number): number {
    const t0 = performance.now();
    const pcx = Math.floor(px / CHUNK), pcz = Math.floor(pz / CHUNK);
    for (const k of this.urgent.splice(0)) {
      const [cx, cz] = k.split(',').map(Number);
      this.build(cx, cz);
    }
    for (const [k, e] of this.entries) {
      const [cx, cz] = k.split(',').map(Number);
      if (Math.abs(cx - pcx) > this.radius + 1 || Math.abs(cz - pcz) > this.radius + 1) {
        this.dispose(e);
        this.entries.delete(k);
      }
    }
    const want: [number, number, number][] = [];
    for (let dz = -this.radius; dz <= this.radius; dz++) for (let dx = -this.radius; dx <= this.radius; dx++) {
      if (dx * dx + dz * dz > (this.radius + 0.5) ** 2) continue;
      const e = this.entries.get(chunkKey(pcx + dx, pcz + dz));
      if (!e || e.dirty) want.push([pcx + dx, pcz + dz, dx * dx + dz * dz]);
    }
    want.sort((a, b) => a[2] - b[2]);
    let built = 0;
    for (const [cx, cz] of want) {
      if (built > 0 && performance.now() - t0 > budgetMs) break;
      this.build(cx, cz);
      built++;
    }
    return want.length - built;
  }

  private build(cx: number, cz: number): void {
    const k = chunkKey(cx, cz);
    let e = this.entries.get(k);
    if (!e) { e = { solid: null, water: null, dirty: true }; this.entries.set(k, e); }
    extractRegion(this.world, cx, cz, this.region);
    const m: ChunkMesh = meshRegion(this.region);
    e.solid = this.apply(e.solid, m.solid, this.solidMat, cx, cz);
    e.water = this.apply(e.water, m.water, this.waterMat, cx, cz);
    e.dirty = false;
    this.meshedCount++;
  }

  private apply(old: THREE.Mesh | null, part: MeshPart, mat: THREE.Material, cx: number, cz: number): THREE.Mesh | null {
    if (old) { this.group.remove(old); old.geometry.dispose(); }
    if (part.index.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(part.pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
    g.setAttribute('light', new THREE.BufferAttribute(part.light, 3));
    g.setIndex(new THREE.BufferAttribute(part.index, 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(cx * CHUNK, 0, cz * CHUNK);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    if (mat.transparent) mesh.renderOrder = 1;
    this.group.add(mesh);
    return mesh;
  }

  private dispose(e: Entry): void {
    for (const m of [e.solid, e.water]) if (m) { this.group.remove(m); m.geometry.dispose(); }
  }

  clear(): void {
    for (const e of this.entries.values()) this.dispose(e);
    this.entries.clear();
  }

  get loaded(): number { return this.entries.size; }
}
