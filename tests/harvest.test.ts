import { describe, expect, it } from 'vitest';
import { CHEST_SLOTS, openChest, transferStack } from '../src/game/chests';
import { RECIPES, canCraft, craft, recipeById } from '../src/game/crafting';
import { Game } from '../src/game/game';
import { HOTBAR, Inventory, SLOTS } from '../src/game/inventory';
import { ITEMS, MINING_SPEED, item } from '../src/game/items';
import { miningTime } from '../src/game/mining';
import { B, BLOCKS } from '../src/world/blocks';

const ALL = new Set(['etabli', 'four'] as const);
function flatGame(): Game {
  const g = new Game(42);
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
    g.world.set(x, 59, z, B.Pierre);
    for (let k = 0; k < 5; k++) g.world.set(x, 60 + k, z, B.Air);
  }
  g.teleport(0.5, 60, 0.5);
  return g;
}

describe('inventaire', () => {
  it('a 36 cases dont 9 en barre rapide', () => {
    expect(new Inventory().slots).toHaveLength(SLOTS);
    expect(HOTBAR).toBe(9);
  });
  it('respecte la taille de pile de chaque objet', () => {
    const inv = new Inventory();
    expect(inv.add('pioche_fer', 3)).toBe(0);
    expect(inv.slots.filter((s) => s?.item === 'pioche_fer')).toHaveLength(3); // outils : 1 par case
    inv.add('pierre', 130);
    expect(inv.slots.filter((s) => s?.item === 'pierre').map((s) => s!.n)).toEqual([64, 64, 2]);
  });
  it('complète les piles existantes avant d’ouvrir une nouvelle case', () => {
    const inv = new Inventory();
    inv.add('sable', 60);
    inv.add('terre', 1);
    inv.add('sable', 10);
    expect(inv.slots[0]).toEqual({ item: 'sable', n: 64 });
    expect(inv.slots[1]).toEqual({ item: 'terre', n: 1 });
    expect(inv.slots[2]).toEqual({ item: 'sable', n: 6 });
  });
  it('refuse les quantités nulles ou négatives sans rien modifier', () => {
    const inv = new Inventory();
    expect(inv.add('pierre', 0)).toBe(0);
    expect(inv.add('pierre', -3)).toBe(-3);
    expect(inv.slots.every((s) => s === null)).toBe(true);
  });
  it('remove est tout ou rien et vide les cases épuisées', () => {
    const inv = new Inventory();
    inv.add('charbon', 70);
    expect(inv.remove('charbon', 71)).toBe(false);
    expect(inv.count('charbon')).toBe(70);
    expect(inv.remove('charbon', 70)).toBe(true);
    expect(inv.slots.every((s) => s === null)).toBe(true);
  });
  it('takeFromSlot et swap', () => {
    const inv = new Inventory();
    inv.add('pain', 2);
    inv.swap(0, 5);
    expect(inv.slots[0]).toBeNull();
    expect(inv.takeFromSlot(5)).toBe('pain');
    expect(inv.takeFromSlot(5)).toBe('pain');
    expect(inv.slots[5]).toBeNull();
    expect(inv.takeFromSlot(5)).toBeNull();
  });
  it('sait quand il est plein', () => {
    const inv = new Inventory();
    expect(inv.isFull()).toBe(false);
    for (let i = 0; i < SLOTS; i++) inv.add('pioche_bois', 1);
    expect(inv.isFull()).toBe(true);
    expect(inv.add('pioche_bois', 1)).toBe(1);
  });
  it('meilleure pioche : la plus haute possédée, 0 à mains nues', () => {
    const inv = new Inventory();
    expect(inv.bestTier()).toBe(0);
    inv.add('pioche_azurite', 1);
    inv.add('pioche_bois', 1);
    expect(inv.bestTier()).toBe(item('pioche_azurite').tier);
  });
});

