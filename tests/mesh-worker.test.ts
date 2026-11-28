/**
 * Maillage dans un Web Worker : la géométrie doit être identique, octet pour octet, à celle
 * du maillage sur le fil principal. Les empreintes ci-dessous ont été relevées sur le maillage
 * d'avant le worker : si elles changent, le rendu a changé.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ChunkRenderer } from '../src/render/chunks';
import { meshRegion } from '../src/render/mesher';
import { MeshRequest, MeshResponse, responseTransfer, runMeshJob } from '../src/render/meshJob';
import { SyncMesher, WorkerLike, WorkerMesher, compareWithMain, workerCount } from '../src/render/meshService';
import { PAD, extractRegion, ridx } from '../src/render/region';
import { B } from '../src/world/blocks';
import { CHUNK, HEIGHT } from '../src/world/constants';
import { World } from '../src/world/world';
import { meshPrint } from './mesh-golden';

const GOLDEN: Record<string, string> = {
  '42:0,0': '2069q:4472682a|0q:811c9dc5',
  '42:1,-1': '2078q:4b438910|0q:811c9dc5',
  '42:-2,1': '467q:2f29dd0d|17q:ab548647',
  '42:3,3': '2767q:655a32cd|0q:811c9dc5',
  '2026:-3,-1': '2006q:f7123a38|0q:811c9dc5',
  '2026:-2,-2': '2311q:cc7ccdf1|0q:811c9dc5',
  '2026:-5,0': '2645q:36a0ad33|0q:811c9dc5',
  '2026:0,2': '3393q:d11e595d|0q:811c9dc5',
  '7:0,2': '1236q:590a945d|0q:811c9dc5',
  '7:1,1': '827q:a75a6edf|39q:22f890ff',
  '7:-2,3': '2051q:bd237837|0q:811c9dc5',
  '7:3,5': '1301q:46ace981|0q:811c9dc5',
  '123456789:-4,-2': '1216q:2f580833|57q:eef574b',
  '123456789:-3,-3': '2290q:dfbee3fd|0q:811c9dc5',
  '123456789:-6,-1': '452q:41f3f8e4|256q:ed8fe145',
  '123456789:-1,1': '836q:422a2b1c|41q:5eb3b997',
};
const SEEDS = [42, 2026, 7, 123456789];
const worlds = new Map<number, World>();
const world = (seed: number) => { let w = worlds.get(seed); if (!w) { w = new World(seed); worlds.set(seed, w); } return w; };
const golden = Object.entries(GOLDEN).map(([k, v]) => {
  const [seed, c] = k.split(':');
  const [cx, cz] = c.split(',').map(Number);
  return { seed: Number(seed), cx, cz, print: v };
});

/** Worker simulé : les messages passent par structuredClone avec transfert, comme un vrai postMessage. */
class FakeWorker implements WorkerLike {
  onmessage: ((e: MessageEvent<MeshResponse>) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  queue: MeshRequest[] = [];
  terminated = false;
  postMessage(msg: MeshRequest, transfer: Transferable[]): void {
    this.queue.push(structuredClone(msg, { transfer }));
  }
  /** Traite `n` travaux (tous par défaut), dans l'ordre d'arrivée. */
  flush(n = Infinity): number {
    let done = 0;
    while (this.queue.length && done < n) {
      const res = runMeshJob(this.queue.shift()!);
      this.onmessage?.({ data: structuredClone(res, { transfer: responseTransfer(res) }) } as MessageEvent<MeshResponse>);
      done++;
    }
    return done;
  }
  terminate(): void { this.terminated = true; }
}

const pool = (count = 2) => {
  const workers: FakeWorker[] = [];
  const mesher = new WorkerMesher(() => { const w = new FakeWorker(); workers.push(w); return w; }, count);
  const flushAll = () => { let n = 0; for (const w of workers) n += w.flush(); return n; };
  return { mesher, workers, flushAll };
};

const mats = () => [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ transparent: true })] as const;
/** Empreinte de toute la géométrie affichée, tronçon par tronçon. */
function scenePrint(r: ChunkRenderer): Map<string, string> {
  const out = new Map<string, string>();
  for (const o of r.group.children) {
    const m = o as THREE.Mesh;
    const g = m.geometry;
    const part = {
      pos: g.getAttribute('position').array as Float32Array, uv: g.getAttribute('uv').array as Float32Array,
      light: g.getAttribute('light').array as Float32Array, index: g.getIndex()!.array as Uint32Array,
    };
    const empty = { pos: new Float32Array(0), uv: new Float32Array(0), light: new Float32Array(0), index: new Uint32Array(0) };
    const key = `${m.position.x / CHUNK},${m.position.z / CHUNK},${(m.material as THREE.Material).transparent ? 'eau' : 'solide'}`;
    out.set(key, meshPrint({ solid: part, water: empty }));
  }
  return out;
}
const settleSync = (r: ChunkRenderer, x: number, z: number) => { let n = 0; while (r.update(x, z, 1e9) > 0 && n++ < 200); };
const settleAsync = (r: ChunkRenderer, flushAll: () => number, x: number, z: number) => {
  for (let n = 0; n < 400; n++) { const left = r.update(x, z, 1e9); flushAll(); if (left === 0 && r.update(x, z, 1e9) === 0) return; }
  throw new Error('le maillage ne se termine pas');
};

