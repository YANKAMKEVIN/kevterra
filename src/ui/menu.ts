/** Fenêtre principale : sac, artisanat, carnet, carte, options. */
import { RECIPES, Recipe, canCraft } from '../game/crafting';
import { Game } from '../game/game';
import { HOTBAR, SLOTS } from '../game/inventory';
import { item } from '../game/items';
import { PHARES } from '../game/phares';
import { ACTE1_CHAPITRES, CHAPTERS, DEFIS, currentChapter, progress } from '../game/quests';
import { clear, h } from './dom';
import { iconURL } from './icons';
import { MapCache } from './map';

export type Tab = 'sac' | 'artisanat' | 'carnet' | 'carte' | 'options' | 'coffre';

export interface Options {
  radius: number; sensitivity: number; volume: number; music: number; autoJump: boolean;
  /** Premier geste guidé déjà appris sur cet appareil (la main fantôme ne revient pas). */
  guide: boolean;
}

export interface MenuHooks {
  onClose(): void;
  onCraft(r: Recipe): void;
  onTravel(i: number): void;
  onOptions(o: Options): void;
  onQuit(): void;
  sound(): void;
}

const TABS: [Tab, string][] = [['sac', 'Sac'], ['artisanat', 'Artisanat'], ['carnet', 'Carnet'], ['carte', 'Carte'], ['options', 'Options']];

export class Menu {
  readonly root: HTMLElement;
  private tab: Tab = 'sac';
  private body = h('div', { class: 'contenu' });
  private tabsEl = h('div', { class: 'onglets' });
  private picked = -1;
  private map = new MapCache();
  /** Coffre ouvert (position), sinon null. */
  chestKey: string | null = null;