describe('artisanat', () => {
  it('chaque recette a un identifiant unique et une quantité positive', () => {
    const ids = RECIPES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RECIPES) { expect(r.n).toBeGreaterThan(0); expect(Object.keys(r.inputs).length).toBeGreaterThan(0); }
  });
  it('fabrique exactement : consomme les ingrédients et donne n objets', () => {
    for (const r of RECIPES) {
      const inv = new Inventory();
      for (const [k, n] of Object.entries(r.inputs)) inv.add(k, n);
      expect(craft(inv, r, ALL), r.id).toBe(true);
      for (const k of Object.keys(r.inputs)) if (k !== r.out) expect(inv.count(k), `${r.id}:${k}`).toBe(0);
      expect(inv.count(r.out), r.id).toBe(r.n);
    }
  });
  it('refuse sans ingrédients suffisants, sans rien consommer', () => {
    const r = recipeById('pioche_fer')!;
    const inv = new Inventory();
    inv.add('lingot_fer', 2); inv.add('baton', 2);
    expect(canCraft(inv, r, ALL)).toBe(false);
    expect(craft(inv, r, ALL)).toBe(false);
    expect(inv.count('lingot_fer')).toBe(2);
  });
  it('les recettes « main » se font partout, les autres exigent leur poste', () => {
    for (const r of RECIPES) {
      const inv = new Inventory();
      for (const [k, n] of Object.entries(r.inputs)) inv.add(k, n);
      expect(canCraft(inv, r, new Set()), r.id).toBe(r.station === 'main');
    }
  });
  it('tout est fabricable à partir des ressources du monde (aucune boucle impossible)', () => {
    const natural = new Set<string>();
    for (const b of BLOCKS) if (b.drop) natural.add(b.drop);
    // Butins hors blocs : graines (herbes), blé (moisson), essence (brumes), laine (lainards), éclats (phares).
    for (const k of ['graine', 'ble', 'essence_brume', 'laine', 'baie', 'eclat_vert', 'eclat_ocre', 'eclat_givre', 'eclat_emeraude', 'eclat_aurore']) natural.add(k);
    const known = new Set(natural);
    let grew = true;
    while (grew) {
      grew = false;
      for (const r of RECIPES) if (!known.has(r.out) && Object.keys(r.inputs).every((k) => known.has(k))) { known.add(r.out); grew = true; }
    }
    for (const r of RECIPES) expect(known.has(r.out), r.out).toBe(true);
  });
  it('Game.craft vérifie les postes à portée et compte la fabrication', () => {
    const g = flatGame();
    g.inv.add('pierre', 8);
    expect(g.craft('four')).toBe(false); // pas d'établi
    g.world.set(2, 60, 0, B.Etabli);
    expect(g.stationsNear().has('etabli')).toBe(true);
    expect(g.craft('four')).toBe(true);
    expect(g.stats['fabrique:four']).toBe(1);
    expect(g.drainEvents().some((e) => e.t === 'craft')).toBe(true);
    expect(g.craft('recette_inconnue')).toBe(false);
  });
});

