/**
 * Jardin (acte II) : labour, semis et croissance du blé.
 * La croissance est fonction du temps de jeu écoulé depuis le semis : elle
 * progresse aussi quand le joueur est loin, et se rattrape au retour.
 */
import { B } from '../world/blocks';
import { CHUNK } from '../world/constants';
import { World } from '../world/world';

/** Secondes de jeu par stade (4 stades : pousse → mûr). */
export const GROW_STAGE = 45;
export const TILLABLE: ReadonlySet<number> = new Set([B.Herbe, B.Terre, B.Mousse, B.NeigeHerbe, B.HerbeCeleste]);
export const isCrop = (b: number): boolean => b >= B.Ble0 && b <= B.Ble3;

export const stageAt = (planted: number, time: number): number =>
  Math.max(0, Math.min(3, Math.floor((time - planted) / GROW_STAGE)));

export class Farm {
  /** Semis en croissance : « x,y,z » → instant du semis. */
  crops = new Map<string, number>();
  private timer = 0;

  plant(x: number, y: number, z: number, time: number): void {
    this.crops.set(`${x},${y},${z}`, time);
  }

  /** Fait pousser les semis des tronçons chargés ; oublie les plants disparus ou mûrs. */
  update(w: World, dt: number, time: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 1;
    for (const [k, t0] of this.crops) {
      const [x, y, z] = k.split(',').map(Number);
      if (!w.hasChunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK))) continue;
      const b = w.get(x, y, z);
      if (!isCrop(b) || b === B.Ble3) { this.crops.delete(k); continue; }
      const want = B.Ble0 + stageAt(t0, time);
      if (want !== b) w.set(x, y, z, want);
      if (want === B.Ble3) this.crops.delete(k);
    }
  }
}
