// Identité « atlas topographique » : courbes de niveau générées, vocabulaire, symboles, composants et cibles.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTE1_PHARES, PHARES } from '../src/game/phares';
import { fondCourbes, tracerCourbes } from '../src/ui/atlas/courbes';
import { AIGUILLE, PICTO_PHARE, ROSE } from '../src/ui/atlas/symboles';
import { VERBE_PARTIR, VERBE_REPRENDRE } from '../src/ui/screens';
import { CSS, CSS_NU, FEUILLES, regle } from './support/css';

const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
/** Nombres d'un tracé SVG (les coordonnées, dans l'ordre x, y). */
const nombres = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('courbes de niveau (générées, pas une image)', () => {
  const c = tracerCourbes();
  it('déterministes : la même graine donne le même tracé, une autre graine un autre', () => {
    expect(tracerCourbes()).toEqual(c);
    expect(tracerCourbes(11).fines).not.toBe(c.fines);
  });
  it('des courbes ordinaires et des courbes maîtresses, toutes dans la tuile', () => {
    expect(c.fines.length).toBeGreaterThan(2000);
    expect(c.maitresses.length).toBeGreaterThan(500);
    expect(c.maitresses.length).toBeLessThan(c.fines.length);
    for (const n of [...nombres(c.fines), ...nombres(c.maitresses)]) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(c.taille);
    }
    expect(`${c.fines}${c.maitresses}`).toMatch(/^[MLQZ\d. -]+$/);
  });
  it('la tuile se répète sans couture : chaque courbe qui sort à gauche rentre à droite à la même hauteur (et de même en haut et en bas)', () => {
    // Extrémités des lignes ouvertes : le point de départ « M x y » et le dernier « L x y » de chaque sous-tracé.
    const bords = { gauche: [] as number[], droite: [] as number[], haut: [] as number[], bas: [] as number[] };
    for (const sous of `${c.fines}${c.maitresses}`.split('M').filter((s) => s && !s.endsWith('Z'))) {
      const n = nombres(sous);
      for (const [x, y] of [[n[0]!, n[1]!], [n[n.length - 2]!, n[n.length - 1]!]]) {
        if (x === 0) bords.gauche.push(y); else if (x === c.taille) bords.droite.push(y);
        else if (y === 0) bords.haut.push(x); else if (y === c.taille) bords.bas.push(x);
        else throw new Error(`une ligne ouverte s'arrête dans la tuile (${x}, ${y})`);
      }
    }
    const tri = (a: number[]) => [...a].sort((p, q) => p - q);
    expect(bords.gauche.length).toBeGreaterThan(3);
    expect(tri(bords.gauche)).toEqual(tri(bords.droite));
    expect(tri(bords.haut)).toEqual(tri(bords.bas));
  });
  it('le fond CSS reste léger (moins de 40 Ko) et porte le vert forêt', () => {
    const fond = fondCourbes(c, '#2F5D50');
    expect(fond.startsWith('url("data:image/svg+xml,')).toBe(true);
    expect(fond).toContain(encodeURIComponent("stroke='#2F5D50'"));
    expect(fond.length).toBeLessThan(40000);
  });
});

