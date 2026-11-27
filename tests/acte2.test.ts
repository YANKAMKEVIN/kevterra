import { describe, expect, it } from 'vitest';
import { GROWN, groundAt } from '../src/game/animals';
import { GROW_STAGE, stageAt } from '../src/game/farm';
import { Game, emptyInput } from '../src/game/game';
import { feed } from '../src/game/interact';
import { ALL_QUESTS, CHAPTERS } from '../src/game/quests';
import { checksum } from '../src/save/codec';
import { decode, encode, restore, snapshot } from '../src/save/save';
import { B } from '../src/world/blocks';
import { CHUNK } from '../src/world/constants';
import { Generator } from '../src/world/generator';
import { World } from '../src/world/world';

/** Petite prairie plate et dégagée autour du joueur. */
function meadow(seed = 42): Game {
  const g = new Game(seed);
  const y = 60;
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) {
    g.world.set(x, y - 2, z, B.Terre);
    g.world.set(x, y - 1, z, B.Herbe);
    for (let k = 0; k < 8; k++) g.world.set(x, y + k, z, B.Air);
  }
  g.teleport(0.5, y, 0.5);
  return g;
}
const run = (g: Game, secs: number, f: (i: ReturnType<typeof emptyInput>) => void = () => {}) => {
  for (let t = 0; t < secs; t += 1 / 30) { const i = emptyInput(); i.yaw = g.yaw; i.pitch = g.pitch; i.slot = g.selected; f(i); g.tick(1 / 30, i); }
};
const hold = (g: Game, key: string, n = 1) => { g.inv.slots[0] = { item: key, n }; g.selected = 0; };
/** Vise le dessus de la case (0, 59, -2) et utilise l'objet tenu. */
const useOnGround = (g: Game) => run(g, 1 / 30, (i) => { i.use = true; i.pitch = -0.62; i.yaw = 0; });

describe('acte II : jardin', () => {
  it('la houe laboure l’herbe, la graine se sème sur la terre labourée', () => {
    const g = meadow();
    hold(g, 'houe');
    useOnGround(g);
    expect(g.world.get(0, 59, -2)).toBe(B.TerreLabouree);
    expect(g.stats.laboure).toBe(1);
    hold(g, 'graine', 3);
    useOnGround(g);
    expect(g.world.get(0, 60, -2)).toBe(B.Ble0);
    expect(g.inv.count('graine')).toBe(2);
    expect(g.farm.crops.size).toBe(1);
  });
  it('refuse de semer hors de la terre labourée', () => {
    const g = meadow();
    hold(g, 'graine', 3);
    useOnGround(g);
    expect(g.world.get(0, 60, -2)).toBe(B.Air);
    expect(g.inv.count('graine')).toBe(3);
  });
  it('le blé pousse en quatre stades, même loin des yeux', () => {
    expect(stageAt(0, 0)).toBe(0);
    expect(stageAt(0, GROW_STAGE * 1.5)).toBe(1);
    expect(stageAt(0, GROW_STAGE * 99)).toBe(3);
    const g = meadow();
    g.world.set(0, 59, -2, B.TerreLabouree);
    g.world.set(0, 60, -2, B.Ble0);
    g.farm.plant(0, 60, -2, g.time);
    run(g, GROW_STAGE * 3 + 2);
    expect(g.world.get(0, 60, -2)).toBe(B.Ble3);
    expect(g.farm.crops.size).toBe(0);
  });
  it('moissonner du blé mûr donne une gerbe et des graines ; le pain soigne mieux que les baies', () => {
    const g = meadow();
    g.world.set(0, 60, -2, B.Ble3);
    g.breakBlock(0, 60, -2);
    expect(g.inv.count('ble')).toBe(1);
    expect(g.inv.count('graine')).toBeGreaterThanOrEqual(1);
    g.world.set(0, 60, -2, B.Ble1);
    g.breakBlock(0, 60, -2);
    expect(g.inv.count('ble')).toBe(1);
    hold(g, 'pain', 1);
    g.health = 6;
    run(g, 1 / 30, (i) => { i.use = true; i.pitch = 1.4; });
    expect(g.health).toBe(16);
  });
  it('l’herbe haute cache des graines', () => {
    const g = meadow();
    for (let k = 0; k < 6; k++) { g.world.set(k - 3, 60, 3, B.HerbeHaute); g.breakBlock(k - 3, 60, 3); }
    expect(g.inv.count('graine')).toBe(2);
  });
});

