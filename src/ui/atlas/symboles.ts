/** Symboles de carte de l'atlas : pictogramme de phare, légende des phares, rose des vents. */
import { ACTE1_PHARES, PHARES } from '../../game/phares';
import { h } from '../dom';

/** Phare de légende : tour, lanterne (teintée quand il est allumé) et rais. */
export const PICTO_PHARE =
  "<svg class='picto' viewBox='0 0 20 20' aria-hidden='true'><path class='rais' d='M10 .8v2.4M4.3 3.2l1.6 1.6M15.7 3.2l-1.6 1.6M2 8.2h2.6M15.4 8.2H18'/>"
  + "<path class='feu' d='M7.9 17.4l1-6.6h2.2l1 6.6z'/><circle class='feu' cx='10' cy='8.2' r='2.7'/><path d='M5 17.4h10'/></svg>";

/** Pictogramme seul, teinté (`--teinte`) quand il porte la classe `allume`. */
export function pictoPhare(couleur: string, allume: boolean): HTMLElement {
  return h('span', { class: `sym${allume ? ' allume' : ''}`, style: `--teinte:${couleur}`, html: PICTO_PHARE });
}

/**
 * Légende des phares : une entrée par phare (symbole + biome). `allumes[i]` colore le symbole.
 * Le sixième phare reste « Terra incognita » tant qu'il n'est pas révélé.
 */
export function legendePhares(allumes: readonly boolean[], nombre: number, reveles = ACTE1_PHARES): { root: HTMLElement; entrees: HTMLElement[] } {
  const entrees = PHARES.slice(0, nombre).map((p, i) =>
    h('i', { class: allumes[i] ? 'allume' : '', style: `--teinte:${p.couleur}`, html: PICTO_PHARE }, h('span', { text: i < reveles ? p.biome : 'Terra incognita' })));
  return { root: h('div', { class: 'phares', role: 'img', 'aria-label': `Légende : ${allumes.filter(Boolean).length} phare(s) allumé(s) sur ${nombre}` }, ...entrees), entrees };
}

/** Rose des vents : couronne graduée fixe, aiguille (`.aiguille`) qui oscille au repos. */
export const ROSE =
  "<svg viewBox='-32 -32 64 64' aria-hidden='true'><circle r='29' class='cercle'/><circle r='22' class='cercle fin'/>"
  + "<path class='grad' d='M0-29v5M0 29v-5M-29 0h5M29 0h-5M-20.5-20.5l3 3M20.5-20.5l-3 3M-20.5 20.5l3-3M20.5 20.5l-3-3'/>"
  + "<g class='aiguille'><path class='nord' d='M0-21L5 0H-5z'/><path class='sud' d='M0 21L5 0H-5z'/><circle r='1.8' class='axe'/></g>"
  + "<text y='-23.5' text-anchor='middle'>N</text></svg>";

export function roseDesVents(): HTMLElement {
  return h('span', { class: 'rose', html: ROSE });
}

/** Aiguille de boussole du HUD (teintée de la couleur du phare visé). */
export const AIGUILLE = "<svg viewBox='-8 -8 16 16' aria-hidden='true'><path d='M0-7L4.6 6L0 3.2L-4.6 6z'/></svg>";

/** Cartouche du titre : référence de la feuille, nom du jeu, sous-titre, rose des vents. */
export function cartouche(reference: string): HTMLElement {
  return h('div', { class: 'cartouche' },
    h('div', { class: 'bloc' },
      h('div', { class: 'ref', text: reference }),
      h('div', { class: 'logo', text: 'KEVTERRA' }),
      h('div', { class: 'sous', text: 'Les Cinq Phares' })),
    roseDesVents());
}

/** Échelle graphique (décor) : barre alternée et ses cotes. */
export function echelle(): HTMLElement {
  return h('div', { class: 'echelle', 'aria-hidden': 'true' }, h('i'), h('span', { text: '0' }), h('span', { text: '16' }), h('span', { text: '32 m' }));
}