describe('récolte', () => {
  it('le temps de minage suit la dureté et la pioche, la faveur l’accélère', () => {
    expect(miningTime(4, 2, false)).toBeLessThan(miningTime(4, 1, false));
    expect(miningTime(4, 1, true)).toBeLessThan(miningTime(4, 1, false));
    expect(miningTime(0, 0, false)).toBe(0.05);
    for (let t = 1; t < MINING_SPEED.length; t++) expect(MINING_SPEED[t]).toBeGreaterThan(MINING_SPEED[t - 1]);
  });
  it('chaque bloc cassable donne son butin avec la bonne pioche, rien sans', () => {
    for (const def of BLOCKS) {
      if (!def.drop || !isFinite(def.hardness) || def.tier === 0 || def.shape === 'cross') continue;
      const g = flatGame();
      g.world.set(0, 60, -2, def.id);
      g.breakBlock(0, 60, -2);
      expect(g.inv.count(def.drop), `${def.key} à mains nues`).toBe(0);
      const g2 = flatGame();
      const pick = [...ITEMS.values()].find((i) => i.kind === 'outil' && (i.tier ?? 0) >= def.tier)!;
      g2.inv.add(pick.key, 1);
      g2.world.set(0, 60, -2, def.id);
      g2.breakBlock(0, 60, -2);
      expect(g2.inv.count(def.drop), def.key).toBe(1);
      expect(g2.world.get(0, 60, -2)).toBe(B.Air);
    }
  });
  it('casser un bloc au bord de l’eau laisse l’eau couler dedans', () => {
    const g = flatGame();
    g.world.set(0, 60, -2, B.Terre);
    g.world.set(1, 60, -2, B.Eau);
    g.breakBlock(0, 60, -2);
    expect(g.world.get(0, 60, -2)).toBe(B.Eau);
  });
  it('une fleur posée sur un bloc tombe avec lui', () => {
    const g = flatGame();
    g.world.set(0, 60, -2, B.Terre);
    g.world.set(0, 61, -2, B.Fleur);
    g.breakBlock(0, 60, -2);
    expect(g.world.get(0, 61, -2)).toBe(B.Air);
    expect(g.inv.count('fleur')).toBe(1);
  });
  it('sac plein : le butin perdu est signalé', () => {
    const g = flatGame();
    for (let i = 0; i < SLOTS; i++) g.inv.add('pioche_bois', 1);
    g.drainEvents();
    g.gain('pierre', 1);
    expect(g.drainEvents().some((e) => e.t === 'toast' && e.tone === 'warn')).toBe(true);
    expect(g.stats['recolte:pierre'] ?? 0).toBe(0);
  });
  it('les statistiques de récolte ne comptent que ce qui est entré dans le sac', () => {
    const g = flatGame();
    g.gain('tronc', 3);
    expect(g.stats['recolte:tronc']).toBe(3);
  });
});

describe('coffres', () => {
  it('créés vides à la première ouverture, 27 cases', () => {
    const m = new Map();
    expect(openChest(m, '1,2,3')).toHaveLength(CHEST_SLOTS);
    expect(openChest(m, '1,2,3')).toBe(openChest(m, '1,2,3'));
  });
  it('déposer complète les piles du coffre puis les cases vides', () => {
    const m = new Map(); const inv = new Inventory();
    const c = openChest(m, 'k');
    c[3] = { item: 'pierre', n: 60 };
    inv.add('pierre', 10);
    transferStack(m, inv, 'k', false, 0);
    expect(c[3]).toEqual({ item: 'pierre', n: 64 });
    expect(c[0]).toEqual({ item: 'pierre', n: 6 });
    expect(inv.slots[0]).toBeNull();
  });
  it('reprendre vers un sac plein laisse le reste dans le coffre', () => {
    const m = new Map(); const inv = new Inventory();
    for (let i = 0; i < SLOTS; i++) inv.add('pioche_bois', 1);
    const c = openChest(m, 'k');
    c[0] = { item: 'pierre', n: 5 };
    transferStack(m, inv, 'k', true, 0);
    expect(c[0]).toEqual({ item: 'pierre', n: 5 });
  });
  it('un coffre plein refuse le surplus, qui reste dans le sac', () => {
    const m = new Map(); const inv = new Inventory();
    const c = openChest(m, 'k');
    for (let i = 0; i < CHEST_SLOTS; i++) c[i] = { item: 'terre', n: 64 };
    inv.add('sable', 3);
    transferStack(m, inv, 'k', false, 0);
    expect(inv.slots[0]).toEqual({ item: 'sable', n: 3 });
  });
  it('un coffre inconnu ou une case vide ne fait rien', () => {
    const m = new Map(); const inv = new Inventory();
    transferStack(m, inv, 'absent', true, 0);
    openChest(m, 'k');
    transferStack(m, inv, 'k', true, 0);
    transferStack(m, inv, 'k', false, 0);
    expect(inv.slots.every((s) => s === null)).toBe(true);
  });
});
