import { useEffect, useMemo, useRef } from 'react';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GEOMETRY } from '../model/kit';
import { makeModelMats, modelShadows } from '../model/materials';
import { Uplights, nightUniform } from './City';
import { type LodItem, type LodLevel, TiledInstances, drawDistance } from './lod';
import { Html } from '@react-three/drei';
import { type Estates, estatePlaces } from './modelEstates';
import { playerCommands, playerState } from './explorerStore';
import { humanoidGeometry, humanoidInstancedMaterial, type Outfit } from './humanoid';
import { MIXES, type Role, roleFrom, wear } from './wardrobe';
import { CarFleet, type CarKind, bakedCar, brandFor, carGlassMaterial, carMaterial, paintFor, pickCar, seeded, sharedCarGeometry } from './carModels';

/** Simpler stand-ins for round pieces seen from a distance (a tree's canopy, a dome, a column). */
const FAR: Partial<Record<keyof typeof GEOMETRY, THREE.BufferGeometry>> = {
  sphere: new THREE.IcosahedronGeometry(0.5, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0),
  hemi: new THREE.SphereGeometry(0.5, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2),
};

const POOL_GEO = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);

/** Low-poly stand-ins for the tiny pieces (food, glasses, cutlery) seen only close up. */
const TINY: Partial<Record<keyof typeof GEOMETRY, THREE.BufferGeometry>> = {
  sphere: new THREE.IcosahedronGeometry(0.5, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0),
  hemi: new THREE.SphereGeometry(0.5, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2),
  oct: new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0),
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
          ${mode !== 'glass' ? 'float lit = step(0.25, h);' : 'float lit = step(0.32, h);'}
          // the same mix as the near panes: mostly warm amber, some warm white, a little cyan,
          // a dark plant-room floor every eleventh storey
          float kL = fract(h * 7.3);
          vec3 lamp = kL < 0.6 ? vec3(1.0, 0.64, 0.3) : kL < 0.85 ? vec3(1.0, 0.86, 0.66) : vec3(0.5, 0.86, 1.0);
          lit *= 1.0 - step(10.0, mod(cell.y, 11.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.21, 0.26), win * 0.85);
          totalEmissiveRadiance += lamp * win * lit * (0.03 + uNight * 2.0);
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
    const levelsFor = (shape: keyof typeof GEOMETRY, mat: keyof typeof mats, size: 't' | 'b' | 's' | 'x', s: { cast: boolean; receive: boolean }): LodLevel[] => {
      const gs = size === 't' ? 0.85 : size === 's' ? 0.4 : 0.5;
      // tiny pieces (cutlery, plates, food, glasses, bottles, buttons): seen only from close by,
      // and with fewer facets
      if (size === 'x') return [{ geometry: TINY[shape] ?? GEOMETRY[shape], material: mats[mat], maxDist: (mat === 'glow' ? 160 : 70) * far, receiveShadow: false, groundScale: 0.75 }];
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
        const tiny: LodItem[] = [];
        // window panes and tower bodies keep their own rules (painted far away), so only other
        // pieces are sorted out as small
        const sortSmall = g.mat !== 'window' && g.mat !== 'wall' && g.mat !== 'glass';
        for (const it of g.items) {
          const m = offset.clone().multiply(it.m);
          const top = m.elements[13] + Math.abs(m.elements[5]);
          const e = m.elements;
          const extent = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
          const item = { m, c: it.c, x: e[12], z: e[14] };
          if (sortSmall && extent < 0.45 && top < y0 + 30) tiny.push(item);
          else if (sortSmall && extent < 2.6 && top < y0 + 30) small.push(item);
          else (top > y0 + 30 ? tall : low).push(item);
        }
        const s = modelShadows(g.mat);
        for (const [items, size] of [
          [tall, 't'],
          [low, 'b'],
          [small, 's'],
          [tiny, 'x'],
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
        if (mv.human || mv.car) return; // walkers are dressed figures, cars detailed models (below)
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
  // ── people: dressed figures, standing (set once) and walking (moved every frame), clothed for
  // the kind of place they are in, or for their job where they have one (staff)
  const people = useMemo(() => {
    const dress = (g: THREE.BufferGeometry, outfits: Outfit[]) => {
      const n = outfits.length;
      const a = (k: string, size: number) => {
        const attr = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
        g.setAttribute(k, attr);
        return attr;
      };
      const shirt = a('iShirt', 3);
      const pants = a('iPants', 3);
      const skin = a('iSkin', 3);
      const hair = a('iHair', 4);
      const walk = a('iWalk', 2);
      const jacket = a('iJacket', 3);
      const accent = a('iAccent', 3);
      outfits.forEach((o, i) => {
        shirt.setXYZ(i, o.shirt.r, o.shirt.g, o.shirt.b);
        pants.setXYZ(i, o.pants.r, o.pants.g, o.pants.b);
        skin.setXYZ(i, o.skin.r, o.skin.g, o.skin.b);
        hair.setXYZW(i, o.hair.r, o.hair.g, o.hair.b, (o.longHair ? 1 : 0) + 2 * (o.garb ?? 0));
        const j = o.jacket ?? new THREE.Color('#222');
        jacket.setXYZ(i, j.r, j.g, j.b);
        const ac = o.accent ?? new THREE.Color('#800');
        accent.setXYZ(i, ac.r, ac.g, ac.b);
        walk.setXY(i, (i * 2.399) % 6.28, 0);
      });
      walk.setUsage(THREE.DynamicDrawUsage);
    };
    const rngOf = (seed: number) => {
      let s0 = seed >>> 0 || 1;
      return () => {
        s0 = (s0 + 0x6d2b79f5) >>> 0;
        let t = s0;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };
    const outfit = (mix: string, seed: number, role?: string, tray = false) => {
      const r = rngOf(seed);
      return wear((role as Role) ?? roleFrom(MIXES[mix] ?? MIXES.mixed, r), r, tray);
    };
    const material = humanoidInstancedMaterial();
    const out: { standing: { mesh: THREE.InstancedMesh; x: number; z: number; r: number }[]; walking: { mesh: THREE.InstancedMesh; refs: { estate: number; mover: number }[] } | null; material: THREE.Material } = { standing: [], walking: null, material };
    // standing people
    const stand: { m: THREE.Matrix4; o: Outfit; sit?: boolean }[] = [];
    for (const e of data.estates)
      for (const h of e.kit.humans ?? []) {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(e.site.x + h.x, y0 + h.y, e.site.z + h.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw), new THREE.Vector3(1, 1, 1));
        stand.push({ m, o: outfit(h.mix, h.seed, h.role), sit: h.sit });
      }
    // in clusters (a restaurant, a showroom, the mall court), each drawn only when near
    const clusters = new Map<string, typeof stand>();
    for (const p of stand) {
      const key = `${Math.round(p.m.elements[12] / 90)},${Math.round(p.m.elements[14] / 90)}`;
      const list = clusters.get(key) ?? [];
      list.push(p);
      clusters.set(key, list);
    }
    for (const list of clusters.values()) {
      const g = humanoidGeometry(true).clone();
      dress(g, list.map((p) => p.o));
      // the seated (diners, clients): a cadence below zero sits the figure down
      const walk = g.getAttribute('iWalk') as THREE.InstancedBufferAttribute;
      list.forEach((p, i) => p.sit && walk.setY(i, -1));
      const mesh = new THREE.InstancedMesh(g, material, list.length);
      list.forEach((p, i) => mesh.setMatrixAt(i, p.m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = quality === 'high';
      mesh.receiveShadow = quality !== 'low';
      mesh.name = 'estate-people';
      const c = mesh.boundingSphere!.center;
      out.standing.push({ mesh, x: c.x, z: c.z, r: mesh.boundingSphere!.radius });
    }
    // walkers
    const refs: { estate: number; mover: number }[] = [];
    const wout: Outfit[] = [];
    data.estates.forEach((e, ei) =>
      e.movers.forEach((mv, mi) => {
        if (!mv.human) return;
        refs.push({ estate: ei, mover: mi });
        wout.push(outfit(mv.human.mix, mv.human.seed, mv.human.role, mv.human.tray));
      }),
    );
    if (refs.length) {
      const g = humanoidGeometry(true).clone();
      dress(g, wout);
      const walk = g.getAttribute('iWalk') as THREE.InstancedBufferAttribute;
      for (let i = 0; i < refs.length; i++) walk.setXY(i, (i * 2.399) % 6.28, 9);
      const mesh = new THREE.InstancedMesh(g, material, refs.length);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = quality !== 'low';
      mesh.name = 'estate-walkers';
      out.walking = { mesh, refs };
    }
    return out;
  }, [data, y0, quality]);
  useEffect(
    () => () => {
      people.standing.forEach((c) => c.mesh.dispose());
      people.walking?.mesh.dispose();
      people.material.dispose();
    },
    [people],
  );
  // ── cars: detailed models, the kind picked for the area (the business district's kerbs and car
  // park lined with executive cars and the odd supercar; see carModels): parked ones in tiles
  // like the other pieces, moving ones in a fleet refilled every frame
  const carMat = useMemo(() => carMaterial(), []);
  const showGlass = useMemo(() => carGlassMaterial(), []);
  useEffect(() => () => showGlass.dispose(), [showGlass]);
  const parked = useMemo(() => {
    const byKind = new Map<string, LodItem[]>();
    for (const e of data.estates)
      for (const c of e.kit.cars ?? []) {
        const r = seeded(c.seed);
        const kind = (c.kind as CarKind | undefined) ?? brandFor(pickCar(c.area, r), r);
        // kit cars face +x at yaw 0, the models +z: a quarter turn
        const m = new THREE.Matrix4().compose(new THREE.Vector3(e.site.x + c.x, y0 + c.y, e.site.z + c.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw + Math.PI / 2), new THREE.Vector3(1, 1, 1));
        const key = `${kind}|${c.show ? 'show' : ''}`;
        const list = byKind.get(key) ?? [];
        list.push({ m, c: c.color ? new THREE.Color(c.color) : paintFor(kind, r), x: m.elements[12], z: m.elements[14] });
        byKind.set(key, list);
      }
    const far = quality === 'low' ? 0.6 : 1;
    const out: { key: string; items: LodItem[]; levels: LodLevel[] }[] = [];
    for (const [key, items] of byKind) {
      const [kind, show] = key.split('|') as [CarKind, string];
      if (show) continue; // (baked into the showroom meshes below)
      out.push({
        key: `estate-cars-${kind}`,
        items,
        levels: [
          { geometry: sharedCarGeometry(kind, 1).body, material: carMat, maxDist: (quality === 'high' ? 150 : 110) * far, castShadow: quality === 'high', receiveShadow: true, groundScale: 1 },
          { geometry: sharedCarGeometry(kind, 0).body, material: carMat, maxDist: 420 * far, groundScale: 0.5 },
        ],
      });
    }
    return out;
  }, [data, y0, quality, carMat, showGlass]);
  // cars on show: the most detailed model with its interior and paint baked in, every car of a
  // lot merged into one mesh and its glass into another (two draw calls a lot), drawn near only
  const showrooms = useMemo(() => {
    const cells = new Map<string, { bodies: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[]; x: number; z: number }>();
    for (const e of data.estates)
      for (const c of e.kit.cars ?? []) {
        if (!c.show || !c.kind) continue;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(e.site.x + c.x, y0 + c.y, e.site.z + c.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw + Math.PI / 2), new THREE.Vector3(1, 1, 1));
        const g = bakedCar(c.kind, new THREE.Color(c.color ?? '#ffffff'), m);
        const key = `${Math.round((e.site.x + c.x) / 70)},${Math.round((e.site.z + c.z) / 70)}`;
        let cell = cells.get(key);
        if (!cell) cells.set(key, (cell = { bodies: [], glass: [], x: e.site.x + c.x, z: e.site.z + c.z }));
        cell.bodies.push(g.body);
        if (g.glass) cell.glass.push(g.glass);
      }
    const out: { body: THREE.Mesh; glass: THREE.Mesh | null; x: number; z: number }[] = [];
    for (const cell of cells.values()) {
      const body = new THREE.Mesh(mergeGeometries(cell.bodies)!, carMat);
      body.castShadow = quality === 'high';
      body.receiveShadow = true;
      body.name = 'estate-showroom-cars';
      const glass = cell.glass.length ? new THREE.Mesh(mergeGeometries(cell.glass)!, showGlass) : null;
      if (glass) glass.name = 'estate-showroom-glass';
      cell.bodies.forEach((g) => g.dispose());
      cell.glass.forEach((g) => g.dispose());
      out.push({ body, glass, x: cell.x, z: cell.z });
    }
    return out;
  }, [data, y0, quality, carMat, showGlass]);
  useEffect(
    () => () =>
      showrooms.forEach((sr) => {
        sr.body.geometry.dispose();
        sr.glass?.geometry.dispose();
      }),
    [showrooms],
  );
  const traffic = useMemo(() => {
    const refs: { estate: number; mover: number; kind: CarKind; c: THREE.Color }[] = [];
    const counts = new Map<CarKind, number>();
    data.estates.forEach((e, ei) =>
      e.movers.forEach((mv, mi) => {
        if (!mv.car) return;
        const r = seeded(mv.car.seed);
        const kind = brandFor(pickCar(mv.car.area, r), r);
        refs.push({ estate: ei, mover: mi, kind, c: paintFor(kind, r) });
        counts.set(kind, (counts.get(kind) ?? 0) + 1);
      }),
    );
    return { refs, fleet: new CarFleet(counts, carMat, quality === 'high', 'estate-traffic') };
  }, [data, carMat, quality]);
  useEffect(
    () => () => {
      traffic.fleet.dispose();
      carMat.dispose();
    },
    [traffic, carMat],
  );
  // after dark: warm pools of light on the ground under the street lamps, and uplighting on the
  // Needle and the tallest towers
  const lampPools = useMemo(() => {
    const items: LodItem[] = [];
    const towers: { x: number; z: number; w: number; d: number; h: number; kind?: string }[] = [];
    for (const e of data.estates) {
      if (e.site.kind === 'downtown') towers.push({ x: e.site.x, z: e.site.z - 60, w: 44, d: 44, h: 700, kind: 'supertall' });
      for (const g of e.kit.groupList()) {
        if (g.mat !== 'glow' || g.shape !== 'sphere') continue;
        for (const it of g.items) {
          const y = it.m.elements[13];
          const ext = Math.hypot(it.m.elements[0], it.m.elements[1], it.m.elements[2]);
          if (y < 3.5 || y > 9.5 || ext > 1.2) continue;
          const x = e.site.x + it.m.elements[12];
          const z = e.site.z + it.m.elements[14];
          items.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y0 + 0.28, z), new THREE.Quaternion(), new THREE.Vector3(6.5, 1, 6.5)), x, z });
        }
      }
    }
    return { items, towers };
  }, [data, y0]);
  const poolMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uNight: nightUniform, uCol: { value: new THREE.Color('#ffc890') } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uNight; uniform vec3 uCol; varying vec2 vUv; void main(){ float d = length(vUv); float a = pow(max(0.0, 1.0 - d), 2.2); gl_FragColor = vec4(uCol * a * uNight * 0.6, 1.0); }',
      }),
    [],
  );
  useEffect(() => () => poolMat.dispose(), [poolMat]);
  const poolLevels = useMemo<LodLevel[]>(() => [{ geometry: POOL_GEO, material: poolMat, maxDist: 700, groundScale: 0.6 }], [poolMat]);
  const { camera, clock } = useThree();
  const poseMats = useMemo(() => data.estates.map((e) => e.movers.map(() => new THREE.Matrix4())), [data]);
  const tmp = useMemo(() => ({ pose: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), out: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0), zero: new THREE.Matrix4().makeScale(0, 0, 0), quarter: new THREE.Matrix4().makeRotationY(Math.PI / 2) }), []);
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
    traffic.fleet.begin();
    const nearCar = quality === 'high' ? 150 : 110;
    data.estates.forEach((e, ei) => {
      // movers only animate near an estate (or seen from high above)
      const half = Math.max(e.site.rect.x1 - e.site.rect.x0, e.site.rect.z1 - e.site.rect.z0) / 2;
      const near = Math.hypot(camera.position.x - e.site.x, camera.position.z - e.site.z) - half < 700 + drawDistance.t * 1500;
      // (matrices reused frame to frame: no garbage)
      const poses = near ? poseMats[ei] : null;
      if (poses)
        e.movers.forEach((mv, mi) => {
          const p = mv.pose(t);
          const s = p.s ?? 1;
          tmp.q.setFromAxisAngle(tmp.up, p.yaw);
          poses[mi].compose(tmp.p.set(e.site.x + p.x, y0 + p.y, e.site.z + p.z), tmp.q, tmp.s.set(s, s * (p.sy ?? 1), s));
        });
      if (people.walking) {
        const w = people.walking;
        w.refs.forEach((ref, i) => {
          if (ref.estate !== ei) return;
          if (!poses) {
            w.mesh.setMatrixAt(i, tmp.zero);
            return;
          }
          // movers face +x, figures +z: a quarter turn
          w.mesh.setMatrixAt(i, tmp.out.multiplyMatrices(poses[ref.mover], tmp.quarter));
        });
        w.mesh.instanceMatrix.needsUpdate = true;
      }
      if (poses)
        for (const ref of traffic.refs) {
          if (ref.estate !== ei) continue;
          // movers face +x, the models +z: a quarter turn
          tmp.out.multiplyMatrices(poses[ref.mover], tmp.quarter);
          const dx = tmp.out.elements[12] - camera.position.x;
          const dy = tmp.out.elements[13] - camera.position.y;
          const dz = tmp.out.elements[14] - camera.position.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > 700 * 700) continue;
          traffic.fleet.add(ref.kind, tmp.out, ref.c, d2 < nearCar * nearCar);
        }
      for (const m of moving) {
        if (m.estate !== ei) continue;
        m.mesh.visible = !!poses;
        if (!poses) continue;
        m.refs.forEach((r, i) => m.mesh.setMatrixAt(i, tmp.out.multiplyMatrices(poses[r.mover], r.m)));
        m.mesh.instanceMatrix.needsUpdate = true;
      }
    });
    traffic.fleet.end();
    // standing and seated people draw within 220 m of their cluster (further from high up)
    const peopleReach = 220 + drawDistance.t * 300;
    for (const c of people.standing) c.mesh.visible = Math.hypot(camera.position.x - c.x, camera.position.z - c.z) - c.r < peopleReach;
    // the showrooms' cars draw within 260 m (further from high up)
    const showReach = 260 + drawDistance.t * 400;
    for (const sr of showrooms) {
      const near = Math.hypot(camera.position.x - sr.x, camera.position.z - sr.z) < showReach;
      sr.body.visible = near;
      if (sr.glass) sr.glass.visible = near;
    }
    const n = nightUniform.value;
    // the demo's day and dusk settings, blended by the game's night
    (mats.window as THREE.MeshStandardMaterial).emissiveIntensity = 0.04 + n * 2.4;
    (mats.water as THREE.MeshStandardMaterial).emissiveIntensity = 0.06 + n * 0.22;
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
      {parked.map((s) => (
        <TiledInstances key={s.key} items={s.items} levels={s.levels} tileSize={240} name={s.key} />
      ))}
      <primitive object={traffic.fleet.group} />
      {lampPools.items.length > 0 && <TiledInstances items={lampPools.items} levels={poolLevels} tileSize={240} name="estate-lamp-pools" />}
      <Uplights buildings={lampPools.towers} y={y0} />
      {showrooms.map((sr, i) => (
        <group key={i}>
          <primitive object={sr.body} />
          {sr.glass && <primitive object={sr.glass} />}
        </group>
      ))}
      {people.standing.map((c, i) => (
        <primitive key={i} object={c.mesh} />
      ))}
      {people.walking && <primitive object={people.walking.mesh} />}
      {estatePlaces(data.estates.map((e) => e.site)).map((p) => (
        <PlaceLabel key={p.id} x={p.x} y={y0 + p.labelY} z={p.z} name={p.name} reach={p.labelReach} />
      ))}
    </group>
  );
}

/** A place's name over it; the small places (shops, restaurants) only once you are near. */
function PlaceLabel({ x, y, z, name, reach }: { x: number; y: number; z: number; name: string; reach?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const { camera } = useThree();
  useFrame(() => {
    if (!ref.current || !reach) return;
    const show = Math.hypot(camera.position.x - x, camera.position.z - z) < reach;
    ref.current.style.display = show ? '' : 'none';
  });
  return (
    <Html center position={[x, y, z]} style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
      <div ref={ref} className="poi-label" style={reach ? { display: 'none' } : undefined}>
        <i />
        {name}
      </div>
    </Html>
  );
}