describe('acte II : lainards', () => {
  it('apparaissent le jour dans les prairies et ne quittent pas le sol', () => {
    const g = new Game(42);
    run(g, 120);
    expect(g.herd.list.length).toBeGreaterThan(0);
    for (const a of g.herd.list) {
      const ground = groundAt(g.world, a.x, a.y, a.z);
      expect(Math.abs(a.y - ground)).toBeLessThan(1.1);
    }
  });
  it('nourris, ils laissent de la laine ; deux repus donnent un petit', () => {
    const g = meadow();
    const a = g.herd.make(2.5, 60, 0.5, GROWN);
    const b = g.herd.make(3.5, 60, 2.5, GROWN);
    a.loveCd = b.loveCd = 0;
    g.herd.list.push(a, b);
    g.inv.add('ble', 3);
    expect(feed(g, a.id)).toBe(true);
    expect(g.inv.count('laine')).toBe(1);
    expect(feed(g, a.id)).toBe(false); // déjà repu
    expect(feed(g, b.id)).toBe(true);
    expect(g.stats.naissances).toBe(1);
    expect(g.herd.list.length).toBe(3);
    expect(g.inv.count('ble')).toBe(1);
  });
  it('se nourrissent en les visant, blé en main', () => {
    const g = meadow();
    const a = g.herd.make(0.5, 60, -2.5, GROWN);
    g.herd.list.push(a);
    hold(g, 'ble', 2);
    run(g, 1 / 30, (i) => { i.use = true; i.pitch = -0.2; i.yaw = 0; });
    expect(g.stats.nourrit).toBe(1);
  });
  it('dans un groupe serré, le blé va à celui qui a faim, même derrière une herbe', () => {
    const g = meadow();
    const repu = g.herd.make(0.5, 60, -1.8, GROWN); repu.fed = 30;
    const affame = g.herd.make(0.5, 60, -2.6, GROWN);
    g.herd.list.push(repu, affame);
    g.world.set(0, 60, -1, B.HerbeHaute);
    hold(g, 'ble', 2);
    run(g, 1 / 30, (i) => { i.use = true; i.pitch = -0.2; i.yaw = 0; });
    expect(affame.fed).toBeGreaterThan(0);
  });
});

describe('acte II : monde', () => {
  it('les abysses s’ouvrent sous l’altitude 12, avec lumimousse et cristaux', () => {
    const gen = new Generator(42);
    let air = 0, mousse = 0, cristal = 0;
    for (let cx = -4; cx < 4; cx++) for (let cz = -4; cz < 4; cz++) {
      const c = gen.generate(cx, cz);
      for (let i = 0; i < c.length; i++) {
        const y = Math.floor(i / (CHUNK * CHUNK));
        if (y >= 4 && y <= 12 && c[i] === B.Air) air++;
        if (c[i] === B.Lumimousse) mousse++;
        if (c[i] === B.Abyssite) { cristal++; expect(y).toBeLessThanOrEqual(13); }
      }
    }
    expect(air).toBeGreaterThan(2000);
    expect(mousse).toBeGreaterThan(50);
    expect(cristal).toBeGreaterThan(10);
  });
  it('l’île du phare céleste flotte, porte son autel et contient de l’astrélite', () => {
    for (const seed of [1, 42, 1234]) {
      const w = new World(seed);
      const s = w.gen.sites[5];
      expect(w.get(s.x, s.y + 2, s.z)).toBe(B.Autel);
      expect(w.get(s.x + 6, s.y - 1, s.z)).not.toBe(B.Air); // l'île déborde de la plateforme
      // Du vide sous l'île.
      const ground = w.gen.terrain.column(s.x, s.z).h;
      let gap = 0;
      for (let y = ground + 1; y < s.y - 6; y++) if (w.get(s.x + 14, y, s.z) === B.Air) gap++;
      expect(gap).toBeGreaterThan(5);
      let astr = 0;
      for (let dx = -12; dx <= 12; dx++) for (let dz = -12; dz <= 12; dz++) for (let y = s.y - 12; y <= s.y; y++) if (w.get(s.x + dx, y, s.z + dz) === B.Astrelite) astr++;
      expect(astr).toBeGreaterThan(8);
    }
  });
  it('le joueur apparaît au sol, jamais sur une île', () => {
    for (const seed of [1, 7, 42, 1234, 99]) {
      const g = new Game(seed);
      expect(g.body.y).toBeLessThan(70);
    }
  });
});

describe('acte II : histoire et sauvegarde', () => {
  it('le Phare céleste clôt l’acte II et accorde le planeur', () => {
    const g = new Game(42);
    g.inv.add('flamme_celeste', 1);
    expect(g.lightPhare(5)).toBe(true);
    expect(g.finished).toBe(true);
    expect(g.drainEvents().some((e) => e.t === 'finale')).toBe(true);
    g.teleport(0.5, 80, 0.5);
    let minVy = 0;
    run(g, 1.5, (i) => { i.jump = true; minVy = Math.min(minVy, g.body.vy); });
    expect(minVy).toBeGreaterThan(-3);
  });
  it('quatre nouveaux chapitres et tous les objectifs mesurables', () => {
    expect(CHAPTERS.length).toBe(11);
    expect(ALL_QUESTS.length).toBe(55);
  });
  it('les semis survivent à la sauvegarde', () => {
    const g = meadow();
    g.farm.plant(0, 60, -2, 12);
    const r = restore(decode(encode(snapshot(g, 0))));
    expect(r.farm.crops.get('0,60,-2')).toBe(12);
  });
  it('migre une sauvegarde v1 de fin d’acte I : sixième phare éteint, éclat d’aurore offert', () => {
    const g = new Game(42);
    g.lit = [true, true, true, true, true, false];
    const data = snapshot(g, 0) as unknown as Record<string, unknown>;
    data.lit = [true, true, true, true, true];
    delete data.crops;
    const text = JSON.stringify(data);
    const v1 = JSON.stringify({ v: 1, sum: checksum(text), data: text });
    const r = restore(decode(v1));
    expect(r.lit).toEqual([true, true, true, true, true, false]);
    expect(r.ended).toBe(true);
    expect(r.finished).toBe(false);
    expect(r.inv.count('eclat_aurore')).toBe(1);
    expect(r.compassTarget()).toBe(5);
  });
});
