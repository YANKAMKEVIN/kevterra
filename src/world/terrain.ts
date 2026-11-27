/** Fonctions de terrain par colonne : hauteur et biome (sans générer de blocs). */
import { Noise } from '../core/noise';
import { Biome } from './biomes';
import { SEA } from './constants';

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Column { h: number; biome: Biome }

export class Terrain {
  readonly n: Noise;
  readonly n2: Noise;
  private cache = new Map<number, Column>();

  constructor(readonly seed: number) {
    this.n = new Noise(seed);
    this.n2 = new Noise(seed ^ 0x9e3779b9);
  }

  column(x: number, z: number): Column {
    const k = (x + 32768) * 65536 + (z + 32768);
    const c = this.cache.get(k);
    if (c) return c;
    const r = this.compute(x, z);
    if (this.cache.size > 200000) this.cache.clear();
    this.cache.set(k, r);
    return r;
  }

  private compute(x: number, z: number): Column {
    const n = this.n, n2 = this.n2;
    const cont = n.fbm2(x / 520, z / 520, 3);
    const temp = n2.fbm2(x / 380 + 71, z / 380 - 13, 2);
    const humid = n2.fbm2(x / 300 - 211, z / 300 + 97, 2);
    const m = n.fbm2(x / 260 + 300, z / 260 - 170, 3);
    const mf = smooth(0.22, 0.55, m);
    let h = 34 + cont * 7 + n.fbm2(x / 90, z / 90, 4) * 5 + n.noise2(x / 23, z / 23) * 1.3;
    // Continent : océans là où cont est très bas.
    h -= smooth(-0.35, -0.6, cont) * 14;
    // Montagnes à crêtes.
    const ridge = 1 - Math.abs(n2.fbm2(x / 70, z / 70, 3));
    h += mf * (22 + ridge * ridge * 30);
    const marsh = smooth(0.22, 0.4, humid) * (1 - mf) * smooth(-0.15, 0.1, temp);
    h = h * (1 - marsh) + (SEA + 0.4 + n.noise2(x / 12, z / 12) * 1.1) * marsh;
    const desert = smooth(0.2, 0.38, temp) * smooth(0.05, -0.15, humid) * (1 - mf);
    h += desert * Math.abs(n.noise2(x / 18, z / 30)) * 3.5;
    const hi = Math.floor(h);

    let biome: Biome;
    if (hi < SEA - 1 && marsh < 0.5) biome = Biome.Ocean;
    else if (mf > 0.45) biome = Biome.Montagnes;
    else if (temp < -0.22) biome = Biome.Toundra;
    else if (desert > 0.5) biome = Biome.Desert;
    else if (marsh > 0.5) biome = Biome.Marais;
    else if (humid > 0.02 || n.noise2(x / 60, z / 60) > 0.45) biome = Biome.Foret;
    else biome = Biome.Prairie;
    return { h: Math.max(4, Math.min(88, hi)), biome };
  }
}
