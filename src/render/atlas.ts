/** Atlas de textures pixel art 16×16 entièrement procédural (aucun fichier externe). */
import { hash3 } from '../core/rng';
import { TILES } from '../world/blocks';
import { ATLAS_COLS } from './mesher';

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

class Tile {
  d = new Uint8ClampedArray(16 * 16 * 4);
  constructor(readonly seed: number) {}
  r(x: number, y: number, k = 0): number { return hash3(this.seed + k * 7919, x, y, 3); }
  set(x: number, y: number, c: RGB, a = 255): void {
    if (x < 0 || y < 0 || x > 15 || y > 15) return;
    const i = (y * 16 + x) * 4;
    this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a;
  }
  get(x: number, y: number): RGB { const i = (y * 16 + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2]]; }
  /** Remplissage bruité dans une palette (sombre → clair). */
  fill(pal: string[], bias = 0): void {
    const p = pal.map(hex);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = Math.min(0.999, Math.max(0, this.r(x, y) * 0.7 + this.r(x >> 1, y >> 1, 1) * 0.3 + bias));
      this.set(x, y, p[Math.floor(v * p.length)]);
    }
  }
  speck(pal: string[], density: number, k = 2, size = 1): void {
    const p = pal.map(hex);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (this.r(x, y, k) < density) {
        const c = p[Math.floor(this.r(x, y, k + 1) * p.length)];
        for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) this.set(x + dx, y + dy, c);
      }
    }
  }
  /** Amas de minerai (grappes de 2-4 pixels avec reflet). */
  ore(pal: string[], n: number): void {
    const p = pal.map(hex);
    for (let i = 0; i < n; i++) {
      const cx = 2 + Math.floor(this.r(i, 0, 9) * 12), cy = 2 + Math.floor(this.r(i, 1, 9) * 12);
      this.set(cx, cy, p[1]); this.set(cx + 1, cy, p[0]); this.set(cx, cy + 1, p[0]); this.set(cx + 1, cy + 1, p[1]);
      if (this.r(i, 2, 9) < 0.6) this.set(cx - 1, cy, p[1]);
      this.set(cx, cy, p[2]);
    }
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: string): void {
    const cc = hex(c);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, cc);
  }
  shade(x0: number, y0: number, x1: number, y1: number, f: number): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = this.get(x, y);
      this.set(x, y, [c[0] * f, c[1] * f, c[2] * f]);
    }
  }
  clear(): void { this.d.fill(0); }
}

const GRASS = ['#4a8a3c', '#559743', '#5fa34a', '#6aae50'];
const DIRT = ['#6b452c', '#7a5133', '#8a5d3b', '#9a6a44'];
const STONE = ['#6f7079', '#7d7f88', '#8b8d96', '#9a9ca5'];
const SAND = ['#d9bd7c', '#e3c98a', '#ecd59a', '#f3e0ad'];
const WOOD = ['#a8743f', '#b8824a', '#c8955a', '#d4a468'];
const SNOW = ['#dfe8f5', '#e9f0fa', '#f2f6ff', '#ffffff'];
const SANDST = ['#c48a52', '#d09a5e', '#d9a86a', '#e2b679'];
const BASALT = ['#3a3742', '#433f4c', '#4a4653', '#54505e'];

