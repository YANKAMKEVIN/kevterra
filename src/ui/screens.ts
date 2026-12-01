/** Écrans : titre, pause, fin. */
import { Game } from '../game/game';
import { PHARES } from '../game/phares';
import { nextReward, performanceLine, winTitle } from '../game/praise';
import { SaveData } from '../save/save';
import { h } from './dom';

export interface TitleHooks { onContinue(): void; onNew(seed: string): void; onOptions(): void }

export function titleScreen(save: SaveData | null, hooks: TitleHooks): HTMLElement {
  const seedInput = h('input', { type: 'text', placeholder: 'Graine (facultatif)', maxlength: 24, 'aria-label': 'Graine du monde' });
  const nouveau = () => { if (save && !confirmNew()) return; hooks.onNew(seedInput.value); };
  // Un seul gros bouton d'action (« Jouer », ou « Continuer » s'il y a un monde) : le reste en discret.
  let principal: HTMLElement;
  if (save) {
    const mins = Math.round(save.playSeconds / 60);
    const lit = save.lit.filter(Boolean).length;
    principal = h('button', { class: 'btn or principal', id: 'b-continuer', onclick: () => hooks.onContinue() },
      'Continuer', h('small', { text: `${lit}/${save.lit.length} phares · ${mins} min de jeu` }));
  } else principal = h('button', { class: 'btn or principal', id: 'b-nouveau', text: 'Jouer', onclick: nouveau });
  const secondaires = h('div', { class: `secondaires${save ? '' : ' seul'}` });
  if (save) secondaires.append(h('button', { class: 'btn', id: 'b-nouveau', text: 'Nouveau monde', 'aria-label': 'Nouveau monde (remplace la partie)', onclick: nouveau }));
  secondaires.append(h('button', { class: 'btn', text: 'Options', onclick: () => hooks.onOptions() }), h('div', { class: 'graine' }, seedInput));
  if (!save) secondaires.prepend(secondaires.lastChild as Node);
  const phares = h('div', { class: 'phares' });
  PHARES.forEach((p, i) => phares.append(h('i', { style: `color:${p.couleur};animation-delay:${i * 0.3}s` })));
  return h('div', { id: 'titre' },
    h('div', { class: 'tete' }, h('div', { class: 'logo', text: 'KEVTERRA' }), h('div', { class: 'sous', text: 'Les Cinq Phares' }), phares),
    principal, secondaires,
    h('div', { class: 'pied', text: 'Explore, récolte, construis et rallume les cinq phares de l’archipel.' }));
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
  return h('div', { class: 'ecran', id: 'pause' }, h('div', { class: 'menu' },
    h('div', { class: 'logo', style: 'font-family:var(--font-title);font-size:42px;text-align:center;color:var(--gold)', text: 'Pause' }),
    h('button', { class: 'btn or', text: 'Reprendre', onclick: () => hooks.onResume() }),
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
    at(h('p', { class: 'suite', text: `➜ ${nextReward(g.done, finale)}` }), 5),
    at(h('button', { class: 'btn or', text: 'Continuer à bâtir', onclick: onContinue }), 5));
  box.append(f);
  return h('div', { class: 'ecran', id: 'fin', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Bilan de l’acte' }, box);
}
