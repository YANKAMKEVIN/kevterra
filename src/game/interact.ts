/** Gestes de l'acte II : nourrir un lainard, labourer, semer. */
import { B, BLOCKS } from '../world/blocks';
import { isAdult } from './animals';
import { TILLABLE } from './farm';
import type { Game } from './game';
import { Hit } from './physics';

/** Tente un geste d'acte II ; renvoie vrai s'il a eu lieu (ou a été refusé avec un message). */
export function useAct2(g: Game, hit: Hit | null): boolean {
  const slot = g.inv.slots[g.selected];
  const held = slot?.item;
  if (held === 'ble') {
    const [ox, oy, oz] = g.eye();
    const [dx, dy, dz] = g.lookDir();
    // Les plantes (blé, herbes) ne cachent pas un lainard.
    const reach = hit && BLOCKS[hit.block].shape !== 'cross' ? Math.min(5, hit.dist + 0.5) : 5;
    // Dans un groupe serré, on nourrit d'abord celui qui a faim.
    const a = g.herd.pick(ox, oy, oz, dx, dy, dz, reach, (l) => l.fed <= 0) ?? g.herd.pick(ox, oy, oz, dx, dy, dz, reach);
    if (a) { feed(g, a.id); return true; }
  }
  if (!hit) return false;
  const w = g.world;
  if (held === 'houe' && TILLABLE.has(hit.block) && !w.isSolid(hit.x, hit.y + 1, hit.z)) {
    if (BLOCKS[w.get(hit.x, hit.y + 1, hit.z)].shape === 'cross') w.set(hit.x, hit.y + 1, hit.z, B.Air);
    w.set(hit.x, hit.y, hit.z, B.TerreLabouree);
    g.stat('laboure');
    g.emit({ t: 'place', x: hit.x, y: hit.y, z: hit.z, block: B.TerreLabouree });
    return true;
  }
  if (held === 'graine') {
    const x = hit.x, y = hit.y + 1, z = hit.z;
    if (hit.block !== B.TerreLabouree || w.get(x, y, z) !== B.Air) {
      if (hit.block !== B.TerreLabouree) g.emit({ t: 'toast', text: 'Sème sur de la terre labourée (houe).', tone: 'warn' });
      return true;
    }
    g.inv.takeFromSlot(g.selected);
    w.set(x, y, z, B.Ble0);
    g.farm.plant(x, y, z, g.time);
    g.stat('seme');
    g.emit({ t: 'place', x, y, z, block: B.Ble0 });
    return true;
  }
  return false;
}

/** Donne une gerbe de blé au lainard `id`. */
export function feed(g: Game, id: number): boolean {
  const a = g.herd.list.find((x) => x.id === id);
  if (!a || !g.inv.has('ble')) return false;
  if (a.fed > 0) { g.emit({ t: 'toast', text: 'Ce lainard est déjà repu.' }); return false; }
  g.inv.remove('ble', 1);
  a.fed = 60;
  g.stat('nourrit');
  g.emit({ t: 'lainard', x: a.x, y: a.y, z: a.z });
  if (isAdult(a) && a.woolCd <= 0) { a.woolCd = 20; g.gain('laine', 1); }
  const p = isAdult(a) && a.loveCd <= 0 ? g.herd.partner(a) : null;
  if (p) {
    a.loveCd = p.loveCd = 90;
    const baby = g.herd.make((a.x + p.x) / 2, Math.max(a.y, p.y), (a.z + p.z) / 2, 0);
    g.herd.list.push(baby);
    g.stat('naissances');
    g.emit({ t: 'toast', text: 'Un petit lainard est né !', tone: 'good' });
  }
  return true;
}