function paint(name: string, t: Tile): void {
  switch (name) {
    case 'herbe_haut': t.fill(GRASS); t.speck(['#78c95a', '#3a7d34'], 0.05); break;
    case 'herbe_cote':
      t.fill(DIRT); t.speck(['#5a3a24', '#b07a50'], 0.06);
      for (let x = 0; x < 16; x++) { const h = 3 + Math.floor(t.r(x, 0, 5) * 3); for (let y = 0; y < h; y++) t.set(x, y, hex(GRASS[Math.floor(t.r(x, y, 6) * 4)])); }
      break;
    case 'terre': t.fill(DIRT); t.speck(['#5a3a24', '#b07a50'], 0.06); break;
    case 'mousse': t.fill(['#2f6b4a', '#3a7d55', '#468f5f', '#56a36a']); t.speck(['#7fe0b0'], 0.03); break;
    case 'mousse_cote':
      t.fill(DIRT);
      for (let x = 0; x < 16; x++) { const h = 3 + Math.floor(t.r(x, 0, 5) * 4); for (let y = 0; y < h; y++) t.set(x, y, hex(['#2f6b4a', '#3a7d55', '#468f5f'][Math.floor(t.r(x, y, 6) * 3)])); }
      break;
    case 'neige': t.fill(SNOW); t.speck(['#cdd9ee'], 0.05); break;
    case 'neige_cote':
      t.fill(DIRT);
      for (let x = 0; x < 16; x++) { const h = 3 + Math.floor(t.r(x, 0, 5) * 3); for (let y = 0; y < h; y++) t.set(x, y, hex(SNOW[1 + Math.floor(t.r(x, y, 6) * 3)])); }
      break;
    case 'pierre': t.fill(STONE); t.speck(['#62636c', '#a9abb3'], 0.05); break;
    case 'socle': t.fill(['#1e1c22', '#2a2730', '#36323d', '#423d4a']); break;
    case 'basalte': t.fill(BASALT); for (let x = 0; x < 16; x += 4) for (let y = 0; y < 16; y++) t.set(x, y, hex('#2d2a33')); break;
    case 'basalte_haut': t.fill(BASALT); t.rect(0, 0, 15, 0, '#2d2a33'); t.rect(0, 0, 0, 15, '#2d2a33'); t.rect(8, 0, 8, 15, '#2d2a33'); t.rect(0, 8, 15, 8, '#2d2a33'); break;
    case 'sable': t.fill(SAND); t.speck(['#c9ab6b', '#fff0c8'], 0.05); break;
    case 'gravier': t.fill(['#6d6762', '#7d7671', '#8f8883', '#a39c96']); t.speck(['#5a5450', '#b8b1ab'], 0.12, 2, 2); break;
    case 'gres': t.fill(SANDST); for (let y = 3; y < 16; y += 5) t.rect(0, y, 15, y, '#b87e48'); break;
    case 'gres_taille':
      t.fill(SANDST, 0.1); t.rect(0, 0, 15, 0, '#f0c891'); t.rect(0, 15, 15, 15, '#a86f3e'); t.rect(0, 0, 0, 15, '#f0c891'); t.rect(15, 0, 15, 15, '#a86f3e');
      t.rect(4, 4, 11, 11, '#c88f56'); t.rect(5, 5, 10, 10, '#dcae72'); break;
    case 'eau': t.fill(['#2f6fb8', '#3779c2', '#3f84cc', '#4a90d6']); t.speck(['#8cc4f0'], 0.04); break;
    case 'glace': t.fill(['#8fcbea', '#9fd6f2', '#b0e0f7', '#c4eafb']); for (let i = 0; i < 6; i++) t.set(3 + i, 10 - i, hex('#e8f8ff')); t.set(11, 4, hex('#ffffff')); break;
    case 'tronc_cote':
      t.fill(['#5e3f22', '#6b4828', '#7a5430', '#875f37']);
      for (let x = 1; x < 16; x += 3) for (let y = 0; y < 16; y++) if (t.r(x, y, 4) < 0.7) t.set(x, y, hex('#4f341c'));
      break;
    case 'tronc_haut':
      t.fill(['#b8824a', '#c8955a']);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (d > 7) t.set(x, y, hex('#6b4828'));
        else if (Math.floor(d) % 3 === 0) t.set(x, y, hex('#a06b3c'));
      }
      break;
    case 'saule_cote': t.fill(['#4a5236', '#545d3d', '#5d6b45', '#6a774f']); for (let x = 2; x < 16; x += 4) t.rect(x, 0, x, 15, '#3c4229'); break;
    case 'saule_haut': t.fill(['#9aa36a', '#a8b077']); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - 7.5, y - 7.5) > 7) t.set(x, y, hex('#4a5236')); break;
    case 'feuilles':
      t.fill(['#2e6e2e', '#387d34', '#43913c', '#52a447']);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (t.r(x, y, 8) < 0.12) t.set(x, y, [0, 0, 0], 0);
      break;
    case 'feuilles_saule':
      t.fill(['#3d6b3a', '#4a7d44', '#5a9152', '#6aa35f']);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (t.r(x, y, 8) < 0.16) t.set(x, y, [0, 0, 0], 0);
      t.speck(['#c4f0a0'], 0.02); break;
    case 'planches':
      t.fill(WOOD);
      for (let y = 3; y < 16; y += 4) t.rect(0, y, 15, y, '#8a5a30');
      for (let y = 0; y < 16; y += 4) { const x = (y * 5) % 16; t.rect(x, y, x, y + 2, '#8a5a30'); }
      break;
    case 'charbon': t.fill(STONE); t.ore(['#1c1b20', '#2c2a30', '#4a4850'], 5); break;
    case 'cuivre': t.fill(STONE); t.ore(['#b05a30', '#d9774a', '#ffb07a'], 5); break;
    case 'fer': t.fill(STONE); t.ore(['#a08f80', '#c9b8a8', '#f4e8dc'], 5); break;
    case 'azurite': t.fill(BASALT); t.ore(['#1f4fc4', '#3f7dff', '#a8d0ff'], 6); break;
    case 'brique':
      t.fill(['#9a4535', '#a84d3b', '#b4553f', '#c06248']);
      for (let y = 3; y < 16; y += 4) t.rect(0, y, 15, y, '#d8cbbb');
      for (let y = 0; y < 16; y += 4) { const o = (y / 4) % 2 ? 4 : 12; t.rect(o, y, o, y + 2, '#d8cbbb'); }
      break;
    case 'pierre_taillee':
      t.fill(['#959aa5', '#a3a6b0', '#b0b3bd']); t.rect(0, 0, 15, 0, '#c8cbd4'); t.rect(0, 0, 0, 15, '#c8cbd4');
      t.rect(0, 15, 15, 15, '#6f7380'); t.rect(15, 0, 15, 15, '#6f7380'); t.rect(0, 7, 15, 7, '#7d818d'); t.rect(7, 0, 7, 7, '#7d818d'); t.rect(11, 8, 11, 15, '#7d818d');
      break;
    case 'verre':
      t.clear(); t.rect(0, 0, 15, 0, '#e8f6ff'); t.rect(0, 15, 15, 15, '#9cc4dc'); t.rect(0, 0, 0, 15, '#e8f6ff'); t.rect(15, 0, 15, 15, '#9cc4dc');
      for (let i = 0; i < 4; i++) t.set(3 + i, 6 - i, hex('#ffffff'));
      break;
    case 'lanterne':
      t.clear(); t.rect(4, 2, 11, 2, '#3a3440'); t.rect(3, 3, 12, 13, '#3a3440'); t.rect(4, 4, 11, 12, '#ffcf5a'); t.rect(6, 6, 9, 10, '#fff4c2');
      t.rect(7, 0, 8, 1, '#3a3440'); t.rect(3, 14, 12, 14, '#3a3440'); t.rect(4, 8, 11, 8, '#3a3440'); break;
    case 'etabli_haut':
      t.fill(WOOD); t.rect(0, 0, 15, 1, '#7a5430'); t.rect(0, 14, 15, 15, '#7a5430'); t.rect(2, 4, 7, 5, '#8d8f98'); t.rect(9, 7, 10, 12, '#5e3f22'); t.rect(8, 6, 11, 7, '#8d8f98'); break;
    case 'etabli_cote':
      t.fill(WOOD); t.rect(0, 0, 15, 2, '#7a5430'); t.rect(1, 3, 2, 15, '#6b4828'); t.rect(13, 3, 14, 15, '#6b4828'); t.rect(4, 6, 11, 9, '#5e3f22'); t.rect(5, 7, 6, 8, '#c9b8a8'); break;
    case 'four_haut': t.fill(STONE, 0.1); t.rect(3, 3, 12, 12, '#55525a'); break;
    case 'four_cote':
      t.fill(STONE); t.rect(3, 6, 12, 14, '#2c2a30'); t.rect(4, 10, 11, 13, '#ff8a3a'); t.rect(5, 11, 10, 12, '#ffd27a'); t.rect(2, 5, 13, 5, '#5a5860'); break;
    case 'champignon':
      t.clear(); t.rect(7, 9, 8, 15, '#d8f0e8'); t.rect(3, 5, 12, 8, '#2ee8b0'); t.rect(5, 4, 10, 4, '#2ee8b0'); t.set(5, 6, hex('#d0fff0')); t.set(9, 5, hex('#d0fff0')); t.set(11, 7, hex('#d0fff0'));
      t.rect(2, 8, 13, 8, '#1aa07a'); break;
    case 'fleur':
      t.clear(); t.rect(7, 7, 7, 15, '#3f8a3a'); t.set(6, 11, hex('#4f9e3f')); t.set(5, 10, hex('#4f9e3f')); t.set(8, 12, hex('#4f9e3f'));
      t.rect(5, 3, 9, 6, '#e8453c'); t.rect(6, 2, 8, 7, '#e8453c'); t.rect(6, 4, 8, 5, '#2c1a1a'); t.set(5, 3, hex('#ff7a6a')); break;
    case 'fleur_bleue':
      t.clear(); t.rect(7, 7, 7, 15, '#3f7a5a'); t.set(8, 11, hex('#4f9e6f'));
      t.rect(5, 3, 9, 6, '#7fb0ff'); t.rect(6, 2, 8, 7, '#7fb0ff'); t.rect(7, 4, 7, 5, '#ffffff'); t.set(9, 3, hex('#c8deff')); break;
    case 'herbe_haute':
      t.clear();
      for (let i = 0; i < 9; i++) { const x = 1 + Math.floor(t.r(i, 3, 2) * 14); const h = 5 + Math.floor(t.r(i, 4, 2) * 9); for (let y = 15; y > 15 - h; y--) t.set(x + (y < 15 - h / 2 && i % 2 ? 1 : 0), y, hex(GRASS[(i + y) % 4])); }
      break;
    case 'buisson':
      t.clear(); t.rect(2, 6, 13, 15, '#2e6e2e'); t.rect(4, 4, 11, 6, '#387d34'); t.speck(['#43913c'], 0.3);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (y < 4 || ((x < 2 || x > 13) && y < 8)) t.set(x, y, [0, 0, 0], 0);
      for (const [x, y] of [[4, 8], [9, 7], [11, 11], [6, 12], [3, 13]]) { t.set(x, y, hex('#d6336c')); t.set(x + 1, y, hex('#ff6b9a')); }
      break;
    case 'cactus_cote':
      t.fill(['#3a7d34', '#438f3c', '#4f9a43']); t.rect(0, 0, 0, 15, '#2c5e28'); t.rect(15, 0, 15, 15, '#2c5e28');
      for (let y = 1; y < 16; y += 4) { t.set(3, y, hex('#f0e8c0')); t.set(12, y + 2, hex('#f0e8c0')); } break;
    case 'cactus_haut': t.fill(['#4f9a43', '#5aa84c']); t.rect(0, 0, 15, 0, '#2c5e28'); t.rect(0, 15, 15, 15, '#2c5e28'); t.rect(7, 7, 8, 8, '#f0e8c0'); break;
    case 'autel_haut':
      t.fill(['#959aa5', '#a3a6b0']); t.rect(2, 2, 13, 13, '#5a4a7a'); t.rect(4, 4, 11, 11, '#3a2f55');
      for (let i = 0; i < 4; i++) { t.set(7 + (i % 2), 5 + i, hex('#ffd27a')); t.set(5 + i, 7 + (i % 2), hex('#ffd27a')); } break;
    case 'autel_cote':
      t.fill(['#959aa5', '#a3a6b0']); t.rect(0, 0, 15, 1, '#c8cbd4'); t.rect(3, 4, 12, 12, '#5a4a7a'); t.rect(7, 5, 8, 11, '#ffd27a'); t.rect(5, 8, 10, 8, '#ffd27a'); break;
    case 'phare':
      t.fill(['#ffe9a8', '#fff2c8', '#ffffff']); t.rect(0, 0, 15, 0, '#ffd27a'); t.rect(0, 15, 15, 15, '#ffd27a'); t.rect(0, 0, 0, 15, '#ffd27a'); t.rect(15, 0, 15, 15, '#ffd27a'); break;
    case 'coffre_cote': t.fill(WOOD); t.rect(0, 5, 15, 6, '#5e3f22'); t.rect(6, 4, 9, 8, '#c9b8a8'); t.rect(7, 6, 8, 7, '#3a3440'); break;
    case 'coffre_haut': t.fill(WOOD); t.rect(0, 0, 15, 0, '#5e3f22'); t.rect(0, 15, 15, 15, '#5e3f22'); break;
    // ——— Acte II ———
    case 'labour':
      t.fill(['#4f3220', '#5a3a24', '#6b452c', '#74492e']);
      for (let y = 1; y < 16; y += 4) { t.rect(0, y, 15, y, '#3a2416'); t.rect(0, y + 1, 15, y + 1, '#8a5d3b'); }
      break;
    case 'ble_0': case 'ble_1': case 'ble_2': case 'ble_3': {
      t.clear();
      const st = Number(name.slice(4));
      const h = 4 + st * 3, stem = st === 3 ? '#c9a23a' : st === 2 ? '#8fbf3a' : '#5fa34a';
      for (let i = 0; i < 6; i++) {
        const x = 1 + i * 2 + (i % 2);
        const hh = h - Math.floor(t.r(i, 5, 3) * 3);
        for (let y = 15; y > 15 - hh; y--) t.set(x, y, hex(stem));
        if (st >= 2) { t.rect(x, 15 - hh, x, 15 - hh + 2, st === 3 ? '#f0cf5a' : '#b5d65a'); t.set(x + 1, 16 - hh, hex(st === 3 ? '#e0b440' : '#a0c850')); }
      }
      break;
    }
    case 'abyssale': t.fill(['#1d1a2b', '#252136', '#2d2840', '#36304b']); t.speck(['#4a3f6b', '#141220'], 0.07); break;
    case 'abyssite': t.fill(['#1d1a2b', '#252136', '#2d2840']); t.ore(['#7a2bd6', '#c26bff', '#f3d6ff'], 6); break;
    case 'lumimousse': t.fill(['#1f5a5a', '#24706a', '#2e8a7a', '#3aa58a']); t.speck(['#9affe0', '#e0fff5'], 0.08); break;
    case 'lumimousse_cote':
      t.fill(['#1d1a2b', '#252136', '#2d2840']);
      for (let x = 0; x < 16; x++) { const hh = 2 + Math.floor(t.r(x, 0, 5) * 4); for (let y = 0; y < hh; y++) t.set(x, y, hex(['#24706a', '#2e8a7a', '#3aa58a'][Math.floor(t.r(x, y, 6) * 3)])); }
      t.speck(['#9affe0'], 0.03); break;
    case 'nuagine': t.fill(['#d8e2f5', '#e4ecfa', '#eef3ff', '#ffffff']); t.speck(['#c4d2ee'], 0.06, 2, 2); break;
    case 'celeste_haut': t.fill(['#6fc2b0', '#7fd0bc', '#8fdcc6', '#a4e8d4']); t.speck(['#fff6c8', '#ffffff'], 0.04); break;
    case 'celeste_cote':
      t.fill(['#d8e2f5', '#e4ecfa', '#eef3ff']);
      for (let x = 0; x < 16; x++) { const hh = 3 + Math.floor(t.r(x, 0, 5) * 3); for (let y = 0; y < hh; y++) t.set(x, y, hex(['#6fc2b0', '#7fd0bc', '#8fdcc6'][Math.floor(t.r(x, y, 6) * 3)])); }
      break;
    case 'astrelite': t.fill(['#d8e2f5', '#e4ecfa', '#c8d4ee']); t.ore(['#d69a1a', '#ffd04a', '#fff8d0'], 6); break;
    case 'laine':
      t.fill(['#e8e0f0', '#efe8f6', '#f6f0fb', '#ffffff']);
      for (let y = 0; y < 16; y += 3) for (let x = (y % 2) * 2; x < 16; x += 4) t.set(x, y, hex('#d2c6e2'));
      break;
    default: t.fill(['#ff00ff', '#000000']);
  }
}

export interface Atlas { canvas: HTMLCanvasElement; tile: (name: string) => HTMLCanvasElement }

export function buildAtlas(): Atlas {
  const size = ATLAS_COLS * 16;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const tiles = new Map<string, HTMLCanvasElement>();
  TILES.forEach((name, i) => {
    const t = new Tile(i * 1013 + 17);
    paint(name, t);
    const img = new ImageData(t.d, 16, 16);
    ctx.putImageData(img, (i % ATLAS_COLS) * 16, Math.floor(i / ATLAS_COLS) * 16);
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    c.getContext('2d')!.putImageData(img, 0, 0);
    tiles.set(name, c);
  });
  return { canvas, tile: (n) => tiles.get(n) ?? tiles.values().next().value! };
}
