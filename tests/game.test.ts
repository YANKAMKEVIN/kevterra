import { describe, expect, it } from 'vitest';
import { RECIPES, canCraft, craft } from '../src/game/crafting';
import { Game, emptyInput } from '../src/game/game';
import { Inventory } from '../src/game/inventory';
import { ITEMS, item } from '../src/game/items';
import { PHARES } from '../src/game/phares';
import { collides, raycast } from '../src/game/physics';
import { ALL_QUESTS, CHAPTERS, currentChapter } from '../src/game/quests';
import { B, BLOCKS } from '../src/world/blocks';

/** Prépare une petite salle plate dégagée autour du joueur. */
function arena(seed = 42): Game {
  const g = new Game(seed);
  const y = 60;
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
    g.world.set(x, y - 1, z, B.Pierre);
    for (let k = 0; k < 6; k++) g.world.set(x, y + k, z, B.Air);
  }
  g.teleport(0.5, y, 0.5);
  return g;
}
const run = (g: Game, secs: number, f: (i: ReturnType<typeof emptyInput>) => void = () => {}) => {
  for (let t = 0; t < secs; t += 1 / 60) { const i = emptyInput(); i.yaw = g.yaw; i.pitch = g.pitch; i.slot = g.selected; f(i); g.tick(1 / 60, i); }
};

describe('inventaire', () => {
  it('empile, déborde et retire', () => {
    const inv = new Inventory();
    expect(inv.add('terre', 100)).toBe(0);
    expect(inv.count('terre')).toBe(100);
    expect(inv.slots.filter(Boolean)).toHaveLength(2);
    expect(inv.remove('terre', 101)).toBe(false);
    expect(inv.remove('terre', 99)).toBe(true);
    expect(inv.count('terre')).toBe(1);
    expect(inv.add('pioche_bois', 2)).toBe(0);
    expect(inv.slots.filter((s) => s?.item === 'pioche_bois')).toHaveLength(2);
  });
  it('refuse les objets inconnus et signale le trop-plein', () => {
    const inv = new Inventory();
    expect(inv.add('licorne', 3)).toBe(3);
    expect(inv.add('pierre', 64 * 36 + 5)).toBe(5);
  });
  it('détecte la meilleure pioche', () => {
    const inv = new Inventory();
    inv.add('pioche_bois', 1); inv.add('pioche_fer', 1);
    expect(inv.bestTier()).toBe(3);
  });
});

describe('artisanat', () => {
  it('toutes les recettes utilisent des objets existants', () => {
    for (const r of RECIPES) {
      expect(ITEMS.has(r.out)).toBe(true);
      for (const k of Object.keys(r.inputs)) expect(ITEMS.has(k)).toBe(true);
    }
  });
  it('exige le poste de travail', () => {
    const inv = new Inventory();
    inv.add('planches', 3); inv.add('baton', 2);
    const r = RECIPES.find((x) => x.id === 'pioche_bois')!;
    expect(canCraft(inv, r, new Set())).toBe(false);
    expect(craft(inv, r, new Set(['etabli']))).toBe(true);
    expect(inv.count('pioche_bois')).toBe(1);
    expect(inv.count('planches')).toBe(0);
  });
  it('rend les ingrédients si le sac est plein', () => {
    const inv = new Inventory();
    for (let i = 0; i < 36; i++) inv.slots[i] = { item: 'pierre', n: 64 };
    inv.slots[0] = { item: 'tronc', n: 2 };
    const r = RECIPES.find((x) => x.id === 'planches')!;
    expect(craft(inv, r, new Set())).toBe(false);
    expect(inv.count('tronc')).toBe(2);
  });
  it('chaque offrande de phare est fabricable', () => {
    for (const p of PHARES) expect(RECIPES.some((r) => r.out === p.offrande)).toBe(true);
  });
});

