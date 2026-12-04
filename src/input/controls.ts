/** Entrées : clavier/souris (verrouillage du pointeur), manette et tactile (joystick + boutons). */
import { Input, emptyInput } from '../game/game';
import { HOTBAR } from '../game/inventory';
import { h } from '../ui/dom';
import type { Dir } from '../ui/focusnav';
import { Manette } from './gamepad';

export interface ControlHooks {
  onMenu(name: 'sac' | 'carnet' | 'carte' | 'pause'): void;
  isPlaying(): boolean;
  /** Flèches (clavier) ou croix (manette) dans un menu ; rend vrai si le focus a bougé. */
  onNav(dir: Dir, source: 'clavier' | 'manette'): boolean;
  /** Manette : A valide, LB/RB changent d'onglet. */
  onActivate(): void;
  onTab(delta: number): void;
}

const FLECHES: Record<string, Dir> = { ArrowUp: 'haut', ArrowDown: 'bas', ArrowLeft: 'gauche', ArrowRight: 'droite' };

export class Controls {
  yaw = 0;
  pitch = 0;
  slot = 0;
  sensitivity = 1;
  touch = false;
  private keys = new Set<string>();
  private mouseMine = false;
  private usePulse = false;
  private touchMove = { x: 0, y: 0 };
  private touchMine = false;
  private touchJump = false;
  /**
   * Appuis brefs mémorisés jusqu'à la lecture suivante : un tapotement (ou un clic) plus court
   * qu'une image n'est jamais perdu, même quand l'appareil rame.
   */
  private jumpPulse = false;
  private minePulse = false;
  private touchLayer: HTMLElement | null = null;
  /** Le pointeur était capturé : sa perte (Échap avalé par le navigateur, autre fenêtre) met en pause. */
  private locked = false;
  private lockLostAt = -1e9;
  readonly pad: Manette;

