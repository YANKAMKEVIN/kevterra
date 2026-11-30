/**
 * Génération des tronçons dans les workers : les blocs doivent être identiques, octet pour octet,
 * à ceux générés sur le fil principal (les sauvegardes ne stockent que les modifications du
 * joueur : un terrain différent les corromprait). Le fil principal ne génère plus rien pendant
 * le chargement, et tout repasse proprement sur le fil principal si un worker tombe.
 */
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ChunkRenderer } from '../src/render/chunks';
import { GenRequest, responseTransfer, runGenJob } from '../src/render/meshJob';
import { SyncMesher, WorkerMesher, compareGeneration } from '../src/render/meshService';
import { B } from '../src/world/blocks';
import { CHUNK, CHUNK_VOL, idx } from '../src/world/constants';
import { World } from '../src/world/world';
import { FakeWorker, pool } from './fake-worker';

const mats = () => [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ transparent: true })] as const;
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const settle = (r: ChunkRenderer, flushAll: () => number, x: number, z: number) => {
  for (let n = 0; n < 600; n++) { const left = r.update(x, z, 1e9); flushAll(); if (left === 0 && r.update(x, z, 1e9) === 0) return; }
  throw new Error('le chargement ne se termine pas');
};
/** Géométrie affichée, tronçon par tronçon (nombre d'indices et somme des positions). */
const scene = (r: ChunkRenderer) => r.group.children.map((o) => {
  const g = (o as THREE.Mesh).geometry;
  const pos = g.getAttribute('position').array as Float32Array;
  let s = 0;
  for (let i = 0; i < pos.length; i++) s += pos[i] * ((i % 7) + 1);
  return `${o.position.x},${o.position.z}:${g.getIndex()!.count}:${s.toFixed(1)}`;
}).sort();

describe('génération en worker : identique au fil principal', () => {
  it('après aller-retour postMessage avec transfert, les blocs sont ceux du fil principal (4 graines)', () => {
    for (const seed of [42, 2026, 7, 123456789]) {
      const w = new World(seed);
      const s = w.gen.spawn;
      const scx = Math.floor(s.x / CHUNK), scz = Math.floor(s.z / CHUNK);
      for (const [dx, dz] of [[0, 0], [1, -1], [-3, 2], [5, 5]]) {
        const req: GenRequest = structuredClone({ kind: 'gen' as const, id: 1, seed, cx: scx + dx, cz: scz + dz });
        const res = runGenJob(req);
        const back = structuredClone(res, { transfer: responseTransfer(res) });
        expect(res.blocks.byteLength).toBe(0); // transféré, pas copié
        expect(same(back.blocks, w.gen.generate(scx + dx, scz + dz)), `${seed}:${dx},${dz}`).toBe(true);
      }
    }
  });

  it('le générateur gardé par le worker suit la graine demandée (A, B puis A)', () => {
    const a = new World(11).gen, b = new World(12).gen;
    const job = (seed: number) => runGenJob({ kind: 'gen', id: 0, seed, cx: 2, cz: -1 }).blocks;
    expect(same(job(11), a.generate(2, -1))).toBe(true);
    expect(same(job(12), b.generate(2, -1))).toBe(true);
    expect(same(job(11), a.generate(2, -1))).toBe(true);
    expect(same(a.generate(2, -1), b.generate(2, -1))).toBe(false);
  });

  it('avec les workers, le fil principal ne génère aucun tronçon et la scène est la même', () => {
    for (const seed of [42, 7]) {
      const [sm, wm] = mats();
      const ws = new World(seed);
      const s = ws.gen.spawn;
      const sync = new ChunkRenderer(ws, sm, wm);
      sync.radius = 2;
      for (let n = 0; n < 200 && sync.update(s.x, s.z, 1e9) > 0; n++);
      const wa = new World(seed);
      const spy = vi.spyOn(wa.gen, 'generate');
      const { mesher, flushAll } = pool(2);
      const async = new ChunkRenderer(wa, sm, wm, mesher);
      async.radius = 2;
      settle(async, flushAll, s.x, s.z);
      expect(spy).not.toHaveBeenCalled();
      expect(wa.chunks.size).toBe(ws.chunks.size);
      expect(scene(async)).toEqual(scene(sync));
    }
  });

  it('la file de génération reste courte (priorité aux tronçons proches)', () => {
    const { mesher, workers } = pool(2);
    const [sm, wm] = mats();
    const r = new ChunkRenderer(new World(42), sm, wm, mesher);
    r.radius = 6;
    for (let i = 0; i < 5; i++) r.update(8, 8, 1e9);
    expect(mesher.genBusy).toBeGreaterThan(0);
    expect(mesher.genBusy).toBeLessThanOrEqual(mesher.capacity * 2);
    // Les premiers demandés sont le tronçon du joueur et ses voisins.
    const first = workers.flatMap((w) => w.queue).filter((q) => q.kind === 'gen').map((q) => q.kind === 'gen' ? `${q.cx},${q.cz}` : '');
    expect(first).toContain('0,0');
  });
});

