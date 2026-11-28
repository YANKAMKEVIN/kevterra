import { describe, expect, it } from 'vitest';
import { seedFromText } from '../src/core/rng';
import { checksum } from '../src/save/codec';
import { BLOCK_COUNT, B } from '../src/world/blocks';
import { CHUNK, HEIGHT, idx } from '../src/world/constants';
import { Generator } from '../src/world/generator';
import { Terrain } from '../src/world/terrain';
import { Game, emptyInput } from '../src/game/game';
import { collides } from '../src/game/physics';
import { World } from '../src/world/world';

const fingerprint = (c: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < c.length; i++) s += String.fromCharCode(c[i] + 40);
  return checksum(s);
};
const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));

/**
 * Empreintes figées : la sauvegarde ne stocke que les modifications du joueur et
 * régénère le reste depuis la graine. Si ces empreintes changent, TOUTES les
 * sauvegardes existantes seraient corrompues (blocs décalés) : il faut alors une
 * migration, pas une mise à jour aveugle de ce test.
 */
const GOLDEN: Record<number, { chunks: string[]; spawn: { x: number; y: number; z: number }; firstSite: { x: number; y: number; z: number } }> = {
  42: { chunks: ['b8555da3', '7dcba2ac', '75b077c9'], spawn: { x: 0, y: 35, z: 0 }, firstSite: { x: 23, y: 44, z: 27 } },
  7: { chunks: ['be55032b', '90ffa038', 'cf6bcadd'], spawn: { x: 15, y: 33, z: 46 }, firstSite: { x: -54, y: 35, z: -27 } },
  2026: { chunks: ['cb73dfa3', '2bd72d9a', 'f7e55b85'], spawn: { x: -40, y: 43, z: -5 }, firstSite: { x: -60, y: 43, z: -53 } },
};
const GOLDEN_CHUNKS: [number, number][] = [[0, 0], [3, -2], [-5, 9]];

describe('génération : déterminisme par graine', () => {
  for (const [seed, g] of Object.entries(GOLDEN)) {
    it(`le monde de la graine ${seed} n’a pas changé (compatibilité des sauvegardes)`, () => {
      const gen = new Generator(Number(seed));
      expect(GOLDEN_CHUNKS.map(([cx, cz]) => fingerprint(gen.generate(cx, cz)))).toEqual(g.chunks);
      expect(gen.spawn).toEqual(g.spawn);
      expect(gen.sites[0]).toEqual(g.firstSite);
    });
  }
  it('l’ordre de génération des tronçons ne change rien (caches internes)', () => {
    const a = new Generator(99), b = new Generator(99);
    const order = [[0, 0], [5, 5], [-3, 2], [1, -7]];
    const ra = order.map(([x, z]) => a.generate(x, z));
    const rb = [...order].reverse().map(([x, z]) => b.generate(x, z)).reverse();
    ra.forEach((c, i) => expect(same(c, rb[i])).toBe(true));
  });
  it('générer deux fois le même tronçon donne le même résultat', () => {
    const g = new Generator(5);
    expect(same(g.generate(-2, 4), g.generate(-2, 4))).toBe(true);
  });
  it('des graines différentes donnent des mondes différents', () => {
    const prints = new Set([1, 2, 3, 4, 5].map((s) => fingerprint(new Generator(s).generate(0, 0))));
    expect(prints.size).toBe(5);
  });
  it('les graines texte sont stables (même texte, même monde)', () => {
    const a = new Generator(seedFromText('Kevterra')), b = new Generator(seedFromText('Kevterra'));
    expect(same(a.generate(1, 1), b.generate(1, 1))).toBe(true);
    expect(a.spawn).toEqual(b.spawn);
  });
  it('une colonne de terrain ne dépend pas du cache', () => {
    const warm = new Terrain(11);
    for (let i = 0; i < 500; i++) warm.column(i * 3, -i * 7);
    const cold = new Terrain(11);
    for (const [x, z] of [[0, 0], [-300, 120], [999, -999], [17, 42]]) expect(warm.column(x, z)).toEqual(cold.column(x, z));
  });
  it('décharger puis recharger un tronçon le régénère à l’identique', () => {
    const w = new World(31);
    const before = w.getChunk(2, 2).blocks.slice();
    w.unloadFar(1e6, 1e6, 1);
    expect(same(w.getChunk(2, 2).blocks, before)).toBe(true);
  });
});

