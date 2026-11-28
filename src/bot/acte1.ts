/** Acte I du bot : des premiers troncs à la Grande Aurore, puis l'acte II si demandé. */
import { B } from '../world/blocks';
import { planActe2 } from './acte2';
import type { Bot } from './bot';
import { Skill } from './nav';

/** Les sept chapitres de l'acte I ; lève une erreur (attrapée par le bot) à la première étape impossible. */
export function* planActe1(bot: Bot): Skill<boolean> {
  const g = bot.g;
  bot.say('Chapitre I');
  yield* bot.need(yield* bot.collect([B.Tronc, B.TroncSaule], 'tronc', 12), 'bois');
  yield* bot.craft('planches', 9);
  yield* bot.craft('baton', 2);
  yield* bot.need(yield* bot.ensureStation(B.Etabli, 'etabli'), 'établi');
  yield* bot.need(yield* bot.craft('pioche_bois'), 'pioche bois');
  yield* bot.need(yield* bot.collect([B.Pierre], 'pierre', 24), 'pierre');
  yield* bot.need(yield* bot.craft('pioche_pierre'), 'pioche pierre');
  yield* bot.need(yield* bot.collect([B.Buisson], 'baie', 3), 'baies');

  bot.say('Chapitre II');
  yield* bot.need(yield* bot.collect([B.Charbon], 'charbon', 22), 'charbon');
  yield* bot.need(yield* bot.collect([B.Pierre], 'pierre', 12), 'pierre four');
  yield* bot.need(yield* bot.ensureStation(B.Four, 'four'), 'four');
  yield* bot.need(yield* bot.collect([B.Sable], 'sable', 8), 'sable');
  yield* bot.need(yield* bot.craft('verre', 2), 'verre');
  yield* bot.need(yield* bot.craftUntil('baton', 6), 'bâtons');
  yield* bot.need(yield* bot.craft('lanterne', 2), 'lanternes');
  yield* bot.placeNear(B.Lanterne, 4);
  yield* bot.need(yield* bot.collect([B.Fleur], 'fleur', 3), 'coquelicots');

  bot.say('Chapitre III');
  yield* bot.need(yield* bot.collect([B.Cuivre], 'cuivre_brut', 8, 50), 'cuivre');
  yield* bot.need(yield* bot.craft('lingot_cuivre', 3), 'lingots cuivre');
  yield* bot.need(yield* bot.collect([B.Fer], 'fer_brut', 12, 36), 'fer');
  yield* bot.need(yield* bot.craft('lingot_fer', 6), 'lingots fer');
  yield* bot.need(yield* bot.craft('pioche_fer'), 'pioche fer');
  yield* bot.need(yield* bot.collect([B.Sable], 'sable', 4), 'sable 2');
  yield* bot.need(yield* bot.craft('verre', 1), 'verre 2');
  yield* bot.need(yield* bot.craftUntil('baton', 2), 'bâtons 2');
  yield* bot.need(yield* bot.craft('lanterne', 2), 'lanternes 2');
  yield* bot.need(yield* bot.craft('flamme_verte'), 'flamme verte');
  yield* bot.need(yield* bot.lightSite(0), 'phare 0');

  bot.say('Chapitre IV');
  yield* bot.need(yield* bot.goSite(1), 'désert');
  yield* bot.need(yield* bot.collect([B.Gres], 'gres', 8), 'grès');
  yield* bot.need(yield* bot.collect([B.Cactus], 'cactus', 2), 'cactus');
  yield* bot.need(yield* bot.craft('gres_taille', 2), 'grès taillé');
  yield* bot.need(yield* bot.craft('flamme_ocre'), 'flamme ocre');
  yield* bot.need(yield* bot.lightSite(1), 'phare 1');

  bot.say('Chapitre V');
  yield* bot.need(yield* bot.goSite(2), 'toundra');
  yield* bot.need(yield* bot.collect([B.Glace], 'glace', 8), 'glace');
  yield* bot.need(yield* bot.collect([B.FleurBleue], 'fleur_bleue', 3), 'bleuets');
  yield* bot.need(yield* bot.craft('flamme_givre'), 'flamme givre');
  yield* bot.need(yield* bot.lightSite(2), 'phare 2');

  bot.say('Chapitre VI');
  yield* bot.need(yield* bot.collect([B.Azurite], 'azurite', 13, 19), 'azurite');
  yield* bot.need(yield* bot.craft('pioche_azurite'), 'pioche azurite');
  yield* bot.need(yield* bot.goSite(3), 'marais');
  yield* bot.need(yield* bot.collect([B.Champignon], 'champignon', 6), 'lumicèpes');
  yield* bot.need(yield* bot.hunt(10), 'essences');
  yield* bot.need(yield* bot.craft('flamme_emeraude'), 'flamme émeraude');
  yield* bot.need(yield* bot.lightSite(3), 'phare 3');

  bot.say('Chapitre VII');
  yield* bot.need(yield* bot.craft('flamme_aurore'), 'flamme aurore');
  yield* bot.need(yield* bot.lightSite(4), 'phare 4');
  bot.say('Aurore atteinte');
  if (!g.ended || bot.stopAfterActe1) return g.ended;
  yield* bot.need(yield* planActe2(bot), 'acte II');
  bot.say('Lumière céleste');
  return g.finished;
}
