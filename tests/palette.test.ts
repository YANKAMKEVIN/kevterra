import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]!);
};
/** Fond translucide d'un jeton rgba() composé sur `under` (alpha compris). */
const over = (name: string, under: Rgb): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*rgba\\((\\d+),\\s*(\\d+),\\s*(\\d+),\\s*([\\d.]+)\\)`));
  if (!m) throw new Error(`jeton rgba introuvable : ${name}`);
  const a = Number(m[4]);
  return [1, 2, 3].map((k, i) => Math.round(Number(m[k]) * a + under[i]! * (1 - a))) as Rgb;
};
const WHITE: Rgb = [255, 255, 255];
const SNOW: Rgb = [235, 240, 250];
const DEFICIENCIES: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité (alpha composé sur le pire décor : neige, ciel clair)', () => {
  it('les textes des panneaux tiennent 4,5:1 même sur un paysage blanc', () => {
    for (const bg of ['panel', 'panel-2'] as const) {
      for (const under of [WHITE, SNOW]) {
        const back = over(bg, under);
        for (const fg of ['ink', 'ink-dim', 'gold', 'good', 'warn'] as const) {
          expect(contrast(token(fg), back), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
  it('le bouton d’action (brun sur or) tient 4,5:1 sur tout son dégradé', () => {
    const brun = hex('#2a1a10');
    for (const or of ['gold', 'gold-deep'] as const) expect(contrast(brun, token(or)), or).toBeGreaterThanOrEqual(4.5);
  });
  it('une seule couleur d’action : le dégradé or, utilisé par la seule classe .or', () => {
    expect(css.match(/linear-gradient\(180deg, #ffd27a, #e0a43e\)/g)).toHaveLength(1);
  });
});

describe('palette : daltonisme (ΔE ≥ 10 entre deux couleurs qui portent une règle)', () => {
  it('« réussi » (vert) et « manquant » (corail) restent distincts', () => {
    for (const d of DEFICIENCIES) expect(deltaE(simulate(token('good'), d), simulate(token('warn'), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('case choisie (bleu) et case sélectionnée (or) de la barre rapide restent distinctes', () => {
    for (const d of DEFICIENCIES) expect(deltaE(simulate(token('gold'), d), simulate(hex('#8fd0ff'), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('cœur plein et cœur vide restent distincts (et le demi-cœur a sa propre forme)', () => {
    const hud = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
    for (const d of DEFICIENCIES) expect(deltaE(simulate(hex('#ff4d6d'), d), simulate(hex('#4a2a3a'), d)), d).toBeGreaterThanOrEqual(10);
    expect(hud).toContain('HEART_HALF');
  });
  it('jamais la couleur seule : objectif fait = coche ✓ + texte barré ; ingrédient = compte « n/m »', () => {
    expect(css).toMatch(/\.quete\.ok \.coche::after \{ content: '✓'; \}/);
    expect(css).toMatch(/#suivi \.q\.ok \{[^}]*line-through/);
    const menu = readFileSync(new URL('../src/ui/menu.ts', import.meta.url), 'utf8');
    expect(menu).toContain('`${Math.min(have, n)}/${n}`');
  });
});
