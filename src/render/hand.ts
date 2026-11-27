/** Objet tenu en main (vue à la première personne) : balancement en marchant, frappe en minant. */
import * as THREE from 'three';
import { Game } from '../game/game';
import { iconURL } from '../ui/icons';

export class Hand {
  readonly mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  private textures = new Map<string, THREE.Texture>();
  private current = '';
  private swing = 0;
  private bob = 0;
  private loader = new THREE.TextureLoader();

  constructor(camera: THREE.Camera) {
    this.mat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, alphaTest: 0.1 });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), this.mat);
    this.mesh.renderOrder = 999;
    this.mesh.frustumCulled = false;
    camera.add(this.mesh);
  }

  update(g: Game, dt: number, daylight: number, visible: boolean): void {
    const s = g.inv.slots[g.selected];
    this.mesh.visible = visible && !!s;
    if (!s) return;
    if (s.item !== this.current) {
      this.current = s.item;
      let t = this.textures.get(s.item);
      if (!t) {
        t = this.loader.load(iconURL(s.item));
        t.magFilter = THREE.NearestFilter;
        t.minFilter = THREE.NearestFilter;
        t.colorSpace = THREE.SRGBColorSpace;
        this.textures.set(s.item, t);
      }
      this.mat.map = t;
      this.mat.needsUpdate = true;
      this.swing = 0.6;
    }
    const moving = g.body.onGround && Math.hypot(g.body.vx, g.body.vz) > 0.5;
    this.bob += dt * (moving ? 9 : 0);
    if (g.mining) this.swing += dt * 9;
    else this.swing = Math.max(0, this.swing - dt * 3);
    const sw = g.mining ? Math.abs(Math.sin(this.swing)) : Math.min(0.6, this.swing);
    this.mesh.position.set(0.34 + Math.sin(this.bob) * 0.012, -0.3 + Math.abs(Math.cos(this.bob)) * 0.012 - sw * 0.06, -0.62);
    this.mesh.rotation.set(-sw * 0.6, -0.35, -0.15 + sw * 0.5);
    const l = 0.45 + 0.55 * daylight;
    this.mat.color.setRGB(l, l, l * 0.98);
  }
}
