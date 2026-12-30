import { describe, expect, it } from 'vitest';
import { Game, emptyInput } from '../src/game/game';

/** Même entrée avant que le joystick Android, après stabilisation au sol. */
function firstMove(seed: number): number {
  const game = new Game(seed);
  for (let i = 0; i < 60; i++) game.tick(1 / 60, emptyInput());
  const { x, z } = game.body;
  const input = { ...emptyInput(), forward: 1 };
  for (let i = 0; i < 180; i++) game.tick(1 / 60, input);
  return Math.hypot(game.body.x - x, game.body.z - z);
}

describe('terrain du contrôle de déplacement Android', () => {
  it('la graine 42 laisse assez de place pour vérifier le premier geste', () => {
    expect(firstMove(42)).toBeGreaterThan(0.5);
  });

  it('une entrée valide peut être arrêtée par le décor : une graine aléatoire n’est pas un test de joystick', () => {
    expect(firstMove(10)).toBeLessThan(0.5);
  });
});
