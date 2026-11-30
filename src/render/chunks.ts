/**
 * Gestion des maillages de tronçons : file de priorité, budget par image, déchargement.
 * La génération des blocs et le maillage partent dans des workers (voir `meshService`) ; le
 * fil principal n'extrait que la région de blocs. Sans worker, le monde génère ses tronçons
 * à la demande sur le fil principal, comme avant. Un bloc modifié par le joueur est remaillé tout de suite sur le
 * fil principal, pour une réponse immédiate. Quand tout est construit et que le joueur reste
 * dans le même tronçon, `update` ne fait rien (aucune allocation).
 */
import * as THREE from 'three';
import { CHUNK, chunkKey } from '../world/constants';
import { World } from '../world/world';
import { ChunkMesh, MeshPart, meshRegion } from './mesher';
import { Mesher, SyncMesher } from './meshService';
import { PAD, RVOL, extractRegion } from './region';

interface Entry {
  cx: number; cz: number; solid: THREE.Mesh | null; water: THREE.Mesh | null; dirty: boolean;
  /** Version : un maillage revenu du worker n'est appliqué que s'il correspond encore à la dernière demande. */
  ver: number;
  /** Maillage demandé au worker et pas encore revenu. */
  pending: boolean;
}

export class ChunkRenderer {
  readonly group = new THREE.Group();
  private entries = new Map<string, Entry>();
  private region = new Uint8Array(RVOL);
  radius = 5;
  meshedCount = 0;
  /** Tronçons voulus dans le disque de vue (pour la barre de chargement). */
  target = 0;
  private seq = 0;
  private inFlight = 0;
  /** Tronçons demandés au générateur du worker et pas encore revenus. */
  private genWanted = new Set<string>();
  /** Change à chaque `clear` : une génération revenue après coup ne touche plus aux compteurs. */
  private epoch = 0;

  constructor(private world: World, private solidMat: THREE.Material, private waterMat: THREE.Material, readonly mesher: Mesher = new SyncMesher()) {
    world.onChange((x, _y, z, cx, cz) => {
      const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
      this.markDirty(cx, cz, true);
      const dxs = [0, lx < PAD ? -1 : 1];
      const dzs = [0, lz < PAD ? -1 : 1];
      for (const dx of dxs) for (const dz of dzs) if (dx || dz) this.markDirty(cx + dx, cz + dz, false);
    });
  }

  /** Tronçons touchés par un bloc modifié : remaillés dès l'image suivante, hors budget. */
  private urgent = new Set<Entry>();
  /** Plus rien à construire depuis la dernière mise à jour. */
  private settled = false;
  private lastPcx = NaN;
  private lastPcz = NaN;
  private lastRadius = -1;

  private markDirty(cx: number, cz: number, urgent: boolean): void {
    const e = this.entries.get(chunkKey(cx, cz));
    if (!e) return;
    e.dirty = true;
    e.ver = ++this.seq; // un maillage en route est désormais périmé : il sera ignoré à son retour
    if (e.pending) { e.pending = false; this.inFlight--; }
    this.settled = false;
    if (urgent) this.urgent.add(e);
  }

  /** Construit les maillages manquants dans la limite du budget (ms) ; renvoie le nombre restant. */
  update(px: number, pz: number, budgetMs: number): number {
    const pcx = Math.floor(px / CHUNK), pcz = Math.floor(pz / CHUNK);
    const moved = pcx !== this.lastPcx || pcz !== this.lastPcz || this.radius !== this.lastRadius;
    if (!moved && this.settled && this.urgent.size === 0) return 0;
    const t0 = performance.now();
    for (const e of this.urgent) if (e.dirty) this.buildNow(e.cx, e.cz);
    this.urgent.clear();
    if (moved) {
      this.lastPcx = pcx; this.lastPcz = pcz; this.lastRadius = this.radius;
      const keep = this.radius + 1;
      for (const [k, e] of this.entries) {
        if (Math.abs(e.cx - pcx) > keep || Math.abs(e.cz - pcz) > keep) {
          if (e.pending) { e.pending = false; this.inFlight--; }
          this.dispose(e);
          this.entries.delete(k);
        }
      }
    }
    const want: [number, number, number][] = [];
    const r2 = (this.radius + 0.5) ** 2;
    let target = 0;
    for (let dz = -this.radius; dz <= this.radius; dz++) for (let dx = -this.radius; dx <= this.radius; dx++) {
      if (dx * dx + dz * dz > r2) continue;
      target++;
      const e = this.entries.get(chunkKey(pcx + dx, pcz + dz));
      if (!e || e.dirty) want.push([pcx + dx, pcz + dz, dx * dx + dz * dz]);
    }
    this.target = target;
    want.sort((a, b) => a[2] - b[2]);
    let sent = 0;
    const genMax = this.mesher.capacity * 2;
    for (const [cx, cz] of want) {
      if (this.mesher.busy >= this.mesher.capacity) break;
      if (sent > 0 && performance.now() - t0 > budgetMs) break;
      if (!this.ready(cx, cz)) {
        if (this.genWanted.size >= genMax) break; // file de génération pleine : on attend son retour
        continue;
      }
      this.submit(cx, cz);
      sent++;
    }
    const left = want.length - sent + this.inFlight;
    this.settled = left === 0;
    return left;
  }

