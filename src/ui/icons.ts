/** Icônes d'objets : petits cubes isométriques pour les blocs, pixel art pour le reste. */
import { item } from '../game/items';
import { BLOCKS } from '../world/blocks';
import { Atlas } from '../render/atlas';

const cache = new Map<string, string>();
let atlasRef: Atlas | null = null;
export function initIcons(a: Atlas): void { atlasRef = a; cache.clear(); }

const SIZE = 48;

function cube(top: HTMLCanvasElement, side: HTMLCanvasElement, flat: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  if (flat) { g.drawImage(side, 8, 8, 32, 32); return c; }
  const s = 16, k = 1.25;
  // Haut
  g.save(); g.translate(24, 6); g.scale(k, k * 0.5); g.rotate(Math.PI / 4); g.drawImage(top, 0, 0, s, s); g.restore();
  // Gauche
  g.save(); g.translate(24 - s * k * 0.707, 6 + s * k * 0.354); g.transform(1, 0.5, 0, 1, 0, 0); g.scale(k * 0.707, k * 0.707 * 1.4);
  g.drawImage(side, 0, 0, s, s); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, s, s); g.restore();
  // Droite
  g.save(); g.translate(24, 6 + s * k * 0.707); g.transform(1, -0.5, 0, 1, 0, 0); g.scale(k * 0.707, k * 0.707 * 1.4);
  g.drawImage(side, 0, 0, s, s); g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(0, 0, s, s); g.restore();
  return c;
}

const P: Record<string, string[]> = {
  pioche: ['....hhhhhhh.....', '...hHHHHHHHh....', '..hH.....hHh....', '.hH.......hH....', '.h.......ss.h...', '.........ss.....', '........ss......', '.......ss.......', '......ss........', '.....ss.........', '....ss..........', '...ss...........', '..ss............', '..s.............'],
  lingot: ['', '', '', '', '....hhhhhhhh....', '...hHHHHHHHHh...', '..hHHHHHHHHHHh..', '.hHHHHHHHHHHHHh.', '.hhhhhhhhhhhhhh.', '.dddddddddddddd.'],
  gemme: ['', '.....hhhhhh.....', '....hHHHHHHh....', '...hHHhHHhHHh...', '..hHHHhHHhHHHh..', '...dHHHhhHHHd...', '....dHHHHHHd....', '.....dHHHHd.....', '......dHHd......', '.......dd.......'],
  baton: ['', '', '............ss.', '...........ss..', '..........ss...', '.........ss....', '........ss.....', '.......ss......', '......ss.......', '.....ss........', '....ss.........', '...ss..........', '..ss...........'],
  brut: ['', '', '.....hhhh.......', '...hhHHHHhh.....', '..hHHdHHHHHh....', '..hHHHHHdHHHh...', '.hHdHHHHHHHHh...', '.hHHHHHdHHHHh...', '..hHHHHHHHdh....', '...hhHHHHhh.....', '.....hhhh.......'],
  flamme: ['.......h........', '......hH........', '......hHh.......', '.....hHHh...h...', '....hHHHHh.hH...', '...hHHwwHHhHH...', '...hHwwwwHHHh...', '..hHHwwwwwHHh...', '..hHHwwwwwHHh...', '..hHHHwwwHHHh...', '...hHHHHHHHh....', '....hhhhhhh.....'],
  baie: ['', '', '.......s........', '......ss........', '.....hh.hh......', '....hHHhHHh.....', '....hwHhwHh.....', '....hHHhHHh.....', '.....hhhhh......', '.....hHHHh......', '.....hwHHh......', '......hhh.......'],
  essence: ['', '......hhh.......', '....hhHHHhh.....', '...hHHwwwHHh....', '...hHwwwwwHh....', '...hHHwwwHHh....', '....hhHHHhh.....', '......hHh.......', '.....h.H.h......', '....h..H..h.....', '.......h........'],
  eclat: ['', '.......h........', '......hHh.......', '.....hHwHh......', '....hHwwHHh.....', '...hHHwHHHHh....', '....hHHHHHh.....', '.....hHHHh......', '......hHh.......', '.......h........'],
  houe: ['', '...hhhhhh.......', '..hHHHHHHh......', '..hHhhhhHs......', '...h....ss......', '........ss......', '.......ss.......', '......ss........', '.....ss.........', '....ss..........', '...ss...........', '..ss............', '..s.............'],
  graine: ['', '', '', '.....h....h.....', '....hHh..hHh....', '....hwh..hHh....', '.....h....h.....', '..h....h.....h..', '.hHh..hHh...hHh.', '.hwh..hwh...hHh.', '..h....h.....h..', '', '.......h........', '......hHh.......', '......hwh.......', '.......h........'],
  ble: ['.......h........', '......hHh..h....', '..h...hwh.hHh...', '.hHh..hHh.hwh...', '.hwh...h..hHh...', '.hHh..sHs..h....', '..h..s.s.s......', '...s..s.s..s....', '....s.sss.s.....', '.....sssss......', '......sss.......', '......dsd.......', '......sss.......', '.....ss.ss......', '....ss...ss.....'],
  pain: ['', '', '', '.....hhhhhh.....', '...hhHHHHHHhh...', '..hHHwHHwHHwHh..', '.hHHHHHHHHHHHHh.', '.hHwHHwHHwHHwHh.', '.hHHHHHHHHHHHHh.', '.ddhHHHHHHHHhdd.', '..dddddddddddd..'],
  charbon: ['', '', '.....hhhh.......', '...hhHHHHhh.....', '..hHHHwHHHHh....', '..hHHHHHHHHHh...', '.hHHHHHHwHHHh...', '.hHHwHHHHHHHh...', '..hHHHHHHHHh....', '...hhHHHHhh.....', '.....hhhh.......'],
};