describe('physique', () => {
  it('le joueur tombe puis se pose sur le sol', () => {
    const g = arena();
    g.teleport(0.5, 63, 0.5);
    run(g, 2);
    expect(g.body.y).toBeCloseTo(60, 3);
    expect(g.body.onGround).toBe(true);
  });
  it('les murs arrêtent le joueur', () => {
    const g = arena();
    for (let y = 60; y < 63; y++) for (let z = -6; z <= 6; z++) g.world.set(0, y, z, B.Pierre);
    g.teleport(-2.5, 60, 0.5);
    g.yaw = -Math.PI / 2; // regarde vers +x
    g.autoJump = false;
    run(g, 2, (i) => { i.forward = 1; i.yaw = -Math.PI / 2; });
    expect(g.body.x).toBeLessThanOrEqual(-0.3 + 1e-6);
    expect(collides(g.world, g.body.x, g.body.y, g.body.z)).toBe(false);
  });
  it('le rayon touche le bloc visé et la face voisine', () => {
    const g = arena();
    g.world.set(0, 60, -3, B.Brique);
    const h = raycast(g.world, 0.5, 60.5, 0.5, 0, 0, -1, 5)!;
    expect([h.x, h.y, h.z, h.block]).toEqual([0, 60, -3, B.Brique]);
    expect([h.px, h.py, h.pz]).toEqual([0, 60, -2]);
  });
  it('les chutes de plus de 3,5 blocs blessent', () => {
    const g = arena();
    g.teleport(0.5, 68, 0.5);
    for (let k = 0; k < 9; k++) g.world.set(0, 60 + k, 0, B.Air);
    run(g, 2);
    expect(g.health).toBeLessThan(20);
  });
});

describe('minage et pose', () => {
  it('casse un bloc en un temps qui dépend de la pioche', () => {
    const time = (tool?: string) => {
      const g = arena();
      if (tool) g.inv.add(tool, 1);
      g.world.set(0, 60, -2, B.Pierre);
      let t = 0;
      while (g.world.get(0, 60, -2) === B.Pierre && t < 20) { run(g, 0.05, (i) => { i.mine = true; i.pitch = -0.3; }); t += 0.05; }
      return { t, got: g.inv.count('pierre') };
    };
    const hand = time(), pick = time('pioche_pierre');
    expect(pick.t).toBeLessThan(hand.t / 2);
    expect(hand.got).toBe(0); // la pierre exige une pioche
    expect(pick.got).toBe(1);
  });
  it('pose le bloc tenu sur la face visée', () => {
    const g = arena();
    g.inv.add('planches', 5);
    g.world.set(0, 60, -3, B.Pierre);
    run(g, 1 / 60, (i) => { i.use = true; i.pitch = -0.36; });
    expect(g.world.get(0, 60, -2)).toBe(B.Planches);
    expect(g.inv.count('planches')).toBe(4);
    expect(g.stats['pose:planches']).toBe(1);
  });
  it('ne pose jamais un bloc dans le joueur', () => {
    const g = arena();
    g.inv.add('pierre', 1);
    expect(g.place(0, 60, 0, B.Pierre)).toBe(false);
    expect(g.place(0, 61, 0, B.Pierre)).toBe(false);
  });
  it('les incassables résistent', () => {
    const g = arena();
    g.breakBlock(0, 0, 0);
    expect(g.world.get(0, 0, 0)).toBe(B.Socle);
  });
});

describe('phares et objectifs', () => {
  it('allumer un phare consomme l’offrande, donne un éclat et une faveur', () => {
    const g = new Game(42);
    expect(g.lightPhare(0)).toBe(false);
    g.inv.add('flamme_verte', 1);
    expect(g.lightPhare(0)).toBe(true);
    expect(g.inv.count('flamme_verte')).toBe(0);
    expect(g.inv.count('eclat_vert')).toBe(1);
    const s = g.world.gen.sites[0];
    expect(g.world.get(s.x, s.y + 3, s.z)).toBe(B.PhareAllume);
    expect(g.done.has('phare0')).toBe(true);
    expect(g.compassTarget()).toBe(1);
  });
  it('le dernier phare termine l’histoire', () => {
    const g = new Game(42);
    g.inv.add('flamme_aurore', 1);
    g.lightPhare(4);
    expect(g.ended).toBe(true);
    expect(g.drainEvents().some((e) => e.t === 'end')).toBe(true);
  });
  it('les chapitres avancent dans l’ordre', () => {
    const done = new Set<string>();
    expect(currentChapter(done)).toBe(0);
    for (const q of CHAPTERS[0].quetes) done.add(q.id);
    expect(currentChapter(done)).toBe(1);
    expect(ALL_QUESTS.length).toBeGreaterThanOrEqual(39);
    expect(new Set(ALL_QUESTS.map((q) => q.id)).size).toBe(ALL_QUESTS.length);
  });
  it('les objectifs se valident à partir des statistiques', () => {
    const g = new Game(1);
    g.stats['recolte:tronc'] = 6;
    g.checkQuests();
    expect(g.done.has('bois')).toBe(true);
  });
});

