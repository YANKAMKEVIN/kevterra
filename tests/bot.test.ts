import { describe, expect, it } from 'vitest';
import { runBot } from '../src/bot/bot';
import { Game } from '../src/game/game';
import { ALL_QUESTS } from '../src/game/quests';

/**
 * Parcours complet : le bot ne fait que viser, miner, poser et fabriquer via l'API du jeu.
 * Il doit terminer les onze chapitres des deux actes sur plusieurs mondes différents.
 */
const SEEDS = (process.env.BOT_SEEDS ?? '42,1234,7').split(',').map(Number);

describe('parcours complet par le bot', () => {
  for (const seed of SEEDS) {
    it(`termine les deux actes sur la graine ${seed}`, () => {
      const g = new Game(seed);
      const bot = runBot(g, 4 * 3600);
      expect(bot.log.at(-1)?.msg).toBe('Lumière céleste');
      expect(bot.success).toBe(true);
      expect(g.ended).toBe(true);
      expect(g.finished).toBe(true);
      expect(g.lit.every(Boolean)).toBe(true);
      for (const q of ALL_QUESTS) expect(g.done.has(q.id), q.id).toBe(true);
    });
  }
});
