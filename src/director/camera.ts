import type { Point, Shot, Vec3 } from './schema';

/**
 * Camera moves as pure functions of a shot's progress u (0..1): a cubic Bezier path for the eye,
 * an eased glide for the target and the field of view, all under a CSS-style cubic-bezier ease.
 * Each preset shapes the path's control points when the shot does not give them:
 * - god_wide: a crane: the path rises late and sweeps in;
 * - low_hero: a slow low push with a slight rise, looking up;
 * - ots: a short drift past a shoulder;
 * - tracking_walk: a level glide alongside;
 * - macro_prop: a slow, tight push-in.
 */

export type Anchors = Record<string, Vec3>;

/** Resolve a manifest point against the set's anchors. */
export function resolvePoint(p: Point, anchors: Anchors): Vec3 {
  if (Array.isArray(p)) return p;
  const base = anchors[p.a];
  if (!base) throw new Error(`unknown anchor ${p.a}`);
  const o = p.o ?? [0, 0, 0];
  if (!p.face) return [base[0] + o[0], base[1] + o[1], base[2] + o[2]];
  // a frame facing another anchor: +z towards it, +x to its right, +y up
  const f = anchors[p.face];
  if (!f) throw new Error(`unknown anchor ${p.face}`);
  let fx = f[0] - base[0];
  let fz = f[2] - base[2];
  const l = Math.hypot(fx, fz) || 1;
  fx /= l;
  fz /= l;
  const rx = fz;
  const rz = -fx;
  return [base[0] + rx * o[0] + fx * o[2], base[1] + o[1], base[2] + rz * o[0] + fz * o[2]];
}

/** CSS cubic-bezier timing: y for x in 0..1 (Newton steps with a bisection fallback). */
export function cubicBezierEase(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const bx = (t: number) => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
  const by = (t: number) => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  const dx = (t: number) => 3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= (bx(t) - x) / d;
    }
    if (t < 0 || t > 1 || Math.abs(bx(t) - x) > 1e-4) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 30; i++) {
        t = (lo + hi) / 2;
        if (bx(t) < x) lo = t;
        else hi = t;
      }
    }
    return by(t);
  };
}

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function bezier3(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const a = (1 - t) ** 3;
  const b = 3 * (1 - t) ** 2 * t;
  const c = 3 * (1 - t) * t * t;
  const d = t ** 3;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1], a * p0[2] + b * p1[2] + c * p2[2] + d * p3[2]];
}

const PRESET_EASE: Record<string, [number, number, number, number]> = {
  god_wide: [0.45, 0, 0.2, 1],
  low_hero: [0.3, 0, 0.3, 1],
  ots: [0.4, 0, 0.6, 1],
  tracking_walk: [0, 0, 1, 1],
  macro_prop: [0.25, 0.1, 0.25, 1],
};

export interface CameraPose {
  pos: Vec3;
  target: Vec3;
  fov: number;
}

/** The camera for a shot at progress u. */
export function evalShotCamera(shot: Shot, u: number, anchors: Anchors): CameraPose {
  const c = shot.camera;
  const e = c.ease ?? PRESET_EASE[c.preset] ?? [0.42, 0, 0.58, 1];
  const k = cubicBezierEase(e[0], e[1], e[2], e[3])(Math.max(0, Math.min(1, u)));
  const a = resolvePoint(c.from, anchors);
  const b = resolvePoint(c.to, anchors);
  let c1: Vec3;
  let c2: Vec3;
  if (c.c1 && c.c2) {
    c1 = resolvePoint(c.c1, anchors);
    c2 = resolvePoint(c.c2, anchors);
  } else {
    c1 = lerp3(a, b, 1 / 3);
    c2 = lerp3(a, b, 2 / 3);
    const rise = Math.abs(b[1] - a[1]);
    if (c.preset === 'god_wide') {
      // a crane: hold low, then rise and sweep in
      c1 = [c1[0], a[1] + rise * 0.05, c1[2]];
      c2 = [c2[0], b[1] + rise * 0.15, c2[2]];
    } else if (c.preset === 'low_hero') {
      c1 = [c1[0], a[1], c1[2]];
    }
  }
  const pos = bezier3(a, c1, c2, b, k);
  const target = lerp3(resolvePoint(c.lookFrom, anchors), resolvePoint(c.lookTo, anchors), k);
  const fov = c.fov ? c.fov[0] + (c.fov[1] - c.fov[0]) * k : 50;
  return { pos, target, fov };
}
