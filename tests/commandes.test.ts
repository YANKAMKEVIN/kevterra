import { beforeEach, describe, expect, it } from 'vitest';
import { BOUTON, Manette, PadActions, VITESSE_REGARD } from '../src/input/gamepad';
import { Box, Dir, voisin } from '../src/ui/focusnav';

// ————— Navigation spatiale —————
/** Grille de cases de 50 px espacées de 4 px, comme le sac (9 colonnes). */
const grille = (cols: number, rows: number, top = 0): Box[] => {
  const out: Box[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: c * 54, y: top + r * 54, w: 50, h: 50 });
  return out;
};

describe('navigation au clavier et à la croix : case voisine', () => {
  const sac = grille(9, 4);
  it('droite, gauche, haut, bas dans une grille', () => {
    expect(voisin(sac, 0, 'droite')).toBe(1);
    expect(voisin(sac, 1, 'gauche')).toBe(0);
    expect(voisin(sac, 1, 'bas')).toBe(10);
    expect(voisin(sac, 10, 'haut')).toBe(1);
  });
  it('aux bords il n’y a plus de voisin (pas de saut de rangée)', () => {
    expect(voisin(sac, 0, 'gauche')).toBe(-1);
    expect(voisin(sac, 0, 'haut')).toBe(-1);
    expect(voisin(sac, 8, 'droite')).toBe(-1);
    expect(voisin(sac, 35, 'bas')).toBe(-1);
  });
  it('préfère l’élément aligné à un élément plus proche mais en biais', () => {
    // Un bouton large sous la grille, et une case isolée juste en dessous mais décalée.
    const boxes: Box[] = [{ x: 0, y: 0, w: 50, h: 50 }, { x: 200, y: 60, w: 50, h: 50 }, { x: 0, y: 140, w: 400, h: 44 }];
    expect(voisin(boxes, 0, 'bas')).toBe(2);
  });
  it('des onglets en ligne vers la première rangée de cases en dessous', () => {
    const onglets: Box[] = [{ x: 0, y: -60, w: 60, h: 44 }, { x: 64, y: -60, w: 100, h: 44 }];
    const boxes = [...onglets, ...grille(9, 1)];
    expect(voisin(boxes, 1, 'bas')).toBe(2 + 2); // l'onglet 2 couvre les cases 1 et 2 : la plus proche de son centre
    expect(voisin(boxes, 2, 'haut')).toBe(0);
  });
  it('rend -1 pour une origine inconnue', () => {
    expect(voisin(sac, 99, 'bas')).toBe(-1);
    expect(voisin([], 0, 'bas')).toBe(-1);
  });
});

// ————— Manette —————
const pad = () => ({
  id: 'test', index: 0, connected: true, mapping: 'standard', timestamp: 0,
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
});
type FakePad = ReturnType<typeof pad>;

