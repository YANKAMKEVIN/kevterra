/**
 * Bot joueur : termine l'histoire complète en n'utilisant que les entrées
 * et l'API publique du jeu (viser, miner, poser, fabriquer).
 */
import { RECIPES, recipeById } from '../game/crafting';
import { Game, Input } from '../game/game';
import { HOTBAR } from '../game/inventory';
import { item } from '../game/items';
import { PHARES } from '../game/phares';
import { EYE_H } from '../game/physics';
import { B } from '../world/blocks';
import { CHUNK, CHUNK_VOL, HEIGHT } from '../world/constants';
import { planActe2 } from './acte2';
import { Skill, aim, base, fillerCount, freeSpotNear, mineCell, wait, walkTo } from './nav';

export interface BotLog { t: number; msg: string }

export class Bot {
  readonly log: BotLog[] = [];
  private main: Skill<boolean>;
  done = false;
  success = false;
  phase = '';
  private blacklist = new Set<string>();
  /** Arrête le parcours à la Grande Aurore (acte I seul). */
  stopAfterActe1 = false;

  constructor(readonly g: Game) {
    this.main = this.plan();
  }

  say(msg: string): void {
    this.phase = msg;
    this.log.push({ t: Math.round(this.g.time), msg });
  }

  /** Entrée pour le prochain pas de simulation. */
  next(): Input {
    const g = this.g;
    if (Math.floor(g.time * 30) % 300 === 0) this.tidy();
    const reflex = this.reflex();
    if (reflex) return reflex;
    if (this.done) return base(g);
    const r = this.main.next();
    if (r.done) { this.done = true; this.success = r.value; return base(g); }
    return r.value;
  }

  /** Range le sac : jette le surplus de remplissage pour ne jamais être plein. */
  private tidy(): void {
    const g = this.g;
    const keep: Record<string, number> = { terre: 64, pierre: 128, basalte: 0, gravier: 0, essence_brume: 40, planches: 64, tronc: 16, pierre_abyssale: 32, nuagine: 32, neige: 32, sable: 32 };
    for (const [k, max] of Object.entries(keep)) {
      let total = 0;
      g.inv.slots.forEach((s, i) => {
        if (s?.item !== k) return;
        total += s.n;
        if (total > max + 64 || (max === 0 && g.inv.count('terre') > 16)) g.discard(i);
      });
    }
  }

  /** Réflexes prioritaires : se battre contre une brume proche, manger. */
  private reflex(): Input | null {
    const g = this.g;
    const b = g.body;
    let near = null, nd = 4.2;
    for (const m of g.brumes) {
      if (m.fade < 0.3 || m.fleeing) continue;
      const d = Math.hypot(m.x - b.x, m.y - b.y - EYE_H, m.z - b.z);
      if (d < nd) { nd = d; near = m; }
    }
    if (near) {
      const inp = base(g);
      aim(g, near.x, near.y, near.z, inp);
      inp.mine = true;
      if (nd > 2.5) inp.forward = 0.6;
      return inp;
    }
    if (g.health < 12 && g.inv.has('baie')) {
      const slot = g.inv.slots.findIndex((s) => s?.item === 'baie');
      if (slot >= HOTBAR) g.inv.swap(slot, HOTBAR - 1);
      const s2 = g.inv.slots.findIndex((s) => s?.item === 'baie');
      const inp = base(g);
      inp.slot = s2; inp.use = true;
      return inp;
    }
    return null;
  }

