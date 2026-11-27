/** Acte II du bot : jardin, lainards, abysses, île du ciel et Phare céleste. */
import { isAdult } from '../game/animals';
import { TILLABLE } from '../game/farm';
import { Game, Input } from '../game/game';
import { HOTBAR } from '../game/inventory';
import { B, BLOCKS, SOLID } from '../world/blocks';
import type { Bot } from './bot';
import { Skill, aim, base, mineCell, wait, walkTo } from './nav';

/** Met l'objet dans la barre rapide et renvoie sa case (ou -1). */
export function holdSlot(g: Game, key: string): number {
  let i = g.inv.slots.findIndex((s) => s?.item === key);
  if (i < 0) return -1;
  if (i >= HOTBAR) { g.inv.swap(i, HOTBAR - 2); i = HOTBAR - 2; }
  return i;
}

/** Vise le dessus de la case (x, y, z) et utilise l'objet `key`. */
function* useOn(g: Game, key: string, x: number, y: number, z: number): Skill {
  const slot = holdSlot(g, key);
  if (slot < 0) return false;
  for (let k = 0; k < 3; k++) {
    const inp: Input = base(g);
    aim(g, x + 0.5, y + 0.98, z + 0.5, inp);
    inp.slot = slot;
    inp.use = k === 2;
    yield inp;
  }
  return true;
}

/** Cases cultivables autour de (cx, cz) : sol labourable, deux cases d'air au-dessus. */
function plots(g: Game, cx: number, cy: number, cz: number, n: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  const w = g.world;
  for (let r = 2; r <= 7 && out.length < n; r++) {
    for (let dx = -r; dx <= r && out.length < n; dx++) for (let dz = -r; dz <= r && out.length < n; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = cx + dx, z = cz + dz;
      for (let y = cy + 1; y >= cy - 2; y--) {
        const b = w.get(x, y, z);
        if (!SOLID[b]) continue;
        const up = w.get(x, y + 1, z);
        if ((TILLABLE.has(b) || b === B.TerreLabouree) && (up === B.Air || BLOCKS[up].shape === 'cross') && !SOLID[w.get(x, y + 2, z)]) out.push([x, y, z]);
        break;
      }
    }
  }
  return out;
}

const here = (g: Game): [number, number, number] => [Math.floor(g.body.x), Math.floor(g.body.y + 0.01) - 1, Math.floor(g.body.z)];

/** Rejoint un terrain cultivable (au moins 12 parcelles) autour de (cx, cz). */
function* findField(g: Game, cx: number, cy: number, cz: number): Skill {
  for (let k = 0; k < 16; k++) {
    if (plots(g, ...here(g), 14).length >= 12) return true;
    const a = k * 2.4, r = 12 + (k % 4) * 6;
    const x = Math.floor(cx + Math.cos(a) * r), z = Math.floor(cz + Math.sin(a) * r);
    yield* walkTo(g, x, g.world.surfaceY(x, z, cy + 10) + 1, z, { tol: 2, vtol: 3, maxTime: 60 });
  }
  return plots(g, ...here(g), 14).length >= 8;
}

/** Laboure, sème, attend la moisson et récolte jusqu'à posséder `want` gerbes. */
function* farm(bot: Bot, want: number): Skill {
  const g = bot.g;
  const field = plots(g, ...here(g), 14);
  if (field.length < 8) return false;
  for (let cycle = 0; g.inv.count('ble') < want && cycle < 6; cycle++) {
    bot.say(`jardin : cycle ${cycle + 1}`);
    for (const [x, y, z] of field) {
      if (g.world.get(x, y, z) !== B.TerreLabouree) {
        yield* walkTo(g, x, y + 1, z, { tol: 2.5, vtol: 2, maxTime: 20 });
        yield* useOn(g, 'houe', x, y, z);
      }
      if (g.world.get(x, y + 1, z) === B.Air && g.inv.has('graine')) {
        yield* walkTo(g, x, y + 1, z, { tol: 2.5, vtol: 2, maxTime: 20 });
        yield* useOn(g, 'graine', x, y, z);
      }
    }
    // Attente de la moisson (les brumes sont gérées par les réflexes).
    const t0 = g.time;
    while (g.time - t0 < 200 && field.some(([x, y, z]) => { const b = g.world.get(x, y + 1, z); return b >= B.Ble0 && b < B.Ble3; })) yield base(g);
    for (const [x, y, z] of field) {
      if (g.world.get(x, y + 1, z) !== B.Ble3) continue;
      yield* walkTo(g, x, y + 1, z, { tol: 2.5, vtol: 2, maxTime: 20 });
      yield* mineCell(g, x, y + 1, z);
    }
  }
  return g.inv.count('ble') >= want;
}