describe('jour, nuit et brumes', () => {
  it('des brumes apparaissent la nuit et blessent le joueur immobile', () => {
    const g = arena(7);
    g.time = 600 * 0.6;
    run(g, 60);
    expect(g.stats.morts ?? 0).toBeGreaterThanOrEqual(0);
    expect(g.health < 20 || (g.stats.morts ?? 0) > 0).toBe(true);
  });
  it('une nuit traversée sans mourir est comptée', () => {
    const g = arena(7);
    g.time = 600 * 0.98;
    g.brumes = [];
    run(g, 20, () => { g.brumes = []; });
    expect(g.stats.nuits).toBe(1);
  });
  it('la mort renvoie au point de départ avec le sac intact', () => {
    const g = arena(3);
    g.inv.add('azurite', 4);
    g.hurt(25, 'brume');
    expect(g.drainEvents().find((e) => e.t === 'death')).toEqual({ t: 'death', cause: 'brume' });
    expect(g.health).toBe(20);
    expect(g.inv.count('azurite')).toBe(4);
    expect(Math.hypot(g.body.x - g.world.gen.spawn.x, g.body.z - g.world.gen.spawn.z)).toBeLessThan(2);
  });
  it('manger des baies soigne', () => {
    const g = arena();
    g.inv.add('baie', 2);
    g.hurt(6);
    run(g, 1 / 60, (i) => { i.use = true; i.slot = 0; i.pitch = 1.5; });
    expect(g.health).toBe(18);
    expect(g.inv.count('baie')).toBe(1);
  });
});

describe('cohérence des données', () => {
  it('chaque bloc posable a un objet et chaque butin existe', () => {
    for (const b of BLOCKS) if (b.drop) expect(ITEMS.has(b.drop), b.drop).toBe(true);
    for (const d of ITEMS.values()) if (d.block !== undefined) expect(BLOCKS[d.block].key).toBe(d.key);
    expect(item('azurite').nom).toBe('Azurite');
  });
});

describe('coffres', () => {
  it('stocke, rend et vide son contenu quand on le casse', () => {
    const g = arena();
    g.inv.add('coffre', 1);
    g.inv.add('azurite', 10);
    expect(g.place(0, 60, -2, B.Coffre)).toBe(true);
    const { key } = g.chest(0, 60, -2);
    const slot = g.inv.slots.findIndex((s) => s?.item === 'azurite');
    g.transfer(key, false, slot);
    expect(g.inv.count('azurite')).toBe(0);
    g.transfer(key, true, 0);
    expect(g.inv.count('azurite')).toBe(10);
    g.transfer(key, false, g.inv.slots.findIndex((s) => s?.item === 'azurite'));
    g.breakBlock(0, 60, -2);
    expect(g.inv.count('azurite')).toBe(10);
    expect(g.inv.count('coffre')).toBe(1);
    expect(g.chests.size).toBe(0);
  });
  it('s’ouvre en l’utilisant', () => {
    const g = arena();
    g.world.set(0, 60, -3, B.Coffre);
    run(g, 1 / 60, (i) => { i.use = true; i.pitch = -0.36; });
    expect(g.drainEvents().some((e) => e.t === 'chest')).toBe(true);
  });
});
