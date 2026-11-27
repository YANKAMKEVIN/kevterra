/**
 * Rendu des lainards : petits modèles en blocs (laine lavande, museau sombre,
 * cornes d'azurite), ombrage cuit par face, pattes animées à la marche.
 */
import * as THREE from 'three';
import { GROWN, Lainard } from '../game/animals';
import { Game } from '../game/game';

const SHADE = [0.82, 0.82, 1, 0.55, 0.9, 0.72]; // +x, -x, +y, -y, +z, -z

/** Pavé coloré, ombré par face, décalé de (ox, oy, oz). */
function block(w: number, h: number, d: number, hex: string, ox = 0, oy = 0, oz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(ox, oy, oz);
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const f = SHADE[Math.floor(i / 6)];
    col[i * 3] = c.r * f; col[i * 3 + 1] = c.g * f; col[i * 3 + 2] = c.b * f;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let total = 0;
  for (const p of parts) total += p.getAttribute('position').count;
  const pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.getAttribute('position').array as Float32Array, o * 3);
    col.set(p.getAttribute('color').array as Float32Array, o * 3);
    o += p.getAttribute('position').count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

const WOOL = '#efe6f7', WOOL_DARK = '#d6c8e6', FACE = '#4a3b52', HORN = '#5b8dff', LEG = '#3c3044';

export class Creatures {
  readonly group = new THREE.Group();
  private mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private body: THREE.BufferGeometry;
  private head: THREE.BufferGeometry;
  private leg: THREE.BufferGeometry;
  private models = new Map<number, { root: THREE.Group; legs: THREE.Mesh[]; head: THREE.Mesh; phase: number; lx: number; lz: number }>();

  constructor(private game: Game) {
    this.body = merge([
      block(0.78, 0.6, 1.0, WOOL, 0, 0.72, 0),
      block(0.84, 0.18, 0.7, WOOL_DARK, 0, 1.06, 0.02),
      block(0.6, 0.14, 0.6, WOOL, 0, 0.36, 0),
    ]);
    this.head = merge([
      block(0.46, 0.42, 0.36, FACE, 0, 0, 0.16),
      block(0.54, 0.22, 0.3, WOOL, 0, 0.2, 0.08),
      block(0.1, 0.1, 0.22, HORN, 0.2, 0.28, 0.02),
      block(0.1, 0.1, 0.22, HORN, -0.2, 0.28, 0.02),
      block(0.08, 0.08, 0.02, '#ffffff', 0.12, 0.02, 0.345),
      block(0.08, 0.08, 0.02, '#ffffff', -0.12, 0.02, 0.345),
      block(0.16, 0.08, 0.02, '#e8a0b8', 0, -0.12, 0.345),
    ]);
    this.leg = block(0.16, 0.42, 0.16, LEG, 0, -0.21, 0);
  }

  private build(a: Lainard) {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(this.body, this.mat));
    const head = new THREE.Mesh(this.head, this.mat);
    head.position.set(0, 0.95, 0.58);
    root.add(head);
    const legs: THREE.Mesh[] = [];
    for (const [x, z] of [[0.24, 0.32], [-0.24, 0.32], [0.24, -0.32], [-0.24, -0.32]]) {
      const l = new THREE.Mesh(this.leg, this.mat);
      l.position.set(x, 0.42, z);
      root.add(l);
      legs.push(l);
    }
    this.group.add(root);
    const m = { root, legs, head, phase: 0, lx: a.x, lz: a.z };
    this.models.set(a.id, m);
    return m;
  }

  update(time: number, daylight: number): void {
    const g = this.game;
    const seen = new Set<number>();
    const l = 0.3 + 0.7 * daylight;
    this.mat.color.setRGB(l, l, l * 1.02);
    for (const a of g.herd.list) {
      const far = Math.hypot(a.x - g.body.x, a.z - g.body.z) > 64;
      if (far) continue;
      seen.add(a.id);
      const m = this.models.get(a.id) ?? this.build(a);
      const moved = Math.hypot(a.x - m.lx, a.z - m.lz);
      m.lx = a.x; m.lz = a.z;
      m.phase += moved * 7;
      const swing = Math.sin(m.phase) * Math.min(0.7, moved * 40);
      m.legs.forEach((leg, i) => { leg.rotation.x = i % 2 === (i < 2 ? 0 : 1) ? swing : -swing; });
      m.head.rotation.x = moved < 0.002 ? 0.35 + Math.sin(time * 2 + a.id) * 0.15 : 0;
      const s = 0.55 + 0.45 * Math.min(1, a.age / GROWN);
      m.root.scale.setScalar(s);
      m.root.position.set(a.x, a.y, a.z);
      m.root.rotation.y = a.yaw;
      // Petit saut de joie quand il vient d'être nourri.
      if (a.fed > 57) m.root.position.y += Math.abs(Math.sin((60 - a.fed) * 9)) * 0.25;
    }
    for (const [id, m] of this.models) if (!seen.has(id)) { this.group.remove(m.root); this.models.delete(id); }
  }
}