describe('génération : invariants', () => {
  const gen = new Generator(1234);
  const chunks = [[0, 0], [-1, -1], [7, -3], [-12, 20]].map(([cx, cz]) => gen.generate(cx, cz));
  it('ne produit que des blocs connus', () => {
    for (const c of chunks) for (const b of c) expect(b).toBeLessThan(BLOCK_COUNT);
  });
  it('la hauteur de terrain reste dans le monde', () => {
    const t = gen.terrain;
    for (let i = 0; i < 400; i++) {
      const h = t.column(i * 13 - 2000, i * 29 - 3000).h;
      expect(h).toBeGreaterThan(1);
      expect(h).toBeLessThan(HEIGHT - 4);
    }
  });
  it('le haut du monde est vide au-dessus du relief (hors îles du ciel)', () => {
    const c = gen.generate(-12, 20);
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) expect(c[idx(x, HEIGHT - 1, z)]).toBe(B.Air);
  });
  it('les tronçons voisins se raccordent : le monde lit la même chose que le générateur, en négatif aussi', () => {
    const w = new World(1234);
    const c = gen.generate(-1, -1);
    for (const [x, y, z] of [[0, 20, 0], [15, 33, 15], [7, 40, 0], [0, 10, 15]]) {
      expect(w.get(-CHUNK + x, y, -CHUNK + z)).toBe(c[idx(x, y, z)]);
    }
  });
  it('les biomes sont variés à l’échelle de l’archipel', () => {
    const seen = new Set<number>();
    for (let x = -1200; x <= 1200; x += 60) for (let z = -1200; z <= 1200; z += 60) seen.add(gen.terrain.column(x, z).biome);
    expect(seen.size).toBeGreaterThanOrEqual(5);
  });
  it('les arbres ont des troncs posés sur le sol', () => {
    let trunks = 0;
    for (const c of chunks) for (let i = 0; i < c.length; i++) {
      if (c[i] !== B.Tronc) continue;
      const y = Math.floor(i / (CHUNK * CHUNK));
      const below = c[i - CHUNK * CHUNK];
      if (y > 0 && below !== B.Tronc) { trunks++; expect(below).not.toBe(B.Air); }
    }
    expect(trunks).toBeGreaterThan(0);
  });
});

describe('apparition du joueur', () => {
  it('ne l’emprisonne jamais dans le feuillage (bogue : 1 graine sur 4 bloquait le joueur au départ)', () => {
    for (let s = 0; s < 120; s++) {
      const g = new Game(s * 7919 + 13);
      expect(collides(g.world, g.body.x, g.body.y, g.body.z), `graine ${s * 7919 + 13}`).toBe(false);
    }
  });
  it('graine « fumee » (cas réel) : le joueur peut marcher dès le départ', () => {
    const g = new Game(seedFromText('fumee'));
    for (let i = 0; i < 120; i++) { const inp = emptyInput(); inp.forward = 1; inp.yaw = Math.floor(i / 30) * Math.PI / 2; g.tick(1 / 60, inp); }
    expect(g.stats.distance ?? 0).toBeGreaterThan(0.5);
  });
  it('la réapparition après un évanouissement ne l’emprisonne pas non plus', () => {
    const g = new Game(seedFromText('fumee'));
    g.teleport(500.5, 80, 500.5);
    g.hurt(100);
    expect(collides(g.world, g.body.x, g.body.y, g.body.z)).toBe(false);
  });
});
