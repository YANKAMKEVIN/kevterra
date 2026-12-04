/** Affichage tête haute, en marge de carte : barre rapide carroyée, cœurs, cote de cap, heure, case de légende des objectifs, fiches. */
import { Game, MAX_HEALTH } from '../game/game';
import { HOTBAR } from '../game/inventory';
import { item } from '../game/items';
import { PHARES } from '../game/phares';
import { CHAPTERS, currentChapter, progress } from '../game/quests';
import { AIGUILLE } from './atlas/symboles';
import { clear, h } from './dom';
import { iconURL } from './icons';

const heart = (fill: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 8' shape-rendering='crispEdges'><path d='M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1z' fill='#1E1E1E'/><path d='M1 1h2v1h1v1h1V2h1V1h2v3H7v1H6v1H5v1H4V6H3V5H2V4H1z' fill='${fill}'/><path d='M2 2h1v1H2z' fill='#F1EDE1' opacity='.8'/></svg>`)}")`;
const HEART_FULL = heart('#D9622B'), HEART_EMPTY = heart('#CFC7B0');
const HEART_HALF = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 8' shape-rendering='crispEdges'><path d='M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1z' fill='#1E1E1E'/><path d='M1 1h2v1h1v1h1V2h1V1h2v3H7v1H6v1H5v1H4V6H3V5H2V4H1z' fill='#CFC7B0'/><path d='M1 1h2v1h1v5H3V5H2V4H1z' fill='#D9622B'/></svg>`)}")`;

export class Hud {
  readonly root: HTMLElement;
  private slots: HTMLElement[] = [];
  private hearts: HTMLElement[] = [];
  private compass = h('span', { class: 'fleche', html: AIGUILLE });
  private compassTxt = h('span', { class: 'cap-nom' });
  private compassDist = h('span', { class: 'cap-dist' });
  private clock = h('span');
  private suivi = h('div', { id: 'suivi' });
  private toasts = h('div', { id: 'toasts' });
  private banner = h('div', { id: 'banniere' });
  private voile = h('div', { id: 'voile' });
  private nom = h('div', { id: 'nom-objet' });
  private minage = h('i');
  private minageBar = h('div', { id: 'minage' }, this.minage);
  private invSig = '';
  private questSig = '';
  private lastSel = -1;
  private nomTimer = 0;
  onSlot: (i: number) => void = () => {};

  constructor() {
    const barre = h('div', { id: 'barre' });
    for (let i = 0; i < HOTBAR; i++) {
      const c = h('div', { class: 'case', 'data-i': i });
      c.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onSlot(i); });
      this.slots.push(c);
      barre.append(c);
    }
    const vie = h('div', { id: 'vie' });
    for (let i = 0; i < MAX_HEALTH / 2; i++) { const s = h('span'); this.hearts.push(s); vie.append(s); }
    const haut = h('div', { id: 'haut' },
      h('div', { class: 'cote', id: 'boussole' }, this.compass, this.compassTxt, this.compassDist),
      h('div', { class: 'cote' }, this.clock));
    this.root = h('div', { id: 'hud' }, this.voile, h('div', { id: 'viseur' }), this.minageBar, haut, this.suivi, this.toasts, this.banner, this.nom, vie, barre);
  }

  toast(text: string, tone: 'info' | 'good' | 'warn' = 'info'): void {
    const t = h('div', { class: `toast ${tone}`, text });
    this.toasts.append(t);
    while (this.toasts.children.length > 4) this.toasts.firstChild!.remove();
    setTimeout(() => t.remove(), 3700);
  }

  showBanner(title: string, sub: string, color: string): void {
    clear(this.banner);
    this.banner.style.setProperty('--teinte', color);
    this.banner.append(h('div', { class: 'grand', text: title }), h('div', { class: 'petit', text: sub }));
    this.banner.classList.remove('vue');
    void this.banner.offsetWidth;
    this.banner.classList.add('vue');
  }

  flashHurt(): void {
    this.voile.style.transition = 'none';
    this.voile.style.opacity = '1';
    requestAnimationFrame(() => { this.voile.style.transition = 'opacity .6s'; this.voile.style.opacity = '0'; });
  }

  update(g: Game, dt: number): void {
    // Barre rapide
    const sig = g.inv.slots.slice(0, HOTBAR).map((s) => (s ? `${s.item}:${s.n}` : '-')).join('|') + g.selected;
    if (sig !== this.invSig) {
      this.invSig = sig;
      this.slots.forEach((c, i) => {
        clear(c);
        c.classList.toggle('sel', i === g.selected);
        const s = g.inv.slots[i];
        if (s) {
          c.append(h('img', { src: iconURL(s.item), alt: item(s.item).nom }));
          if (s.n > 1) c.append(h('span', { class: 'n', text: s.n }));
        }
      });
    }
    if (g.selected !== this.lastSel) {
      this.lastSel = g.selected;
      const s = g.inv.slots[g.selected];
      this.nom.textContent = s ? item(s.item).nom : '';
      this.nom.style.opacity = s ? '1' : '0';
      this.nomTimer = 1.6;
    }
    if (this.nomTimer > 0 && (this.nomTimer -= dt) <= 0) this.nom.style.opacity = '0';
    // Cœurs
    this.hearts.forEach((s, i) => {
      const v = g.health - i * 2;
      s.style.backgroundImage = v >= 2 ? HEART_FULL : v === 1 ? HEART_HALF : HEART_EMPTY;
    });
    // Boussole
    const t = g.compassTarget();
    if (t >= 0) {
      const s = g.world.gen.sites[t];
      const dx = s.x + 0.5 - g.body.x, dz = s.z + 0.5 - g.body.z;
      const ang = Math.atan2(dx, -dz) + g.yaw;
      this.compass.style.transform = `rotate(${ang}rad)`;
      this.compass.style.color = PHARES[t].couleur;
      this.compassTxt.textContent = PHARES[t].nom;
      this.compassDist.textContent = `${Math.round(Math.hypot(dx, dz))} m`;
    } else {
      this.compass.style.transform = '';
      this.compassTxt.textContent = 'Les six phares brillent';
      this.compassDist.textContent = '';
    }
    const ph = g.phase;
    const hours = Math.floor(((ph * 24 + 6) % 24));
    this.clock.textContent = `${g.isNight() ? '☾' : '☀'} Jour ${g.day} · ${String(hours).padStart(2, '0')}h`;
    // Minage
    const m = g.mining;
    this.minageBar.style.opacity = m && m.progress > 0 ? '1' : '0';
    if (m) this.minage.style.width = `${Math.min(100, (m.progress / m.total) * 100)}%`;
    // Suivi
    const ci = currentChapter(g.done);
    const qsig = `${ci}|${CHAPTERS[ci]?.quetes.map((q) => progress(g.stats, q)).join(',')}|${[...g.done].length}`;
    if (qsig !== this.questSig) {
      this.questSig = qsig;
      clear(this.suivi);
      if (ci < CHAPTERS.length) {
        const ch = CHAPTERS[ci];
        this.suivi.append(h('h4', { text: ch.titre }));
        const pending = ch.quetes.filter((q) => !g.done.has(q.id)).slice(0, 4);
        for (const q of pending) {
          this.suivi.append(h('div', { class: 'q' }, h('span', { text: q.titre }), h('b', { text: `${progress(g.stats, q)}/${q.but}` })));
        }
      } else {
        this.suivi.append(h('h4', { text: 'Bac à sable libre' }), h('div', { class: 'q', text: 'Défis dans le carnet (J).' }));
      }
    }
  }
}