  /**
   * Les neuf tronçons dont dépend le maillage (le tronçon et ses voisins, pour l'éclairage) sont-ils
   * générés ? Sinon, les manquants sont demandés au worker. Sans worker, toujours vrai : l'extraction
   * de la région les générera sur place.
   */
  private ready(cx: number, cz: number): boolean {
    if (!this.mesher.canGenerate) return true;
    let ok = true;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (this.world.hasChunk(cx + dx, cz + dz)) continue;
      ok = false;
      this.requestGen(cx + dx, cz + dz);
    }
    return ok;
  }

  private requestGen(cx: number, cz: number): void {
    const k = chunkKey(cx, cz);
    if (this.genWanted.has(k) || this.genWanted.size >= this.mesher.capacity * 2) return;
    this.genWanted.add(k);
    const epoch = this.epoch;
    this.mesher.generate(this.world.seed, cx, cz, (blocks) => {
      // Les blocs sont valables même après un `clear` : le monde, lui, n'a pas changé.
      if (blocks) this.world.provide(cx, cz, blocks);
      if (epoch !== this.epoch) return;
      this.genWanted.delete(k);
      this.settled = false;
    });
  }

  private entry(cx: number, cz: number): Entry {
    const k = chunkKey(cx, cz);
    let e = this.entries.get(k);
    if (!e) { e = { cx, cz, solid: null, water: null, dirty: true, ver: 0, pending: false }; this.entries.set(k, e); }
    return e;
  }

  /** Demande le maillage au service (worker ou repli) ; appliqué à son retour s'il est toujours d'actualité. */
  private submit(cx: number, cz: number): void {
    const e = this.entry(cx, cz);
    const ver = e.ver = ++this.seq;
    e.dirty = false;
    if (!e.pending) { e.pending = true; this.inFlight++; }
    const region = extractRegion(this.world, cx, cz, this.mesher.takeRegion());
    this.mesher.submit(region, (m) => {
      if (this.entries.get(chunkKey(cx, cz)) !== e) return; // déchargé ou monde changé entre-temps
      if (e.ver !== ver) return; // une demande plus récente est en route ou déjà appliquée
      if (e.pending) { e.pending = false; this.inFlight--; }
      if (!m) { e.dirty = true; this.settled = false; return; }
      this.install(e, m);
    });
  }

  /** Maillage immédiat sur le fil principal (bloc modifié par le joueur). */
  private buildNow(cx: number, cz: number): void {
    const e = this.entry(cx, cz);
    e.ver = ++this.seq;
    if (e.pending) { e.pending = false; this.inFlight--; }
    extractRegion(this.world, cx, cz, this.region);
    this.install(e, meshRegion(this.region));
  }

  private install(e: Entry, m: ChunkMesh): void {
    e.solid = this.apply(e.solid, m.solid, this.solidMat, e.cx, e.cz);
    e.water = this.apply(e.water, m.water, this.waterMat, e.cx, e.cz);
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
    this.urgent.clear();
    this.genWanted.clear();
    this.epoch++;
    this.inFlight = 0;
    this.settled = false;
    this.lastPcx = NaN;
  }

  get loaded(): number { return this.entries.size; }
}