describe('vocabulaire et symboles de l’atlas', () => {
  it('on ne « joue » pas : on part en relevé, puis on reprend le relevé', () => {
    expect(VERBE_PARTIR).toBe('Partir en relevé');
    expect(VERBE_REPRENDRE).toBe('Reprendre le relevé');
    const screens = read('src/ui/screens.ts');
    expect(screens).not.toMatch(/text: 'Jouer'/);
    expect(screens).toContain("text: 'Halte'");
    expect(read('src/main.ts')).toContain("LOADING_TEXT = 'Levé du terrain…'");
  });
  it('les sélecteurs dont dépendent les parcours (web, Android, iOS) sont toujours là', () => {
    const screens = read('src/ui/screens.ts');
    for (const s of ["id: 'b-continuer'", "id: 'b-nouveau'", "id: 'titre'", "id: 'pause'", "id: 'fin'", "text: 'Options'", "text: 'Reprendre'", "text: 'Sauvegarder et quitter'", "text: 'Continuer à bâtir'"]) expect(screens, s).toContain(s);
    const controls = read('src/input/controls.ts');
    for (const id of ['t-sauter', 't-miner', 't-poser', 't-sac', 't-pause']) expect(controls).toContain(`'${id}'`);
    expect(controls).toMatch(/sac\.setAttribute\('aria-label', 'Sac'\)/);
  });
  it('la légende a un symbole de phare (tour, lanterne, rais), la rose des vents une aiguille', () => {
    for (const cls of ["class='picto'", "class='rais'", "class='feu'"]) expect(PICTO_PHARE).toContain(cls);
    expect(ROSE).toContain("class='aiguille'");
    expect(AIGUILLE).toContain('<svg');
    expect(PHARES.length).toBeGreaterThan(ACTE1_PHARES);
    expect(ACTE1_PHARES).toBe(5);
  });
  it('aucun tiret cadratin dans les textes des écrans', () => {
    for (const f of ['src/ui/screens.ts', 'src/ui/loading.ts', 'src/ui/atlas/symboles.ts']) {
      const textes = [...read(f).matchAll(/(?:text|'aria-label'): ['`]([^'`]*)['`]/g)].map((m) => m[1]!);
      expect(textes.length).toBeGreaterThan(0);
      for (const t of textes) expect(t, f).not.toContain('—');
    }
    expect(read('src/ui/menu.ts')).not.toMatch(/text: [^,]*—/);
  });
});

describe('polices : Space Mono pour les titres, embarquée, sous-ensemble latin', () => {
  const identite = read('src/ui/atlas/identite.ts');
  const pkg = JSON.parse(read('package.json'));
  it('seules les graisses utiles du sous-ensemble latin sont importées', () => {
    const imports = [...identite.matchAll(/import '(@fontsource\/[^']+)'/g)].map((m) => m[1]);
    expect(imports).toEqual(['@fontsource/space-mono/latin-400.css', '@fontsource/space-mono/latin-700.css', '@fontsource/ibm-plex-sans/latin-400.css', '@fontsource/ibm-plex-sans/latin-600.css']);
    expect(regle(':root')).toMatch(/--font-title:\s*'Space Mono'/);
    expect(regle(':root')).toMatch(/--font-body:\s*'IBM Plex Sans'/);
  });
  it('les anciennes polices ont quitté le dépôt, les nouvelles sont des dépendances', () => {
    const deps = Object.keys(pkg.dependencies);
    expect(deps).toContain('@fontsource/space-mono');
    expect(deps).toContain('@fontsource/ibm-plex-sans');
    expect(deps.filter((d) => /lilita|nunito/.test(d))).toEqual([]);
    expect(CSS).not.toMatch(/Lilita|Nunito/);
  });
  it('les graisses demandées par le CSS existent toutes (400, 600 ou 700, jamais 800 ou 900)', () => {
    const graisses = new Set([...CSS_NU.matchAll(/font-weight:\s*(\d+)/g)].map((m) => m[1]));
    expect([...graisses].sort()).toEqual(['400', '600', '700']);
  });
});

