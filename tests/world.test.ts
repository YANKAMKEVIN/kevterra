import { describe, expect, it } from 'vitest';
import { Noise } from '../src/core/noise';
import { seedFromText, mulberry32 } from '../src/core/rng';
import { Biome } from '../src/world/biomes';
import { B, BLOCKS, TILES, BLOCK_COUNT } from '../src/world/blocks';
import { CHUNK, HEIGHT, SEA, idx } from '../src/world/constants';
import { Generator } from '../src/world/generator';
import { World } from '../src/world/world';

describe('aléatoire et bruit', () => {
  it('est déterministe pour une même graine', () => {
    const a = mulberry32(7), b = mulberry32(7);
    for (let i = 0; i < 10; i++) expect(a()).toBe(b());
    expect(new Noise(3).noise2(1.3, 4.2)).toBe(new Noise(3).noise2(1.3, 4.2));
    expect(new Noise(3).noise2(1.3, 4.2)).not.toBe(new Noise(4).noise2(1.3, 4.2));
  });
  it('reste borné', () => {
    const n = new Noise(9);
    for (let i = 0; i < 2000; i++) {
      const v = n.noise3(i * 0.37, i * 0.11, i * 0.73);
      expect(Math.abs(v)).toBeLessThanOrEqual(1.01);
    }
  });
  it('convertit les graines texte', () => {
    expect(seedFromText('123')).toBe(123);
    expect(seedFromText('kevin')).toBe(seedFromText(' kevin '));
    expect(seedFromText('kevin')).not.toBe(seedFromText('kevim'));
  });
});

describe('registre des blocs', () => {
  it('a des identifiants contigus et des textures', () => {
    BLOCKS.forEach((b, i) => expect(b.id).toBe(i));
    expect(BLOCK_COUNT).toBeLessThan(256);
    expect(TILES.length).toBeLessThanOrEqual(256);
  });
});

describe('génération', () => {
  const gen = new Generator(42);
  it('produit les mêmes blocs pour la même graine', () => {
    const a = gen.generate(2, -3), b = new Generator(42).generate(2, -3);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
  it('pose un socle incassable au fond', () => {
    const c = gen.generate(0, 0);
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) expect(c[idx(x, 0, z)]).toBe(B.Socle);
  });
  it('remplit la mer jusqu’au niveau de la mer', () => {
    let water = 0;
    for (let cx = -6; cx < 6; cx++) { const c = gen.generate(cx, 4); for (let i = 0; i < c.length; i++) if (c[i] === B.Eau) { water++; expect(Math.floor(i / (CHUNK * CHUNK))).toBeLessThanOrEqual(SEA); } }
    expect(water).toBeGreaterThan(0);
  });
  it('place cinq autels dans les bons biomes, et le sixième sur une île du ciel', () => {
    for (const seed of [1, 42, 1234]) {
      const g = new Generator(seed);
      expect(g.sites).toHaveLength(6);
      const want = [Biome.Prairie, Biome.Desert, Biome.Toundra, Biome.Marais, Biome.Montagnes];
      g.sites.slice(0, 5).forEach((s, i) => expect(g.terrain.column(s.x, s.z).biome).toBe(want[i]));
      const sky = g.sites[5];
      expect(sky.y).toBeGreaterThan(70);
      expect(g.terrain.column(sky.x, sky.z).h).toBeLessThan(sky.y - 15);
      for (const s of g.sites) {
        const w = new World(seed);
        expect(w.get(s.x, s.y + 2, s.z)).toBe(B.Autel);
        expect(w.get(s.x, s.y + 3, s.z)).toBe(B.Air);
      }
    }
  });
  it('contient du minerai à chaque profondeur attendue', () => {
    const counts = new Map<number, number>();
    for (let cx = 0; cx < 4; cx++) for (let cz = 0; cz < 4; cz++) {
      const c = gen.generate(cx, cz);
      for (let i = 0; i < c.length; i++) counts.set(c[i], (counts.get(c[i]) ?? 0) + 1);
    }
    for (const ore of [B.Charbon, B.Cuivre, B.Fer, B.Azurite]) expect(counts.get(ore) ?? 0).toBeGreaterThan(5);
  });
  it('fait apparaître le joueur sur la terre ferme', () => {
    const s = gen.spawn;
    expect(s.y).toBeGreaterThan(SEA);
    expect(s.y).toBeLessThan(HEIGHT);
  });
});

describe('monde', () => {
  it('enregistre les modifications et les réapplique après déchargement', () => {
    const w = new World(5);
    w.set(3, 50, 3, B.Brique);
    expect(w.get(3, 50, 3)).toBe(B.Brique);
    w.unloadFar(10000, 10000, 1);
    expect(w.chunks.size).toBe(0);
    expect(w.get(3, 50, 3)).toBe(B.Brique);
  });
  it('signale les changements aux abonnés', () => {
    const w = new World(5);
    const seen: number[][] = [];
    w.onChange((x, y, z) => seen.push([x, y, z]));
    w.set(-1, 40, -17, B.Verre);
    w.set(-1, 40, -17, B.Verre);
    expect(seen).toEqual([[-1, 40, -17]]);
  });
});