function shadeHex(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f)), g = Math.min(255, Math.round(((n >> 8) & 255) * f)), b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

function pixel(pattern: string[], color: string, handle = '#8a5a30'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  const px = 3, off = (SIZE - 16 * px) / 2;
  const map: Record<string, string> = { h: shadeHex(color, 0.62), H: color, d: shadeHex(color, 0.45), w: '#ffffff', s: handle };
  pattern.forEach((row, y) => [...row].forEach((ch, x) => {
    const col = ch === 'w' && color !== '#ffffff' ? shadeHex(color, 1.45) : map[ch];
    if (!col || ch === '.') return;
    g.fillStyle = col;
    g.fillRect(off + x * px, off + y * px + 2, px, px);
  }));
  return c;
}

function patternFor(key: string): [string[], string] {
  if (key.startsWith('pioche')) return [P.pioche, '#6b4828'];
  if (key.startsWith('lingot')) return [P.lingot, ''];
  if (key === 'azurite') return [P.gemme, ''];
  if (key === 'baton') return [P.baton, ''];
  if (key.endsWith('_brut')) return [P.brut, ''];
  if (key.startsWith('flamme')) return [P.flamme, ''];
  if (key === 'baie') return [P.baie, '#3f8a3a'];
  if (key === 'essence_brume') return [P.essence, ''];
  if (key.startsWith('eclat')) return [P.eclat, ''];
  if (key === 'charbon') return [P.charbon, ''];
  if (key === 'houe') return [P.houe, '#8a5a30'];
  if (key === 'graine') return [P.graine, ''];
  if (key === 'ble') return [P.ble, '#c9a23a'];
  if (key === 'pain') return [P.pain, ''];
  return [P.gemme, ''];
}

export function iconURL(key: string): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const d = item(key);
  let c: HTMLCanvasElement;
  if (d.block !== undefined && atlasRef) {
    const b = BLOCKS[d.block];
    c = cube(atlasRef.tile(b.tex[0]), atlasRef.tile(b.tex[1]), b.shape === 'cross');
  } else {
    const [pat, handle] = patternFor(key);
    c = key === 'baton' ? pixel(pat, '#b07b45', '#8a5a30') : pixel(pat, d.color, handle || '#ffffff');
  }
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
