/**
 * Premier geste guidé, sans DOM : tant que le Faiseur n'a jamais marché, une main fantôme
 * montre le joystick (ou les touches) ; dès les premiers pas, le guidage s'efface pour de bon.
 */

/** Distance parcourue (en blocs) qui prouve que le joueur sait marcher. */
export const GUIDE_DISTANCE = 1.5;
/** Ou durée du geste (en secondes) : face à un arbre, le joystick poussé ne fait pas avancer, mais le geste est appris. */
export const GUIDE_PUSH = 0.6;

export type GuideStep = 'marcher' | null;

export interface GuideState {
  /** Le premier geste a déjà été fait (dans ce monde ou sur cet appareil). */
  guideDone: boolean;
  stats: Readonly<Record<string, number>>;
}

/** Durée pendant laquelle le joueur a poussé le joystick (ou les touches) depuis l'arrivée dans le monde. */
export type Push = number;

/** Le geste à montrer maintenant, ou null. */
export function guideStep(g: GuideState, push: Push = 0): GuideStep {
  if (g.guideDone) return null;
  return (g.stats.distance ?? 0) >= GUIDE_DISTANCE || push >= GUIDE_PUSH ? null : 'marcher';
}

/** Vrai au moment où le premier geste vient d'être fait : on retient alors qu'il est appris. */
export function guideJustDone(g: GuideState, push: Push = 0): boolean {
  return !g.guideDone && guideStep(g, push) === null;
}

/** Consigne du geste, selon les commandes de l'appareil. */
export function guideText(step: Exclude<GuideStep, null>, touch: boolean): string {
  void step;
  return touch ? 'Pousse le joystick pour marcher' : 'ZQSD, flèches ou stick gauche pour marcher';
}

/** Main fantôme (index pointé vers le haut), dessinée dans une boîte de 64 × 64. */
export const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';