  // ————— Recherche —————
  findNearest(ids: number[], radiusChunks = 3, maxY = HEIGHT): [number, number, number] | null {
    const g = this.g;
    const want = new Uint8Array(256);
    for (const i of ids) want[i] = 1;
    const pcx = Math.floor(g.body.x / CHUNK), pcz = Math.floor(g.body.z / CHUNK);
    let best: [number, number, number] | null = null, bd = Infinity;
    for (let dz = -radiusChunks; dz <= radiusChunks; dz++) for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
      const c = g.world.getChunk(pcx + dx, pcz + dz);
      const bl = c.blocks;
      const lim = Math.min(CHUNK_VOL, maxY * CHUNK * CHUNK);
      for (let i = CHUNK * CHUNK; i < lim; i++) {
        if (!want[bl[i]]) continue;
        const x = c.cx * CHUNK + (i % CHUNK), z = c.cz * CHUNK + (Math.floor(i / CHUNK) % CHUNK), y = Math.floor(i / (CHUNK * CHUNK));
        const d = Math.hypot(x - g.body.x, z - g.body.z) + Math.abs(y - g.body.y) * 1.3;
        if (d < bd && !this.blacklist.has(`${x},${y},${z}`) && !this.underAltar(x, y, z)) { bd = d; best = [x, y, z]; }
      }
    }
    return best;
  }

  /** Case scellée sous une plateforme d'autel (incassable) : inaccessible. */
  private underAltar(x: number, y: number, z: number): boolean {
    return this.g.world.gen.sites.some((s) => Math.abs(x - s.x) <= 5 && Math.abs(z - s.z) <= 5 && y <= s.y);
  }

  // ————— Compétences —————
  *collect(ids: number[], key: string, count: number, maxY = HEIGHT): Skill {
    const g = this.g;
    let explore = 0;
    while (g.inv.count(key) < count) {
      const t = this.findNearest(ids, explore > 3 ? 4 : 3, maxY);
      if (!t) {
        if (++explore > 25) return false;
        const a = explore * 2.4;
        const ok = yield* walkTo(g, Math.floor(g.body.x + Math.cos(a) * 40), Math.floor(g.body.y), Math.floor(g.body.z + Math.sin(a) * 40), { tol: 3, vtol: 40, maxTime: 60 });
        void ok;
        continue;
      }
      const [x, y, z] = t;
      const reached = yield* walkTo(g, x, y, z, { tol: 2.2, vtol: 2, maxTime: 150 });
      const before = g.inv.count(key);
      if (g.world.get(x, y, z) !== B.Air && reached) yield* mineCell(g, x, y, z);
      if (g.inv.count(key) === before && ids.includes(g.world.get(x, y, z))) this.blacklist.add(`${x},${y},${z}`);
    }
    return true;
  }

  *ensureStation(id: number, key: 'etabli' | 'four'): Skill {
    const g = this.g;
    if (g.stationsNear().has(key)) return true;
    if (!g.inv.has(key)) {
      if (key === 'four' && !(yield* this.craft('four'))) return false;
      if (key === 'etabli' && !(yield* this.craft('etabli'))) return false;
    }
    return yield* this.placeOne(id);
  }

  /** Pose un bloc à côté du joueur, en dégageant la place s'il le faut. */
  *placeOne(id: number): Skill {
    const g = this.g;
    const spot = freeSpotNear(g);
    if (spot && g.place(spot[0], spot[1], spot[2], id)) return true;
    const fx = Math.floor(g.body.x), fy = Math.floor(g.body.y + 0.01), fz = Math.floor(g.body.z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
      const x = fx + dx, z = fz + dz;
      if (!g.world.isSolid(x, fy - 1, z)) continue;
      if (g.world.isSolid(x, fy, z) && !(yield* mineCell(g, x, fy, z))) continue;
      yield* wait(g, 0.1);
      if (g.place(x, fy, z, id)) return true;
    }
    return false;
  }

  /** Fabrique (avec le poste requis, posé au besoin). */
  *craft(id: string, times = 1, depth = 0): Skill {
    const g = this.g;
    const r = recipeById(id) ?? RECIPES.find((x) => x.out === id);
    if (!r) return false;
    for (let i = 0; i < times; i++) {
      // Fabrique d'abord les ingrédients intermédiaires manquants (planches, bâtons…).
      const needs: [string, number][] = Object.entries(r.inputs);
      if (r.station === 'etabli' && !g.stationsNear().has('etabli') && !g.inv.has('etabli')) needs.push(['planches', (r.inputs.planches ?? 0) + 4]);
      for (const [k, n] of needs) {
        if (g.inv.count(k) >= n || depth > 3) continue;
        const sub = k === 'planches' && !g.inv.has('tronc') ? recipeById('planches_saule') : RECIPES.find((x) => x.out === k);
        if (sub && !(yield* this.craftUntil(sub.id, n, depth + 1))) return false;
      }
      if (r.station === 'etabli' && !(yield* this.ensureStation(B.Etabli, 'etabli'))) return false;
      if (r.station === 'four') {
        if (!g.stationsNear().has('four') && !g.inv.has('four')) {
          if (!(yield* this.ensureStation(B.Etabli, 'etabli'))) return false;
        }
        if (!(yield* this.ensureStation(B.Four, 'four'))) return false;
      }
      if (!g.craft(r)) { this.say(`échec fabrication ${id}`); return false; }
      yield base(g);
    }
    return true;
  }

  /** Fabrique jusqu'à posséder n exemplaires. */
  *craftUntil(id: string, n: number, depth = 0): Skill {
    const r = recipeById(id) ?? RECIPES.find((x) => x.out === id)!;
    const missing = n - this.g.inv.count(r.out);
    if (missing <= 0) return true;
    return yield* this.craft(r.id, Math.ceil(missing / r.n), depth);
  }

  *placeNear(id: number, n: number): Skill {
    const g = this.g;
    for (let i = 0, fails = 0; i < n; i++) {
      if (!(yield* this.placeOne(id))) {
        if (++fails > 8) return false;
        yield* walkTo(g, Math.floor(g.body.x) + 3, Math.floor(g.body.y), Math.floor(g.body.z), { tol: 0.8, maxTime: 10 });
        i--;
        continue;
      }
      yield* walkTo(g, Math.floor(g.body.x) + 2, Math.floor(g.body.y), Math.floor(g.body.z) + 1, { tol: 0.8, maxTime: 6 });
    }
    return true;
  }

  *goSite(i: number): Skill {
    const s = this.g.world.gen.sites[i];
    // De quoi monter en pilier et ponter en route.
    if (fillerCount(this.g) < 40) yield* this.collect([B.Pierre], 'pierre', this.g.inv.count('pierre') + 48 - fillerCount(this.g));
    this.say(`route vers ${PHARES[i].nom}`);
    // Approche par l'extérieur de la plateforme (incassable), à la bonne hauteur, puis entrée à plat.
    for (const [ox, oz] of [[6, 0], [0, 6], [-6, 0], [0, -6]]) {
      const ok = yield* walkTo(this.g, s.x + ox, s.y + 1, s.z + oz, { tol: 0.7, vtol: 0, maxTime: 600 });
      if (ok && (yield* walkTo(this.g, s.x + Math.sign(ox) * 2, s.y + 1, s.z + Math.sign(oz) * 2, { tol: 1, vtol: 1, maxTime: 60 }))) return true;
    }
    return false;
  }

  *lightSite(i: number): Skill {
    const g = this.g;
    if (!(yield* this.goSite(i))) return false;
    const s = g.world.gen.sites[i];
    for (let k = 0; k < 20 && !g.lit[i]; k++) {
      const inp = base(g);
      aim(g, s.x + 0.5, s.y + 2.5, s.z + 0.5, inp);
      inp.use = k % 2 === 1;
      yield inp;
    }
    return g.lit[i];
  }

  *waitNight(): Skill {
    while (!this.g.isNight()) yield base(this.g);
    return true;
  }

  /** Chasse nocturne loin des lanternes jusqu'à obtenir n essences. */
  *hunt(n: number): Skill {
    const g = this.g;
    while (g.inv.count('essence_brume') < n || (g.stats.brumes ?? 0) < 3) {
      yield* this.waitNight();
      while (g.isNight() && (g.inv.count('essence_brume') < n || (g.stats.brumes ?? 0) < 3)) yield base(g);
    }
    return true;
  }

  *need(ok: boolean, what: string): Skill {
    if (!ok) { this.say(`ÉCHEC : ${what}`); throw new Error(what); }
    yield base(this.g);
    return true;
  }

  // ————— Histoire complète —————
  *plan(): Skill<boolean> {
    const g = this.g;
    try {
      this.say('Chapitre I');
      yield* this.need(yield* this.collect([B.Tronc, B.TroncSaule], 'tronc', 12), 'bois');
      yield* this.craft('planches', 9);
      yield* this.craft('baton', 2);
      yield* this.need(yield* this.ensureStation(B.Etabli, 'etabli'), 'établi');
      yield* this.need(yield* this.craft('pioche_bois'), 'pioche bois');
      yield* this.need(yield* this.collect([B.Pierre], 'pierre', 24), 'pierre');
      yield* this.need(yield* this.craft('pioche_pierre'), 'pioche pierre');
      yield* this.need(yield* this.collect([B.Buisson], 'baie', 3), 'baies');

      this.say('Chapitre II');
      yield* this.need(yield* this.collect([B.Charbon], 'charbon', 22), 'charbon');
      yield* this.need(yield* this.collect([B.Pierre], 'pierre', 12), 'pierre four');
      yield* this.need(yield* this.ensureStation(B.Four, 'four'), 'four');
      yield* this.need(yield* this.collect([B.Sable], 'sable', 8), 'sable');
      yield* this.need(yield* this.craft('verre', 2), 'verre');
      yield* this.need(yield* this.craftUntil('baton', 6), 'bâtons');
      yield* this.need(yield* this.craft('lanterne', 2), 'lanternes');
      yield* this.placeNear(B.Lanterne, 4);
      yield* this.need(yield* this.collect([B.Fleur], 'fleur', 3), 'coquelicots');

      this.say('Chapitre III');
      yield* this.need(yield* this.collect([B.Cuivre], 'cuivre_brut', 8, 50), 'cuivre');
      yield* this.need(yield* this.craft('lingot_cuivre', 3), 'lingots cuivre');
      yield* this.need(yield* this.collect([B.Fer], 'fer_brut', 12, 36), 'fer');
      yield* this.need(yield* this.craft('lingot_fer', 6), 'lingots fer');
      yield* this.need(yield* this.craft('pioche_fer'), 'pioche fer');
      yield* this.need(yield* this.collect([B.Sable], 'sable', 4), 'sable 2');
      yield* this.need(yield* this.craft('verre', 1), 'verre 2');
      yield* this.need(yield* this.craftUntil('baton', 2), 'bâtons 2');
      yield* this.need(yield* this.craft('lanterne', 2), 'lanternes 2');
      yield* this.need(yield* this.craft('flamme_verte'), 'flamme verte');
      yield* this.need(yield* this.lightSite(0), 'phare 0');

      this.say('Chapitre IV');
      yield* this.need(yield* this.goSite(1), 'désert');
      yield* this.need(yield* this.collect([B.Gres], 'gres', 8), 'grès');
      yield* this.need(yield* this.collect([B.Cactus], 'cactus', 2), 'cactus');
      yield* this.need(yield* this.craft('gres_taille', 2), 'grès taillé');
      yield* this.need(yield* this.craft('flamme_ocre'), 'flamme ocre');
      yield* this.need(yield* this.lightSite(1), 'phare 1');

      this.say('Chapitre V');
      yield* this.need(yield* this.goSite(2), 'toundra');
      yield* this.need(yield* this.collect([B.Glace], 'glace', 8), 'glace');
      yield* this.need(yield* this.collect([B.FleurBleue], 'fleur_bleue', 3), 'bleuets');
      yield* this.need(yield* this.craft('flamme_givre'), 'flamme givre');
      yield* this.need(yield* this.lightSite(2), 'phare 2');

      this.say('Chapitre VI');
      yield* this.need(yield* this.collect([B.Azurite], 'azurite', 13, 19), 'azurite');
      yield* this.need(yield* this.craft('pioche_azurite'), 'pioche azurite');
      yield* this.need(yield* this.goSite(3), 'marais');
      yield* this.need(yield* this.collect([B.Champignon], 'champignon', 6), 'lumicèpes');
      yield* this.need(yield* this.hunt(10), 'essences');
      yield* this.need(yield* this.craft('flamme_emeraude'), 'flamme émeraude');
      yield* this.need(yield* this.lightSite(3), 'phare 3');

      this.say('Chapitre VII');
      yield* this.need(yield* this.craft('flamme_aurore'), 'flamme aurore');
      yield* this.need(yield* this.lightSite(4), 'phare 4');
      this.say('Aurore atteinte');
      if (!g.ended || this.stopAfterActe1) return g.ended;
      yield* this.need(yield* planActe2(this), 'acte II');
      this.say('Lumière céleste');
      return g.finished;
    } catch (e) {
      this.say(String(e));
      return false;
    }
  }
}

/** Fait tourner le bot en accéléré (sans rendu). */
export function runBot(g: Game, maxGameSeconds: number, dt = 1 / 30, onStep?: (b: Bot) => void, acte1Only = false): Bot {
  const bot = new Bot(g);
  bot.stopAfterActe1 = acte1Only;
  while (!bot.done && g.time < maxGameSeconds) {
    g.tick(dt, bot.next());
    g.drainEvents();
    onStep?.(bot);
  }
  return bot;
}

export const describeInventory = (g: Game): string =>
  g.inv.slots.filter(Boolean).map((s) => `${item(s!.item).nom}×${s!.n}`).join(', ');
