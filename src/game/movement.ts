/** Déplacement du joueur : marche, nage, saut automatique, planeur et dégâts de chute. */
import { HEIGHT } from '../world/constants';
import type { Input, SimState } from './events';
import type { Game } from './game';
import { collides, moveBody } from './physics';
import { Perk } from './phares';

export const WALK_SPEED = 4.3;
export const SPRINT_SPEED = 5.6;
export const JUMP_VELOCITY = 8.6;
export const GRAVITY = 27;
/** Hauteur de chute au-delà de laquelle le joueur se blesse. */
export const SAFE_FALL = 3.5;

export function moveStep(g: Game, st: SimState, dt: number, input: Input): void {
  const b = g.body;
  const prevX = b.x, prevZ = b.z;
  let speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;
  if (g.has(Perk.Vitesse)) speed *= 1.15;
  if (b.inWater) speed *= 0.6;
  const len = Math.hypot(input.forward, input.strafe);
  const f = len > 1 ? input.forward / len : input.forward;
  const s = len > 1 ? input.strafe / len : input.strafe;
  const sin = Math.sin(g.yaw), cos = Math.cos(g.yaw);
  const tx = (-sin * f + cos * s) * speed;
  const tz = (-cos * f - sin * s) * speed;
  const k = b.onGround ? 1 : b.inWater ? 0.15 : 0.12;
  b.vx += (tx - b.vx) * Math.min(1, k * (b.onGround ? 1 : 60 * dt));
  b.vz += (tz - b.vz) * Math.min(1, k * (b.onGround ? 1 : 60 * dt));
  if (b.inWater) {
    b.vy -= 10 * dt;
    b.vy *= 1 - 2.5 * dt;
    if (input.jump) b.vy = Math.min(b.vy + 30 * dt, 3.4);
    // Pied au fond (eau peu profonde) : on peut sauter franchement.
    if (input.jump && b.onGround) b.vy = 7;
    // Sortie de l'eau : élan pour escalader une berge.
    if (input.jump && st.lastBlocked && len > 0.1) b.vy = Math.max(b.vy, 6.8);
  } else {
    b.vy -= GRAVITY * dt;
    if (input.jump && b.onGround) b.vy = JUMP_VELOCITY;
    // Planeur (faveur du Phare céleste) : chute lente en maintenant Sauter.
    if (input.jump && !b.onGround && b.vy < -2.2 && g.has(Perk.Planeur)) { b.vy = -2.2; st.peakY = b.y; g.stat('vol', dt); }
  }
  b.vy = Math.max(b.vy, -40);
  const wasGround = b.onGround;
  const blocked = moveBody(g.world, b, dt);
  st.lastBlocked = blocked;
  if (blocked && g.autoJump && b.onGround && len > 0.1) {
    const nx = b.x + Math.sign(tx) * 0.45 * (Math.abs(tx) > 0.1 ? 1 : 0);
    const nz = b.z + Math.sign(tz) * 0.45 * (Math.abs(tz) > 0.1 ? 1 : 0);
    if (!collides(g.world, nx, b.y + 1.05, nz) && !collides(g.world, b.x, b.y + 1.05, b.z)) b.vy = JUMP_VELOCITY;
  }
  if (b.inWater || b.onGround) {
    if (b.onGround && !wasGround && !b.inWater) {
      const fall = st.peakY - b.y;
      if (fall > SAFE_FALL && !g.has(Perk.Chute)) g.hurt(Math.floor(fall - 3), 'chute');
    }
    st.peakY = b.y;
  } else st.peakY = Math.max(st.peakY, b.y);
  if (b.y < -10) { b.y = HEIGHT; g.hurt(4, 'vide'); }
  g.stat('distance', Math.hypot(b.x - prevX, b.z - prevZ));
  const fy = Math.floor(b.y);
  if (fy > (g.stats.altitude ?? 0)) g.stats.altitude = fy;
  if (fy <= 3) g.stats.profondeur = 1;
  if (fy <= 9) g.stats.abysse = 1;
}
