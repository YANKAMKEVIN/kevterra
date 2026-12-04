/** Écrans : titre, pause, fin. */
import { Game } from '../game/game';
import { ACTE1_PHARES, PHARES } from '../game/phares';
import { nextReward, performanceLine, winTitle } from '../game/praise';
import { SaveData } from '../save/save';
import { cartouche, echelle, legendePhares } from './atlas/symboles';
import { h } from './dom';

export interface TitleHooks { onContinue(): void; onNew(seed: string): void; onOptions(): void }

/** Verbes de l'atlas : on ne « joue » pas, on part en relevé. */
export const VERBE_PARTIR = 'Partir en relevé';
export const VERBE_REPRENDRE = 'Reprendre le relevé';

/**
 * Écran titre : une feuille d'atlas. En haut le cartouche et la légende des phares (teintés quand ils sont
 * allumés), au milieu une lucarne sur le monde, en bas l'unique bouton d'action et les entrées discrètes.
 */
export function titleScreen(save: SaveData | null, hooks: TitleHooks, feuille = 2026): HTMLElement {
  const seedInput = h('input', { type: 'text', placeholder: 'Graine (facultatif)', maxlength: 24, 'aria-label': 'Graine du monde' });
  const nouveau = () => { if (save && !confirmNew()) return; hooks.onNew(seedInput.value); };
  // Un seul gros bouton d'action (« Partir en relevé », ou « Reprendre le relevé » s'il y a un monde) : le reste en discret.
  let principal: HTMLElement;
  const lit = save ? save.lit.map(Boolean) : [];
  if (save) {
    const mins = Math.round(save.playSeconds / 60);
    principal = h('button', { class: 'btn action principal', id: 'b-continuer', onclick: () => hooks.onContinue() },
      VERBE_REPRENDRE, h('small', { text: `${lit.filter(Boolean).length}/${save.lit.length} phares · ${mins} min de terrain` }));
  } else principal = h('button', { class: 'btn action principal', id: 'b-nouveau', text: VERBE_PARTIR, onclick: nouveau });
  const secondaires = h('div', { class: `secondaires${save ? '' : ' seul'}` });
  if (save) secondaires.append(h('button', { class: 'btn', id: 'b-nouveau', text: 'Nouveau monde', 'aria-label': 'Nouveau monde (remplace la partie)', onclick: nouveau }));
  secondaires.append(h('button', { class: 'btn', text: 'Options', onclick: () => hooks.onOptions() }), h('div', { class: 'graine' }, seedInput));
  if (!save) secondaires.prepend(secondaires.lastChild as Node);
  // Le sixième phare n'entre dans la légende qu'une fois l'acte I accompli.
  const acte1 = lit.length >= ACTE1_PHARES && lit.slice(0, ACTE1_PHARES).every(Boolean);
  const nombre = acte1 ? PHARES.length : ACTE1_PHARES;
  const legende = h('div', { class: 'legende' }, h('div', { class: 'l-titre', text: 'Légende des phares' }), legendePhares(lit, nombre, nombre).root);
  return h('div', { id: 'titre', class: save ? 'reprise' : '' },
    h('div', { class: 'feuille haut' }, h('div', { class: 'derive' }), cartouche('Atlas de l’archipel · Planche I'), legende),
    h('div', { class: 'lucarne', 'aria-hidden': 'true' },
      h('span', { class: 'repere no', text: `Feuille n° ${feuille}` }), h('span', { class: 'repere se', text: '1 bloc = 1 m' })),
    h('div', { class: 'feuille bas' }, h('div', { class: 'derive' })),
    principal, secondaires,
    h('div', { class: 'pied' }, echelle(), h('span', { text: 'Explore, récolte, construis et rallume les cinq phares de l’archipel.' })));
}

let confirmArmed = 0;
function confirmNew(): boolean {
  // Double appui pour confirmer (pas de boîte de dialogue bloquante).
  const now = Date.now();
  if (now - confirmArmed < 3000) return true;
  confirmArmed = now;
  const b = document.getElementById('b-nouveau');
  if (b) b.textContent = 'Encore pour confirmer';
  return false;
}

export interface PauseHooks { onResume(): void; onMenu(tab: 'carnet' | 'options'): void; onQuit(): void }
export function pauseScreen(hooks: PauseHooks): HTMLElement {
  return h('div', { class: 'ecran', id: 'pause', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Halte' }, h('div', { class: 'menu' },
    h('div', { class: 'entete' }, h('div', { class: 'ref', text: 'Relevé suspendu' }), h('div', { class: 'logo', text: 'Halte' })),
    h('button', { class: 'btn action', text: 'Reprendre', onclick: () => hooks.onResume() }),
    h('button', { class: 'btn', text: 'Carnet du Faiseur', onclick: () => hooks.onMenu('carnet') }),
    h('button', { class: 'btn', text: 'Options', onclick: () => hooks.onMenu('options') }),
    h('button', { class: 'btn', text: 'Sauvegarder et quitter', onclick: () => hooks.onQuit() })));
}

export function endScreen(g: Game, playSeconds: number, onContinue: () => void, finale = false): HTMLElement {
  const st = g.stats;
  const box = h('div', { class: 'fenetre' });
  // Arrivée en file (--i × 300 ms) : surtitre, titre, récit, exploit, chiffres, puis la suite et le bouton.
  const at = <T extends HTMLElement>(el: T, i: number): T => { el.style.setProperty('--i', String(i)); return el; };
  const f = h('div', { class: 'fin' },
    at(h('p', { class: 'surtitre', text: winTitle(g.seed, finale ? 101 : 100) }), 0),
    at(h('h2', { text: finale ? 'La Lumière d’en haut' : 'La Grande Aurore' }), 1),
    at(h('p', { text: finale
      ? 'Le Phare céleste veille désormais sur les six terres, des abysses aux îles du ciel. Ton jardin prospère, ta harde grandit : l’archipel est entièrement à toi.'
      : 'Les cinq phares brillent à nouveau sur l’archipel. Les brumes reculent. Mais là-haut, des îles flottent encore dans l’ombre : l’acte II commence dans ton carnet.' }), 2),
    at(h('p', { class: 'exploit', text: performanceLine(st, playSeconds, finale) }), 3),
    at(h('div', { class: 'stats' },
      ...[
        ['Temps de jeu', `${Math.floor(playSeconds / 3600)} h ${String(Math.floor((playSeconds % 3600) / 60)).padStart(2, '0')}`],
        ['Jours passés', String(g.day)],
        ['Blocs cassés', String(st.casses ?? 0)],
        ['Blocs posés', String(st.poses ?? 0)],
        ['Brumes dissipées', String(st.brumes ?? 0)],
        ...(finale ? [['Gerbes moissonnées', String(st['recolte:ble'] ?? 0)], ['Lainards nés', String(st.naissances ?? 0)]] : []),
        ['Distance', `${((st.distance ?? 0) / 1000).toFixed(1)} km`],
      ].map(([k, v]) => h('div', {}, h('b', { text: v }), k))), 4),
    at(h('p', { class: 'suite', text: nextReward(g.done, finale) }), 5),
    at(h('button', { class: 'btn action', text: 'Continuer à bâtir', onclick: onContinue }), 5));
  box.append(f);
  return h('div', { class: 'ecran', id: 'fin', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Bilan de l’acte' }, box);
}
