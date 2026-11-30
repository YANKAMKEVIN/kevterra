/**
 * Service des fils de travail : un ou plusieurs Web Workers maillent les tronçons et génèrent
 * leurs blocs, avec repli sur le fil principal quand les workers sont indisponibles (navigateur
 * ancien, fichier local, erreur de chargement). Les régions de blocs sont recyclées : à l'arrêt,
 * aucune allocation.
 */
import { ChunkMesh, meshRegion } from './mesher';
import { WorkerRequest, WorkerResponse } from './meshJob';
import { RVOL } from './region';
import { makeWorldWorker } from './workerFactory';

/** `null` : travail perdu (worker tombé), le tronçon doit être redemandé. */
export type MeshDone = (mesh: ChunkMesh | null) => void;
/** `null` : génération perdue ou impossible ici ; le monde générera le tronçon lui-même. */
export type GenDone = (blocks: Uint8Array | null) => void;

export interface Mesher {
  readonly mode: 'worker' | 'principal';
  /** Travaux envoyés et pas encore revenus. */
  readonly busy: number;
  /** Nombre de travaux simultanés souhaitable. */
  readonly capacity: number;
  /** Région de travail à remplir puis à passer à `submit` (qui en prend possession). */
  takeRegion(): Uint8Array;
  submit(region: Uint8Array, done: MeshDone): void;
  /** Vrai si la génération des blocs peut partir dans un worker (sinon : sur le fil principal, à la demande). */
  readonly canGenerate: boolean;
  /** Générations envoyées et pas encore revenues. */
  readonly genBusy: number;
  generate(seed: number, cx: number, cz: number, done: GenDone): void;
  dispose(): void;
}

class RegionPool {
  private free: Uint8Array[] = [];
  take(): Uint8Array { return this.free.pop() ?? new Uint8Array(RVOL); }
  give(r: Uint8Array): void { if (r.byteLength === RVOL && this.free.length < 16) this.free.push(r); }
}

/** Maillage immédiat sur le fil principal (tests, repli). */
export class SyncMesher implements Mesher {
  readonly mode = 'principal' as const;
  readonly busy = 0;
  readonly capacity = Infinity;
  private pool = new RegionPool();
  takeRegion(): Uint8Array { return this.pool.take(); }
  submit(region: Uint8Array, done: MeshDone): void {
    const m = meshRegion(region);
    this.pool.give(region);
    done(m);
  }
  readonly canGenerate = false;
  readonly genBusy = 0;
  /** Pas de génération déportée : le monde génère lui-même ses tronçons. */
  generate(_seed: number, _cx: number, _cz: number, done: GenDone): void { done(null); }
  dispose(): void { /* rien à libérer */ }
}

