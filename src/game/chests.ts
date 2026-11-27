/** Coffres : 27 cases par coffre posé, indexées par position « x,y,z ». */
import { Inventory, Stack } from './inventory';

export const CHEST_SLOTS = 27;
const MAX_STACK = 64;

export type ChestMap = Map<string, (Stack | null)[]>;

export const chestKey = (x: number, y: number, z: number): string => `${x},${y},${z}`;

/** Renvoie les cases du coffre (créées vides au premier accès). */
export function openChest(chests: ChestMap, key: string): (Stack | null)[] {
  let slots = chests.get(key);
  if (!slots) { slots = new Array(CHEST_SLOTS).fill(null); chests.set(key, slots); }
  return slots;
}

/** Déplace une pile entière entre le sac et un coffre (ce qui ne rentre pas reste en place). */
export function transferStack(chests: ChestMap, inv: Inventory, key: string, fromChest: boolean, slot: number): void {
  const c = chests.get(key);
  if (!c) return;
  if (fromChest) {
    const s = c[slot];
    if (!s) return;
    const left = inv.add(s.item, s.n);
    c[slot] = left > 0 ? { item: s.item, n: left } : null;
  } else {
    const s = inv.slots[slot];
    if (!s) return;
    let n = s.n;
    for (let i = 0; i < c.length && n > 0; i++) {
      const t = c[i];
      if (t && t.item === s.item && t.n < MAX_STACK) { const k = Math.min(n, MAX_STACK - t.n); t.n += k; n -= k; }
    }
    for (let i = 0; i < c.length && n > 0; i++) if (!c[i]) { c[i] = { item: s.item, n }; n = 0; }
    if (n > 0) s.n = n; else inv.slots[slot] = null;
  }
}
