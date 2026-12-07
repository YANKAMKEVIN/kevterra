/**
 * Écran de chargement : affiché au démarrage et pendant la génération d'un nouveau monde.
 * Les phares de la légende se teintent un à un au fil des tronçons construits ; une échelle accessible
 * (role="progressbar") donne l'avancement aux lecteurs d'écran.
 */
import { PHARES } from '../game/phares';
import { cartouche, legendePhares } from './atlas/symboles';
import { clear, h } from './dom';

let bar: HTMLElement | null = null;
let fill: HTMLElement | null = null;
let lamps: HTMLElement[] = [];
let shown = -1;

function root(): HTMLElement {
  let el = document.getElementById('chargement');
  if (!el) { el = h('div', { id: 'chargement' }); document.body.append(el); }
  return el;
}

/** Affiche l'écran (`text`) ou le retire en fondu (`null`). */
export function setLoading(text: string | null): void {
  const el = document.getElementById('chargement');
  if (text === null) {
    if (!el) return;
    // Le fondu se fait sur un élément renommé : `#chargement` disparaît tout de suite pour le reste du jeu.
    el.id = 'chargement-fin';
    el.setAttribute('aria-hidden', 'true');
    setTimeout(() => el.remove(), 450);
    bar = fill = null; lamps = []; shown = -1;
    return;
  }
  const r = root();
  clear(r);
  r.setAttribute('role', 'status');
  const legende = legendePhares([], PHARES.length);
  lamps = legende.entrees;
  fill = h('div', { class: 'remplissage' });
  bar = h('div', { class: 'barre', role: 'progressbar', 'aria-label': text, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, fill);
  r.append(
    h('div', { class: 'derive' }),
    h('div', { class: 'planche' },
      cartouche('Atlas de l’archipel · Levé en cours'),
      legende.root,
      h('div', { class: 'texte', text }),
      bar,
      h('div', { class: 'cotes', 'aria-hidden': 'true' }, h('span', { text: '0' }), h('span', { text: '50' }), h('span', { text: '100 %' })),
      h('div', { class: 'pied', text: 'Explore, récolte, construis et rallume les cinq phares de l’archipel.' })),
  );
  shown = -1;
  setLoadingProgress(0);
}

/** Avancement entre 0 et 1 ; ne touche au DOM que si le pourcentage affiché change. */
export function setLoadingProgress(f: number): void {
  if (!bar || !fill) return;
  const pct = Math.round(Math.max(0, Math.min(1, f)) * 100);
  if (pct === shown) return;
  shown = pct;
  fill.style.transform = `scaleX(${pct / 100})`;
  bar.setAttribute('aria-valuenow', String(pct));
  const lit = Math.floor((pct / 100) * lamps.length + 1e-6);
  lamps.forEach((l, i) => l.classList.toggle('allume', i < lit));
}
