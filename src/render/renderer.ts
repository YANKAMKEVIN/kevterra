/** Rendu Three.js : scène, caméra, ciel, tronçons, effets et qualité adaptative. */
import * as THREE from 'three';
import { Game } from '../game/game';
import { Perk } from '../game/phares';
import { B } from '../world/blocks';
import { CHUNK } from '../world/constants';
import { buildAtlas, Atlas } from './atlas';
import { ChunkRenderer } from './chunks';
import { Creatures } from './creatures';
import { Fx } from './fx';
import { Hand } from './hand';
import { makeMaterials, WorldUniforms } from './materials';
import { Sky, skyColors } from './sky';

export interface Quality { radius: number; pixelRatio: number; budgetMs: number }

export const isMobile = (): boolean =>
  typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)));

export class Renderer {
  readonly three: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(72, 1, 0.08, 600);
  readonly atlas: Atlas;
  chunks: ChunkRenderer;
  fx: Fx;
  creatures: Creatures;
  private mats: { solid: THREE.ShaderMaterial; water: THREE.ShaderMaterial };
  private sky = new Sky();
  private uniforms: WorldUniforms;
  quality: Quality;
  /** Caméra pilotée de l'extérieur (écran titre). */
  cinematic: { x: number; y: number; z: number; yaw: number; pitch: number } | null = null;
  private frameTimes: number[] = [];
  private adaptTimer = 0;
  shake = 0;
  private hand: Hand;

  constructor(readonly canvas: HTMLCanvasElement, public game: Game, radius?: number) {
    const mobile = isMobile();
    this.quality = {
      radius: radius ?? (mobile ? 4 : 6),
      pixelRatio: Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2),
      budgetMs: mobile ? 5 : 8,
    };
    this.three = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.three.setPixelRatio(this.quality.pixelRatio);
    this.atlas = buildAtlas();
    const tex = new THREE.CanvasTexture(this.atlas.canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    const mats = makeMaterials(tex);
    this.uniforms = mats.uniforms;
    this.mats = mats;
    this.chunks = new ChunkRenderer(game.world, mats.solid, mats.water);
    this.chunks.radius = this.quality.radius;
    this.fx = new Fx(game, this.atlas);
    this.creatures = new Creatures(game);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.sky.group, this.chunks.group, this.fx.group, this.creatures.group, this.camera);
    this.hand = new Hand(this.camera);
    this.resize();
  }

  /** Change de monde (titre → partie) sans recréer le contexte WebGL. */
  setGame(g: Game): void {
    this.scene.remove(this.chunks.group, this.fx.group, this.creatures.group);
    this.chunks.clear();
    this.game = g;
    this.chunks = new ChunkRenderer(g.world, this.mats.solid, this.mats.water);
    this.chunks.radius = this.quality.radius;
    this.fx = new Fx(g, this.atlas);
    this.creatures = new Creatures(g);
    this.scene.add(this.chunks.group, this.fx.group, this.creatures.group);
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.three.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setRadius(r: number): void {
    this.quality.radius = r;
    this.chunks.radius = r;
  }

  /** Nombre de tronçons encore à construire. */
  frame(dt: number, time: number): number {
    const g = this.game;
    const cam = this.camera;
    if (this.cinematic) {
      cam.position.set(this.cinematic.x, this.cinematic.y, this.cinematic.z);
      cam.rotation.set(this.cinematic.pitch, this.cinematic.yaw, 0);
    } else {
      const [ex, ey, ez] = g.eye();
      cam.position.set(ex, ey, ez);
      if (this.shake > 0) { cam.position.y += (Math.random() - 0.5) * this.shake * 0.15; this.shake = Math.max(0, this.shake - dt * 3); }
      cam.rotation.set(g.pitch, g.yaw, 0);
    }
    const pending = this.chunks.update(cam.position.x, cam.position.z, this.quality.budgetMs);

    const s = skyColors(g.sunHeight(), g.has(Perk.Nuit) ? 0.14 : 0);
    const u = this.uniforms;
    u.uDaylight.value = s.daylight;
    u.uSkyTint.value.copy(s.tint);
    u.uTime.value = time;
    const under = g.world.get(Math.floor(cam.position.x), Math.floor(cam.position.y), Math.floor(cam.position.z)) === B.Eau;
    const far = this.quality.radius * CHUNK;
    if (under) {
      u.uFogColor.value.set('#1d4f7a').multiplyScalar(Math.max(0.3, s.daylight));
      u.uFogNear.value = 1; u.uFogFar.value = 18;
    } else {
      u.uFogColor.value.copy(s.bottom);
      u.uFogNear.value = far * 0.55; u.uFogFar.value = far * 0.95;
    }
    this.sky.update(cam.position, g.phase, s, time);
    this.fx.update(dt, time, s.daylight);
    this.creatures.update(time, s.daylight);
    this.hand.update(g, dt, s.daylight, !this.cinematic);
    this.three.render(this.scene, cam);
    this.adapt(dt);
    return pending;
  }

  /** Qualité adaptative : baisse la résolution si les images ralentissent. */
  private adapt(dt: number): void {
    this.frameTimes.push(dt);
    if (this.frameTimes.length > 90) this.frameTimes.shift();
    this.adaptTimer += dt;
    if (this.adaptTimer < 3 || this.frameTimes.length < 60) return;
    this.adaptTimer = 0;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    const q = this.quality;
    if (avg > 1 / 40 && q.pixelRatio > 0.6) {
      q.pixelRatio = Math.max(0.6, q.pixelRatio - 0.2);
      this.three.setPixelRatio(q.pixelRatio);
      this.resize();
    } else if (avg > 1 / 30 && q.radius > 3) this.setRadius(q.radius - 1);
  }
}
