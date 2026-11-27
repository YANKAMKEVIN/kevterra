/** Physique du joueur : boîte englobante contre la grille de voxels. */
import { B } from '../world/blocks';
import { World } from '../world/world';

export const HALF_W = 0.3;
export const BODY_H = 1.8;
export const EYE_H = 1.62;

export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  onGround: boolean;
  inWater: boolean;
  headInWater: boolean;
}

export function collides(w: World, x: number, y: number, z: number): boolean {
  const x0 = Math.floor(x - HALF_W), x1 = Math.floor(x + HALF_W - 1e-6);
  const y0 = Math.floor(y), y1 = Math.floor(y + BODY_H - 1e-6);
  const z0 = Math.floor(z - HALF_W), z1 = Math.floor(z + HALF_W - 1e-6);
  for (let by = y0; by <= y1; by++) for (let bz = z0; bz <= z1; bz++) for (let bx = x0; bx <= x1; bx++) {
    if (w.isSolid(bx, by, bz)) return true;
  }
  return false;
}

/** Déplace le corps axe par axe ; renvoie vrai si un mur horizontal a bloqué. */
export function moveBody(w: World, b: Body, dt: number): boolean {
  let blocked = false;
  const steps = Math.max(1, Math.ceil((Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vz)) * dt / 0.4));
  const h = dt / steps;
  b.onGround = false;
  for (let s = 0; s < steps; s++) {
    let nx = b.x + b.vx * h;
    if (collides(w, nx, b.y, b.z)) { nx = b.x; b.vx = 0; blocked = true; }
    b.x = nx;
    let nz = b.z + b.vz * h;
    if (collides(w, b.x, b.y, nz)) { nz = b.z; b.vz = 0; blocked = true; }
    b.z = nz;
    const ny = b.y + b.vy * h;
    if (collides(w, b.x, ny, b.z)) {
      if (b.vy < 0) { b.onGround = true; b.y = Math.floor(ny) + 1 > b.y ? b.y : Math.floor(ny) + 1; }
      b.vy = 0;
    } else b.y = ny;
  }
  const feet = w.get(Math.floor(b.x), Math.floor(b.y + 0.2), Math.floor(b.z));
  const chest = w.get(Math.floor(b.x), Math.floor(b.y + 0.9), Math.floor(b.z));
  b.inWater = feet === B.Eau || chest === B.Eau;
  b.headInWater = w.get(Math.floor(b.x), Math.floor(b.y + EYE_H), Math.floor(b.z)) === B.Eau;
  return blocked;
}

export interface Hit {
  x: number; y: number; z: number;
  /** Case adjacente (où poser). */
  px: number; py: number; pz: number;
  block: number;
  dist: number;
}

/** Lancer de rayon DDA ; ignore air et eau. */
export function raycast(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): Hit | null {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tx = dx !== 0 ? (sx > 0 ? x + 1 - ox : ox - x) * tdx : Infinity;
  let ty = dy !== 0 ? (sy > 0 ? y + 1 - oy : oy - y) * tdy : Infinity;
  let tz = dz !== 0 ? (sz > 0 ? z + 1 - oz : oz - z) * tdz : Infinity;
  let px = x, py = y, pz = z, t = 0;
  while (t <= max) {
    const b = w.get(x, y, z);
    if (b !== B.Air && b !== B.Eau) return { x, y, z, px, py, pz, block: b, dist: t };
    px = x; py = y; pz = z;
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; }
    else { z += sz; t = tz; tz += tdz; }
  }
  return null;
}
