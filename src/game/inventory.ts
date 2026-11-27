/** Inventaire à emplacements (36 cases, dont 9 dans la barre rapide). */
import { item, isItem } from './items';

export interface Stack { item: string; n: number }
export const SLOTS = 36;
export const HOTBAR = 9;

export class Inventory {
  slots: (Stack | null)[] = new Array(SLOTS).fill(null);

  /** Ajoute des objets ; renvoie ce qui n'a pas pu rentrer. */
  add(key: string, n: number): number {
    if (!isItem(key) || n <= 0) return n;
    const max = item(key).stack;
    for (const s of this.slots) {
      if (n === 0) break;
      if (s && s.item === key && s.n < max) {
        const k = Math.min(n, max - s.n);
        s.n += k;
        n -= k;
      }
    }
    for (let i = 0; i < SLOTS && n > 0; i++) {
      if (!this.slots[i]) {
        const k = Math.min(n, max);
        this.slots[i] = { item: key, n: k };
        n -= k;
      }
    }
    return n;
  }

  count(key: string): number {
    let c = 0;
    for (const s of this.slots) if (s && s.item === key) c += s.n;
    return c;
  }

  has(key: string, n = 1): boolean {
    return this.count(key) >= n;
  }

  /** Retire n objets (tout ou rien). */
  remove(key: string, n: number): boolean {
    if (this.count(key) < n) return false;
    for (let i = SLOTS - 1; i >= 0 && n > 0; i--) {
      const s = this.slots[i];
      if (s && s.item === key) {
        const k = Math.min(n, s.n);
        s.n -= k;
        n -= k;
        if (s.n === 0) this.slots[i] = null;
      }
    }
    return true;
  }

  takeFromSlot(i: number, n = 1): string | null {
    const s = this.slots[i];
    if (!s) return null;
    s.n -= n;
    if (s.n <= 0) this.slots[i] = null;
    return s.item;
  }

  swap(a: number, b: number): void {
    const t = this.slots[a];
    this.slots[a] = this.slots[b];
    this.slots[b] = t;
  }

  /** Meilleure pioche possédée. */
  bestTier(): number {
    let t = 0;
    for (const s of this.slots) if (s) {
      const d = item(s.item);
      if (d.kind === 'outil' && (d.tier ?? 0) > t) t = d.tier ?? 0;
    }
    return t;
  }

  /** Range un outil fraîchement fabriqué dans la barre rapide si possible. */
  isFull(): boolean {
    return this.slots.every((s) => s !== null);
  }
}
