/**
 * Navigation « spatiale » dans les menus : flèches du clavier et croix de la manette déplacent le focus
 * vers l'élément voisin dans la direction demandée (cases du sac, onglets, boutons, curseurs).
 */

export type Dir = 'haut' | 'bas' | 'gauche' | 'droite';
export interface Box { x: number; y: number; w: number; h: number }

/**
 * Indice de la boîte la plus proche de `boxes[from]` dans la direction `dir`, ou -1.
 * Une boîte alignée (qui chevauche sur l'axe perpendiculaire) passe avant une boîte en biais.
 */
export function voisin(boxes: readonly Box[], from: number, dir: Dir): number {
  const a = boxes[from];
  if (!a) return -1;
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2;
  const vertical = dir === 'haut' || dir === 'bas';
  const sign = dir === 'bas' || dir === 'droite' ? 1 : -1;
  let best = -1, bestScore = Infinity;
  for (let i = 0; i < boxes.length; i++) {
    if (i === from) continue;
    const b = boxes[i];
    const bx = b.x + b.w / 2, by = b.y + b.h / 2;
    const main = (vertical ? by - ay : bx - ax) * sign;
    if (main <= 1) continue;
    // Écart perpendiculaire entre les bords (0 si les deux boîtes se chevauchent sur cet axe).
    const gap = vertical ? Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)) : Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h));
    const off = vertical ? Math.abs(bx - ax) : Math.abs(by - ay);
    const score = main + gap * 4 + off * 0.5;
    if (score < bestScore) { bestScore = score; best = i; }
  }
  return best;
}

const FOCUSABLE = 'button, input, select, a[href], [tabindex="0"]';

/** Éléments atteignables au focus et visibles dans `root`. */
export function focusables(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) =>
    !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0 && !el.closest('.cache'));
}

/** Déplace le focus dans `root` ; sans focus dans `root`, le premier élément le reçoit. Rend vrai si le focus a bougé. */
export function deplacerFocus(root: HTMLElement, dir: Dir): boolean {
  const els = focusables(root);
  if (!els.length) return false;
  const cur = els.indexOf(document.activeElement as HTMLElement);
  if (cur < 0) { els[0].focus(); return true; }
  const boxes = els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const next = voisin(boxes, cur, dir);
  if (next < 0) return false;
  els[next].focus();
  els[next].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  return true;
}

/** Active l'élément qui a le focus, comme Entrée (boutons, cases à cocher, cases du sac). */
export function activerFocus(root: HTMLElement): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el || !root.contains(el)) return deplacerFocus(root, 'bas');
  if (el instanceof HTMLButtonElement || (el instanceof HTMLInputElement && el.type === 'checkbox')) el.click();
  else el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  return true;
}

/** Règle un curseur qui a le focus (croix gauche/droite de la manette). */
export function reglerCurseur(dir: Dir): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLInputElement) || el.type !== 'range' || (dir !== 'gauche' && dir !== 'droite')) return false;
  if (dir === 'droite') el.stepUp(); else el.stepDown();
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}