describe('maillage : identique au maillage d’origine', () => {
  it('le maillage du fil principal reproduit les empreintes d’avant le worker (4 graines)', () => {
    for (const g of golden) expect(meshPrint(meshRegion(extractRegion(world(g.seed), g.cx, g.cz))), `${g.seed}:${g.cx},${g.cz}`).toBe(g.print);
  });

  it('le travail du worker, après aller-retour postMessage avec transfert, donne les mêmes empreintes', () => {
    for (const g of golden) {
      const region = extractRegion(world(g.seed), g.cx, g.cz);
      const req = structuredClone({ id: 1, region }, { transfer: [region.buffer] });
      expect(region.byteLength).toBe(0); // vraiment transférée, pas copiée
      const res = runMeshJob(req);
      const back = structuredClone(res, { transfer: responseTransfer(res) });
      expect(meshPrint(back.mesh)).toBe(g.print);
      expect(back.region.byteLength).toBeGreaterThan(0); // la région revient pour être recyclée
    }
  });

  it('les tronçons maillés par les workers sont identiques à ceux du fil principal, pour plusieurs graines', () => {
    for (const seed of SEEDS) {
      const s = world(seed).gen.spawn;
      const [sm, wm] = mats();
      const sync = new ChunkRenderer(new World(seed), sm, wm);
      sync.radius = 2;
      settleSync(sync, s.x, s.z);
      const { mesher, flushAll } = pool(3);
      const async = new ChunkRenderer(new World(seed), sm, wm, mesher);
      async.radius = 2;
      settleAsync(async, flushAll, s.x, s.z);
      expect(async.loaded).toBe(sync.loaded);
      expect(scenePrint(async)).toEqual(scenePrint(sync));
      expect(async.meshedCount).toBe(sync.meshedCount);
    }
  });
});