  constructor(private g: Game, public opts: Options, private hooks: MenuHooks) {
    this.tabsEl.setAttribute('role', 'tablist');
    this.body.setAttribute('role', 'tabpanel');
    this.root = h('div', { class: 'ecran cache', id: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menu du jeu' },
      h('div', { class: 'fenetre' }, this.tabsEl, this.body));
    this.root.addEventListener('pointerdown', (e) => { if (e.target === this.root) hooks.onClose(); });
  }

  setGame(g: Game): void { this.g = g; }
  get open(): boolean { return !this.root.classList.contains('cache'); }

  show(tab: Tab): void {
    if (tab !== 'coffre') this.chestKey = null;
    this.tab = tab;
    this.picked = -1;
    const opening = !this.open;
    this.root.classList.remove('cache');
    this.render();
    // Clavier : à l'ouverture, le focus va sur l'onglet actif (Tab parcourt ensuite le menu).
    if (opening) this.focusKey(`onglet-${tab}`);
  }

  /** Remet le focus sur l'élément marqué `data-focus=key` (sinon l'onglet actif). */
  private focusKey(key: string | null): void {
    const sel = (k: string) => this.root.querySelector<HTMLElement>(`[data-focus="${k}"]:not([disabled])`);
    const el = (key ? sel(key) : null) ?? sel(`onglet-${this.tab}`);
    el?.focus();
  }
  hide(): void { this.root.classList.add('cache'); }

  private tabs(): [Tab, string][] { return this.chestKey ? [['coffre', 'Coffre'], ...TABS] : TABS; }

  /** Onglet précédent ou suivant, en boucle (LB/RB à la manette) ; le focus suit l'onglet. */
  nextTab(delta: number): void {
    const tabs = this.tabs();
    const i = tabs.findIndex(([k]) => k === this.tab);
    const k = tabs[(i + delta + tabs.length) % tabs.length][0];
    this.hooks.sound();
    this.show(k);
    this.focusKey(`onglet-${k}`);
  }

  /** Capture la carte en tâche de fond (appelé régulièrement). */
  captureMap(): void { this.map.capture(this.g); }

  render(): void {
    // Le contenu est reconstruit : on retient l'élément qui avait le focus pour le lui rendre.
    const active = document.activeElement as HTMLElement | null;
    const had = active && this.root.contains(active) ? active.dataset.focus ?? '' : null;
    this.build();
    if (had !== null) this.focusKey(had);
  }

  private build(): void {
    clear(this.tabsEl);
    for (const [k, label] of this.tabs()) {
      this.tabsEl.append(h('button', { class: k === this.tab ? 'actif' : '', role: 'tab', 'aria-selected': String(k === this.tab), 'data-focus': `onglet-${k}`,
        text: label, onclick: () => { this.hooks.sound(); this.show(k); } }));
    }
    this.tabsEl.append(h('button', { class: 'fermer', 'aria-label': 'Fermer', 'data-focus': 'fermer', text: '✕', onclick: () => this.hooks.onClose() }));
    clear(this.body);
    if (this.tab === 'sac') this.renderSac();
    else if (this.tab === 'artisanat') this.renderCraft();
    else if (this.tab === 'carnet') this.renderJournal();
    else if (this.tab === 'carte') this.renderMap();
    else if (this.tab === 'coffre') this.renderChest();
    else this.renderOptions();
  }

  private slotEl(i: number): HTMLElement {
    const s = this.g.inv.slots[i];
    const c = h('div', { class: `case${i === this.picked ? ' choisie' : ''}${i === this.g.selected ? ' sel' : ''}` });
    if (s) {
      c.append(h('img', { src: iconURL(s.item), alt: '', title: item(s.item).nom }));
      if (s.n > 1) c.append(h('span', { class: 'n', text: s.n }));
    }
    const label = `Case ${i + 1} : ${s ? `${item(s.item).nom}${s.n > 1 ? ` ×${s.n}` : ''}` : 'vide'}`;
    return activable(c, `case-${i}`, label, i === this.picked, () => {
      this.hooks.sound();
      if (this.picked < 0) { if (s) this.picked = i; }
      else { this.g.inv.swap(this.picked, i); this.picked = -1; }
      this.render();
    });
  }

  private renderSac(): void {
    const rapide = h('div', { class: 'grille rapide' });
    for (let i = 0; i < HOTBAR; i++) rapide.append(this.slotEl(i));
    const reste = h('div', { class: 'grille' });
    for (let i = HOTBAR; i < SLOTS; i++) reste.append(this.slotEl(i));
    const infos = h('div', { class: 'infos' });
    const p = this.picked >= 0 ? this.g.inv.slots[this.picked] : null;
    if (p) {
      const d = item(p.item);
      infos.append(h('img', { src: iconURL(p.item), width: 32, height: 32 }), h('b', { text: `${d.nom} ×${p.n}` }));
      if (d.desc) infos.append(h('span', { text: d.desc }));
      infos.append(h('button', { class: 'btn petit', text: 'Jeter', onclick: () => { this.g.discard(this.picked); this.picked = -1; this.render(); } }));
    } else infos.append(h('span', { text: 'Touchez un objet puis une case pour le déplacer. La meilleure pioche du sac est utilisée automatiquement.' }));
    this.body.append(rapide, reste, infos);
  }

  private renderChest(): void {
    const c = this.chestKey ? this.g.chests.get(this.chestKey) : null;
    if (!c || !this.chestKey) { this.show('sac'); return; }
    const key = this.chestKey;
    const cell = (s: { item: string; n: number } | null, focus: string, where: string, onTap: () => void) => {
      const el = h('div', { class: 'case' });
      if (s) {
        el.append(h('img', { src: iconURL(s.item), alt: '', title: item(s.item).nom }));
        if (s.n > 1) el.append(h('span', { class: 'n', text: s.n }));
      }
      const label = `${where} : ${s ? `${item(s.item).nom}${s.n > 1 ? ` ×${s.n}` : ''}` : 'vide'}`;
      return activable(el, focus, label, false, () => { if (s) { this.hooks.sound(); onTap(); this.render(); } });
    };
    const top = h('div', { class: 'grille rapide' });
    c.forEach((s, i) => top.append(cell(s, `coffre-${i}`, `Coffre, case ${i + 1}`, () => this.g.transfer(key, true, i))));
    const bag = h('div', { class: 'grille' });
    this.g.inv.slots.forEach((s, i) => bag.append(cell(s, `case-${i}`, `Sac, case ${i + 1}`, () => this.g.transfer(key, false, i))));
    this.body.append(top, bag, h('div', { class: 'infos', text: 'Touche une pile pour la faire passer du coffre au sac, ou l’inverse.' }));
  }

  private renderCraft(): void {
    const st = this.g.stationsNear();
    const head = h('div', { class: 'infos', style: 'margin:0 0 10px' },
      h('span', { class: 'badge', text: st.has('etabli') ? 'Établi à portée' : 'Pas d’établi à portée' }),
      h('span', { class: 'badge', text: st.has('four') ? 'Four à portée' : 'Pas de four à portée' }));
    const list = h('div', { class: 'recettes' });
    const sorted = [...RECIPES].sort((a, b) => Number(canCraft(this.g.inv, b, st)) - Number(canCraft(this.g.inv, a, st)));
    for (const r of sorted) {
      const ok = canCraft(this.g.inv, r, st);
      const ing = h('div', { class: 'ing' });
      for (const [k, n] of Object.entries(r.inputs)) {
        const have = this.g.inv.count(k);
        ing.append(h('span', { class: have >= n ? '' : 'manque', title: item(k).nom }, h('img', { src: iconURL(k) }), `${Math.min(have, n)}/${n}`));
      }
      const station = r.station === 'main' ? '' : r.station === 'etabli' ? 'Établi' : 'Four';
      list.append(h('div', { class: `recette ${ok ? 'ok' : 'non'}` },
        h('img', { src: iconURL(r.out) }),
        h('div', { class: 'txt' }, h('div', { class: 't' }, `${item(r.out).nom}${r.n > 1 ? ` ×${r.n}` : ''} `, station ? h('span', { class: 'badge', text: station }) : null), ing),
        h('button', { class: 'btn petit or', text: 'Créer', 'aria-label': `Créer : ${item(r.out).nom}`, 'data-focus': `creer-${r.out}`, disabled: !ok,
          onclick: () => { this.hooks.onCraft(r); this.render(); } })));
    }
    this.body.append(head, list);
  }

  private renderJournal(): void {
    const ci = currentChapter(this.g.done);
    CHAPTERS.forEach((ch, i) => {
      if (i === 0) this.body.append(h('div', { class: 'acte', text: 'Acte I — Les Cinq Phares' }));
      if (i === ACTE1_CHAPITRES) this.body.append(h('div', { class: 'acte', text: 'Acte II — La Lumière d’en haut' }));
      const box = h('div', { class: `chapitre${i > ci ? ' verrou' : ''}` }, h('h3', { text: i > ci ? `${ch.titre} — à venir` : ch.titre }));
      if (i <= ci) for (const q of ch.quetes) {
        const done = this.g.done.has(q.id);
        box.append(h('div', { class: `quete${done ? ' ok' : ''}` }, h('span', { class: 'coche' }),
          h('div', {}, h('div', { text: q.titre }), h('div', { class: 'astuce', text: q.astuce })),
          h('span', { class: 'prog', text: `${progress(this.g.stats, q)}/${q.but}` })));
      }
      this.body.append(box);
    });
    const defis = h('div', { class: 'chapitre' }, h('h3', { text: 'Défis du bac à sable' }));
    for (const q of DEFIS) {
      const done = this.g.done.has(q.id);
      defis.append(h('div', { class: `quete${done ? ' ok' : ''}` }, h('span', { class: 'coche' }), h('div', { text: q.titre }), h('span', { class: 'prog', text: `${Math.floor(progress(this.g.stats, q))}/${q.but}` })));
    }
    this.body.append(defis);
  }

  private renderMap(): void {
    const cv = h('canvas');
    this.map.draw(cv, this.g);
    const list = h('div', { class: 'liste-phares' });
    const canTravel = this.g.canTravel();
    PHARES.forEach((p, i) => {
      const lit = this.g.lit[i];
      const known = lit || i <= this.g.compassTarget() || this.g.compassTarget() < 0;
      list.append(h('div', { class: 'phare-l' }, h('i', { style: `background:${known ? p.couleur : '#444'};box-shadow:0 0 ${lit ? 12 : 0}px ${p.couleur}` }),
        h('div', { style: 'flex:1' }, h('div', { text: known ? p.nom : 'Phare inconnu' }), h('div', { class: 'f', text: lit ? p.faveur : known ? `Offrande : ${item(p.offrande).nom}` : 'Allume les phares précédents.' })),
        lit && canTravel ? h('button', { class: 'btn petit', text: 'Voyager', onclick: () => this.hooks.onTravel(i) }) : null));
    });
    if (!canTravel && this.g.lit.some(Boolean)) list.append(h('div', { class: 'aide', text: 'Approche-toi d’un phare allumé pour voyager instantanément vers un autre.' }));
    this.body.append(h('div', { class: 'carte-zone' }, cv, list));
  }

  private renderOptions(): void {
    const o = this.opts;
    const range = (label: string, key: 'radius' | 'sensitivity' | 'volume' | 'music', min: number, max: number, step: number, fmt: (v: number) => string) => {
      const val = h('span', { text: fmt(o[key]) });
      const input = h('input', { type: 'range', min, max, step, value: o[key] });
      input.addEventListener('input', () => { o[key] = Number(input.value); val.textContent = fmt(o[key]); this.hooks.onOptions(o); });
      return h('label', {}, h('div', { class: 'ligne' }, h('span', { text: label }), val), input);
    };
    const aj = h('input', { type: 'checkbox', checked: o.autoJump });
    aj.addEventListener('change', () => { o.autoJump = aj.checked; this.hooks.onOptions(o); });
    this.body.append(h('div', { class: 'options' },
      range('Distance de vue', 'radius', 2, 10, 1, (v) => `${v * 16} m`),
      range('Sensibilité', 'sensitivity', 0.3, 2.5, 0.1, (v) => `${Math.round(v * 100)} %`),
      range('Volume', 'volume', 0, 1, 0.05, (v) => `${Math.round(v * 100)} %`),
      range('Musique', 'music', 0, 1, 0.05, (v) => `${Math.round(v * 100)} %`),
      h('label', { class: 'ligne' }, h('span', { text: 'Saut automatique' }), aj),
      h('div', { class: 'aide', html: '<kbd>ZQSD</kbd>/<kbd>WASD</kbd> marcher · <kbd>Espace</kbd> sauter · <kbd>Maj</kbd> courir · clic gauche miner/frapper · clic droit ou <kbd>F</kbd> poser/utiliser · <kbd>1-9</kbd> barre · <kbd>E</kbd> sac · <kbd>J</kbd> carnet · <kbd>M</kbd> carte · <kbd>Échap</kbd> pause · flèches : se déplacer dans les menus' }),
      h('div', { class: 'aide', html: 'Manette : sticks marcher et regarder · <kbd>A</kbd> sauter · <kbd>RT</kbd> miner · <kbd>LT</kbd> poser · <kbd>LB</kbd>/<kbd>RB</kbd> barre · <kbd>Y</kbd> sac · <kbd>Start</kbd> pause · menus : croix, <kbd>A</kbd> valider, <kbd>B</kbd> fermer' }),
      h('button', { class: 'btn', text: 'Sauvegarder et revenir au titre', onclick: () => this.hooks.onQuit() })));
  }
}

/**
 * Case d'inventaire utilisable au doigt (appui immédiat) et au clavier (Tab puis Entrée ou Espace),
 * annoncée aux lecteurs d'écran avec son contenu.
 */
function activable(el: HTMLElement, focus: string, label: string, pressed: boolean, act: () => void): HTMLElement {
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', label);
  el.setAttribute('aria-pressed', String(pressed));
  el.dataset.focus = focus;
  el.addEventListener('pointerdown', act);
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    act();
  });
  return el;
}