describe('monde : tronçon fourni par un worker', () => {
  it('provide applique les modifications du joueur, refuse un doublon ou une taille fausse', () => {
    const w = new World(42);
    w.edits.set('3,4', new Map([[idx(1, 40, 1), B.Brique]]));
    const blocks = w.gen.generate(3, 4);
    expect(w.provide(3, 4, blocks)).toBe(true);
    expect(w.get(3 * CHUNK + 1, 40, 4 * CHUNK + 1)).toBe(B.Brique);
    expect(w.provide(3, 4, new Uint8Array(CHUNK_VOL))).toBe(false); // déjà là : rien ne change
    expect(w.get(3 * CHUNK + 1, 40, 4 * CHUNK + 1)).toBe(B.Brique);
    expect(w.provide(9, 9, new Uint8Array(10))).toBe(false);
    expect(w.hasChunk(9, 9)).toBe(false);
  });

  it('un bloc posé pendant que son tronçon est au worker : la génération tardive n’efface rien', () => {
    const { mesher, flushAll } = pool(1);
    const [sm, wm] = mats();
    const w = new World(2026);
    const r = new ChunkRenderer(w, sm, wm, mesher);
    r.radius = 1;
    r.update(8, 8, 1e9); // demande la génération du voisinage
    const y = w.surfaceY(8, 8) + 1; // génère (0,0) sur le fil principal
    w.set(8, y, 8, B.Brique);
    settle(r, flushAll, 8, 8);
    expect(w.get(8, y, 8)).toBe(B.Brique);
  });

  it('clear pendant une génération : le résultat tardif sert quand même au monde, sans dérégler le chargement', () => {
    const { mesher, flushAll } = pool(1);
    const [sm, wm] = mats();
    const w = new World(7);
    const r = new ChunkRenderer(w, sm, wm, mesher);
    r.radius = 1;
    r.update(8, 8, 1e9);
    r.clear();
    flushAll();
    expect(w.chunks.size).toBeGreaterThan(0);
    settle(r, flushAll, 8, 8);
    expect(r.update(8, 8, 1e9)).toBe(0);
  });
});

describe('génération en worker : repli', () => {
  it('un worker qui tombe pendant la génération : tout est refait sur le fil principal, à l’identique', () => {
    const seed = 42;
    const [sm, wm] = mats();
    const { mesher, workers } = pool(2);
    const w = new World(seed);
    const r = new ChunkRenderer(w, sm, wm, mesher);
    r.radius = 2;
    r.update(8, 8, 1e9);
    expect(mesher.genBusy).toBeGreaterThan(0);
    workers[0].onerror?.(new Error('worker arrêté'));
    expect(mesher.canGenerate).toBe(false);
    expect(mesher.genBusy).toBe(0);
    for (let n = 0; n < 200 && r.update(8, 8, 1e9) > 0; n++);
    const ref = new ChunkRenderer(new World(seed), sm, wm);
    ref.radius = 2;
    for (let n = 0; n < 200 && ref.update(8, 8, 1e9) > 0; n++);
    expect(scene(r)).toEqual(scene(ref));
  });

  it('postMessage refusé pour une génération : repli immédiat, réponse nulle', () => {
    const fw = new FakeWorker();
    fw.postMessage = () => { throw new Error('DataCloneError'); };
    const m = new WorkerMesher(() => fw, 1);
    let got: Uint8Array | null | undefined;
    m.generate(42, 0, 0, (b) => { got = b; });
    expect(got).toBeNull();
    expect(m.mode).toBe('principal');
  });

  it('sans worker, la génération n’est pas déportée et le chargement marche comme avant', () => {
    const m = new SyncMesher();
    expect(m.canGenerate).toBe(false);
    let got: Uint8Array | null | undefined;
    m.generate(42, 0, 0, (b) => { got = b; });
    expect(got).toBeNull();
  });
});

describe('auto-contrôle de la génération', () => {
  it('compareGeneration : aucun écart avec les workers, -1 sans worker, détecte un worker qui triche', async () => {
    const gen = new World(42).gen;
    const coords: [number, number][] = [[0, 0], [1, 2], [-2, -1]];
    const { mesher, workers } = pool(2);
    const auto = setInterval(() => workers.forEach((w) => w.flush()), 1);
    try {
      expect(await compareGeneration(mesher, gen, coords)).toBe(0);
      expect(await compareGeneration(new SyncMesher(), gen, coords)).toBe(-1);
      const liar = new FakeWorker();
      const real = liar.flush.bind(liar);
      const bad = new WorkerMesher(() => liar, 1);
      const deliver = liar.onmessage!;
      liar.onmessage = (e) => { if (e.data.kind === 'gen') e.data.blocks[idx(3, 1, 3)] = B.Brique; deliver(e); };
      const t = setInterval(() => real(), 1);
      expect(await compareGeneration(bad, gen, coords)).toBe(coords.length);
      clearInterval(t);
    } finally { clearInterval(auto); }
  });
});
