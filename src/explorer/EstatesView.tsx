import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GEOMETRY } from '../model/kit';
import { makeModelMats, modelShadows } from '../model/materials';
import { nightUniform } from './City';
import { type LodItem, type LodLevel, TiledInstances, drawDistance } from './lod';
import { Html } from '@react-three/drei';
import { type Estates, estatePlaces } from './modelEstates';
import { playerCommands, playerState } from './explorerStore';

/** Simpler stand-ins for round pieces seen from a distance (a tree's canopy, a dome, a column). */
const FAR: Partial<Record<keyof typeof GEOMETRY, THREE.BufferGeometry>> = {
  sphere: new THREE.IcosahedronGeometry(0.5, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0),
  hemi: new THREE.SphereGeometry(0.5, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2),
};

/** How far small things draw (from the street; from high up everything draws further). */
const REACH: Partial<Record<string, number>> = { figure: 220, paint: 320, car: 420, carGlass: 360, railing: 380, court: 600, trunk: 520, metal: 520 };

/**
 * Tower bodies seen from a distance, with their window panes painted on: the individual window
 * pieces are not drawn out there. Residential walls get a 1.75 m bay, warm light; curtain glass
 * a 4 m bay, cool light; the same share of rooms lit after dark as up close.
 */
function paintedBody(base: THREE.MeshStandardMaterial, mode: 'res' | 'glass' | 'old') {
  const m = base.clone();
  m.customProgramCacheKey = () => `estate-far-${mode}`;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = nightUniform;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEW;\nvarying vec3 vEN;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vEW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        vEN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
      #else
        vEW = (modelMatrix * vec4(position, 1.0)).xyz;
        vEN = normalize(mat3(modelMatrix) * normal);
      #endif`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying vec3 vEW;\nvarying vec3 vEN;\nfloat eHash(vec3 p){ vec3 q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float side = 1.0 - step(0.5, abs(vEN.y));
          float u = abs(vEN.x) > abs(vEN.z) ? vEW.z : vEW.x;
          ${mode === 'res' ? 'vec2 bay = vec2(1.75, 3.2);' : mode === 'old' ? 'vec2 bay = vec2(3.6, 3.4);' : 'vec2 bay = vec2(4.0, 3.8);'}
          vec2 cell = floor(vec2(u, vEW.y) / bay);
          vec2 f = fract(vec2(u, vEW.y) / bay);
          ${mode === 'old' ? 'float win = step(0.3, f.x) * step(f.x, 0.7) * step(0.2, f.y) * step(f.y, 0.85) * step(1.0, cell.y) * side;' : 'float win = step(0.12, f.x) * step(f.x, 0.88) * step(0.15, f.y) * step(f.y, 0.75) * step(2.0, cell.y) * side;'}
          float h = eHash(vec3(cell, floor(vEN.x * 3.0 + vEN.z * 5.0)));
          ${mode !== 'glass' ? 'float lit = step(0.18, h); vec3 lamp = mix(vec3(1.0, 0.72, 0.38), vec3(1.0, 0.88, 0.66), fract(h * 7.3));' : 'float lit = step(0.4, h); vec3 lamp = mix(vec3(0.56, 0.72, 0.91), vec3(0.75, 0.85, 0.96), fract(h * 7.3));'}
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.21, 0.26), win * 0.85);
          totalEmissiveRadiance += lamp * win * lit * (0.06 + uNight * 1.2);
        }`,
      );
  };
  return m;
}

/**
 * Draws the model estates with the demo's own shapes and materials, in tiles that follow the
 * city's draw distance (near tiles from the street, everything from high up). The demo's
 * dusk/day switch becomes the game's clock: windows, pools and lamps brighten as night falls.
 */
export function ModelEstates({ data, y0, quality }: { data: Estates; y0: number; quality: 'low' | 'medium' | 'high' }) {
  const mats = useMemo(() => makeModelMats(), []);
  const farMats = useMemo(() => ({ wall: paintedBody(mats.wall as THREE.MeshStandardMaterial, 'res'), glass: paintedBody(mats.glass as THREE.MeshStandardMaterial, 'glass'), sand: paintedBody(mats.sand as THREE.MeshStandardMaterial, 'old') }), [mats]);
  useEffect(
    () => () => {
      Object.values(mats).forEach((m) => m.dispose());
      Object.values(farMats).forEach((m) => m.dispose());
    },
    [mats, farMats],
  );
  const sets = useMemo(() => {
    const shadows = quality === 'high';
    const far = quality === 'low' ? 0.6 : 1;
    const out: { key: string; items: LodItem[]; levels: LodLevel[] }[] = [];
    // near: the demo's own shapes; far: simpler round shapes, small props dropped, window panes
    // painted onto the tower bodies (and the pane pieces themselves not drawn)
    const levelsFor = (shape: keyof typeof GEOMETRY, mat: keyof typeof mats, size: 't' | 'b' | 's', s: { cast: boolean; receive: boolean }): LodLevel[] => {
      const gs = size === 't' ? 0.85 : size === 's' ? 0.4 : 0.5;
      // small pieces (fronds, frames, crenellations, lamps, dates): too small to see beyond a few
      // hundred metres, so they stop there (lamps a little further: they sparkle after dark)
      if (size === 's') {
        const reach = Math.min(REACH[mat] ?? 380, mat === 'glow' ? 600 : 380);
        return [{ geometry: GEOMETRY[shape], material: mats[mat], maxDist: reach * far, receiveShadow: s.receive && quality !== 'low', groundScale: gs }];
      }
      const near = { geometry: GEOMETRY[shape], material: mats[mat], castShadow: s.cast && shadows, receiveShadow: s.receive && quality !== 'low', groundScale: gs };
      const reach = REACH[mat];
      if (reach) return [{ ...near, maxDist: reach * far, castShadow: false }];
      if (mat === 'window') return [{ ...near, maxDist: 420 * far, castShadow: false }];
      if (mat === 'wall' || mat === 'glass' || (mat === 'sand' && shape === 'box')) return [{ ...near, maxDist: 420 * far }, { geometry: GEOMETRY[shape], material: farMats[mat], maxDist: 1600 * far, receiveShadow: quality !== 'low', groundScale: gs }];
      const low = FAR[shape];
      if (low) return [{ ...near, maxDist: 160 * far }, { geometry: low, material: mats[mat], maxDist: 1100 * far, castShadow: s.cast && shadows && size === 't', groundScale: gs }];
      return [{ ...near, maxDist: 1100 * far }];
    };
    for (const e of data.estates) {
      const offset = new THREE.Matrix4().makeTranslation(e.site.x, y0, e.site.z);
      for (const g of e.kit.groupList()) {
        // tall pieces (tower bodies, fins, the spire) keep the skyline from the street; small
        // pieces (windows, trees, people, cars) draw nearer
        const tall: LodItem[] = [];
        const low: LodItem[] = [];
        const small: LodItem[] = [];
        // window panes and tower bodies keep their own rules (painted far away), so only other
        // pieces are sorted out as small
        const sortSmall = g.mat !== 'window' && g.mat !== 'wall' && g.mat !== 'glass';
        for (const it of g.items) {
          const m = offset.clone().multiply(it.m);
          const top = m.elements[13] + Math.abs(m.elements[5]);
          const e = m.elements;
          const extent = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
          const item = { m, c: it.c, x: e[12], z: e[14] };
          if (sortSmall && extent < 2.6 && top < y0 + 30) small.push(item);
          else (top > y0 + 30 ? tall : low).push(item);
        }
        const s = modelShadows(g.mat);
        for (const [items, size] of [
          [tall, 't'],
          [low, 'b'],
          [small, 's'],
        ] as const) {
          if (!items.length) continue;
          out.push({
            key: `estate-${e.site.kind}-${g.shape}-${g.mat}-${size}`,
            items,
            levels: levelsFor(g.shape, g.mat, size, s),
          });
        }
      }
    }
    return out;
  }, [data, mats, farMats, y0, quality]);
  // the movers: one instanced mesh per shape and material across all of an estate's movers,
  // their matrices rewritten each frame from the poses
  const moving = useMemo(() => {
    const out: { mesh: THREE.InstancedMesh; refs: { mover: number; m: THREE.Matrix4 }[]; estate: number }[] = [];
    data.estates.forEach((e, ei) => {
      const byKey = new Map<string, { shape: keyof typeof GEOMETRY; mat: keyof typeof mats; refs: { mover: number; m: THREE.Matrix4; c: THREE.Color }[] }>();
      e.movers.forEach((mv, mi) => {
        for (const p of mv.pieces) {
          const k = `${p.shape}|${p.mat}`;
          let g = byKey.get(k);
          if (!g) byKey.set(k, (g = { shape: p.shape, mat: p.mat, refs: [] }));
          g.refs.push({ mover: mi, m: p.m, c: p.c });
        }
      });
      for (const g of byKey.values()) {
        // movers are small and many: low-poly heads and wheels
        const mesh = new THREE.InstancedMesh(FAR[g.shape] ?? GEOMETRY[g.shape], mats[g.mat], g.refs.length);
        g.refs.forEach((r, i) => mesh.setColorAt(i, r.c));
        // culled as a whole when the estate is out of view (the instances move, so the bounds are
        // the estate's, not computed from the instances)
        const ex = (e.site.rect.x1 - e.site.rect.x0) / 2;
        const ez = (e.site.rect.z1 - e.site.rect.z0) / 2;
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(e.site.x, y0 + 20, e.site.z), Math.hypot(ex, ez) + 40);
        mesh.castShadow = false;
        mesh.receiveShadow = quality !== 'low';
        mesh.name = `estate-movers-${e.site.kind}-${g.shape}-${g.mat}`;
        out.push({ mesh, refs: g.refs, estate: ei });
      }
    });
    return out;
  }, [data, mats, quality, y0]);
  useEffect(() => () => moving.forEach((m) => m.mesh.dispose()), [moving]);
  const { camera, clock } = useThree();
  const tmp = useMemo(() => ({ pose: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), out: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0) }), []);
  // lifts: stepping into a lift's doorway takes you to its other end; you must step out of the
  // doorway you arrive by before another ride
  const lift = useRef({ armed: true });
  useFrame(() => {
    const t = clock.elapsedTime;
    let inside = false;
    for (const l of data.lifts) {
      const atA = Math.hypot(playerState.x - l.a.x, playerState.z - l.a.z) < 1.6 && Math.abs(playerState.y - l.a.y) < 3;
      const atB = Math.hypot(playerState.x - l.a.x, playerState.z - l.a.z) < 1.6 && Math.abs(playerState.y - l.b.y) < 3;
      if (!atA && !atB) continue;
      inside = true;
      if (!lift.current.armed) continue;
      lift.current.armed = false;
      playerCommands.teleport = atA ? { x: l.b.x, z: l.b.z, yaw: l.b.yaw, top: true } : { x: l.back.x, z: l.back.z, yaw: l.back.yaw };
    }
    if (!inside) lift.current.armed = true;
    // poses once per mover per frame, then every piece of every mover
    data.estates.forEach((e, ei) => {
      // movers only animate near an estate (or seen from high above)
      const half = Math.max(e.site.rect.x1 - e.site.rect.x0, e.site.rect.z1 - e.site.rect.z0) / 2;
      const near = Math.hypot(camera.position.x - e.site.x, camera.position.z - e.site.z) - half < 700 + drawDistance.t * 1500;
      const poses = near
        ? e.movers.map((mv) => {
            const p = mv.pose(t);
            const s = p.s ?? 1;
            tmp.q.setFromAxisAngle(tmp.up, p.yaw);
            return new THREE.Matrix4().compose(tmp.p.set(e.site.x + p.x, y0 + p.y, e.site.z + p.z), tmp.q, tmp.s.set(s, s * (p.sy ?? 1), s));
          })
        : null;
      for (const m of moving) {
        if (m.estate !== ei) continue;
        m.mesh.visible = !!poses;
        if (!poses) continue;
        m.refs.forEach((r, i) => m.mesh.setMatrixAt(i, tmp.out.multiplyMatrices(poses[r.mover], r.m)));
        m.mesh.instanceMatrix.needsUpdate = true;
      }
    });
    const n = nightUniform.value;
    // the demo's day and dusk settings, blended by the game's night
    (mats.window as THREE.MeshStandardMaterial).emissiveIntensity = 0.12 + n * 1.58;
    (mats.water as THREE.MeshStandardMaterial).emissiveIntensity = 0.15 + n * 0.75;
    (mats.glow as THREE.MeshBasicMaterial).color.setScalar(0.9 + n * 0.7);
  });
  return (
    <group>
      {sets.map((s) => (
        <TiledInstances key={s.key} items={s.items} levels={s.levels} tileSize={240} name={s.key} />
      ))}
      {moving.map((m) => (
        <primitive key={m.mesh.name} object={m.mesh} />
      ))}
      {estatePlaces(data.estates.map((e) => e.site)).map((p) => (
        <Html key={p.id} center position={[p.x, y0 + p.labelY, p.z]} style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
          <div className="poi-label">
            <i />
            {p.name}
          </div>
        </Html>
      ))}
    </group>
  );
}