  constructor(canvas: HTMLCanvasElement, private hooks: ControlHooks) {
    this.pad = new Manette(() => navigator.getGamepads?.() ?? null, {
      isPlaying: () => hooks.isPlaying(),
      menu: (n) => hooks.onMenu(n),
      nav: (d) => { hooks.onNav(d, 'manette'); },
      activate: () => hooks.onActivate(),
      tab: (d) => hooks.onTab(d),
      slot: (d) => { this.slot = (this.slot + d + HOTBAR) % HOTBAR; },
      look: (dx, dy) => this.look(dx, dy),
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === canvas) { this.locked = true; return; }
      if (!this.locked) return;
      this.locked = false;
      if (this.hooks.isPlaying()) { this.lockLostAt = performance.now(); this.hooks.onMenu('pause'); }
    });
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseMine = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.hooks.isPlaying() || this.touch) return;
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) { this.mouseMine = true; this.minePulse = true; }
      if (e.button === 2) this.usePulse = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseMine = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.look(e.movementX * 0.0022, e.movementY * 0.0022);
    });
    window.addEventListener('wheel', (e) => {
      if (!this.hooks.isPlaying()) return;
      this.slot = (this.slot + (e.deltaY > 0 ? 1 : HOTBAR - 1)) % HOTBAR;
    }, { passive: true });
    if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) this.enableTouch();
  }

  private look(dx: number, dy: number): void {
    this.yaw -= dx * this.sensitivity;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy * this.sensitivity));
  }

  private key(e: KeyboardEvent, down: boolean): void {
    const k = e.code;
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (!down) return;
    const playing = this.hooks.isPlaying();
    const dir = FLECHES[k];
    // Menus : les flèches passent d'un élément à son voisin (cases du sac, onglets, boutons), répétition comprise.
    if (dir && !playing) { if (this.hooks.onNav(dir, 'clavier')) e.preventDefault(); return; }
    // Une touche maintenue se répète : seul le premier appui ouvre ou ferme un menu.
    if (e.repeat) { if (playing && (k === 'Space' || k === 'Tab')) e.preventDefault(); return; }
    if (k === 'Space' && playing) this.jumpPulse = true;
    if (k === 'Escape') {
      // Le même Échap qui vient de libérer le pointeur (et d'ouvrir la pause) ne la referme pas.
      if (performance.now() - this.lockLostAt > 400) this.hooks.onMenu('pause');
      return;
    }
    if (!playing) {
      // Menu ouvert : E, J ou M le referment. Pas Tab, qui sert à passer d'un bouton à l'autre au clavier.
      if (k === 'KeyE' || k === 'KeyJ' || k === 'KeyM') this.hooks.onMenu('pause');
      return;
    }
    if (k === 'KeyE' || k === 'Tab') { e.preventDefault(); this.hooks.onMenu('sac'); }
    else if (k === 'KeyJ') this.hooks.onMenu('carnet');
    else if (k === 'KeyM' || k === 'Semicolon') this.hooks.onMenu('carte');
    else if (k === 'KeyF') this.usePulse = true;
    else if (/^Digit[1-9]$/.test(k)) this.slot = Number(k.slice(5)) - 1;
    if (k === 'Space') e.preventDefault();
  }

  /** Le joueur demande à marcher en ce moment (joystick, touches ou stick) : sert au premier geste guidé. */
  get moving(): boolean {
    const k = this.keys;
    return this.touchMove.x !== 0 || this.touchMove.y !== 0 || this.pad.moveX !== 0 || this.pad.moveY !== 0
      || k.has('KeyW') || k.has('KeyA') || k.has('KeyS') || k.has('KeyD') || k.has('ArrowUp') || k.has('ArrowDown') || k.has('ArrowLeft') || k.has('ArrowRight');
  }

  /** Lecture de la manette, une fois par image. */
  poll(dt: number): void { this.pad.poll(dt); }

  releasePointer(): void {
    this.locked = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.keys.clear();
    this.mouseMine = false;
    this.jumpPulse = false;
    this.minePulse = false;
  }

  read(): Input {
    const i = emptyInput();
    const kd = (...c: string[]) => c.some((x) => this.keys.has(x));
    const p = this.pad;
    i.forward = (kd('KeyW', 'ArrowUp') ? 1 : 0) - (kd('KeyS', 'ArrowDown') ? 1 : 0) + this.touchMove.y + p.moveY;
    i.strafe = (kd('KeyD', 'ArrowRight') ? 1 : 0) - (kd('KeyA', 'ArrowLeft') ? 1 : 0) + this.touchMove.x + p.moveX;
    // Claviers AZERTY : event.code suit la position physique, donc ZQSD = KeyW/KeyA/KeyS/KeyD.
    i.jump = kd('Space') || this.touchJump || this.jumpPulse || p.jump || p.jumpPulse;
    i.sprint = kd('ShiftLeft', 'ShiftRight', 'ControlLeft') || Math.hypot(this.touchMove.x, this.touchMove.y) > 0.95 || p.sprint;
    i.mine = this.mouseMine || this.touchMine || this.minePulse || p.mine || p.minePulse;
    this.jumpPulse = false;
    this.minePulse = false;
    i.use = this.usePulse || p.usePulse;
    this.usePulse = false;
    p.jumpPulse = p.minePulse = p.usePulse = false;
    i.yaw = this.yaw;
    i.pitch = this.pitch;
    i.slot = this.slot;
    return i;
  }

  showTouch(v: boolean): void {
    this.touchLayer?.classList.toggle('cache', !v);
  }

  private enableTouch(): void {
    this.touch = true;
    document.body.classList.add('tactile-on');
    const regard = h('div', { class: 'zone-regard' });
    const joyKnob = h('i');
    const joy = h('div', { id: 'joy' }, joyKnob);
    const btn = (id: string, label: string) => h('button', { id, class: 'tbtn', text: label });
    const sauter = btn('t-sauter', 'SAUTER');
    const miner = btn('t-miner', 'MINER');
    const poser = btn('t-poser', 'POSER');
    const sac = btn('t-sac', '');
    sac.setAttribute('aria-label', 'Sac');
    const pause = btn('t-pause', '☰');
    pause.setAttribute('aria-label', 'Pause');
    this.touchLayer = h('div', { id: 'tactile', class: 'cache' }, regard, joy, sauter, miner, poser, sac, pause);
    document.body.append(this.touchLayer);

    const looks = new Map<number, { x: number; y: number }>();
    regard.addEventListener('pointerdown', (e) => { looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); regard.setPointerCapture(e.pointerId); });
    regard.addEventListener('pointermove', (e) => {
      const p = looks.get(e.pointerId);
      if (!p) return;
      this.look((e.clientX - p.x) * 0.0055, (e.clientY - p.y) * 0.0055);
      p.x = e.clientX; p.y = e.clientY;
    });
    const endLook = (e: PointerEvent) => looks.delete(e.pointerId);
    regard.addEventListener('pointerup', endLook);
    regard.addEventListener('pointercancel', endLook);

    let joyId = -1;
    const joyMove = (e: PointerEvent) => {
      const r = joy.getBoundingClientRect();
      let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      this.touchMove = { x: dx, y: -dy };
      joyKnob.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
    };
    joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
    const joyEnd = () => { joyId = -1; this.touchMove = { x: 0, y: 0 }; joyKnob.style.transform = ''; };
    joy.addEventListener('pointerup', joyEnd);
    joy.addEventListener('pointercancel', joyEnd);

    const hold = (el: HTMLElement, set: (v: boolean) => void) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); set(true); el.classList.add('actif'); });
      const up = () => { set(false); el.classList.remove('actif'); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    };
    hold(sauter, (v) => { this.touchJump = v; if (v) this.jumpPulse = true; });
    hold(miner, (v) => { this.touchMine = v; if (v) this.minePulse = true; });
    poser.addEventListener('pointerdown', (e) => { e.preventDefault(); this.usePulse = true; });
    sac.addEventListener('pointerdown', () => this.hooks.onMenu('sac'));
    pause.addEventListener('pointerdown', () => this.hooks.onMenu('pause'));
  }
}
