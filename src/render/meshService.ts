/**
 * Service de maillage : un ou plusieurs Web Workers, avec repli sur le fil principal
 * quand les workers sont indisponibles (navigateur ancien, fichier local, erreur de chargement).
 * Les régions de blocs sont recyclées : à l'arrêt, aucune allocation.
 */
import { ChunkMesh, meshRegion } from './mesher';
import { MeshRequest, MeshResponse } from './meshJob';
import { RVOL } from './region';

/** `null` : travail perdu (worker tombé), le tronçon doit être redemandé. */
export type MeshDone = (mesh: ChunkMesh | null) => void;

export interface Mesher {
  readonly mode: 'worker' | 'principal';
  /** Travaux envoyés et pas encore revenus. */
  readonly busy: number;
  /** Nombre de travaux simultanés souhaitable. */
  readonly capacity: number;
  /** Région de travail à remplir puis à passer à `submit` (qui en prend possession). */
  takeRegion(): Uint8Array;
  submit(region: Uint8Array, done: MeshDone): void;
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
  dispose(): void { /* rien à libérer */ }
}

/** Ce dont le service a besoin d'un Worker (permet de le simuler dans les tests). */
export interface WorkerLike {
  onmessage: ((e: MessageEvent<MeshResponse>) => void) | null;
  onerror: ((e: unknown) => void) | null;
  postMessage(msg: MeshRequest, transfer: Transferable[]): void;
  terminate(): void;
}

interface Slot { w: WorkerLike; jobs: Map<number, MeshDone> }

export class WorkerMesher implements Mesher {
  private slots: Slot[] = [];
  private pool = new RegionPool();
  private nextId = 1;
  private fallback: SyncMesher | null = null;
  /** Travaux simultanés par worker : assez pour ne jamais le laisser oisif. */
  static readonly PER_WORKER = 2;

  constructor(make: () => WorkerLike, count: number) {
    for (let i = 0; i < count; i++) {
      const slot: Slot = { w: make(), jobs: new Map() };
      slot.w.onmessage = (e) => this.receive(slot, e.data);
      slot.w.onerror = () => this.fail();
      this.slots.push(slot);
    }
  }

  get mode(): 'worker' | 'principal' { return this.fallback ? 'principal' : 'worker'; }
  get busy(): number { let n = 0; for (const s of this.slots) n += s.jobs.size; return n; }
  get capacity(): number { return this.fallback ? Infinity : this.slots.length * WorkerMesher.PER_WORKER; }
  takeRegion(): Uint8Array { return this.pool.take(); }

  submit(region: Uint8Array, done: MeshDone): void {
    if (this.fallback) { this.fallback.submit(region, done); return; }
    let best = this.slots[0];
    for (const s of this.slots) if (s.jobs.size < best.jobs.size) best = s;
    const id = this.nextId++;
    best.jobs.set(id, done);
    try {
      best.w.postMessage({ id, region }, [region.buffer as ArrayBuffer]);
    } catch {
      // Échec avant transfert : la région est intacte, on la maille ici.
      best.jobs.delete(id);
      this.fail();
      this.submit(region, done);
    }
  }

  private receive(slot: Slot, r: MeshResponse): void {
    const done = slot.jobs.get(r.id);
    slot.jobs.delete(r.id);
    this.pool.give(r.region);
    done?.(r.mesh);
  }

  /** Un worker ne répond plus : on bascule tout sur le fil principal et on signale les travaux perdus. */
  private fail(): void {
    if (!this.fallback) {
      this.fallback = new SyncMesher();
      console.warn('Maillage : worker indisponible, repli sur le fil principal.');
    }
    const lost: MeshDone[] = [];
    for (const s of this.slots) { lost.push(...s.jobs.values()); s.jobs.clear(); s.w.onmessage = null; s.w.onerror = null; s.w.terminate(); }
    this.slots = [];
    for (const d of lost) d(null);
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
    const make = (): WorkerLike => new Worker(new URL('./mesh.worker.ts', import.meta.url), { type: 'module', name: 'maillage' }) as unknown as WorkerLike;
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