/** Nourrit les lainards jusqu'aux objectifs de laine et de naissance. */
function* herd(bot: Bot, laine: number): Skill {
  const g = bot.g;
  const t0 = g.time;
  const tries = new Map<number, number>(); // tentatives ratées par lainard
  while (g.inv.count('laine') < laine || (g.stats.naissances ?? 0) < 1 || (g.stats.nourrit ?? 0) < 4) {
    if (g.time - t0 > 900 || !g.inv.has('ble')) return false;
    const slot = holdSlot(g, 'ble');
    // Le plus proche, adulte et affamé ; à défaut on attend qu'ils approchent (le blé les attire).
    // Priorité au voisin d'un lainard repu : c'est ainsi que naissent les petits.
    const lover = g.herd.list.find((a) => isAdult(a) && a.fed > 0 && a.loveCd <= 0);
    const score = (a: { x: number; z: number }) => Math.hypot(a.x - g.body.x, a.z - g.body.z) + (lover && Math.hypot(a.x - lover.x, a.z - lover.z) < 6 ? -20 : 0);
    const hungry = g.herd.list.filter((a) => isAdult(a) && a.fed <= 0 && a.woolCd <= 0 && (tries.get(a.id) ?? 0) < 4).sort((a, b) => score(a) - score(b))[0];
    if (!hungry) {
      if (tries.size) { tries.clear(); yield* walkTo(g, Math.floor(g.body.x) + 3, Math.floor(g.body.y), Math.floor(g.body.z) + 2, { tol: 1.2, vtol: 2, maxTime: 4 }); }
      const inp = base(g); inp.slot = slot; yield inp;
      continue;
    }
    const d = Math.hypot(hungry.x - g.body.x, hungry.z - g.body.z);
    if (d > 2.6 || Math.abs(hungry.y - g.body.y) > 1.5) {
      const t1 = g.time;
      yield* walkTo(g, Math.floor(hungry.x), Math.floor(hungry.y), Math.floor(hungry.z), { tol: 1.2, vtol: 1, maxTime: 12 });
      if (g.time === t1) yield base(g); // jamais de boucle sans pas de simulation
      continue;
    }
    for (let k = 0; k < 3; k++) {
      const inp = base(g);
      aim(g, hungry.x, hungry.y + 0.7, hungry.z, inp);
      inp.slot = slot;
      inp.use = k === 2;
      yield inp;
    }
    if (hungry.fed <= 0) tries.set(hungry.id, (tries.get(hungry.id) ?? 0) + 1);
    yield* wait(g, 0.3);
  }
  return true;
}

/** Prépare de quoi monter en pilier et ponter jusqu'aux îles. */
function* fillers(bot: Bot, n: number): Skill {
  const g = bot.g;
  const have = () => g.inv.count('pierre') + g.inv.count('terre') + g.inv.count('pierre_abyssale');
  if (have() >= n) return true;
  return yield* bot.collect([B.Pierre], 'pierre', Math.min(190, g.inv.count('pierre') + n - have()));
}

export function* planActe2(bot: Bot): Skill {
  const g = bot.g;
  bot.say('Chapitre VIII');
  // Fait de la place : les matières de l'acte I ne servent plus.
  const old = new Set(['sable', 'gres', 'gres_taille', 'cactus', 'glace', 'fleur_bleue', 'fleur', 'champignon', 'cuivre_brut', 'lingot_cuivre', 'essence_brume', 'verre', 'brique', 'gravier', 'basalte', 'baie']);
  g.inv.slots.forEach((s, i) => { if (s && old.has(s.item)) g.discard(i); });
  // Retour aux prairies par le réseau des phares.
  g.travel(0);
  yield* wait(g, 0.5);
  const s0 = g.world.gen.sites[0];
  // Quitte la plateforme (incassable) à plat avant de creuser quoi que ce soit.
  yield* walkTo(g, s0.x + 7, s0.y + 1, s0.z, { tol: 1, vtol: 3, maxTime: 30 });

  // Réserves de base : pierre (four, remblai) et charbon (fonte).
  if (g.inv.count('pierre') < 24) yield* bot.need(yield* bot.collect([B.Pierre], 'pierre', 24), 'pierre');
  if (g.inv.count('charbon') < 4) yield* bot.need(yield* bot.collect([B.Charbon], 'charbon', 4), 'charbon');
  if (g.inv.count('lingot_fer') < 2) {
    yield* bot.need(yield* bot.collect([B.Fer], 'fer_brut', 2, 36), 'fer houe');
    yield* bot.need(yield* bot.craft('lingot_fer'), 'lingot houe');
  }
  yield* bot.need(yield* bot.craftUntil('baton', 2), 'bâtons houe');
  yield* bot.need(yield* bot.craft('houe'), 'houe');
  yield* bot.need(yield* bot.collect([B.HerbeHaute], 'graine', 14), 'graines');
  yield* bot.need(yield* findField(g, s0.x, s0.y, s0.z), 'champ');
  yield* bot.need(yield* farm(bot, 26), 'moisson');
  yield* bot.need(yield* bot.craft('pain', 4), 'pain');

  bot.say('Chapitre IX');
  let herded = false;
  for (let k = 0; k < 3 && !herded; k++) {
    if (g.inv.count('ble') < 6) yield* farm(bot, 14);
    herded = yield* herd(bot, 6);
  }
  yield* bot.need(herded, 'lainards');

  // Le jardin est fait : outils et restes inutiles libèrent le sac.
  const done = new Set(['pioche_bois', 'pioche_pierre', 'pioche_fer', 'houe', 'graine', 'essence_brume', 'fleur', 'baie', 'lanterne', 'neige', 'glace']);
  g.inv.slots.forEach((st, i) => { if (st && done.has(st.item)) g.discard(i); });

  bot.say('Chapitre X');
  yield* bot.need(yield* walkTo(g, Math.floor(g.body.x), 8, Math.floor(g.body.z), { tol: 1, vtol: 0.5, maxTime: 200 }), 'abysses');
  yield* bot.need(yield* bot.collect([B.Abyssite], 'abyssite', 6, 13), 'cristaux');
  yield* bot.need(yield* bot.collect([B.Lumimousse], 'lumimousse', 4, 13), 'lumimousse');

  bot.say('Chapitre XI');
  yield* bot.need(yield* fillers(bot, 150), 'remblai');
  yield* bot.need(yield* bot.goSite(5), 'île du ciel');
  yield* bot.need(yield* bot.collect([B.Astrelite], 'astrelite', 8), 'astrélite');
  yield* bot.need(yield* bot.craft('flamme_celeste'), 'flamme céleste');
  yield* bot.need(yield* bot.lightSite(5), 'phare céleste');
  return g.finished;
}
