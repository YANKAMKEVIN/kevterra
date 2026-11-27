/** Primitives du bot : viser, miner, se déplacer en creusant, poser. Uniquement via l'API du jeu. */
import { Game, Input, emptyInput } from '../game/game';
import { EYE_H } from '../game/physics';
import { BLOCKS, B, SOLID } from '../world/blocks';

export type Skill<T = boolean> = Generator<Input, T, void>;

export const FILLERS = ['terre', 'pierre', 'basalte', 'gravier', 'pierre_abyssale', 'nuagine', 'neige', 'sable', 'gres', 'planches'];

export const fillerCount = (g: Game): number => FILLERS.reduce((n, k) => n + g.inv.count(k), 0);

export function aim(g: Game, x: number, y: number, z: number, inp: Input): void {
  const dx = x - g.body.x, dy = y - (g.body.y + EYE_H), dz = z - g.body.z;
  inp.yaw = Math.atan2(-dx, -dz);
  inp.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

export function base(g: Game): Input {
  const i = emptyInput();
  i.yaw = g.yaw; i.pitch = g.pitch; i.slot = g.selected;
  return i;
}

const solidBreakable = (g: Game, x: number, y: number, z: number): boolean => {
  const b = g.world.get(x, y, z);
  return SOLID[b] === 1 && isFinite(BLOCKS[b].hardness);
};

/** Mine la case visée jusqu'à ce qu'elle soit vide. */
export function* mineCell(g: Game, x: number, y: number, z: number, timeout = 25): Skill {
  const t0 = g.time;
  for (;;) {
    const b = g.world.get(x, y, z);
    if (b === B.Air || b === B.Eau) return true;
    if (!isFinite(BLOCKS[b].hardness)) return false;
    if (g.time - t0 > timeout) return false;
    const d = Math.hypot(x + 0.5 - g.body.x, y + 0.5 - g.body.y - EYE_H, z + 0.5 - g.body.z);
    if (d > 4.6) return false;
    const inp = base(g);
    aim(g, x + 0.5, y + 0.5, z + 0.5, inp);
    inp.mine = true;
    yield inp;
  }
}

/** Pose un bloc de remplissage en (x, y, z). */
export function placeFiller(g: Game, x: number, y: number, z: number): boolean {
  for (const k of FILLERS) {
    if (g.inv.has(k)) {
      const def = BLOCKS.find((b) => b.key === k)!;
      return g.place(x, y, z, def.id);
    }
  }
  return false;
}

export interface WalkOpts { tol?: number; vtol?: number; maxTime?: number }

/** Marche vers (tx, ty, tz) en creusant, montant en pilier, pontant les trous. */
export function* walkTo(g: Game, tx: number, ty: number, tz: number, o: WalkOpts = {}): Skill {
  const tol = o.tol ?? 1.2, vtol = o.vtol ?? 1.5, maxTime = o.maxTime ?? 400;
  const t0 = g.time;
  let best = Infinity, bestT = g.time, flip = false, flipUntil = 0, groundY = Math.floor(g.body.y + 0.01);
  let lastT = g.time, spin = 0;
  for (;;) {
    // Garde-fou : jamais de boucle sans pas de simulation, quoi qu'il arrive.
    if (g.time !== lastT) { lastT = g.time; spin = 0; } else if (++spin > 20) {
      spin = 0;
      if (typeof console !== 'undefined') console.warn('walkTo bloqué', JSON.stringify({ x: g.body.x, y: g.body.y, z: g.body.z, tx, ty, tz, below: g.world.get(Math.floor(g.body.x), Math.floor(g.body.y + 0.01) - 1, Math.floor(g.body.z)) }));
      yield base(g);
    }
    const b = g.body;
    const fx = Math.floor(b.x), fy = Math.floor(b.y + 0.01), fz = Math.floor(b.z);
    const dx = tx + 0.5 - b.x, dz = tz + 0.5 - b.z;
    const hd = Math.hypot(dx, dz);
    const dy = ty - fy;
    if (b.onGround) groundY = fy;
    if (hd <= tol && Math.abs(dy) <= vtol) return true;
    if (g.time - t0 > maxTime) return false;
    const score = hd + Math.abs(dy);
    if (score < best - 0.5) { best = score; bestT = g.time; }
    if (g.time - bestT > 6) { flip = !flip; flipUntil = g.time + 4; bestT = g.time; best = score; }
    if (g.time > flipUntil) flip = false;
    const inp = base(g);
    if (b.inWater) inp.jump = true;

    if (hd < 0.75) {
      // Déplacement vertical pur.
      inp.yaw = Math.atan2(-dx, -dz); inp.forward = hd > 0.25 ? 0.4 : 0;
      if (dy < 0) {
        if (solidBreakable(g, fx, fy - 1, fz)) { yield* mineCell(g, fx, fy - 1, fz); continue; }
        if (g.world.isSolid(fx, fy - 1, fz)) return false; // socle
      } else if (dy > 0) {
        if (solidBreakable(g, fx, groundY + 2, fz)) { yield* mineCell(g, fx, groundY + 2, fz); continue; }
        if (g.world.isSolid(fx, groundY + 2, fz)) { yield* escape(g, tx, tz); continue; }
        // En eau profonde : on comble sous ses pieds pour reprendre appui.
        if (b.inWater && !g.world.isSolid(fx, fy - 1, fz)) placeFiller(g, fx, fy - 1, fz);
        // Laisse couler jusqu'au fond, puis saute franchement hors de l'eau.
        if (b.inWater && g.world.isSolid(fx, fy - 1, fz)) inp.jump = b.onGround;
        if (b.onGround) inp.jump = true;
        else if (b.y > groundY + 1.05 && !g.world.isSolid(fx, groundY, fz)) placeFiller(g, fx, groundY, fz);
      }
      yield inp;
      continue;
    }

    let useX = Math.abs(dx) > Math.abs(dz);
    if (flip) useX = !useX;
    const sx = useX ? Math.sign(dx) || 1 : 0, sz = useX ? 0 : Math.sign(dz) || 1;
    const nx = fx + sx, nz = fz + sz;
    const frontFeetSolid = g.world.isSolid(nx, fy, nz);
    let mode: 'up' | 'flat' | 'down' = 'flat';
    if (dy >= 1 && (frontFeetSolid || hd < Math.abs(dy) + 2)) mode = 'up';
    else if (dy <= -1 && !b.inWater) mode = 'down';
    if (mode === 'flat' && frontFeetSolid && !g.world.isSolid(nx, fy + 2, nz) && !g.world.isSolid(fx, fy + 2, fz) && !g.world.isSolid(nx, fy + 1, nz)) mode = 'up';
    const cellsFor = (m: typeof mode): [number, number, number][] =>
      m === 'up' ? [[fx, fy + 2, fz], [nx, fy + 1, nz], [nx, fy + 2, nz], [nx, fy + 3, nz]]
        : m === 'down' ? [[nx, fy + 1, nz], [nx, fy, nz], [nx, fy - 1, nz]]
          : [[nx, fy + 1, nz], [nx, fy, nz]];
    const unbreakable = (c: [number, number, number][]) => c.some(([x, y, z]) => g.world.isSolid(x, y, z) && !solidBreakable(g, x, y, z));
    // Sol incassable (plateforme d'autel) : on avance à plat au lieu de creuser.
    if (mode === 'down' && unbreakable(cellsFor('down'))) mode = 'flat';
    const cells = cellsFor(mode);
    const wall = unbreakable(cells);
    if (wall && mode === 'up' && !g.world.isSolid(fx, fy + 2, fz)) {
      // Mur incassable : on monte en pilier sur place.
      inp.jump = b.onGround;
      if (!b.onGround && b.y > groundY + 1.05 && !g.world.isSolid(fx, groundY, fz)) placeFiller(g, fx, groundY, fz);
      yield inp;
      continue;
    }
    if (wall && mode === 'up') { yield* escape(g, tx, tz); continue; }
    const blocker = cells.find(([x, y, z]) => solidBreakable(g, x, y, z));
    if (blocker) { const ok = yield* mineCell(g, ...blocker); if (!ok) flip = !flip; continue; }
    if (cells.some(([x, y, z]) => g.world.isSolid(x, y, z))) { flip = !flip; flipUntil = g.time + 4; yield inp; continue; }
    if (mode === 'up' && !frontFeetSolid && b.onGround && !b.inWater) {
      // Pas de marche : on monte en pilier sur place.
      if (g.world.isSolid(fx, fy + 2, fz)) { yield* mineCell(g, fx, fy + 2, fz); continue; }
      inp.jump = true; yield inp;
      while (!g.body.onGround && g.body.vy > -0.1) {
        const i2 = base(g);
        if (g.body.y > fy + 1.05 && !g.world.isSolid(fx, fy, fz)) placeFiller(g, fx, fy, fz);
        yield i2;
      }
      continue;
    }
    // En l'air au bord d'un vide : on attend d'avoir les pieds au sol avant d'avancer.
    const voidAt = (x: number, z: number) => !g.world.isSolid(x, fy - 1, z) && !g.world.isSolid(x, fy - 2, z);
    if (mode === 'flat' && !b.onGround && !b.inWater && voidAt(nx, nz) && voidAt(fx, fz) && b.vy > -6) { yield inp; continue; }
    // Pont au-dessus d'un vide profond.
    if (mode === 'flat' && !g.world.isSolid(nx, fy - 1, nz) && g.world.get(nx, fy - 1, nz) !== B.Eau &&
      !g.world.isSolid(nx, fy - 2, nz) && dy >= -1 && b.onGround) {
      placeFiller(g, nx, fy - 1, nz);
    }
    inp.yaw = Math.atan2(-(nx + 0.5 - b.x), -(nz + 0.5 - b.z));
    inp.pitch = 0;
    inp.forward = 1;
    if (mode === 'up' && frontFeetSolid && b.onGround) inp.jump = true;
    yield inp;
  }
}

/** S'éloigne de 7 cases de la cible (sortir de sous un plafond incassable). */
function* escape(g: Game, tx: number, tz: number): Skill {
  let ex = g.body.x - (tx + 0.5), ez = g.body.z - (tz + 0.5);
  const l = Math.hypot(ex, ez);
  if (l < 0.3) { ex = 1; ez = 0; } else { ex /= l; ez /= l; }
  const gx = Math.floor(g.body.x + ex * 7), gz = Math.floor(g.body.z + ez * 7);
  return yield* walkTo(g, gx, Math.floor(g.body.y), gz, { tol: 1, vtol: 3, maxTime: 30 });
}

export function* wait(g: Game, seconds: number): Skill {
  const t0 = g.time;
  while (g.time - t0 < seconds) yield base(g);
  return true;
}

/** Trouve un emplacement libre (sol solide, deux cases d'air) à côté du joueur. */
export function freeSpotNear(g: Game): [number, number, number] | null {
  const fx = Math.floor(g.body.x), fy = Math.floor(g.body.y + 0.01), fz = Math.floor(g.body.z);
  for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [1, 2], [-2, -1], [-1, -2], [1, 0], [0, 1]]) {
    for (const dy of [0, 1, -1]) {
      const x = fx + dx, y = fy + dy, z = fz + dz;
      const cur = g.world.get(x, y, z);
      if ((cur === B.Air || BLOCKS[cur].shape === 'cross') && g.world.isSolid(x, y - 1, z)) return [x, y, z];
    }
  }
  return null;
}
