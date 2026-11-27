/** Ciel : dôme à dégradé, soleil, lune, étoiles et nuages qui dérivent. */
import * as THREE from 'three';

const lerpC = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
const C = (h: string) => new THREE.Color(h);
const DAY_TOP = C('#3d8bff'), DAY_BOT = C('#bfe6ff');
const DUSK_TOP = C('#3b3f8f'), DUSK_BOT = C('#ff9a5a');
const NIGHT_TOP = C('#0b1238'), NIGHT_BOT = C('#26316a');

export interface SkyState { top: THREE.Color; bottom: THREE.Color; daylight: number; tint: THREE.Color }

export function skyColors(sunH: number, nightBoost: number): SkyState {
  const day = Math.max(0, Math.min(1, (sunH + 0.15) / 0.45));
  const dusk = Math.max(0, 1 - Math.abs(sunH) / 0.3);
  let top = lerpC(NIGHT_TOP, DAY_TOP, day);
  let bottom = lerpC(NIGHT_BOT, DAY_BOT, day);
  top = lerpC(top, DUSK_TOP, dusk * 0.4);
  bottom = lerpC(bottom, DUSK_BOT, dusk * 0.75);
  const daylight = Math.max(0.42 + nightBoost, day);
  const tint = lerpC(C('#7f95ff'), C('#ffffff'), day);
  tint.lerp(C('#ffc08a'), dusk * 0.5);
  return { top, bottom, daylight, tint };
}

export class Sky {
  readonly group = new THREE.Group();
  private dome: THREE.Mesh;
  private sun: THREE.Sprite;
  private moon: THREE.Sprite;
  private stars: THREE.Points;
  private clouds: THREE.Mesh;
  private domeMat: THREE.ShaderMaterial;

  constructor() {
    this.domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: DAY_TOP.clone() }, bottom: { value: DAY_BOT.clone() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float t = smoothstep(-0.15, 0.55, vP.y); gl_FragColor = vec4(mix(bottom, top, t), 1.0); }',
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), this.domeMat);
    this.dome.renderOrder = -10;
    this.group.add(this.dome);

    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('#fff6d0', '#ffd27a'), depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    this.sun.scale.setScalar(70);
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('#f4f6ff', '#9fb0ff'), depthWrite: false, fog: false, transparent: true }));
    this.moon.scale.setScalar(40);
    this.group.add(this.sun, this.moon);

    const pts: number[] = [];
    for (let i = 0; i < 700; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      if (u < -0.1) continue;
      pts.push(Math.cos(a) * r * 380, u * 380, Math.sin(a) * r * 380);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.group.add(this.stars);

    const ct = cloudTex();
    ct.wrapS = ct.wrapT = THREE.RepeatWrapping;
    ct.repeat.set(3, 3);
    this.clouds = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, opacity: 0.85 }));
    this.clouds.rotation.x = Math.PI / 2;
    this.clouds.position.y = 125;
    this.clouds.renderOrder = -5;
    this.group.add(this.clouds);
  }

  update(cam: THREE.Vector3, phase: number, s: SkyState, time: number): void {
    this.group.position.set(cam.x, 0, cam.z);
    this.dome.position.y = cam.y;
    this.domeMat.uniforms.top.value.copy(s.top);
    this.domeMat.uniforms.bottom.value.copy(s.bottom);
    const a = phase * Math.PI * 2;
    this.sun.position.set(Math.cos(a) * 300, cam.y + Math.sin(a) * 300, -80);
    this.moon.position.set(-Math.cos(a) * 300, cam.y - Math.sin(a) * 300, 80);
    const night = 1 - Math.min(1, Math.max(0, (Math.sin(a) + 0.2) / 0.4));
    (this.stars.material as THREE.PointsMaterial).opacity = night;
    this.stars.position.y = cam.y;
    this.stars.rotation.y = time * 0.003;
    const cm = this.clouds.material as THREE.MeshBasicMaterial;
    cm.color.copy(s.bottom).lerp(new THREE.Color('#ffffff'), 0.6 * (1 - night) + 0.15);
    cm.opacity = 0.85 - night * 0.6;
    cm.map!.offset.x = (time * 0.0015 + cam.x / 900 * 3) % 1;
    cm.map!.offset.y = (cam.z / 900 * -3) % 1;
  }
}

function glowTex(inner: string, outer: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.25, inner);
  gr.addColorStop(0.32, outer);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function cloudTex(): THREE.CanvasTexture {
  const n = 64;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  const cells: number[] = [];
  for (let i = 0; i < n * n; i++) cells.push(Math.random());
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // Nuages en blocs : moyenne de voisins → amas.
    let s = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s += cells[((y + dy + n) % n) * n + ((x + dx + n) % n)];
    const v = s / 25 > 0.56 ? 1 : 0;
    const i = (y * n + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = v ? 220 : 0;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  return t;
}

export function glowTexture(inner: string, outer: string): THREE.Texture { return glowTex(inner, outer); }
