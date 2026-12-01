/** Nuit : apparition, poursuite, fuite et dissipation des brumes. */
import type { SimState } from './events';
import type { Game } from './game';
import { Brume, BRUME_SPEED, nearLight, trySpawn } from './mobs';
import { Perk } from './phares';

export function updateBrumes(g: Game, st: SimState, dt: number): void {
  const night = g.isNight();
  const b = g.body;
  const calm = g.has(Perk.Nuit);
  const max = calm ? 2 : 4;
  st.spawnTimer -= dt;
  if (night && st.spawnTimer <= 0 && g.brumes.length < max) {
    st.spawnTimer = calm ? 22 : 13;
    const m = trySpawn(g.world, g.seed, ++st.brumeCounter, b.x, b.y, b.z);
    if (m) g.brumes.push(m);
  }
  const cy = b.y + 1;
  for (const m of g.brumes) {
    m.cooldown -= dt;
    if (!night || m.fleeing) { m.fade -= dt * 0.8; continue; }
    m.fade = Math.min(1, m.fade + dt);
    if ((st.brumeCounter + m.id + Math.floor(g.time * 2)) % 7 === 0 && nearLight(g.world, m.x, m.y, m.z, 4)) {
      m.fleeing = true;
      continue;
    }
    const dx = b.x - m.x, dy = cy - m.y, dz = b.z - m.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > 48) { m.fade = 0; m.fleeing = true; continue; }
    const sp = BRUME_SPEED * dt / Math.max(d, 0.01);
    m.x += dx * sp; m.y += dy * sp; m.z += dz * sp;
    m.y += Math.sin(g.time * 3 + m.id) * 0.01;
    if (d < 1.2 && m.cooldown <= 0) {
      m.cooldown = 1.5;
      g.hurt(calm ? 2 : 3, 'brume');
      b.vx += (dx / d) * 6; b.vz += (dz / d) * 6; b.vy = 4;
    }
  }
  g.brumes = g.brumes.filter((m) => m.hp > 0 && m.fade > -0.01 && !(m.fleeing && m.fade <= 0));
}

export function killBrume(g: Game, m: Brume): void {
  m.hp = 0;
  g.stat('brumes');
  g.gain('essence_brume', m.id % 4 === 0 ? 2 : 1);
  g.emit({ t: 'brume', x: m.x, y: m.y, z: m.z });
}
