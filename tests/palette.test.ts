import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CSS, CSS_NU, regle } from './support/css';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const token = (name: string): Rgb => {
  const m = CSS.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  if (!m) throw new Error(`jeton introuvable (ou pas opaque) : ${name}`);
  return hex(m[1]!);
};
const DEFICIENCIES: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];
const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

describe('palette de l’atlas : les quatre teintes imposées par la planche', () => {
  it('papier, vert forêt, orange et encre sont exactement celles de la planche', () => {
    expect(token('papier')).toEqual(hex('#F1EDE1'));
    expect(token('foret')).toEqual(hex('#2F5D50'));
    expect(token('orange')).toEqual(hex('#D9622B'));
    expect(token('encre')).toEqual(hex('#1E1E1E'));
  });
});

describe('palette : lisibilité (papier opaque, ou feuille à 97 % composée sur le pire décor)', () => {
  it('les textes tiennent 4,5:1 sur le papier et sur le papier ombré', () => {
    for (const bg of ['papier', 'papier-2'] as const) {
      for (const fg of ['encre', 'encre-2', 'foret', 'rouille'] as const) {
        expect(contrast(token(fg), token(bg)), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('le bouton d’action (encre sur orange) tient 4,5:1', () => {
    expect(contrast(token('encre'), token('orange'))).toBeGreaterThanOrEqual(4.5);
    expect(regle('.btn.action')).toMatch(/background:\s*var\(--orange\)/);
    expect(regle('.btn')).toMatch(/color:\s*var\(--encre\)/);
  });
  it('les inversions (papier sur encre, papier sur vert forêt) tiennent 4,5:1', () => {
    expect(contrast(token('papier'), token('encre'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('papier'), token('foret'))).toBeGreaterThanOrEqual(4.5);
  });
  it('en jeu, tout texte du HUD est posé sur la feuille (papier à 97 %) : lisible sur la neige comme en pleine nuit', () => {
    for (const sel of ['.cote', '#suivi', '.toast', '#banniere', '#barre', '#vie', '#nom-objet', '#titre .feuille', '.fenetre']) {
      expect(regle(sel), sel).toMatch(/background:\s*var\(--feuille\)/);
    }
    const m = CSS.match(/--feuille:\s*rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
    if (!m) throw new Error('jeton --feuille introuvable');
    const a = Number(m[4]);
    expect([Number(m[1]), Number(m[2]), Number(m[3])], 'la feuille a la teinte du papier').toEqual(token('papier'));
    expect(a).toBeGreaterThanOrEqual(0.95);
    expect(a, 'jamais tout à fait opaque (voir base.css)').toBeLessThan(1);
    for (const dessous of [[0, 0, 0], [255, 255, 255], [235, 240, 250]] as Rgb[]) {
      const fond = [1, 2, 3].map((k, i) => Math.round(Number(m[k]) * a + dessous[i]! * (1 - a))) as Rgb;
      for (const fg of ['encre', 'encre-2', 'foret', 'rouille'] as const) expect(contrast(token(fg), fond), `${fg} sur feuille posée sur ${dessous}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(regle('#suivi h4')).toMatch(/background:\s*var\(--encre\);\s*color:\s*var\(--papier\)/);
    expect(regle('#coach .note')).toMatch(/background:\s*var\(--encre\);\s*color:\s*var\(--papier\)/);
  });
  it('une seule couleur d’action : parmi les boutons, seul .btn.action est orange', () => {
    const oranges = [...CSS_NU.matchAll(/([^{}]+)\{[^}]*background:\s*var\(--orange\)[^}]*\}/g)].map((m) => m[1]!.trim()).filter((s) => /\.btn/.test(s));
    expect(oranges.length).toBeGreaterThan(0);
    for (const s of oranges) expect(s, s).toMatch(/^\.btn\.action/);
  });
});

describe('palette : daltonisme (ΔE ≥ 10 entre deux couleurs qui portent une règle)', () => {
  it('« réussi » (vert forêt) et « manquant » (rouille) restent distincts', () => {
    for (const d of DEFICIENCIES) expect(deltaE(simulate(token('foret'), d), simulate(token('rouille'), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('case sélectionnée (cerne orange plein) et case choisie (pointillé vert forêt) restent distinctes', () => {
    for (const d of DEFICIENCIES) expect(deltaE(simulate(token('orange'), d), simulate(token('foret'), d)), d).toBeGreaterThanOrEqual(10);
    expect(regle('.case.sel')).toMatch(/inset 0 0 0 3px var\(--orange\)/);
    expect(regle('.case.choisie')).toMatch(/dashed var\(--foret\)/);
  });
  it('cœur plein et cœur vide restent distincts (et le demi-cœur a sa propre forme)', () => {
    const hud = src('ui/hud.ts');
    expect(hud).toContain("heart('#D9622B')");
    expect(hud).toContain("heart('#CFC7B0')");
    for (const d of DEFICIENCIES) expect(deltaE(simulate(hex('#D9622B'), d), simulate(hex('#CFC7B0'), d)), d).toBeGreaterThanOrEqual(10);
    expect(hud).toContain('HEART_HALF');
  });
  it('jamais la couleur seule : objectif fait = coche ✓ + texte barré ; ingrédient = compte « n/m » ; phare allumé = rais', () => {
    expect(regle('.quete.ok .coche::after')).toMatch(/content:\s*'✓'/);
    expect(regle('#suivi .q.ok')).toMatch(/line-through/);
    expect(src('ui/menu.ts')).toContain('`${Math.min(have, n)}/${n}`');
    expect(regle('.allume > .picto .rais')).toMatch(/opacity:\s*1/);
    expect(regle('.toast.warn')).toMatch(/dashed/);
  });
});
