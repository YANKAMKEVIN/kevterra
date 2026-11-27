import { describe, expect, it } from 'vitest';
import { DPR_CAP_DESKTOP, DPR_CAP_MOBILE, QualityGovernor, cappedPixelRatio, initialQuality } from '../src/render/quality';

const gov = (pr = 2, radius = 6) => new QualityGovernor(
  { radius, pixelRatio: pr, budgetMs: 8 },
  { maxPixelRatio: pr, minPixelRatio: 0.6, maxRadius: radius, minRadius: 3 },
);
/** Simule `seconds` secondes d'images de durée `dt` ; renvoie les changements. */
const run = (g: QualityGovernor, dt: number, seconds: number) => {
  const out: string[] = [];
  for (let t = 0; t < seconds; t += dt) { const c = g.sample(dt); if (c) out.push(c); }
  return out;
};

describe('qualité : plafond de résolution', () => {
  it('plafonne le devicePixelRatio (1,5 sur mobile, 2 sur ordinateur)', () => {
    expect(cappedPixelRatio(3, true)).toBe(DPR_CAP_MOBILE);
    expect(cappedPixelRatio(3, false)).toBe(DPR_CAP_DESKTOP);
    expect(cappedPixelRatio(1, true)).toBe(1);
  });
  it('résiste à un devicePixelRatio absent ou absurde', () => {
    for (const v of [undefined, 0, -2, NaN, Infinity]) expect(cappedPixelRatio(v, false)).toBe(1);
  });
  it('distance de vue et budget réduits sur mobile', () => {
    const m = initialQuality(true, 3), d = initialQuality(false, 1);
    expect(m.radius).toBeLessThan(d.radius);
    expect(m.budgetMs).toBeLessThan(d.budgetMs);
    expect(initialQuality(true, 3, 8).radius).toBe(8);
  });
});

describe('qualité adaptative', () => {
  it('ne change rien quand l’image est fluide au maximum', () => {
    const g = gov();
    expect(run(g, 1 / 60, 30)).toEqual([]);
    expect(g.quality).toMatchObject({ pixelRatio: 2, radius: 6 });
  });
  it('baisse d’abord la résolution, puis la distance de vue', () => {
    const g = gov();
    const changes = run(g, 1 / 20, 60);
    const firstRadius = changes.indexOf('radius');
    expect(changes[0]).toBe('pixelRatio');
    expect(firstRadius).toBeGreaterThan(0);
    expect(changes.slice(0, firstRadius).every((c) => c === 'pixelRatio')).toBe(true);
    expect(g.quality.pixelRatio).toBeCloseTo(0.6);
    expect(g.quality.radius).toBe(3);
  });
  it('ne descend jamais sous les planchers', () => {
    const g = gov();
    run(g, 1 / 10, 300);
    expect(g.quality.pixelRatio).toBeGreaterThanOrEqual(0.6);
    expect(g.quality.radius).toBeGreaterThanOrEqual(3);
  });
  it('remonte prudemment quand l’image redevient fluide, sans dépasser le choix du joueur', () => {
    const g = gov();
    run(g, 1 / 20, 60);
    run(g, 1 / 120, 400);
    expect(g.quality.radius).toBe(6);
    expect(g.quality.pixelRatio).toBeCloseTo(2);
  });
  it('ne remonte pas sur une seule fenêtre fluide (hystérésis)', () => {
    const g = gov();
    run(g, 1 / 20, 60);
    const before = { ...g.quality };
    // Fenêtre glissante remplie d'images rapides, mais une seule évaluation fluide.
    run(g, 1 / 120, 3.2);
    expect(g.quality.radius + g.quality.pixelRatio).toBeLessThanOrEqual(before.radius + before.pixelRatio + 1e-6);
  });
  it('ignore les pics isolés (retour d’onglet, ramasse-miettes)', () => {
    const g = gov();
    for (let i = 0; i < 2000; i++) g.sample(i % 50 === 0 ? 2 : 1 / 60);
    expect(g.quality).toMatchObject({ pixelRatio: 2, radius: 6 });
    expect(g.average).toBeCloseTo(1 / 60, 3);
  });
  it('la moyenne glissante oublie les anciennes images', () => {
    const g = gov();
    for (let i = 0; i < 200; i++) g.sample(0.2);
    for (let i = 0; i < 90; i++) g.sample(0.01);
    expect(g.average).toBeCloseTo(0.01, 5);
  });
  it('un nouveau choix du joueur devient le plafond', () => {
    const g = gov();
    g.setMaxRadius(4);
    expect(g.quality.radius).toBe(4);
    run(g, 1 / 120, 400);
    expect(g.quality.radius).toBe(4);
  });
});
