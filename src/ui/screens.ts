/** Écrans : titre, pause, fin. */
import { Game } from '../game/game';
import { PHARES } from '../game/phares';
import { SaveData } from '../save/save';
import { clear, h } from './dom';

export interface TitleHooks { onContinue(): void; onNew(seed: string): void; onOptions(): void }

export function titleScreen(save: SaveData | null, hooks: TitleHooks): HTMLElement {
  const seedInput = h('input', { type: 'text', placeholder: 'Graine (facultatif)', maxlength: 24, 'aria-label': 'Graine du monde' });
  const menu = h('div', { class: 'menu' });
  if (save) {
    const mins = Math.round(save.playSeconds / 60);
    const lit = save.lit.filter(Boolean).length;
    menu.append(h('button', { class: 'btn or', id: 'b-continuer', onclick: () => hooks.onContinue() },
      'Continuer', h('div', { style: 'font-size:12px;font-weight:700;opacity:.75', text: `${lit}/5 phares · ${mins} min de jeu` })));
  }
  menu.append(
    h('div', { class: 'graine' }, seedInput),
    h('button', { class: `btn${save ? '' : ' or'}`, id: 'b-nouveau', text: save ? 'Nouveau monde (remplace la partie)' : 'Nouveau monde', onclick: () => {
      if (save && !confirmNew()) return;
      hooks.onNew(seedInput.value);
    } }),
    h('button', { class: 'btn', text: 'Options', onclick: () => hooks.onOptions() }),
  );
  const phares = h('div', { class: 'phares' });
  PHARES.forEach((p, i) => phares.append(h('i', { style: `color:${p.couleur};animation-delay:${i * 0.3}s` })));
  return h('div', { id: 'titre' },
    h('div', { class: 'logo', text: 'KEVTERRA' }),
    h('div', { class: 'sous', text: 'Les Cinq Phares' }),
    phares, menu,
    h('div', { class: 'pied', text: 'Explore, récolte, construis et rallume les cinq phares de l’archipel.' }));
}

let confirmArmed = 0;
function confirmNew(): boolean {
  // Double appui pour confirmer (pas de boîte de dialogue bloquante).
  const now = Date.now();
  if (now - confirmArmed < 3000) return true;
  confirmArmed = now;
  const b = document.getElementById('b-nouveau');
  if (b) b.textContent = 'Appuie encore pour confirmer';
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
  const f = h('div', { class: 'fin' },
    h('h2', { text: finale ? 'La Lumière d’en haut' : 'La Grande Aurore' }),
    h('p', { text: finale
      ? 'Le Phare céleste veille désormais sur les six terres, des abysses aux îles du ciel. Ton jardin prospère, ta harde grandit : l’archipel est entièrement à toi.'
      : 'Les cinq phares brillent à nouveau sur l’archipel. Les brumes reculent. Mais là-haut, des îles flottent encore dans l’ombre : l’acte II commence dans ton carnet.' }),
    h('div', { class: 'stats' },
      ...[
        ['Temps de jeu', `${Math.floor(playSeconds / 3600)} h ${String(Math.floor((playSeconds % 3600) / 60)).padStart(2, '0')}`],
        ['Jours passés', String(g.day)],
        ['Blocs cassés', String(st.casses ?? 0)],
        ['Blocs posés', String(st.poses ?? 0)],
        ['Brumes dissipées', String(st.brumes ?? 0)],
        ...(finale ? [['Gerbes moissonnées', String(st['recolte:ble'] ?? 0)], ['Lainards nés', String(st.naissances ?? 0)]] : []),
        ['Distance', `${((st.distance ?? 0) / 1000).toFixed(1)} km`],
      ].map(([k, v]) => h('div', {}, h('b', { text: v }), k))),
    h('button', { class: 'btn or', text: 'Continuer à bâtir', onclick: onContinue }));
  box.append(f);
  return h('div', { class: 'ecran', id: 'fin' }, box);
}

export function setLoading(text: string | null): void {
  const el = document.getElementById('chargement');
  if (!el) return;
  if (text === null) { el.remove(); return; }
  clear(el);
  el.append(text);
}