describe('composants : ceux de l’atlas, plus aucun de l’ancienne interface', () => {
  it('l’identité est répartie en feuilles dédiées, jetons en variables CSS', () => {
    expect(FEUILLES).toEqual(['base.css', 'bilan.css', 'chargement.css', 'hud.css', 'menus.css', 'tactile.css', 'titre.css']);
    for (const j of ['papier', 'papier-2', 'encre', 'encre-2', 'foret', 'orange', 'rouille', 'font-title', 'font-body']) expect(regle(':root'), j).toMatch(new RegExp(`--${j}:`));
    // Hors jetons, bandeau des teintes de phares et masques, aucune couleur écrite en dur.
    const horsJetons = CSS_NU.replace(/:root\s*\{[^}]*\}/, '').replace(/\.fin h2::after\s*\{[^}]*\}/, '');
    expect(horsJetons.match(/#[0-9a-fA-F]{6}\b/g) ?? []).toEqual([]);
  });
  it('ni bouton doré arrondi en dégradé, ni pastille arrondie, ni verre flouté', () => {
    expect(CSS_NU).not.toMatch(/backdrop-filter/);
    expect(CSS_NU).not.toMatch(/999px/);
    expect(CSS_NU).not.toMatch(/ffd27a|e0a43e/i);
    expect(regle('.btn')).not.toMatch(/border-radius|gradient/);
    expect(regle('.btn.action')).not.toMatch(/gradient/);
    expect(regle('.cote')).not.toMatch(/border-radius/);
    for (const f of ['src/ui/hud.ts', 'src/ui/coach.ts', 'src/ui/screens.ts', 'src/ui/menu.ts']) expect(read(f), f).not.toMatch(/pastille|'bulle'|btn or|btn petit or/);
  });
  it('le bouton est une entrée de légende : figuré hachuré à gauche, angles vifs, filet d’encre', () => {
    expect(regle('.btn::before')).toMatch(/repeating-linear-gradient\(45deg, var\(--foret\)/);
    expect(regle('.btn')).toMatch(/border:\s*var\(--trait\) solid var\(--encre\)/);
    expect(regle('button')).toMatch(/border-radius:\s*0/);
  });
  it('le titre n’est plus centré sur une affiche : cartouche calé à gauche, lucarne sur le monde, actions en marge', () => {
    const screens = read('src/ui/screens.ts');
    for (const cls of ["'feuille haut'", "'lucarne'", "'feuille bas'", "'legende'"]) expect(screens, cls).toContain(cls);
    expect(regle('.cartouche .logo')).not.toMatch(/text-align:\s*center/);
    expect(regle('#titre .principal')).toMatch(/top:\s*75%/);
  });
});

describe('cibles tactiles (48 px) et mouvement', () => {
  const px = (corps: string, prop: string) => Number(corps.match(new RegExp(`(?:^|[\\s;])${prop}:\\s*(\\d+)px`))?.[1] ?? NaN);
  it('boutons, onglets, champ de graine et entrées de la carte font au moins 48 px de haut', () => {
    for (const sel of ['.btn', '.onglets button', '.graine input', '.phare-l', '.infos']) expect(px(regle(sel), 'min-height'), sel).toBeGreaterThanOrEqual(48);
    expect(px(regle('#titre .principal'), 'min-height')).toBeGreaterThanOrEqual(64);
    // Aucune variante de bouton ne redescend sous 48 px.
    for (const m of CSS_NU.matchAll(/([^{}]*\.btn[^{}]*)\{([^}]*)\}/g)) {
      const h = px(m[2]!, 'min-height');
      if (!Number.isNaN(h)) expect(h, m[1]!.trim()).toBeGreaterThanOrEqual(48);
    }
  });
  it('commandes de jeu : joystick et bornes d’au moins 48 px', () => {
    for (const sel of ['.tbtn', '#t-miner', '#joy', '#joy i']) {
      expect(px(regle(sel), 'width'), sel).toBeGreaterThanOrEqual(48);
      expect(px(regle(sel), 'height'), sel).toBeGreaterThanOrEqual(48);
    }
    expect(px(regle('#t-sac, #t-pause'), 'width')).toBeGreaterThanOrEqual(48);
  });
  it('mouvement au repos : les courbes dérivent et le cap oscille, sur transform seulement', () => {
    expect(regle('.derive')).toMatch(/animation:\s*derive \d+s linear infinite/);
    expect(regle('.rose .aiguille')).toMatch(/animation:\s*cap/);
    for (const m of CSS_NU.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^}]*\})*)\s*\}/g)) {
      const props = [...m[2]!.matchAll(/\{([^}]*)\}/g)].flatMap((k) => k[1]!.split(';').map((p) => p.split(':')[0]!.trim()).filter(Boolean));
      for (const p of props) expect(['transform', 'opacity'], `@keyframes ${m[1]} anime ${p}`).toContain(p);
    }
  });
  it('prefers-reduced-motion coupe toutes les animations sans fin', () => {
    const reduit = [...CSS_NU.matchAll(/@media \(prefers-reduced-motion: reduce\)\s*\{((?:[^{}]*\{[^}]*\})*)\s*\}/g)].map((m) => m[1]).join('\n');
    for (const m of CSS_NU.matchAll(/([^{}]+)\{[^}]*animation:[^;}]*infinite[^}]*\}/g)) {
      const sel = m[1]!.trim().split(',').pop()!.trim();
      expect(reduit, `animation sans fin non coupée : ${sel}`).toContain(sel);
    }
  });
});