describe('manette', () => {
  let p: FakePad;
  let playing: boolean;
  let log: string[];
  let looked: number[];
  let m: Manette;
  const press = (b: number, on = true) => { p.buttons[b].pressed = on; p.buttons[b].value = on ? 1 : 0; };
  const actions: PadActions = {
    isPlaying: () => playing,
    menu: (n) => log.push(`menu:${n}`),
    nav: (d: Dir) => log.push(`nav:${d}`),
    activate: () => log.push('ok'),
    tab: (d) => log.push(`tab:${d}`),
    slot: (d) => log.push(`slot:${d}`),
    look: (dx, dy) => looked.push(dx, dy),
  };
  beforeEach(() => {
    p = pad();
    playing = true;
    log = [];
    looked = [];
    m = new Manette(() => [null, p as unknown as Gamepad], actions);
    m.poll(1 / 60);
  });

  it('sans manette, rien ne bouge', () => {
    const vide = new Manette(() => [null, null], actions);
    vide.poll(1 / 60);
    expect(vide.connected).toBe(false);
    expect(vide.moveX + vide.moveY).toBe(0);
    const absente = new Manette(() => undefined, actions);
    absente.poll(1 / 60);
    expect(absente.connected).toBe(false);
  });

  it('stick gauche : marche avec zone morte, course à fond', () => {
    p.axes = [0.1, -0.15, 0, 0];
    m.poll(1 / 60);
    expect(m.connected).toBe(true);
    expect(m.moveX).toBeCloseTo(0);
    expect(m.moveY).toBeCloseTo(0);
    p.axes = [0, -1, 0, 0];
    m.poll(1 / 60);
    expect(m.moveY).toBeCloseTo(1);
    expect(m.sprint).toBe(true);
    p.axes = [0.6, 0, 0, 0];
    m.poll(1 / 60);
    expect(m.moveX).toBeCloseTo(0.5);
    expect(m.sprint).toBe(false);
    p.axes = [1, -1, 0, 0];
    m.poll(1 / 60);
    expect(Math.hypot(m.moveX, m.moveY)).toBeCloseTo(1);
  });

  it('stick droit : la vue tourne proportionnellement au temps', () => {
    p.axes = [0, 0, 1, 0];
    m.poll(0.5);
    expect(looked[0]).toBeCloseTo(VITESSE_REGARD * 0.5);
    expect(looked[1]).toBe(0);
  });

  it('A saute (maintenu + appui bref gardé), RT mine, LT ou X pose', () => {
    press(BOUTON.A);
    m.poll(1 / 60);
    expect(m.jump && m.jumpPulse).toBe(true);
    m.jumpPulse = false;
    m.poll(1 / 60);
    expect(m.jump).toBe(true);
    expect(m.jumpPulse).toBe(false); // pas de nouvel appui tant que A reste enfoncé
    press(BOUTON.RT);
    m.poll(1 / 60);
    expect(m.mine && m.minePulse).toBe(true);
    press(BOUTON.LT);
    m.poll(1 / 60);
    expect(m.usePulse).toBe(true);
    m.usePulse = false;
    press(BOUTON.X);
    m.poll(1 / 60);
    expect(m.usePulse).toBe(true);
  });

  it('LB/RB et croix gauche/droite changent de case ; Y, Retour, haut et Start ouvrent les menus', () => {
    for (const b of [BOUTON.RB, BOUTON.LB, BOUTON.DROITE, BOUTON.GAUCHE, BOUTON.Y, BOUTON.RETOUR, BOUTON.HAUT, BOUTON.START]) {
      press(b); m.poll(1 / 60); press(b, false); m.poll(1 / 60);
    }
    expect(log).toEqual(['slot:1', 'slot:-1', 'slot:1', 'slot:-1', 'menu:sac', 'menu:carnet', 'menu:carte', 'menu:pause']);
  });

  it('menus : croix et stick déplacent le focus, avec répétition quand on maintient', () => {
    playing = false;
    m.poll(1 / 60);
    press(BOUTON.BAS);
    m.poll(1 / 60);
    expect(log).toEqual(['nav:bas']);
    for (let i = 0; i < 20; i++) m.poll(0.02); // 0,4 s : premier pas répété
    expect(log.length).toBe(2);
    for (let i = 0; i < 10; i++) m.poll(0.02); // puis toutes les 0,14 s
    expect(log.length).toBe(3);
    press(BOUTON.BAS, false);
    m.poll(1 / 60);
    p.axes = [0.9, 0.1, 0, 0];
    m.poll(1 / 60);
    p.axes = [0, -0.9, 0, 0];
    m.poll(1 / 60);
    expect(log.slice(3)).toEqual(['nav:droite', 'nav:haut']);
    expect(m.moveX + m.moveY).toBe(0); // le joueur ne marche pas pendant qu'on navigue
  });

  it('menus : A valide, B et Start ferment, Y referme le sac, LB/RB changent d’onglet', () => {
    playing = false;
    m.poll(1 / 60);
    for (const b of [BOUTON.A, BOUTON.B, BOUTON.START, BOUTON.Y, BOUTON.RB, BOUTON.LB]) {
      press(b); m.poll(1 / 60); press(b, false); m.poll(1 / 60);
    }
    expect(log).toEqual(['ok', 'menu:pause', 'menu:pause', 'menu:sac', 'tab:1', 'tab:-1']);
  });

  it('le bouton qui ferme un menu n’agit pas en jeu tant qu’il n’est pas relâché', () => {
    playing = false;
    m.poll(1 / 60);
    press(BOUTON.A);
    m.poll(1 / 60); // A valide « Reprendre »…
    expect(log).toEqual(['ok']);
    playing = true; // … la partie reprend, A toujours enfoncé
    for (let i = 0; i < 5; i++) m.poll(1 / 60);
    expect(m.jump).toBe(false);
    expect(m.jumpPulse).toBe(false);
    press(BOUTON.A, false);
    m.poll(1 / 60);
    press(BOUTON.A);
    m.poll(1 / 60);
    expect(m.jump && m.jumpPulse).toBe(true);
  });

  it('le bouton qui ouvre un menu n’y agit pas non plus', () => {
    press(BOUTON.Y);
    m.poll(1 / 60);
    expect(log).toEqual(['menu:sac']);
    playing = false;
    for (let i = 0; i < 5; i++) m.poll(1 / 60);
    expect(log).toEqual(['menu:sac']); // Y encore enfoncé ne referme pas le sac aussitôt
  });

  it('manette débranchée : toutes les commandes retombent', () => {
    press(BOUTON.A);
    p.axes = [0, -1, 0, 0];
    m.poll(1 / 60);
    expect(m.jump).toBe(true);
    p.connected = false;
    m.poll(1 / 60);
    expect(m.connected).toBe(false);
    expect(m.jump || m.jumpPulse || m.sprint).toBe(false);
    expect(m.moveY).toBeCloseTo(0);
  });

  it('une gâchette analogique enfoncée à moitié compte comme un appui', () => {
    p.buttons[BOUTON.RT].value = 0.8;
    m.poll(1 / 60);
    expect(m.mine).toBe(true);
  });
});
