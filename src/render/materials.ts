/** Matériaux shader : éclairage voxel (ciel × jour + blocs chauds), brouillard, eau animée. */
import * as THREE from 'three';

export interface WorldUniforms {
  map: { value: THREE.Texture };
  uDaylight: { value: number };
  uSkyTint: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogNear: { value: number };
  uFogFar: { value: number };
  uTime: { value: number };
  uMinLight: { value: number };
}

const VERT = /* glsl */ `
  attribute vec3 light;
  varying vec2 vUv;
  varying vec3 vLight;
  varying float vDist;
  uniform float uTime;
  uniform float uWater;
  void main() {
    vUv = uv;
    vLight = light;
    vec3 p = position;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    if (uWater > 0.5) {
      wp.y += sin(wp.x * 0.9 + uTime * 1.6) * 0.035 + cos(wp.z * 0.7 + uTime * 1.3) * 0.035 - 0.05;
    }
    vec4 mv = viewMatrix * wp;
    vDist = length(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform float uDaylight;
  uniform vec3 uSkyTint;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uMinLight;
  uniform float uWater;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vLight;
  varying float vDist;
  void main() {
    vec4 tex = texture2D(map, vUv);
    if (uWater < 0.5 && tex.a < 0.5) discard;
    float sky = pow(0.80, (1.0 - vLight.x) * 15.0) * uDaylight;
    float blk = pow(0.80, (1.0 - vLight.y) * 15.0) * step(0.01, vLight.y);
    vec3 lightCol = max(uSkyTint * sky, vec3(1.0, 0.78, 0.5) * blk * 1.05);
    lightCol = max(lightCol, vec3(uMinLight));
    vec3 col = tex.rgb * lightCol * vLight.z;
    float alpha = 1.0;
    if (uWater > 0.5) {
      float sh = sin(vUv.x * 300.0 + uTime * 2.0) * sin(vUv.y * 300.0 - uTime * 1.5);
      col += vec3(0.06, 0.1, 0.12) * sh * sky;
      alpha = 0.72;
    }
    float f = smoothstep(uFogNear, uFogFar, vDist);
    gl_FragColor = vec4(mix(col, uFogColor, f), alpha);
  }
`;

export function makeMaterials(tex: THREE.Texture): { solid: THREE.ShaderMaterial; water: THREE.ShaderMaterial; uniforms: WorldUniforms } {
  const uniforms: WorldUniforms = {
    map: { value: tex },
    uDaylight: { value: 1 },
    uSkyTint: { value: new THREE.Color(1, 1, 1) },
    uFogColor: { value: new THREE.Color('#bfe3ff') },
    uFogNear: { value: 40 },
    uFogFar: { value: 80 },
    uTime: { value: 0 },
    uMinLight: { value: 0.07 },
  };
  const solid = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uWater: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG });
  const water = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uWater: { value: 1 } }, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  return { solid, water, uniforms };
}
