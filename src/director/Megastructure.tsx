import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Deck } from '../explorer/cloudCity';
import { fixedClock } from '../explorer/env';

/**
 * What ties the floating decks to the city below: glass lift shafts with glowing cores rising from
 * the towers under a deck into its underside (cabins riding them on the shot clock), and steel
 * suspension cables sagging from the decks' rims down to the crowns of the tallest towers, strung
 * with beacon lights.
 */
export interface Tower {
  x: number;
  z: number;
  h: number;
}

/** Height of a deck's tapered underside at horizontal distance rho from its centre (deck frame). */
export function undersideY(d: Deck, rho: number): number {
  const top = -2.4;
  const depth = d.r * 0.55;
  const outer = d.r * 0.98;
  const inner = d.r * 0.25;
  if (rho >= outer) return top;
  if (rho <= inner) return top - depth;
  return top - (depth * (outer - rho)) / (outer - inner);
}

export function Megastructure({ decks, offset, towers, y0 }: { decks: Deck[]; offset: [number, number, number]; towers: Tower[]; y0: number }) {
  const cabins = useRef<THREE.InstancedMesh>(null);
  const built = useMemo(() => {
    const glass: THREE.BufferGeometry[] = [];
    const core: THREE.BufferGeometry[] = [];
    const steel: THREE.BufferGeometry[] = [];
    const beads: THREE.BufferGeometry[] = [];
    const rings: THREE.BufferGeometry[] = [];
    const runs: { x: number; z: number; y0: number; y1: number; phase: number }[] = [];
    const [ox, oy, oz] = offset;
    // lift shafts: from every tall tower standing under a deck, up into that deck
    for (const t of towers) {
      const d = decks.find((k) => Math.hypot(t.x - (k.x + ox), t.z - (k.z + oz)) < k.r * 0.85);
      if (!d || t.h < 80) continue;
      const top = y0 + t.h;
      const shafts: [number, number][] = t.h > 200 ? [[-5, -5], [5, -5], [-5, 5], [5, 5]] : [[0, 0]];
      for (const [dx, dz] of shafts) {
        const x = t.x + dx;
        const z = t.z + dz;
        const rho = Math.hypot(x - (d.x + ox), z - (d.z + oz));
        const yTop = oy + undersideY(d, rho) + 2;
        const len = yTop - top;
        if (len < 4) continue;
        const g = new THREE.CylinderGeometry(1.25, 1.25, len, 16, 1, true);
        g.translate(x, top + len / 2, z);
        glass.push(g);
        const c = new THREE.CylinderGeometry(0.28, 0.28, len, 8);
        c.translate(x, top + len / 2, z);
        core.push(c);
        // collars where the shaft meets the tower and the deck, and every 12 m
        for (let y = top; y <= yTop; y += Math.max(6, len / Math.ceil(len / 12))) {
          const r = new THREE.TorusGeometry(1.32, 0.12, 6, 24);
          r.rotateX(Math.PI / 2);
          r.translate(x, y, z);
          rings.push(r);
        }
        runs.push({ x, z, y0: top + 1, y1: yTop - 2, phase: (dx + 7) * 0.13 + (dz + 7) * 0.07 + t.x * 0.01 });
      }
    }
    // suspension cables: three from each satellite deck's rim to the nearest tall crowns below
    const tall = towers.filter((t) => t.h > 55);
    for (const d of decks) {
      const cx = d.x + ox;
      const cz = d.z + oz;
      const near = tall
        .map((t) => ({ t, dist: Math.hypot(t.x - cx, t.z - cz) }))
        .filter((e) => e.dist < 320)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, d.r > 50 ? 6 : 3);
      for (const { t } of near) {
        const ang = Math.atan2(t.z - cz, t.x - cx);
        const a = new THREE.Vector3(cx + Math.cos(ang) * d.r * 0.92, oy - 2.6, cz + Math.sin(ang) * d.r * 0.92);
        const b = new THREE.Vector3(t.x, y0 + t.h + 0.5, t.z);
        const span = a.distanceTo(b);
        const mid = a.clone().lerp(b, 0.5);
        // a cable under tension sags little; pull the midpoint down and slightly out
        mid.y -= span * 0.06;
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        steel.push(new THREE.TubeGeometry(curve, 48, 0.32, 6, false));
        const n = Math.max(3, Math.floor(span / 22));
        for (let k = 1; k < n; k++) {
          const p = curve.getPoint(k / n);
          const s = new THREE.SphereGeometry(0.75, 8, 6);
          s.translate(p.x, p.y, p.z);
          beads.push(s);
        }
      }
    }
    const merge = (g: THREE.BufferGeometry[]) => (g.length ? mergeGeometries(g.map((x) => x.toNonIndexed()), false) : null);
    return { glass: merge(glass), core: merge(core), steel: merge(steel), beads: merge(beads), rings: merge(rings), runs };
  }, [decks, offset, towers, y0]);

  const mats = useMemo(
    () => ({
      glass: new THREE.MeshStandardMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.22, metalness: 0.2, roughness: 0.08, depthWrite: false, side: THREE.DoubleSide, emissive: new THREE.Color('#2a7aff'), emissiveIntensity: 0.35 }),
      core: new THREE.MeshStandardMaterial({ color: '#000000', emissive: new THREE.Color('#7fe8ff'), emissiveIntensity: 3.2 }),
      steel: new THREE.MeshStandardMaterial({ color: '#3a4048', metalness: 0.85, roughness: 0.35 }),
      beads: new THREE.MeshStandardMaterial({ color: '#000000', emissive: new THREE.Color('#ffd27a'), emissiveIntensity: 3.0 }),
      rings: new THREE.MeshStandardMaterial({ color: '#c8d4e0', metalness: 0.8, roughness: 0.3, emissive: new THREE.Color('#5ab8ff'), emissiveIntensity: 0.6 }),
      cabin: new THREE.MeshStandardMaterial({ color: '#e8f4ff', emissive: new THREE.Color('#bff4ff'), emissiveIntensity: 2.4, metalness: 0.4, roughness: 0.3 }),
    }),
    [],
  );
  const cabinGeo = useMemo(() => new THREE.BoxGeometry(1.7, 3.2, 1.7), []);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const count = built.runs.length * 2;

  useFrame(({ clock }) => {
    const m = cabins.current;
    if (!m) return;
    const t = fixedClock.t ?? clock.elapsedTime;
    built.runs.forEach((r, i) => {
      for (let k = 0; k < 2; k++) {
        // up and down at 9 m/s, two cabins per shaft half a cycle apart
        const len = r.y1 - r.y0;
        const per = (2 * len) / 9;
        const s = (((t + r.phase * per + k * per * 0.5) % per) + per) % per;
        const y = s < per / 2 ? r.y0 + (s / (per / 2)) * len : r.y1 - ((s - per / 2) / (per / 2)) * len;
        tmp.position.set(r.x, y, r.z);
        tmp.updateMatrix();
        m.setMatrixAt(i * 2 + k, tmp.matrix);
      }
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {built.glass && <mesh geometry={built.glass} material={mats.glass} renderOrder={3} />}
      {built.core && <mesh geometry={built.core} material={mats.core} />}
      {built.rings && <mesh geometry={built.rings} material={mats.rings} />}
      {built.steel && <mesh geometry={built.steel} material={mats.steel} castShadow />}
      {built.beads && <mesh geometry={built.beads} material={mats.beads} />}
      {count > 0 && <instancedMesh ref={cabins} args={[cabinGeo, mats.cabin, count]} frustumCulled={false} />}
    </group>
  );
}