describe('maillage en worker : cohérence', () => {
  it('limite les travaux simultanés à la capacité des workers', () => {
    const { mesher, workers } = pool(2);
    const [sm, wm] = mats();
    const r = new ChunkRenderer(new World(42), sm, wm, mesher);
    r.radius = 3;
    const left = r.update(8, 8, 1e9);
    expect(mesher.busy).toBe(mesher.capacity);
    expect(mesher.capacity).toBe(2 * WorkerMesher.PER_WORKER);
    expect(workers.map((w) => w.queue.length)).toEqual([2, 2]); // réparti entre les workers
    expect(left).toBe(r.target); // rien n'est encore construit
  });

  it('un bloc modifié pendant que son tronçon est au worker : le résultat périmé est ignoré', () => {
    const seed = 2026;
    const s = world(seed).gen.spawn;
    const [sm, wm] = mats();
    const { mesher, flushAll } = pool(1);
    const wa = new World(seed);
    const async = new ChunkRenderer(wa, sm, wm, mesher);
    async.radius = 1;
    async.update(s.x, s.z, 1e9); // envoie les premiers tronçons
    const y = wa.surfaceY(Math.floor(s.x), Math.floor(s.z)) + 1;
    wa.set(Math.floor(s.x), y, Math.floor(s.z), B.Brique); // modification pendant le travail
    settleAsync(async, flushAll, s.x, s.z);
    const ws = new World(seed);
    ws.set(Math.floor(s.x), y, Math.floor(s.z), B.Brique);
    const sync = new ChunkRenderer(ws, sm, wm);
    sync.radius = 1;
    settleSync(sync, s.x, s.z);
    expect(scenePrint(async)).toEqual(scenePrint(sync));
  });

  it('un bloc posé est remaillé tout de suite, sans attendre le worker', () => {
    const [sm, wm] = mats();
    const { mesher, flushAll } = pool(1);
    const w = new World(42);
    const r = new ChunkRenderer(w, sm, wm, mesher);
    r.radius = 1;
    settleAsync(r, flushAll, 8, 8);
    const n = r.meshedCount;
    w.set(8, w.surfaceY(8, 8) + 1, 8, B.Pierre);
    r.update(8, 8, 1e9);
    expect(r.meshedCount).toBe(n + 1); // le tronçon du bloc, dans la même image
    expect(mesher.busy).toBeLessThanOrEqual(3); // seuls les voisins (éclairage) partent au worker
  });

  it('s’éloigner pendant que des tronçons sont au worker ne bloque pas le compteur', () => {
    const [sm, wm] = mats();
    const { mesher, flushAll } = pool(1);
    const r = new ChunkRenderer(new World(7), sm, wm, mesher);
    r.radius = 2;
    r.update(8, 8, 1e9);
    r.update(8 + CHUNK * 12, 8, 1e9); // téléportation : les anciens tronçons sont déchargés
    settleAsync(r, flushAll, 8 + CHUNK * 12, 8);
    expect(r.update(8 + CHUNK * 12, 8, 1e9)).toBe(0);
    expect(r.loaded).toBeGreaterThan(0);
  });

  it('un worker en erreur : repli sur le fil principal, les travaux perdus sont refaits', () => {
    const seed = 42;
    const [sm, wm] = mats();
    const { mesher, workers } = pool(2);
    const r = new ChunkRenderer(new World(seed), sm, wm, mesher);
    r.radius = 2;
    r.update(8, 8, 1e9);
    expect(mesher.mode).toBe('worker');
    workers[1].onerror?.(new Error('chargement impossible'));
    expect(mesher.mode).toBe('principal');
    expect(workers.every((w) => w.terminated)).toBe(true);
    settleSync(r, 8, 8);
    const sync = new ChunkRenderer(new World(seed), sm, wm);
    sync.radius = 2;
    settleSync(sync, 8, 8);
    expect(scenePrint(r)).toEqual(scenePrint(sync));
  });

  it('postMessage qui échoue : repli immédiat, le tronçon est quand même construit', () => {
    const w = new FakeWorker();
    w.postMessage = () => { throw new Error('DataCloneError'); };
    const mesher = new WorkerMesher(() => w, 1);
    let got = false;
    mesher.submit(extractRegion(world(42), 0, 0, mesher.takeRegion()), (m) => { got = !!m && meshPrint(m) === GOLDEN['42:0,0']; });
    expect(got).toBe(true);
    expect(mesher.mode).toBe('principal');
  });

  it('les régions reviennent du worker et sont réutilisées (pas d’allocation à chaque tronçon)', () => {
    const { mesher, workers, flushAll } = pool(1);
    const w = workers[0];
    const deliver = w.onmessage!;
    let back: Uint8Array | null = null;
    w.onmessage = (e) => { back = e.data.region; deliver(e); };
    for (let i = 0; i < 6; i++) {
      const reg = mesher.takeRegion();
      if (i > 0) expect(reg).toBe(back); // la région rendue par le worker resert
      mesher.submit(reg, () => {});
      flushAll();
    }
  });

  it('nombre de workers : un cœur laissé au jeu, entre 1 et 2', () => {
    expect(workerCount(undefined)).toBe(1);
    expect(workerCount(1)).toBe(1);
    expect(workerCount(3)).toBe(2);
    expect(workerCount(16)).toBe(2);
  });

  it('sans Worker (tests, vieux navigateurs) le repli synchrone construit tout dans le même appel', () => {
    const m = new SyncMesher();
    let calls = 0;
    m.submit(m.takeRegion(), () => calls++);
    expect(calls).toBe(1);
    expect(m.mode).toBe('principal');
  });
});

describe('auto-contrôle du maillage', () => {
  it('compareWithMain ne trouve aucun écart avec les workers, et détecte un worker qui triche', async () => {
    const regions = golden.slice(0, 4).map((g) => extractRegion(world(g.seed), g.cx, g.cz));
    const { mesher, workers } = pool(2);
    const auto = setInterval(() => workers.forEach((w) => w.flush()), 1);
    try {
      expect(await compareWithMain(mesher, regions)).toBe(0);
      expect(await compareWithMain(new SyncMesher(), regions)).toBe(0);
      const liar = new FakeWorker();
      const real = liar.flush.bind(liar);
      liar.flush = () => { for (const q of liar.queue) q.region[ridx(PAD + 8, HEIGHT - 1, PAD + 8)] = B.Pierre; return real(); };
      const bad = new WorkerMesher(() => liar, 1);
      const t = setInterval(() => liar.flush(), 1);
      // Un bloc ajouté tout en haut du tronçon dans le worker : le maillage diffère.
      expect(await compareWithMain(bad, regions)).toBeGreaterThan(0);
      clearInterval(t);
    } finally { clearInterval(auto); }
  });
});
