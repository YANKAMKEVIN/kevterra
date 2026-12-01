import { describe, expect, it } from 'vitest';
import { GUIDE_DISTANCE, GUIDE_PUSH, guideJustDone, guideStep, guideText } from '../src/game/guide';
import { WIN_TITLES, duree, faintLine, nextReward, performanceLine, winTitle } from '../src/game/praise';
import { CHAPTERS, DEFIS } from '../src/game/quests';

describe('victoire : surtitres, exploit, suite', () => {
  it('8 surtitres distincts, qui varient d’un monde et d’un chapitre à l’autre', () => {
    expect(new Set(WIN_TITLES).size).toBe(8);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) seen.add(winTitle(seed * 7919, 100));
    expect(seen.size).toBeGreaterThanOrEqual(6);
    const chapitres = new Set(CHAPTERS.map((_, i) => winTitle(2026, i)));
    expect(chapitres.size).toBeGreaterThanOrEqual(4);
    expect(winTitle(42, 3)).toBe(winTitle(42, 3)); // stable pour une même occasion
  });
  it('la phrase nomme la performance : temps, puis le trait le plus marquant', () => {
    expect(duree(42 * 60)).toBe('42 min');
    expect(duree(3 * 3600 + 5 * 60)).toBe('3 h 05');
    expect(performanceLine({ casses: 812 }, 2 * 3600, false)).toBe('Cinq phares rallumés en 2 h 00, 812 blocs cassés.');
    expect(performanceLine({ brumes: 14, casses: 900 }, 4000, false)).toContain('14 brumes dissipées sans faiblir');
    expect(performanceLine({ poses: 1200, casses: 300 }, 4000, false)).toContain('1 200 blocs posés : un vrai bâtisseur');
    expect(performanceLine({ distance: 5400 }, 4000, false)).toContain('5,4 km parcourus');
    expect(performanceLine({ 'recolte:ble': 24 }, 9000, true)).toBe('Six phares rallumés en 2 h 30, 24 gerbes moissonnées en chemin.');
    expect(performanceLine({ casses: 1 }, 60, false)).toContain('1 bloc cassé');
  });
  it('la prochaine récompense : le chapitre suivant après l’acte I, les défis restants après l’acte II', () => {
    const acte1 = new Set(CHAPTERS.slice(0, 7).flatMap((c) => c.quetes.map((q) => q.id)));
    const suite = nextReward(acte1, false);
    expect(suite).toMatch(/^À suivre : .+, et le Phare céleste qui accorde le planeur\.$/);
    expect(suite).not.toMatch(/: [IVX]+\./); // sans numéro de chapitre
    expect(nextReward(new Set(), true)).toBe(`À suivre : encore ${DEFIS.length} défis du bac à sable dans ton carnet.`);
    expect(nextReward(new Set(DEFIS.map((q) => q.id)), true)).toContain('Tous les défis sont relevés');
  });
});

describe('échec : court, il dit pourquoi', () => {
  it('chaque cause a sa raison, et le réveil est annoncé', () => {
    for (const c of ['chute', 'vide', 'brume'] as const) {
      const f = faintLine(c);
      expect(f.titre).toBe('Évanoui…');
      expect(f.pourquoi).toMatch(/Tu te réveilles près du dernier phare allumé\.$/);
      expect(f.pourquoi.length).toBeLessThan(100);
    }
    expect(faintLine('brume').pourquoi).toContain('lanternes');
    expect(faintLine('chute').pourquoi).toContain('Chute');
  });
});

describe('premier geste guidé', () => {
  it('montre « marcher » tant que le Faiseur n’a pas fait ses premiers pas', () => {
    expect(guideStep({ guideDone: false, stats: {} })).toBe('marcher');
    expect(guideStep({ guideDone: false, stats: { distance: GUIDE_DISTANCE - 0.1 } })).toBe('marcher');
    expect(guideStep({ guideDone: false, stats: { distance: GUIDE_DISTANCE } })).toBeNull();
  });
  it('face à un arbre, le joystick poussé assez longtemps suffit : le geste est appris', () => {
    expect(guideStep({ guideDone: false, stats: {} }, GUIDE_PUSH / 2)).toBe('marcher');
    expect(guideStep({ guideDone: false, stats: {} }, GUIDE_PUSH)).toBeNull();
    expect(guideJustDone({ guideDone: false, stats: {} }, GUIDE_PUSH)).toBe(true);
  });
  it('s’efface au premier geste et ne revient jamais une fois appris', () => {
    expect(guideJustDone({ guideDone: false, stats: { distance: 2 } })).toBe(true);
    expect(guideJustDone({ guideDone: false, stats: { distance: 0 } })).toBe(false);
    expect(guideStep({ guideDone: true, stats: {} })).toBeNull();
    expect(guideJustDone({ guideDone: true, stats: { distance: 9 } })).toBe(false);
  });
  it('la consigne suit les commandes de l’appareil', () => {
    expect(guideText('marcher', true)).toContain('joystick');
    expect(guideText('marcher', false)).toContain('ZQSD');
  });
});
