/**
 * Manette (API Gamepad, disposition « standard ») : lue une fois par image, sans allocation.
 * En jeu : stick gauche marcher, stick droit regarder, A sauter, RT miner, LT poser, LB/RB barre rapide,
 * Y sac, Retour carnet, croix haut carte, Start pause.
 * Dans les menus : croix ou stick gauche pour se déplacer, A valider, B ou Start fermer, LB/RB onglets.
 */
import type { Dir } from '../ui/focusnav';

export const BOUTON = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, RETOUR: 8, START: 9, L3: 10, R3: 11, HAUT: 12, BAS: 13, GAUCHE: 14, DROITE: 15 } as const;
const NB = 17;
const ZONE_MORTE = 0.2;
/** Vitesse de rotation de la vue au stick droit poussé à fond (radians par seconde, avant sensibilité). */
export const VITESSE_REGARD = 2.6;
/** Croix ou stick maintenus dans un menu : premier pas immédiat, puis répétition. */
const REPETE_DEBUT = 0.38, REPETE = 0.14;

/** Ce que la manette déclenche dans l'application. */
export interface PadActions {
  isPlaying(): boolean;
  menu(name: 'sac' | 'carnet' | 'carte' | 'pause'): void;
  /** Déplacement dans un menu (focus, curseur). */
  nav(dir: Dir): void;
  /** Valide l'élément qui a le focus. */
  activate(): void;
  /** Onglet précédent (-1) ou suivant (+1). */
  tab(delta: number): void;
  slot(delta: number): void;
  look(dx: number, dy: number): void;
}

type PadSource = () => ArrayLike<Gamepad | null> | null | undefined;

const zone = (v: number) => (Math.abs(v) < ZONE_MORTE ? 0 : (v - Math.sign(v) * ZONE_MORTE) / (1 - ZONE_MORTE));

export class Manette {
  connected = false;
  moveX = 0;
  moveY = 0;
  jump = false;
  mine = false;
  sprint = false;
  /** Appuis brefs gardés jusqu'à la lecture suivante de la simulation. */
  jumpPulse = false;
  minePulse = false;
  usePulse = false;
  private prev = new Uint8Array(NB);
  /** Boutons encore enfoncés au moment où un menu s'ouvre ou se ferme : ignorés jusqu'au relâchement. */
  private absorbed = new Uint8Array(NB);
  private down = new Uint8Array(NB);
  private wasPlaying = false;
  private navDir: Dir | null = null;
  private navTimer = 0;

  constructor(private source: PadSource, private act: PadActions) {}

  /** Lit la première manette branchée et applique ses commandes (à appeler une fois par image). */
  poll(dt: number): void {
    const pads = this.source();
    let p: Gamepad | null = null;
    if (pads) for (let i = 0; i < pads.length; i++) { const g = pads[i]; if (g && g.connected) { p = g; break; } }
    if (!p) { if (this.connected) this.reset(); return; }
    this.connected = true;
    const playing = this.act.isPlaying();
    for (let i = 0; i < NB; i++) {
      const b = p.buttons[i];
      this.down[i] = b && (b.pressed || b.value > 0.5) ? 1 : 0;
      if (!this.down[i]) this.absorbed[i] = 0;
    }
    if (playing !== this.wasPlaying) {
      // Le bouton qui a ouvert ou refermé un menu ne doit pas agir de l'autre côté.
      this.wasPlaying = playing;
      for (let i = 0; i < NB; i++) this.absorbed[i] = this.down[i];
      this.navDir = null;
    }
    if (playing) this.game(p, dt); else this.menus(p, dt);
    this.prev.set(this.down);
  }

  private held(i: number): boolean { return this.down[i] === 1 && this.absorbed[i] === 0; }
  private pressed(i: number): boolean { return this.held(i) && this.prev[i] === 0; }

  private game(p: Gamepad, dt: number): void {
    const a = p.axes;
    let x = zone(a[0] ?? 0), y = -zone(a[1] ?? 0);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.moveX = x;
    this.moveY = y;
    this.sprint = this.held(BOUTON.L3) || l > 0.95;
    const rx = zone(a[2] ?? 0), ry = zone(a[3] ?? 0);
    if (rx || ry) {
      const k = VITESSE_REGARD * dt;
      this.act.look(rx * Math.abs(rx) * k, ry * Math.abs(ry) * k * 0.75);
    }
    this.jump = this.held(BOUTON.A);
    if (this.pressed(BOUTON.A)) this.jumpPulse = true;
    this.mine = this.held(BOUTON.RT);
    if (this.pressed(BOUTON.RT)) this.minePulse = true;
    if (this.pressed(BOUTON.LT) || this.pressed(BOUTON.X)) this.usePulse = true;
    if (this.pressed(BOUTON.RB) || this.pressed(BOUTON.DROITE)) this.act.slot(1);
    if (this.pressed(BOUTON.LB) || this.pressed(BOUTON.GAUCHE)) this.act.slot(-1);
    if (this.pressed(BOUTON.START)) this.act.menu('pause');
    else if (this.pressed(BOUTON.Y)) this.act.menu('sac');
    else if (this.pressed(BOUTON.RETOUR)) this.act.menu('carnet');
    else if (this.pressed(BOUTON.HAUT)) this.act.menu('carte');
  }

  private menus(p: Gamepad, dt: number): void {
    this.moveX = this.moveY = 0;
    this.jump = this.mine = this.sprint = false;
    // Croix d'abord, sinon stick gauche (franchement poussé).
    const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
    const dir: Dir | null =
      this.held(BOUTON.HAUT) ? 'haut' : this.held(BOUTON.BAS) ? 'bas' : this.held(BOUTON.GAUCHE) ? 'gauche' : this.held(BOUTON.DROITE) ? 'droite'
        : Math.abs(ay) > 0.6 && Math.abs(ay) >= Math.abs(ax) ? (ay < 0 ? 'haut' : 'bas')
          : Math.abs(ax) > 0.6 ? (ax < 0 ? 'gauche' : 'droite') : null;
    if (dir !== this.navDir) {
      this.navDir = dir;
      this.navTimer = REPETE_DEBUT;
      if (dir) this.act.nav(dir);
    } else if (dir) {
      this.navTimer -= dt;
      if (this.navTimer <= 0) { this.navTimer = REPETE; this.act.nav(dir); }
    }
    if (this.pressed(BOUTON.A)) this.act.activate();
    else if (this.pressed(BOUTON.B) || this.pressed(BOUTON.START)) this.act.menu('pause');
    else if (this.pressed(BOUTON.Y)) this.act.menu('sac');
    else if (this.pressed(BOUTON.RB)) this.act.tab(1);
    else if (this.pressed(BOUTON.LB)) this.act.tab(-1);
  }

  /** Manette débranchée : plus aucune commande en cours. */
  private reset(): void {
    this.connected = false;
    this.moveX = this.moveY = 0;
    this.jump = this.mine = this.sprint = false;
    this.jumpPulse = this.minePulse = this.usePulse = false;
    this.prev.fill(0);
    this.absorbed.fill(0);
    this.navDir = null;
  }
}
