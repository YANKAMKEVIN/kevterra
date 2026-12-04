/**
 * Courbes de niveau de l'atlas : un relief périodique (somme d'ondes) découpé en isolignes
 * par « marching squares », puis chaîné en tracés SVG lissés. Fonction pure et déterministe :
 * la tuile se répète sans couture, ce qui permet de la faire dériver en boucle.
 */

export interface Courbes {
  /** Côté de la tuile, en pixels. */
  taille: number;
  /** Tracé SVG des courbes ordinaires. */
  fines: string;
  /** Tracé SVG des courbes maîtresses (une sur cinq, plus épaisses). */
  maitresses: string;
}

type Point = [number, number];

/** Générateur pseudo-aléatoire minuscule (mulberry32), pour des phases stables d'une graine à l'autre. */
function alea(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Relief périodique sur [0, 1[ × [0, 1[ : quelques ondes de fréquences entières. */
function relief(graine: number): (u: number, v: number) => number {
  const r = alea(graine);
  const ondes = Array.from({ length: 7 }, (_, i) => {
    const kx = Math.round((r() * 2 - 1) * (1 + (i % 3)));
    const ky = Math.round((r() * 2 - 1) * (1 + ((i + 1) % 3)));
    return { kx: kx === 0 && ky === 0 ? 1 : kx, ky, phase: r() * Math.PI * 2, amp: 1 / (1 + Math.hypot(kx, ky)) };
  });
  return (u, v) => ondes.reduce((s, o) => s + o.amp * Math.sin(2 * Math.PI * (o.kx * u + o.ky * v) + o.phase), 0);
}

/** Polyligne lissée : les sommets deviennent des points de contrôle, la courbe passe par les milieux. */
function lisser(pts: Point[], fermee: boolean): string {
  const f = (n: number) => String(Math.round(n * 10) / 10);
  const p = (q: Point) => `${f(q[0])} ${f(q[1])}`;
  const mi = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = pts.length;
  if (n < 3) return `M${p(pts[0]!)}L${p(pts[n - 1]!)}`;
  if (fermee) {
    let d = `M${p(mi(pts[0]!, pts[1]!))}`;
    for (let i = 1; i <= n; i++) d += `Q${p(pts[i % n]!)} ${p(mi(pts[i % n]!, pts[(i + 1) % n]!))}`;
    return `${d}Z`;
  }
  let d = `M${p(pts[0]!)}L${p(mi(pts[0]!, pts[1]!))}`;
  for (let i = 1; i < n - 1; i++) d += `Q${p(pts[i]!)} ${p(mi(pts[i]!, pts[i + 1]!))}`;
  return `${d}L${p(pts[n - 1]!)}`;
}

/** Isolignes d'un niveau : segments par maille, chaînés par les arêtes qu'ils partagent. */
function isolignes(h: Float32Array, n: number, pas: number, niveau: number): string {
  const cote = n + 1;
  const val = (i: number, j: number) => h[j * cote + i]! - niveau;
  // Identifiant d'arête : horizontale (i, j)→(i+1, j) ou verticale (i, j)→(i, j+1).
  const horiz = (i: number, j: number) => (j * cote + i) * 2;
  const vert = (i: number, j: number) => (j * cote + i) * 2 + 1;
  const points = new Map<number, Point>();
  const voisins = new Map<number, number[]>();
  const lier = (a: number, b: number) => {
    (voisins.get(a) ?? voisins.set(a, []).get(a)!).push(b);
    (voisins.get(b) ?? voisins.set(b, []).get(b)!).push(a);
  };
  const croise = (id: number, i0: number, j0: number, i1: number, j1: number) => {
    const a = val(i0, j0), b = val(i1, j1);
    if (a > 0 === b > 0) return false;
    if (!points.has(id)) {
      const t = a / (a - b);
      points.set(id, [(i0 + (i1 - i0) * t) * pas, (j0 + (j1 - j0) * t) * pas]);
    }
    return true;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const haut = horiz(i, j), bas = horiz(i, j + 1), gauche = vert(i, j), droite = vert(i + 1, j);
    const c: number[] = [];
    if (croise(haut, i, j, i + 1, j)) c.push(haut);
    if (croise(droite, i + 1, j, i + 1, j + 1)) c.push(droite);
    if (croise(bas, i, j + 1, i + 1, j + 1)) c.push(bas);
    if (croise(gauche, i, j, i, j + 1)) c.push(gauche);
    if (c.length === 2) lier(c[0]!, c[1]!);
    else if (c.length === 4) {
      // Col : le centre dit quels coins opposés sont reliés.
      const centre = (val(i, j) + val(i + 1, j) + val(i + 1, j + 1) + val(i, j + 1)) / 4;
      if (centre > 0 === val(i, j) > 0) { lier(haut, droite); lier(bas, gauche); } else { lier(haut, gauche); lier(droite, bas); }
    }
  }
  const vus = new Set<number>();
  const suivre = (depart: number): Point[] => {
    const ligne: Point[] = [];
    let cur: number | undefined = depart;
    while (cur !== undefined && !vus.has(cur)) {
      vus.add(cur);
      ligne.push(points.get(cur)!);
      cur = voisins.get(cur)!.find((v) => !vus.has(v));
    }
    return ligne;
  };
  let d = '';
  // D'abord les lignes ouvertes (elles sortent de la tuile), puis les boucles.
  for (const [id, v] of voisins) if (v.length === 1 && !vus.has(id)) { const l = suivre(id); if (l.length > 1) d += lisser(l, false); }
  for (const id of voisins.keys()) if (!vus.has(id)) { const l = suivre(id); if (l.length > 2) d += lisser(l, true); }
  return d;
}

/** Trace les courbes de niveau d'une tuile carrée de `taille` pixels. */
export function tracerCourbes(graine = 5, taille = 600, mailles = 40, niveaux = 10): Courbes {
  const f = relief(graine);
  const cote = mailles + 1;
  const h = new Float32Array(cote * cote);
  let min = Infinity, max = -Infinity;
  for (let j = 0; j < cote; j++) for (let i = 0; i < cote; i++) {
    const v = f(i / mailles, j / mailles);
    h[j * cote + i] = v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  let fines = '', maitresses = '';
  for (let k = 0; k < niveaux; k++) {
    // Décalage d'un demi-cran : aucun niveau ne tombe pile sur un sommet de la grille.
    const d = isolignes(h, mailles, taille / mailles, min + ((k + 0.5) / niveaux) * (max - min));
    if (k % 5 === 2) maitresses += d; else fines += d;
  }
  return { taille, fines, maitresses };
}

/** Feuille SVG prête à servir de fond CSS (`url("…")`). */
export function fondCourbes(c: Courbes, couleur: string, force = 1): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${c.taille}' height='${c.taille}' viewBox='0 0 ${c.taille} ${c.taille}' fill='none' stroke='${couleur}' stroke-linecap='round'>`
    + `<path d='${c.fines}' stroke-width='.9' opacity='${0.3 * force}'/><path d='${c.maitresses}' stroke-width='1.7' opacity='${0.42 * force}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
