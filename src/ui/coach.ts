/**
 * Main fantôme du premier geste : elle pousse le joystick vers l'avant, le joystick est éclairé et
 * le reste de l'écran assombri. Rien ne prend le toucher (pointer-events: none) : le doigt
 * du joueur passe « à travers » la main. Au clavier, une simple bulle donne les touches.
 * Pas d'allocation par image : `update` n'écrit dans le DOM que quand l'étape change.
 */
import { GuideStep, HAND_PATH, guideText } from '../game/guide';
import { h } from './dom';

const SVG = 'http://www.w3.org/2000/svg';

export class Coach {
  readonly root: HTMLElement;
  private spot = h('div', { class: 'spot' });
  private hand: SVGSVGElement;
  private bubble = h('div', { class: 'bulle', role: 'status' });
  private step: GuideStep = null;
  private touch = false;

  constructor() {
    this.hand = document.createElementNS(SVG, 'svg');
    this.hand.setAttribute('viewBox', '0 0 64 64');
    this.hand.setAttribute('class', 'main');
    this.hand.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', HAND_PATH);
    this.hand.append(path);
    this.root = h('div', { id: 'coach', class: 'cache', 'aria-live': 'polite' }, this.spot, this.hand, this.bubble);
    window.addEventListener('resize', () => this.place());
  }

  /** Étape à montrer (null : rien). Appelé à chaque image, n'écrit que sur changement. */
  update(step: GuideStep, touch: boolean): void {
    if (step === this.step && touch === this.touch) return;
    this.step = step;
    this.touch = touch;
    this.root.classList.toggle('cache', step === null);
    this.root.classList.toggle('clavier', !touch);
    if (step) {
      this.bubble.textContent = guideText(step, touch);
      this.place();
    }
  }

  get visible(): boolean { return this.step !== null; }

  /** Cale le projecteur et la main sur le joystick. */
  private place(): void {
    if (!this.step || !this.touch) return;
    const joy = document.getElementById('joy');
    if (!joy) return;
    const r = joy.getBoundingClientRect();
    const pad = 10;
    Object.assign(this.spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    Object.assign(this.hand.style, { left: `${r.left + r.width / 2 - 26}px`, top: `${r.top + r.height / 2 - 12}px` });
    Object.assign(this.bubble.style, { left: `${Math.max(8, r.left)}px`, bottom: `${innerHeight - r.top + 22}px` });
  }
}
