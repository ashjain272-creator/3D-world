import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GEOMETRY } from '../demo/model/kit';
import { makeModelMats, modelShadows } from '../demo/model/materials';
import { nightUniform } from './City';
import { type LodItem, type LodLevel, TiledInstances, drawDistance } from './lod';
import { Html } from '@react-three/drei';
import { type Estates, estatePlaces } from './modelEstates';

/**
 * Draws the model estates with the demo's own shapes and materials, in tiles that follow the
 * city's draw distance (near tiles from the street, everything from high up). The demo's
 * dusk/day switch becomes the game's clock: windows, pools and lamps brighten as night falls.
 */
export function ModelEstates({ data, y0, quality }: { data: Estates; y0: number; quality: 'low' | 'medium' | 'high' }) {
  const mats = useMemo(() => makeModelMats(), []);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const sets = useMemo(() => {
    const shadows = quality === 'high';
    const far = quality === 'low' ? 0.6 : 1;
    const out: { key: string; items: LodItem[]; levels: LodLevel[] }[] = [];
    for (const e of data.estates) {
      const offset = new THREE.Matrix4().makeTranslation(e.site.x, y0, e.site.z);
      for (const g of e.kit.groupList()) {
        // tall pieces (tower bodies, fins, the spire) keep the skyline from the street; small
        // pieces (windows, trees, people, cars) draw nearer
        const tall: LodItem[] = [];
        const low: LodItem[] = [];
        for (const it of g.items) {
          const m = offset.clone().multiply(it.m);
          const top = m.elements[13] + Math.abs(m.elements[5]);
          (top > y0 + 30 ? tall : low).push({ m, c: it.c, x: m.elements[12], z: m.elements[14] });
        }
        const s = modelShadows(g.mat);
        for (const [items, size] of [
          [tall, 't'],
          [low, 'b'],
        ] as const) {
          if (!items.length) continue;
          out.push({
            key: `estate-${e.site.kind}-${g.shape}-${g.mat}-${size}`,
            items,
            levels: [{ geometry: GEOMETRY[g.shape], material: mats[g.mat], maxDist: 1100 * far, castShadow: s.cast && shadows, receiveShadow: s.receive && quality !== 'low', groundScale: size === 't' ? 0.85 : 0.5 }],
          });
        }
      }
    }
    return out;
  }, [data, mats, y0, quality]);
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
        const mesh = new THREE.InstancedMesh(GEOMETRY[g.shape], mats[g.mat], g.refs.length);
        g.refs.forEach((r, i) => mesh.setColorAt(i, r.c));
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = quality !== 'low';
        mesh.name = `estate-movers-${e.site.kind}-${g.shape}-${g.mat}`;
        out.push({ mesh, refs: g.refs, estate: ei });
      }
    });
    return out;
  }, [data, mats, quality]);
  useEffect(() => () => moving.forEach((m) => m.mesh.dispose()), [moving]);
  const { camera, clock } = useThree();
  const tmp = useMemo(() => ({ pose: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), out: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0) }), []);
  useFrame(() => {
    const t = clock.elapsedTime;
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
