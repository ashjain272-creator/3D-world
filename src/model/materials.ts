import * as THREE from 'three';
import type { Mat } from './kit';
import { stylizeWater } from '../explorer/env';

/** The scale-model look's materials, used by the demo page and by the model estates in the game. */
/**
 * Lit windows. By day the panes are dark glass; after dark each pane is lit like a real tower:
 * about 60% warm amber offices, 25% soft warm white, 15% cool cyan, some rooms dark, whole floors
 * unlit here and there and a dark plant-room band every eleventh floor, so towers do not read as
 * checkerboards. Lit panes go to HDR levels (above 1) so only they bloom. A pane given a dark
 * colour by its builder stays unlit.
 */
function windowMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#2b3540', roughness: 0.45, metalness: 0.2, emissive: '#ffffff', emissiveIntensity: 2 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWinP;\nvarying vec3 vWinW;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vWinP = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vWinW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vWinP = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vWinW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWinP;\nvarying vec3 vWinW;\nfloat wHash(vec3 p){ vec3 q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }')
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          #ifdef USE_COLOR
            vec3 given = vColor.rgb;
          #else
            vec3 given = vec3(1.0);
          #endif
          float floorN = floor(vWinW.y / 3.6);
          vec2 bld = floor(vWinP.xz / 30.0);
          float hb = wHash(vec3(bld, 7.0));
          // a plant-room band every eleventh floor, and the odd whole floor dark
          float mech = step(10.0, mod(floorN + floor(hb * 11.0), 11.0));
          float darkFloor = step(wHash(vec3(bld, floorN)), 0.13);
          float h = wHash(vec3(floor(vWinW.x * 0.55), floorN, floor(vWinW.z * 0.55)) + vWinP * 0.013);
          float lit = step(h, 0.7) * (1.0 - mech) * (1.0 - darkFloor) * step(0.18, max(given.r, max(given.g, given.b)));
          float k = fract(h * 13.7 + hb);
          vec3 lamp = k < 0.6 ? vec3(1.0, 0.64, 0.3) : k < 0.85 ? vec3(1.0, 0.86, 0.66) : vec3(0.5, 0.86, 1.0);
          totalEmissiveRadiance *= lamp * lit * (0.55 + 0.45 * fract(h * 7.1));
        }`,
      );
  };
  m.customProgramCacheKey = () => 'model-window-v2';
  return m;
}
export function makeModelMats(): Record<Mat, THREE.MeshStandardMaterial | THREE.MeshBasicMaterial> {
  return {
  white: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62 }),
  wall: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
  charcoal: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 }),
  window: windowMaterial(),
  railing: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false }),
  glow: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
  leaf: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }),
  trunk: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }),
  lawn: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }),
  paving: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }),
  asphalt: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
  paint: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  // stylised water: ripples, sky reflection, deeper towards the middle, a bright rim, night streaks
  water: stylizeWater(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.06, metalness: 0.12, emissive: '#2bb8e0', emissiveIntensity: 0.1 }), { edges: true, key: 'model', deep: '#0e78a0', shallow: '#4ed2ea' }),
  car: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, metalness: 0.5 }),
  carGlass: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.1, metalness: 0.6 }),
  metal: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.7 }),
  plinth: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.18, metalness: 0.2 }),
  figure: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
  court: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }),
  // curtain-wall glass: tinted and reflective
  glass: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.34, metalness: 0.55 }),
  sand: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
  gold: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.8, emissive: '#6a4a10', emissiveIntensity: 0.4 }),
  stone: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 }),
  };
}

/** Which pieces cast and receive shadows. */
export const modelShadows = (m: Mat) => ({ cast: !['glow', 'railing', 'paint', 'water', 'lawn', 'paving', 'asphalt'].includes(m), receive: !['glow', 'paint'].includes(m) });
