/** Effets : contour de visée, fissures, éclats de blocs, brumes, faisceaux des phares. */
import * as THREE from 'three';
import { Game } from '../game/game';
import { PHARES } from '../game/phares';
import { BLOCKS } from '../world/blocks';
import { Atlas } from './atlas';
import { glowTexture } from './sky';

const MAX_P = 160;

export class Fx {
  readonly group = new THREE.Group();
  private outline: THREE.LineSegments;
  private crack: THREE.Mesh;
  private parts: THREE.InstancedMesh;
  private pdata: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }[] = [];
  private brumeSprites = new Map<number, THREE.Sprite>();
  private brumeMat: THREE.SpriteMaterial;
  private beams: THREE.Mesh[] = [];
  private ghostBeams: THREE.Mesh[] = [];
  private tileColor = new Map<number, THREE.Color>();
  private tmp = new THREE.Object3D();

  constructor(private game: Game, atlas: Atlas) {
    const box = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.outline = new THREE.LineSegments(box, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }));
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, depthWrite: false }));
    this.group.add(this.outline, this.crack);

    this.parts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial(), MAX_P);
    this.parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parts.count = 0;
    this.parts.frustumCulled = false;
    this.group.add(this.parts);

    this.brumeMat = new THREE.SpriteMaterial({ map: glowTexture('#f3e8ff', '#9a6bff'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });

    for (const b of BLOCKS) {
      const c = atlas.tile(b.tex[1]).getContext('2d')!.getImageData(0, 0, 16, 16).data;
      let r = 0, g = 0, bl = 0, n = 0;
      for (let i = 0; i < c.length; i += 4) if (c[i + 3] > 0) { r += c[i]; g += c[i + 1]; bl += c[i + 2]; n++; }
      this.tileColor.set(b.id, new THREE.Color(r / n / 255, g / n / 255, bl / n / 255));
    }

    game.world.gen.sites.forEach((s, i) => {
      const geo = new THREE.CylinderGeometry(0.7, 1.4, 160, 12, 1, true);
      const mat = new THREE.MeshBasicMaterial({ color: PHARES[i].couleur, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const beam = new THREE.Mesh(geo, mat);
      beam.position.set(s.x + 0.5, s.y + 3 + 80, s.z + 0.5);
      beam.visible = false;
      beam.renderOrder = 5;
      this.beams.push(beam);
      const ghost = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 120, 6, 1, true),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      ghost.position.set(s.x + 0.5, s.y + 60, s.z + 0.5);
      this.ghostBeams.push(ghost);
      this.group.add(beam, ghost);
    });
  }

  burst(x: number, y: number, z: number, block: number): void {
    const col = this.tileColor.get(block) ?? new THREE.Color('#888');
    for (let i = 0; i < 10; i++) {
      if (this.pdata.length >= MAX_P) this.pdata.shift();
      this.pdata.push({
        x: x + 0.2 + Math.random() * 0.6, y: y + 0.2 + Math.random() * 0.6, z: z + 0.2 + Math.random() * 0.6,
        vx: (Math.random() - 0.5) * 3, vy: Math.random() * 3 + 1, vz: (Math.random() - 0.5) * 3, life: 0.6 + Math.random() * 0.4,
      });
      this.parts.setColorAt(this.pdata.length - 1, col.clone().multiplyScalar(0.8 + Math.random() * 0.3));
    }
    if (this.parts.instanceColor) this.parts.instanceColor.needsUpdate = true;
  }

  update(dt: number, time: number, daylight: number): void {
    const g = this.game;
    const hit = g.target();
    this.outline.visible = !!hit;
    if (hit) this.outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    const m = g.mining;
    const mat = this.crack.material as THREE.MeshBasicMaterial;
    if (m && hit) {
      this.crack.visible = true;
      this.crack.position.set(m.x + 0.5, m.y + 0.5, m.z + 0.5);
      mat.opacity = Math.min(0.6, (m.progress / m.total) * 0.6);
    } else this.crack.visible = false;

    this.pdata = this.pdata.filter((p) => (p.life -= dt) > 0);
    this.pdata.forEach((p, i) => {
      p.vy -= 12 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (g.world.isSolid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))) { p.vy = 0; p.vx *= 0.5; p.vz *= 0.5; p.y = Math.floor(p.y) + 1.01; }
      this.tmp.position.set(p.x, p.y, p.z);
      this.tmp.scale.setScalar(Math.min(1, p.life * 2));
      this.tmp.updateMatrix();
      this.parts.setMatrixAt(i, this.tmp.matrix);
    });
    this.parts.count = this.pdata.length;
    this.parts.instanceMatrix.needsUpdate = true;

    const seen = new Set<number>();
    for (const b of g.brumes) {
      seen.add(b.id);
      let s = this.brumeSprites.get(b.id);
      if (!s) { s = new THREE.Sprite(this.brumeMat.clone()); this.brumeSprites.set(b.id, s); this.group.add(s); }
      s.position.set(b.x, b.y, b.z);
      const pulse = 1.3 + Math.sin(time * 4 + b.id) * 0.15;
      s.scale.setScalar(pulse * Math.max(0.2, b.fade));
      const near = Math.min(1, Math.max(0, (Math.hypot(b.x - g.body.x, b.y - g.body.y - 1.6, b.z - g.body.z) - 0.8) / 2));
      (s.material as THREE.SpriteMaterial).opacity = Math.max(0, b.fade) * 0.9 * near;
    }
    for (const [id, s] of this.brumeSprites) if (!seen.has(id)) { this.group.remove(s); this.brumeSprites.delete(id); }

    const target = g.compassTarget();
    this.beams.forEach((beam, i) => {
      beam.visible = g.lit[i];
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.22 + (1 - daylight) * 0.35 + Math.sin(time * 2 + i) * 0.04;
      beam.rotation.y = time * 0.3;
      this.ghostBeams[i].visible = !g.lit[i] && i === target;
    });
  }
}