/** Ce dont le service a besoin d'un Worker (permet de le simuler dans les tests). */
export interface WorkerLike {
  onmessage: ((e: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((e: unknown) => void) | null;
  postMessage(msg: WorkerRequest, transfer: Transferable[]): void;
  terminate(): void;
}

interface Slot { w: WorkerLike; jobs: Map<number, MeshDone>; gens: Map<number, GenDone> }

export class WorkerMesher implements Mesher {
  private slots: Slot[] = [];
  private pool = new RegionPool();
  private nextId = 1;
  private fallback: SyncMesher | null = null;
  /** Travaux simultanés par worker : assez pour ne jamais le laisser oisif. */
  static readonly PER_WORKER = 2;

  constructor(make: () => WorkerLike, count: number) {
    for (let i = 0; i < count; i++) {
      const slot: Slot = { w: make(), jobs: new Map(), gens: new Map() };
      slot.w.onmessage = (e) => this.receive(slot, e.data);
      slot.w.onerror = () => this.fail();
      this.slots.push(slot);
    }
  }

  get mode(): 'worker' | 'principal' { return this.fallback ? 'principal' : 'worker'; }
  get busy(): number { let n = 0; for (const s of this.slots) n += s.jobs.size; return n; }
  get capacity(): number { return this.fallback ? Infinity : this.slots.length * WorkerMesher.PER_WORKER; }
  get canGenerate(): boolean { return !this.fallback && this.slots.length > 0; }
  get genBusy(): number { let n = 0; for (const s of this.slots) n += s.gens.size; return n; }
  takeRegion(): Uint8Array { return this.pool.take(); }

  /** Moins chargé des workers (maillages et générations confondus). */
  private pick(): Slot {
    let best = this.slots[0];
    for (const s of this.slots) if (s.jobs.size + s.gens.size < best.jobs.size + best.gens.size) best = s;
    return best;
  }

  submit(region: Uint8Array, done: MeshDone): void {
    if (this.fallback) { this.fallback.submit(region, done); return; }
    const best = this.pick();
    const id = this.nextId++;
    best.jobs.set(id, done);
    try {
      best.w.postMessage({ kind: 'mesh', id, region }, [region.buffer as ArrayBuffer]);
    } catch {
      // Échec avant transfert : la région est intacte, on la maille ici.
      best.jobs.delete(id);
      this.fail();
      this.submit(region, done);
    }
  }

  generate(seed: number, cx: number, cz: number, done: GenDone): void {
    if (!this.canGenerate) { done(null); return; }
    const best = this.pick();
    const id = this.nextId++;
    best.gens.set(id, done);
    try {
      best.w.postMessage({ kind: 'gen', id, seed, cx, cz }, []);
    } catch {
      best.gens.delete(id);
      this.fail();
      done(null);
    }
  }

  private receive(slot: Slot, r: WorkerResponse): void {
    if (r.kind === 'gen') {
      const g = slot.gens.get(r.id);
      slot.gens.delete(r.id);
      g?.(r.blocks);
      return;
    }
    const done = slot.jobs.get(r.id);
    slot.jobs.delete(r.id);
    this.pool.give(r.region);
    done?.(r.mesh);
  }

  /** Un worker ne répond plus : on bascule tout sur le fil principal et on signale les travaux perdus. */
  private fail(): void {
    if (!this.fallback) {
      this.fallback = new SyncMesher();
      console.warn('Fils de travail indisponibles : maillage et génération repassent sur le fil principal.');
    }
    const lost: MeshDone[] = [];
    const lostGen: GenDone[] = [];
    for (const s of this.slots) {
      lost.push(...s.jobs.values()); lostGen.push(...s.gens.values());
      s.jobs.clear(); s.gens.clear(); s.w.onmessage = null; s.w.onerror = null; s.w.terminate();
    }
    this.slots = [];
    for (const d of lost) d(null);
    for (const d of lostGen) d(null);
  }

  dispose(): void {
    for (const s of this.slots) s.w.terminate();
    this.slots = [];
  }
}

/** Nombre de workers : laisse au moins un cœur au fil principal, deux au plus (le rendu et le navigateur ont besoin du reste). */
export function workerCount(cores: number | undefined): number {
  return Math.max(1, Math.min(2, (cores || 2) - 1));
}

/** Crée le meilleur service disponible : workers si possible, sinon fil principal. */
export function createMesher(): Mesher {
  if (typeof Worker === 'undefined') return new SyncMesher();
  try {
    const make = (): WorkerLike => makeWorldWorker() as unknown as WorkerLike;
    return new WorkerMesher(make, workerCount(typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 2));
  } catch {
    return new SyncMesher();
  }
}

/**
 * Vérification en conditions réelles (fumée navigateur) : le service maille chaque région et
 * on compare, octet pour octet, au maillage du fil principal. Renvoie le nombre d'écarts.
 */
export async function compareWithMain(mesher: Mesher, regions: Uint8Array[]): Promise<number> {
  const same = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  };
  let diffs = 0;
  await Promise.all(regions.map((r) => new Promise<void>((resolve) => {
    const ref = meshRegion(r);
    const copy = mesher.takeRegion();
    copy.set(r);
    mesher.submit(copy, (m) => {
      const ok = !!m && (['solid', 'water'] as const).every((k) =>
        same(m[k].pos, ref[k].pos) && same(m[k].uv, ref[k].uv) && same(m[k].light, ref[k].light) && same(m[k].index, ref[k].index));
      if (!ok) diffs++;
      resolve();
    });
  })));
  return diffs;
}

/**
 * Vérification en conditions réelles (fumée navigateur) : le service génère chaque tronçon et
 * on compare, octet pour octet, aux blocs générés sur le fil principal. Renvoie le nombre d'écarts
 * (-1 si la génération ne peut pas partir dans un worker).
 */
export async function compareGeneration(mesher: Mesher, gen: { seed: number; generate(cx: number, cz: number): Uint8Array }, coords: [number, number][]): Promise<number> {
  if (!mesher.canGenerate) return -1;
  let diffs = 0;
  await Promise.all(coords.map(([cx, cz]) => new Promise<void>((resolve) => {
    mesher.generate(gen.seed, cx, cz, (blocks) => {
      const ref = gen.generate(cx, cz);
      let ok = !!blocks && blocks.length === ref.length;
      for (let i = 0; ok && i < ref.length; i++) if (blocks![i] !== ref[i]) ok = false;
      if (!ok) diffs++;
      resolve();
    });
  })));
  return diffs;
}
