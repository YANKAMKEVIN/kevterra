/** Entrées du joueur et événements émis par la simulation (types partagés, sans logique). */

export interface Input {
  /** Avant/arrière et pas latéral, dans [-1, 1]. */
  forward: number;
  strafe: number;
  yaw: number;
  pitch: number;
  jump: boolean;
  sprint: boolean;
  /** Maintenu pour miner / frapper. */
  mine: boolean;
  /** Impulsion : utiliser / poser. */
  use: boolean;
  slot: number;
}

export const emptyInput = (): Input => ({ forward: 0, strafe: 0, yaw: 0, pitch: 0, jump: false, sprint: false, mine: false, use: false, slot: 0 });

/** Ce qui a blessé le Faiseur (pour dire pourquoi il s'est évanoui). */
export type HurtCause = 'chute' | 'vide' | 'brume';

export type GameEvent =
  | { t: 'toast'; text: string; tone?: 'info' | 'good' | 'warn' }
  | { t: 'quest'; id: string; titre: string }
  | { t: 'chapter'; index: number }
  | { t: 'break'; x: number; y: number; z: number; block: number }
  | { t: 'place'; x: number; y: number; z: number; block: number }
  | { t: 'hurt'; amount: number }
  | { t: 'death'; cause: HurtCause }
  | { t: 'phare'; index: number }
  | { t: 'brume'; x: number; y: number; z: number }
  | { t: 'craft'; out: string }
  | { t: 'eat' }
  | { t: 'chest'; key: string }
  | { t: 'dawn' }
  | { t: 'lainard'; x: number; y: number; z: number }
  | { t: 'end' }
  | { t: 'finale' };

/** État interne de la simulation partagé avec les modules d'aide (mouvement, minage, nuit). */
export interface SimState {
  /** Point le plus haut depuis le dernier appui au sol (dégâts de chute). */
  peakY: number;
  /** Le dernier pas a été bloqué par un mur. */
  lastBlocked: boolean;
  /** Délai avant la prochaine frappe sur une brume. */
  attackCd: number;
  /** Délai avant la prochaine tentative d'apparition de brume. */
  spawnTimer: number;
  /** Compteur des brumes apparues (sert aussi de graine). */
  brumeCounter: number;
}
