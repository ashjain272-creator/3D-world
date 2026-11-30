import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { nightUniform } from './night';
import { BRAND_MODELS, BRAND_POOLS, BRAND_SHARE } from './carBrands';

/**
 * Car models. Each kind is built from its side profile: a lower body extruded across the car's
 * width with rounded edges and wheel arches cut into it, a glasshouse of pillars, roof and glass
 * panels, then the details of a real car (head and tail lamps, indicators, grille and intakes,
 * bumpers, number plates, mirrors, door seams and handles, side skirts, exhausts, wheels with
 * spoked rims, and per kind a wing, roof rails, a taxi sign, a pickup bed or a cargo box).
 *
 * Every piece carries a part id (aPart); one material colours the body from the instance colour
 * (the paint) and every other part from its own fixed finish, and lights the lamps after dark.
 * So a whole fleet of one kind is one instanced draw.
 *
 * Convention: the car's front is +z, the ground y = 0, centred on the origin.
 */

export const PART = { paint: 0, glass: 1, trim: 2, chrome: 3, head: 4, tail: 5, tyre: 6, rim: 7, seat: 8, cabin: 9, plate: 10, sign: 11, amber: 12, grille: 13, cargo: 14, custom: 15 } as const;

/** A generic kind (hatch, sedan … truck) or a brand model (see BRAND_MODELS), e.g. 'lambo-revuelto'. */
export type CarKind = string;
export type CarTier = 'economy' | 'mid' | 'premium' | 'luxury' | 'super' | 'hyper' | 'service';

export interface CarSpec {
  tier: CarTier;
  name: string;
  /** Length, width, overhangs front and rear, wheel radius and tyre width. */
  L: number;
  W: number;
  fo: number;
  ro: number;
  wr: number;
  tw: number;
  /** Underside, nose top, beltline (where the glass starts), rear deck top, roof. */
  clr: number;
  nose: number;
  belt: number;
  tail: number;
  roof: number;
  /** Lengths: bonnet (nose to windscreen base), rear deck (tail to rear-glass base), windscreen and rear-glass runs. */
  hood: number;
  deck: number;
  ws: number;
  rg: number;
  /** Glasshouse width as a share of the body's. */
  inset: number;
  doors: 2 | 4 | 0;
  grille: 'small' | 'wide' | 'chrome' | 'none' | 'bus' | 'kidney' | 'kidneyTall' | 'pantheon' | 'horseshoe' | 'star' | 'pana' | 'pinstripe' | 'matrix' | 'shield' | 'mesh' | 'band' | 'slats';
  lamps: 'round' | 'slim' | 'bar' | 'Y' | 'quad' | 'roundBig';
  /** Tail lamps, when not the default for the lamps above. */
  tails?: 'Y' | 'ring2' | 'slimBar' | 'quad' | 'oval';
  /** A big rear wing (true), a swan-neck race wing, a ducktail lip or a small active spoiler. */
  wing?: boolean | 'swan' | 'duck' | 'small';
  brand?: string;
  model?: string;
  /** Paint choices for this model (else by tier). */
  paints?: [string, number][];
  /** A second colour over the upper body (a coachline two-tone, or a carbon top). */
  tone?: string;
  /** Bugatti's sweeping C on the flank. */
  cline?: string;
  /** A roof air scoop; louvred vents on the bonnet. */
  scoop?: boolean;
  vents?: boolean;
  /** A spare wheel on the tailgate; slab sides with no taper. */
  spare?: boolean;
  boxy?: boolean;
  /** Exhausts in the middle of the tail, high up; or side pipes ahead of the rear wheels. */
  exhaustStyle?: 'center' | 'side';
  rim?: string;
  caliper?: string;
  spokes?: number;
  /** A mascot on the bonnet; a coloured badge on the nose. */
  ornament?: boolean;
  badge?: string;
  /** An open roadster (windscreen and roll hoops, no roof). */
  open?: boolean;
  rails?: boolean;
  bed?: number;
  cargo?: number;
  sunroof?: boolean;
  chromeTrim?: boolean;
  intakes?: boolean;
  pillars?: number;
  exhaust: 0 | 1 | 2 | 4;
}

export const CAR_SPECS: Record<CarKind, CarSpec> = {
  hatch: { tier: 'economy', name: 'Hatchback', L: 4.0, W: 1.76, fo: 0.82, ro: 0.62, wr: 0.31, tw: 0.2, clr: 0.16, nose: 0.68, belt: 0.92, tail: 0.95, roof: 1.48, hood: 0.95, deck: 0, ws: 0.72, rg: 0.28, inset: 0.86, doors: 4, grille: 'small', lamps: 'round', exhaust: 1 },
  sedan: { tier: 'mid', name: 'Saloon', L: 4.75, W: 1.83, fo: 0.92, ro: 1.0, wr: 0.33, tw: 0.22, clr: 0.16, nose: 0.7, belt: 0.93, tail: 0.98, roof: 1.45, hood: 1.25, deck: 0.82, ws: 0.72, rg: 0.62, inset: 0.86, doors: 4, grille: 'wide', lamps: 'slim', exhaust: 1 },
  electric: { tier: 'premium', name: 'Electric saloon', L: 4.85, W: 1.9, fo: 0.88, ro: 1.0, wr: 0.34, tw: 0.24, clr: 0.14, nose: 0.62, belt: 0.88, tail: 0.94, roof: 1.42, hood: 1.15, deck: 0.45, ws: 0.92, rg: 1.05, inset: 0.86, doors: 4, grille: 'none', lamps: 'bar', sunroof: true, exhaust: 0 },
  suv: { tier: 'mid', name: 'SUV', L: 4.65, W: 1.88, fo: 0.9, ro: 0.9, wr: 0.37, tw: 0.24, clr: 0.24, nose: 0.92, belt: 1.08, tail: 1.1, roof: 1.7, hood: 1.15, deck: 0, ws: 0.62, rg: 0.22, inset: 0.86, doors: 4, grille: 'wide', lamps: 'slim', rails: true, exhaust: 1 },
  coupe: { tier: 'premium', name: 'Coupé', L: 4.62, W: 1.88, fo: 0.88, ro: 0.92, wr: 0.34, tw: 0.25, clr: 0.13, nose: 0.6, belt: 0.84, tail: 0.92, roof: 1.32, hood: 1.42, deck: 0.62, ws: 0.82, rg: 0.92, inset: 0.84, doors: 2, grille: 'wide', lamps: 'slim', exhaust: 2 },
  pickup: { tier: 'service', name: 'Pickup', L: 5.5, W: 2.0, fo: 0.95, ro: 1.15, wr: 0.41, tw: 0.27, clr: 0.32, nose: 1.08, belt: 1.18, tail: 1.18, roof: 1.9, hood: 1.5, deck: 0, ws: 0.6, rg: 0.06, inset: 0.9, doors: 4, grille: 'wide', lamps: 'slim', bed: 1.85, exhaust: 1 },
  van: { tier: 'service', name: 'Van', L: 5.2, W: 2.0, fo: 0.85, ro: 0.95, wr: 0.36, tw: 0.24, clr: 0.22, nose: 0.95, belt: 1.12, tail: 1.12, roof: 2.25, hood: 0.72, deck: 0, ws: 0.78, rg: 0.04, inset: 0.96, doors: 2, grille: 'wide', lamps: 'round', exhaust: 1 },
  taxi: { tier: 'mid', name: 'Taxi', L: 4.75, W: 1.83, fo: 0.92, ro: 1.0, wr: 0.33, tw: 0.22, clr: 0.16, nose: 0.7, belt: 0.93, tail: 0.98, roof: 1.45, hood: 1.25, deck: 0.82, ws: 0.72, rg: 0.62, inset: 0.86, doors: 4, grille: 'small', lamps: 'slim', exhaust: 1 },
  luxSedan: { tier: 'luxury', name: 'Limousine saloon', L: 5.3, W: 1.96, fo: 0.95, ro: 1.1, wr: 0.37, tw: 0.25, clr: 0.16, nose: 0.82, belt: 1.0, tail: 1.04, roof: 1.5, hood: 1.6, deck: 0.95, ws: 0.66, rg: 0.6, inset: 0.86, doors: 4, grille: 'chrome', lamps: 'bar', chromeTrim: true, sunroof: true, exhaust: 2 },
  luxSuv: { tier: 'luxury', name: 'Luxury SUV', L: 5.1, W: 2.0, fo: 0.92, ro: 1.0, wr: 0.42, tw: 0.27, clr: 0.26, nose: 1.02, belt: 1.17, tail: 1.18, roof: 1.86, hood: 1.35, deck: 0, ws: 0.55, rg: 0.14, inset: 0.88, doors: 4, grille: 'chrome', lamps: 'bar', rails: true, chromeTrim: true, sunroof: true, exhaust: 2 },
  gt: { tier: 'luxury', name: 'Grand tourer', L: 4.9, W: 1.96, fo: 0.9, ro: 0.95, wr: 0.36, tw: 0.27, clr: 0.13, nose: 0.62, belt: 0.86, tail: 0.92, roof: 1.3, hood: 1.85, deck: 0.55, ws: 0.88, rg: 1.0, inset: 0.82, doors: 2, grille: 'chrome', lamps: 'slim', chromeTrim: true, exhaust: 4 },
  super: { tier: 'super', name: 'Supercar', L: 4.6, W: 2.02, fo: 1.0, ro: 0.95, wr: 0.35, tw: 0.3, clr: 0.11, nose: 0.48, belt: 0.74, tail: 0.86, roof: 1.13, hood: 1.18, deck: 0.35, ws: 0.95, rg: 1.45, inset: 0.74, doors: 2, grille: 'none', lamps: 'slim', wing: true, intakes: true, exhaust: 4 },
  bus: { tier: 'service', name: 'City bus', L: 12, W: 2.55, fo: 2.6, ro: 3.4, wr: 0.5, tw: 0.3, clr: 0.3, nose: 1.0, belt: 1.15, tail: 1.15, roof: 3.1, hood: 0.06, deck: 0, ws: 0.16, rg: 0.06, inset: 0.98, doors: 0, grille: 'bus', lamps: 'round', pillars: 7, exhaust: 0 },
  truck: { tier: 'service', name: 'Box truck', L: 7.4, W: 2.35, fo: 1.15, ro: 1.6, wr: 0.5, tw: 0.3, clr: 0.4, nose: 1.25, belt: 1.45, tail: 1.45, roof: 2.6, hood: 0.7, deck: 0, ws: 0.4, rg: 0.05, inset: 0.96, doors: 2, grille: 'wide', lamps: 'round', cargo: 4.8, exhaust: 1 },
};

// the makers' models, each built on a generic kind with its own proportions and signatures
for (const [id, m] of Object.entries(BRAND_MODELS)) {
  const { base, ...rest } = m;
  CAR_SPECS[id] = { ...CAR_SPECS[base], wing: false, intakes: CAR_SPECS[base].intakes, ...rest, name: `${m.brand} ${m.model}` };
}

export const CAR_KINDS = Object.keys(CAR_SPECS) as CarKind[];

/** On the road, a generic top-tier pick is now and then a maker's car (see BRAND_POOLS). */
export function brandFor(kind: CarKind, r: () => number): CarKind {
  const pool = BRAND_POOLS[kind];
  if (!pool || r() > (BRAND_SHARE[kind] ?? 0)) return kind;
  return weighted(pool, r);
}

// ── building blocks ─────────────────────────────────────────────────────────────────────────

type P2 = [number, number];

class Builder {
  parts: THREE.BufferGeometry[] = [];
  glass: THREE.BufferGeometry[] = [];
  /** Shapes the body in plan (narrower at nose and tail); not applied to the wheels. */
  deform: ((p: THREE.Vector3) => void) | null = null;
  /** Two-tone paint: body faces where this holds take the second colour. */
  tone: { test: (x: number, y: number, z: number) => boolean; col: THREE.Color } | null = null;
  constructor(private splitGlass: boolean) {}
  /** Add a piece; `col` gives a custom-coloured part (PART.custom) its colour. */
  push(g: THREE.BufferGeometry, part: number, col?: string) {
    const ng = g.index ? g.toNonIndexed() : g;
    if (ng !== g) g.dispose();
    if (this.deform) {
      const pos = ng.getAttribute('position') as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        this.deform(v);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    ng.deleteAttribute('uv');
    ng.deleteAttribute('uv1');
    ng.deleteAttribute('uv2');
    if (!ng.getAttribute('normal')) ng.computeVertexNormals();
    const n = ng.getAttribute('position').count;
    const partA = new Float32Array(n).fill(part);
    const colA = new Float32Array(n * 3).fill(1);
    if (col) {
      const c = new THREE.Color(col);
      for (let i = 0; i < n; i++) colA.set([c.r, c.g, c.b], i * 3);
    }
    if (part === PART.paint && this.tone) {
      // per triangle, so the line between the two colours is clean
      const pos = ng.getAttribute('position') as THREE.BufferAttribute;
      const t = this.tone;
      for (let i = 0; i + 2 < n; i += 3) {
        const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
        const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
        const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
        if (!t.test(cx, cy, cz)) continue;
        for (let j = i; j < i + 3; j++) {
          partA[j] = PART.custom;
          colA.set([t.col.r, t.col.g, t.col.b], j * 3);
        }
      }
    }
    ng.setAttribute('aPart', new THREE.Float32BufferAttribute(partA, 1));
    ng.setAttribute('aCol', new THREE.Float32BufferAttribute(colA, 3));
    (part === PART.glass && this.splitGlass ? this.glass : this.parts).push(ng);
  }
  /** A box centred at (x, y, z), optionally turned about x (pitch) then y. */
  box(part: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, pitch = 0, yaw = 0, roll = 0, col?: string) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    if (roll) g.rotateZ(roll);
    if (pitch) g.rotateX(pitch);
    if (yaw) g.rotateY(yaw);
    g.translate(x, y, z);
    this.push(g, part, col);
  }
  cyl(part: number, r: number, len: number, seg: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z', r2 = r, col?: string) {
    const g = new THREE.CylinderGeometry(r, r2, len, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    this.push(g, part, col);
  }
  /** A thin bar from (x, ya, za) to (x, yb, zb), in the side plane at lateral x. */
  bar(part: number, x: number, ya: number, za: number, yb: number, zb: number, w: number, d: number, col?: string) {
    const len = Math.hypot(yb - ya, zb - za);
    const g = new THREE.BoxGeometry(w, d, len);
    g.rotateX(Math.atan2(-(yb - ya), zb - za));
    g.translate(x, (ya + yb) / 2, (za + zb) / 2);
    this.push(g, part, col);
  }
  /** A side profile (s along the car, y up) extruded across `width`, centred at lateral x0. */
  profile(part: number, pts: P2[], width: number, x0: number, bevel: number, seg: number) {
    const shape = new THREE.Shape(pts.map(([s, y]) => new THREE.Vector2(s, y)));
    const bt = Math.min(bevel, width / 3);
    const depth = Math.max(0.005, width - 2 * bt);
    // the bevel rounds inward, so the outline stays where it is drawn
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bt, bevelSize: Math.min(bevel * 0.4, 0.05), bevelOffset: -Math.min(bevel * 0.4, 0.05), bevelSegments: seg, curveSegments: 4 });
    g.translate(0, 0, -depth / 2);
    g.rotateY(-Math.PI / 2);
    g.translate(x0, 0, 0);
    this.push(g, part);
  }
  /** A flat slab lying along the segment a→b (in the s,y plane), `width` across, lifted `lift` off it. */
  slab(part: number, a: P2, b: P2, width: number, thick: number, lift: number, x = 0) {
    const ds = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(ds, dy);
    // the normal with an upward (or, on a vertical face, outward) lean
    let nz = -dy / len;
    let ny = ds / len;
    if (ny < 0 || (Math.abs(ny) < 1e-3 && nz * (a[0] + b[0]) < 0)) {
      nz = -nz;
      ny = -ny;
    }
    const g = new THREE.BoxGeometry(width, thick, len);
    g.rotateX(Math.atan2(-dy, ds));
    g.translate(x, (a[1] + b[1]) / 2 + ny * lift, (a[0] + b[0]) / 2 + nz * lift);
    this.push(g, part);
  }
  build(): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry | null } {
    const body = mergeGeometries(this.parts)!;
    this.parts.forEach((g) => g.dispose());
    const glass = this.glass.length ? mergeGeometries(this.glass)! : null;
    this.glass.forEach((g) => g.dispose());
    body.computeBoundingSphere();
    return { body, glass };
  }
}

/** The lower body's side profile, rear bottom first, anticlockwise, with the wheel arches cut out. */
function lowerProfile(s: CarSpec, detail: number): P2[] {
  const F = s.L / 2;
  const R = -s.L / 2;
  const sf = F - s.fo;
  const sr = R + s.ro;
  const ar = s.wr + 0.09;
  const out: P2[] = [];
  const arch = (c: number) => {
    const k = Math.max(-0.99, Math.min(0.99, (s.clr - s.wr) / ar));
    const a0 = Math.PI - Math.asin(k);
    const a1 = Math.asin(k);
    const n = detail > 1 ? 22 : detail ? 12 : 5;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * (i / n);
      out.push([c + Math.cos(a) * ar, s.wr + Math.sin(a) * ar]);
    }
  };
  const wsS = F - s.hood;
  const cS = R + Math.max(s.deck, 0.04) + (s.bed ?? 0) + (s.cargo ?? 0);
  // underside, with the arches
  out.push([R + 0.14, s.clr]);
  arch(sr);
  arch(sf);
  out.push([F - 0.16, s.clr]);
  // front bumper and nose
  out.push([F - 0.03, s.clr + 0.1], [F, s.clr + (s.nose - s.clr) * 0.42], [F - 0.03, s.nose - 0.07], [F - 0.1, s.nose]);
  // bonnet, rising to the windscreen
  const hoodRise = s.belt - s.nose;
  if (s.hood > 0.3) out.push([F - 0.07 - (s.hood - 0.07) * 0.32, s.nose + hoodRise * 0.62], [F - 0.07 - (s.hood - 0.07) * 0.68, s.nose + hoodRise * 0.9]);
  out.push([Math.min(wsS, F - 0.1), s.belt]);
  // the beltline under the glass
  out.push([cS, s.belt]);
  // rear deck and tail
  if (s.deck > 0.1) out.push([R + s.deck * 0.45, s.tail], [R + 0.08, s.tail - 0.02]);
  else out.push([R + 0.04, s.tail]);
  out.push([R, s.tail - 0.1], [R + 0.01, s.clr + (s.tail - s.clr) * 0.3], [R + 0.05, s.clr + 0.08]);
  return out;
}

export interface CarGeometry {
  body: THREE.BufferGeometry;
  /** Glass as its own geometry (only when asked for, to draw it see-through). */
  glass: THREE.BufferGeometry | null;
}

/**
 * Build one car. `detail` 1 is the full model; 0 a light one for distance (no bevels, plain
 * wheels, fewer small parts). `interior` adds seats, dashboard and steering wheel, and with it
 * the glass comes as its own geometry to draw see-through.
 */
export function carGeometry(kind: CarKind, detail: 0 | 1 | 2 = 1, interior = false): CarGeometry {
  const s = CAR_SPECS[kind] ?? CAR_SPECS.sedan;
  const b = new Builder(interior);
  const fine = detail > 1;
  const F = s.L / 2;
  const R = -s.L / 2;
  const sf = F - s.fo;
  const sr = R + s.ro;
  const ar = s.wr + 0.09;
  const hw = s.W / 2;
  const bev = detail ? Math.min(0.14, s.W * 0.065) : 0;
  const bseg = fine ? 5 : detail ? 3 : 0;
  // in plan the body narrows past the wheels towards the nose and the tail, and the flanks lean
  // in a little under the windows (cars are not boxes); buses and trucks stay square
  const boxy = kind === 'bus' || kind === 'truck' || !!s.boxy;
  const z0f = sf + s.wr * 0.6;
  const z0r = sr - s.wr * 0.6;
  b.deform = boxy
    ? null
    : (p) => {
        let k = 1;
        if (p.z > z0f) k -= 0.13 * ((p.z - z0f) / (F - z0f)) ** 2;
        if (p.z < z0r) k -= 0.08 * ((z0r - p.z) / (z0r - R)) ** 2;
        const yt = (p.y - (s.belt - 0.3)) / 0.3;
        if (yt > 0 && p.y <= s.belt + 0.01) k -= 0.035 * Math.min(1, yt);
        p.x *= k;
      };

  // two-tone: the upper body above the shoulder in the second colour
  if (s.tone) {
    const line = s.belt - 0.06;
    b.tone = { test: (_x, y) => y > line, col: new THREE.Color(s.tone) };
  }
  // ── lower body ──
  b.profile(PART.paint, lowerProfile(s, detail), s.W, 0, bev, bseg);
  const side = hw + bev * 0.05;

  // ── glasshouse ──
  const wsS = F - s.hood;
  const cS = R + Math.max(s.deck, 0.04) + (s.bed ?? 0) + (s.cargo ?? 0);
  const rf = wsS - s.ws; // roof front
  const rb = cS + s.rg; // roof back
  const cw = s.W * s.inset;
  const chw = cw / 2;
  const A: [P2, P2] = [[wsS, s.belt], [rf, s.roof]];
  const C: [P2, P2] = [[cS, s.belt], [rb, s.roof]];
  const uA = (y: number) => wsS + (rf - wsS) * ((y - s.belt) / (s.roof - s.belt));
  const uC = (y: number) => cS + (rb - cS) * ((y - s.belt) / (s.roof - s.belt));
  // glass: the two sides, the windscreen and the rear window
  const gb = s.belt + 0.02;
  const gt = s.roof - 0.04;
  const sideGlass: P2[] = [[uC(gb), gb], [uA(gb), gb], [uA(gt), gt], [uC(gt), gt]];
  const roofLen = rf - rb;
  const tone = b.tone;
  if (s.open) {
    // a roadster: a low windscreen in a frame, and a hump behind each seat
    const top = s.belt + (s.roof - s.belt) * 0.62;
    const wt: P2 = [wsS + (rf - wsS) * 0.62, top];
    b.slab(PART.glass, A[0], wt, cw - 0.06, 0.03, 0);
    b.slab(PART.trim, [wt[0] - 0.02, wt[1]], [wt[0] + 0.02, wt[1] + 0.02], cw, 0.04, 0);
    for (const sx of [-1, 1]) {
      b.slab(PART.trim, A[0], wt, 0.05, 0.05, 0.01, sx * (chw - 0.02));
      const hump = new THREE.SphereGeometry(0.26, fine ? 16 : 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, 2.4);
      hump.translate(sx * cw * 0.24, s.belt, cS + 0.55);
      b.push(hump, PART.paint);
    }
  } else {
    for (const sx of [-1, 1]) b.profile(PART.glass, sideGlass, 0.03, sx * (chw - 0.02), 0, 0);
    b.slab(PART.glass, A[0], A[1], cw - 0.06, 0.03, 0);
    b.slab(PART.glass, C[0], C[1], cw - 0.06, 0.03, 0);
    // the roof, with a slight crown (in the second colour on a two-tone)
    if (tone) b.tone = { test: () => true, col: tone.col };
    b.box(PART.paint, 0, s.roof + 0.03, (rf + rb) / 2, cw + 0.03, 0.07, roofLen + 0.06);
    if (detail) b.box(PART.paint, 0, s.roof + 0.075, (rf + rb) / 2, cw - 0.3, 0.03, roofLen - 0.2);
    if (s.scoop) {
      // the roof scoop feeding the engine, with its dark mouth
      b.box(PART.paint, 0, s.roof + 0.1, rb + roofLen * 0.3, 0.34, 0.16, roofLen * 0.55);
      b.box(PART.grille, 0, s.roof + 0.12, rb + roofLen * 0.3 + roofLen * 0.275, 0.26, 0.1, 0.02);
    }
    b.tone = tone;
  }
  // pillars: A, B (and more on a bus), C
  const pw = kind === 'bus' ? 0.12 : 0.085;
  if (tone) b.tone = { test: () => true, col: tone.col };
  for (const sx of s.open ? [] : [-1, 1]) {
    const px = sx * (chw + 0.005);
    b.slab(PART.paint, [A[0][0] + 0.02, A[0][1]], [A[1][0] + 0.01, A[1][1]], 0.07, pw, 0.01, px);
    b.slab(PART.paint, [C[0][0] - 0.05, C[0][1]], [C[1][0] - 0.06, C[1][1]], 0.07, s.rg < 0.3 ? 0.22 : 0.14, 0.01, px);
    const nP = s.pillars ?? (s.doors === 4 ? 1 : 0);
    for (let i = 1; i <= nP; i++) {
      const t = i / (nP + 1);
      const y0 = gb;
      const zb = uC(y0) + (uA(y0) - uC(y0)) * (s.doors === 4 ? 0.48 : t);
      const zt = uC(gt) + (uA(gt) - uC(gt)) * (s.doors === 4 ? 0.48 : t);
      b.slab(s.doors === 4 ? PART.trim : PART.paint, [zb, y0 - 0.02], [zt, gt + 0.03], 0.06, s.doors === 4 ? 0.09 : pw, 0, px);
    }
    // the top of the window frame (chrome on the grand cars)
    if (detail) {
      b.slab(s.chromeTrim ? PART.chrome : PART.trim, [uC(gt), gt + 0.02], [uA(gt), gt + 0.02], 0.05, 0.035, 0, px);
      b.slab(s.chromeTrim ? PART.chrome : PART.trim, [uC(gb) - 0.05, gb - 0.005], [uA(gb), gb - 0.005], 0.06, 0.03, 0, sx * (chw + 0.02));
    }
  }
  b.tone = tone;
  if (s.sunroof && detail && !s.open) b.box(PART.glass, 0, s.roof + 0.072, (rf + rb) / 2 + roofLen * 0.12, cw * 0.62, 0.02, roofLen * 0.42);

  // ── lamps ──
  const lampY = s.nose - 0.1;
  const hoodSlope = Math.atan2(s.belt - s.nose, s.hood) * 0.6;
  for (const sx of [-1, 1]) {
    const lx = sx * (hw - (s.lamps === 'round' ? 0.32 : 0.36));
    // each lamp: a dark housing with the lens set in it
    if (s.lamps === 'round') {
      b.box(PART.trim, lx, lampY - 0.02, F - 0.05, 0.38, 0.21, 0.14);
      b.box(PART.head, lx, lampY - 0.02, F - 0.035, 0.32, 0.15, 0.14);
    } else if (s.lamps === 'slim') {
      b.box(PART.trim, lx, lampY, F - 0.1, 0.54, 0.12, 0.28, hoodSlope);
      b.box(PART.head, lx + sx * 0.04, lampY + 0.005, F - 0.085, 0.38, 0.07, 0.28, hoodSlope);
      if (detail) b.box(PART.head, lx - sx * 0.03, lampY - 0.045, F - 0.09, 0.44, 0.015, 0.27, hoodSlope);
    } else if (s.lamps === 'Y') {
      // a dark slit with a Y of light in it
      b.box(PART.trim, lx, lampY, F - 0.1, 0.52, 0.1, 0.26, hoodSlope);
      b.box(PART.head, lx + sx * 0.06, lampY + 0.01, F - 0.085, 0.022, 0.09, 0.26, hoodSlope);
      for (const k of [-1, 1]) b.box(PART.head, lx + sx * 0.06 - sx * 0.07, lampY + 0.01 + k * 0.03, F - 0.085, 0.13, 0.018, 0.26, hoodSlope, 0, k * 0.45 * sx);
    } else if (s.lamps === 'quad') {
      b.box(PART.trim, lx, lampY, F - 0.1, 0.42, 0.13, 0.26, hoodSlope);
      for (const a of [-1, 1]) for (const c of [-1, 1]) b.box(PART.head, lx + a * 0.08, lampY + c * 0.03, F - 0.085, 0.09, 0.035, 0.26, hoodSlope);
    } else if (s.lamps === 'roundBig') {
      b.cyl(PART.chrome, 0.11, 0.1, fine ? 24 : 12, lx + sx * 0.04, lampY + 0.02, F - 0.09, 'z');
      b.cyl(PART.head, 0.095, 0.1, fine ? 24 : 12, lx + sx * 0.04, lampY + 0.02, F - 0.08, 'z');
      if (detail) b.box(PART.head, lx + sx * 0.04, lampY + 0.02, F - 0.024, 0.13, 0.012, 0.02);
    } else {
      b.box(PART.trim, lx, lampY + 0.01, F - 0.08, 0.46, 0.1, 0.22, hoodSlope);
      b.box(PART.head, lx, lampY + 0.01, F - 0.065, 0.4, 0.05, 0.22, hoodSlope);
    }
    // indicators at the corners of the bumper
    if (detail) b.box(PART.amber, sx * (hw - 0.12), s.clr + (s.nose - s.clr) * 0.5, F - 0.08, 0.1, 0.06, 0.12);
    // tail lamps
    const ty = s.tail - (s.cargo ? 0.4 : 0.13);
    const tseg = fine ? 20 : 10;
    if (s.tails === 'ring2') for (const o of [0.22, 0.42]) {
      b.cyl(PART.trim, 0.08, 0.06, tseg, sx * (hw - o), ty, R + 0.03, 'z');
      b.cyl(PART.tail, 0.065, 0.06, tseg, sx * (hw - o), ty, R + 0.015, 'z');
    }
    else if (s.tails === 'Y') {
      b.box(PART.tail, sx * (hw - 0.3), ty + 0.01, R + 0.04, 0.025, 0.12, 0.1);
      for (const k of [-1, 1]) b.box(PART.tail, sx * (hw - 0.3) + sx * 0.07, ty + 0.01 + k * 0.04, R + 0.04, 0.16, 0.022, 0.1, 0, 0, -k * 0.45 * sx);
    } else if (s.tails === 'quad') for (const a of [0.24, 0.4]) for (const c of [-1, 1]) b.cyl(PART.tail, 0.045, 0.06, tseg, sx * (hw - a), ty + c * 0.045, R + 0.02, 'z');
    else if (s.tails === 'oval') {
      b.cyl(PART.tail, 0.09, 0.06, tseg, sx * (hw - 0.27), ty, R + 0.02, 'z');
    } else if (s.tails === 'slimBar') b.box(PART.tail, sx * (hw - 0.3), ty + 0.04, R + 0.045, 0.5, 0.05, 0.1);
    else if (s.lamps === 'bar' && !s.cargo) b.box(PART.tail, sx * (hw - 0.3), ty, R + 0.05, 0.5, 0.08, 0.12);
    else b.box(PART.tail, sx * (hw - 0.24), kind === 'bus' ? 0.95 : ty, R + 0.04, s.cargo || kind === 'bus' ? 0.16 : 0.42, s.cargo || kind === 'bus' ? 0.32 : 0.14, 0.12);
    if (detail && s.lamps !== 'bar' && !s.tails) b.box(PART.amber, sx * (hw - 0.24), (kind === 'bus' ? 0.95 : ty) - 0.12, R + 0.03, 0.2, 0.05, 0.1);
  }
  if (s.lamps === 'bar') {
    // a light strip across the nose and the tail
    b.box(PART.head, 0, lampY + 0.04, F - 0.11, s.W - 0.5, 0.025, 0.12, hoodSlope);
    if (!s.tails || s.tails === 'slimBar') b.box(PART.tail, 0, s.tail - 0.13, R + 0.035, s.W - 0.45, 0.04, 0.08);
  }
  if (s.tails === 'slimBar') b.box(PART.tail, 0, s.tail - 0.09, R + 0.04, s.W - 0.5, 0.03, 0.08);

  // ── grille, intakes and bumpers ──
  const gY = s.clr + (s.nose - s.clr) * 0.6;
  const gH = (s.nose - s.clr) * 0.38;
  if (s.grille === 'small') b.box(PART.grille, 0, gY, F - 0.02, s.W * 0.36, gH * 0.6, 0.08);
  if (s.grille === 'wide') b.box(PART.grille, 0, gY, F - 0.02, s.W * 0.55, gH, 0.08);
  if (s.grille === 'chrome') {
    const gw = s.W * (kind === 'luxSuv' ? 0.5 : kind === 'gt' ? 0.4 : 0.34);
    const gh = gH * (kind === 'gt' ? 1.0 : 1.5);
    b.box(PART.chrome, 0, gY + 0.02, F - 0.03, gw + 0.06, gh + 0.06, 0.08);
    b.box(PART.grille, 0, gY + 0.02, F - 0.01, gw, gh, 0.08);
    if (detail) for (let i = -3; i <= 3; i++) b.box(PART.chrome, (i / 3.5) * (gw / 2), gY + 0.02, F + 0.03, 0.018, gh, 0.02);
  }
  const G = s.grille;
  const fh = s.nose - s.clr;
  const frame = (w: number, h: number, y: number, part: number = PART.chrome, t = 0.035) => {
    b.box(part, 0, y + h / 2 + t / 2, F - 0.02, w + 2 * t, t, 0.08);
    b.box(part, 0, y - h / 2 - t / 2, F - 0.02, w + 2 * t, t, 0.08);
    for (const sx of [-1, 1]) b.box(part, sx * (w / 2 + t / 2), y, F - 0.02, t, h, 0.08);
  };
  if (G === 'kidney' || G === 'kidneyTall') {
    // BMW's twin kidneys, chrome-edged, with slats
    const kw = s.W * (G === 'kidneyTall' ? 0.13 : 0.16);
    const kh = G === 'kidneyTall' ? fh * 0.6 : gH * 1.05;
    const ky = G === 'kidneyTall' ? s.clr + fh * 0.52 : gY + 0.02;
    for (const sx of [-1, 1]) {
      const cx = sx * (kw / 2 + 0.03);
      b.box(PART.chrome, cx, ky, F - 0.03, kw + 0.05, kh + 0.05, 0.07);
      b.box(PART.grille, cx, ky, F - 0.01, kw, kh, 0.07);
      if (detail) for (let i = -2; i <= 2; i++) b.box(PART.chrome, cx + i * (kw / 5.5), ky, F + 0.025, 0.012, kh * 0.94, 0.012);
    }
  }
  if (G === 'pantheon') {
    // the Pantheon grille: tall chrome vanes under a pediment
    const gw = s.W * 0.3;
    const gh = fh * 0.66;
    const gy = s.clr + fh * 0.5;
    b.box(PART.chrome, 0, gy, F - 0.04, gw + 0.08, gh + 0.06, 0.12);
    b.box(PART.grille, 0, gy, F + 0.01, gw, gh, 0.06);
    for (let i = 0; i <= (fine ? 16 : detail ? 10 : 0); i++) b.box(PART.chrome, -gw / 2 + (gw * i) / (fine ? 16 : 10), gy, F + 0.05, 0.016, gh, 0.03);
    b.box(PART.chrome, 0, gy + gh / 2 + 0.05, F - 0.02, gw + 0.14, 0.05, 0.16);
  }
  if (G === 'horseshoe') {
    // Bugatti's horseshoe: a chrome loop round a dark mesh, the red oval badge above
    const gw = 0.44;
    const gh = fh * 0.55;
    const gy = s.clr + fh * 0.48;
    b.box(PART.grille, 0, gy, F - 0.01, gw, gh, 0.08);
    for (const sx of [-1, 1]) b.box(PART.chrome, sx * (gw / 2 + 0.015), gy + 0.02, F + 0.01, 0.03, gh * 0.85, 0.06);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i / 4) * Math.PI;
      b.box(PART.chrome, Math.cos(a) * gw * 0.42, gy - gh * 0.35 + Math.sin(a) * gh * 0.2, F + 0.01, 0.12, 0.03, 0.06, 0, 0, a + Math.PI / 2);
    }
    b.box(PART.custom, 0, gy + gh / 2 + 0.04, F + 0.01, 0.12, 0.05, 0.03, 0, 0, 0, '#c8101a');
  }
  if (G === 'star' || G === 'slats' || G === 'pana') {
    // Mercedes: a chrome-framed grille with the star at its heart (slatted on the AMG and G)
    const gw = s.W * (G === 'star' ? 0.48 : G === 'pana' ? 0.42 : 0.36);
    const gh = gH * (G === 'star' ? 1.1 : 1.45);
    b.box(PART.grille, 0, gY, F - 0.01, gw, gh, 0.08);
    frame(gw, gh, gY);
    if (G === 'pana') for (let i = 0; i <= 12; i++) b.box(PART.chrome, -gw / 2 + (gw * i) / 12, gY, F + 0.03, 0.014, gh, 0.02);
    else for (const k of G === 'slats' ? [-1, 0, 1] : [0]) b.box(PART.chrome, 0, gY + k * gh * 0.3, F + 0.03, gw, 0.022, 0.02);
    b.cyl(PART.chrome, 0.1, 0.03, fine ? 28 : 14, 0, gY, F + 0.045, 'z');
    b.cyl(PART.trim, 0.075, 0.03, fine ? 28 : 14, 0, gY, F + 0.05, 'z');
  }
  if (G === 'pinstripe') {
    // the Maybach grille: fine vertical chrome bars
    const gw = s.W * 0.36;
    const gh = gH * 1.6;
    b.box(PART.grille, 0, gY + 0.03, F - 0.01, gw, gh, 0.08);
    frame(gw, gh, gY + 0.03, PART.chrome, 0.04);
    for (let i = 0; i <= (detail ? 18 : 6); i++) b.box(PART.chrome, -gw / 2 + (gw * i) / (detail ? 18 : 6), gY + 0.03, F + 0.03, 0.01, gh, 0.02);
  }
  if (G === 'matrix') {
    // Bentley's matrix grille: a chrome surround and a lattice of chrome diamonds
    const gw = s.W * 0.44;
    const gh = gH * 1.5;
    b.box(PART.grille, 0, gY + 0.02, F - 0.01, gw, gh, 0.08);
    frame(gw, gh, gY + 0.02, PART.chrome, 0.045);
    if (detail) for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) b.box(PART.chrome, -gw / 2 + (gw * (i + 0.5)) / 7, gY + 0.02 - gh / 2 + (gh * (j + 0.5)) / 4, F + 0.03, 0.03, 0.03, 0.02, 0, 0, Math.PI / 4);
  }
  if (G === 'shield') {
    // Aston Martin's broad grille with horizontal vanes
    const gw = s.W * 0.56;
    const gh = gH * 1.3;
    b.box(PART.grille, 0, gY, F - 0.01, gw, gh, 0.08);
    frame(gw, gh, gY, PART.trim, 0.03);
    for (let k = 0; k < (detail ? 6 : 2); k++) b.box(PART.chrome, 0, gY - gh / 2 + (gh * (k + 0.5)) / (detail ? 6 : 2), F + 0.03, gw * 0.96, 0.014, 0.02);
  }
  if (G === 'mesh') b.box(PART.grille, 0, gY - 0.02, F - 0.01, s.W * 0.66, gH * 1.25, 0.08);
  if (G === 'band') {
    // a black band across the nose with the lamps in it (the 12Cilindri)
    b.box(PART.grille, 0, lampY + 0.01, F - 0.06, s.W * 0.9, 0.14, 0.2, hoodSlope);
    b.box(PART.grille, 0, gY - 0.05, F - 0.01, s.W * 0.5, gH * 0.8, 0.08);
  }
  if (s.badge) b.cyl(PART.custom, 0.04, 0.02, 12, 0, s.nose - 0.06, F - 0.02, 'z', 0.04, s.badge);
  if (s.ornament) {
    // a mascot on the bonnet, just behind the grille
    b.box(PART.chrome, 0, s.nose + 0.02, F - 0.14, 0.03, 0.06, 0.06);
    b.box(PART.chrome, 0, s.nose + 0.08, F - 0.12, 0.08, 0.05, 0.03, -0.4);
  }
  if (G === 'bus') {
    b.box(PART.grille, 0, s.clr + 0.35, F - 0.01, s.W * 0.6, 0.2, 0.06);
    // the destination sign above the windscreen
    b.box(PART.sign, 0, s.roof - 0.18, F + 0.01, s.W * 0.7, 0.24, 0.05);
  }
  // lower intake
  b.box(PART.grille, 0, s.clr + 0.1, F - 0.04, s.W * (s.intakes ? 0.78 : 0.5), s.intakes ? 0.13 : 0.08, 0.08);
  if (s.intakes)
    for (const sx of [-1, 1]) {
      // the big side scoops ahead of the rear wheels, and the corner intakes in the nose
      b.box(PART.grille, sx * (hw + 0.005), s.belt - 0.28, sr + ar + 0.35, 0.04, 0.22, 0.55);
      b.box(PART.grille, sx * (hw - 0.3), s.clr + 0.18, F - 0.03, 0.42, 0.14, 0.08);
    }
  // bumpers (plastic on the everyday cars, body colour with a chrome lip on the grand ones)
  const lux = s.tier === 'luxury' || s.tier === 'super' || s.tier === 'premium';
  b.box(lux ? PART.chrome : PART.trim, 0, s.clr + 0.09, F - 0.075, s.W - 0.35, lux ? 0.025 : 0.08, 0.1);
  b.box(lux ? PART.chrome : PART.trim, 0, s.clr + 0.1, R + 0.07, s.W - 0.3, lux ? 0.025 : 0.1, 0.12);
  // rear diffuser on the sporty ones
  if (s.tier === 'super' || kind === 'gt' || kind === 'coupe') b.box(PART.trim, 0, s.clr + 0.07, R + 0.1, s.W * 0.6, 0.1, 0.2);
  // number plates
  if (kind !== 'bus') {
    b.box(PART.plate, 0, s.clr + 0.2, F + 0.005, 0.52, 0.11, 0.02);
    b.box(PART.plate, 0, s.cargo ? 0.75 : s.clr + (s.tail - s.clr) * 0.55, R - 0.005, 0.52, 0.11, 0.02);
  }
  // exhausts
  const ex = s.exhaust;
  if (s.exhaustStyle === 'center') {
    // pipes grouped high in the middle of the tail (Pagani's four, a Lamborghini's hexagon)
    const ey = Math.max(s.clr + 0.18, s.tail - 0.3);
    b.box(PART.grille, 0, ey, R + 0.05, 0.12 + ex * 0.08, 0.2, 0.06);
    for (let i = 0; i < ex; i++) {
      const x = ex === 1 ? 0 : ex === 2 ? (i ? 1 : -1) * 0.07 : (i % 2 ? 1 : -1) * 0.065;
      const y = ex === 4 ? ey + (i < 2 ? 0.05 : -0.05) : ey;
      b.cyl(PART.chrome, ex === 1 ? 0.075 : 0.045, 0.14, fine ? 16 : 8, x, y, R + 0.02, 'z');
    }
  } else if (s.exhaustStyle === 'side') {
    // side pipes ahead of the rear wheels (the G)
    for (const sx of [-1, 1]) for (const o of [0, 0.12]) b.cyl(PART.chrome, 0.04, 0.14, fine ? 12 : 6, sx * (hw + 0.03), s.clr + 0.08, sr + ar + 0.12 + o, 'x');
  } else
    for (let i = 0; i < ex; i++) {
      const x = ex === 1 ? hw * 0.55 : ex === 2 ? (i ? 1 : -1) * hw * 0.6 : (i < 2 ? -1 : 1) * (hw * 0.55 + (i % 2) * 0.13);
      b.cyl(PART.chrome, 0.045, 0.16, fine ? 16 : detail ? 10 : 5, x, s.clr + 0.06, R + 0.02, 'z');
    }

  // ── sides: skirts, door seams, handles, mirrors ──
  for (const sx of [-1, 1]) {
    const x = sx * side;
    b.box(s.chromeTrim ? PART.chrome : PART.trim, x, s.clr + 0.05, (sr + sf) / 2, 0.03, s.chromeTrim ? 0.03 : 0.09, sf - sr - 2 * ar);
    // mirrors on stalks
    if (kind !== 'bus') {
      const mx = Math.max(chw + 0.2, hw + 0.03);
      b.box(PART.trim, sx * (mx + chw) / 2, s.belt + 0.06, wsS - 0.12, mx - chw, 0.04, 0.06);
      b.box(kind === 'van' || kind === 'truck' || kind === 'pickup' ? PART.trim : PART.paint, sx * (mx + 0.05), s.belt + 0.11, wsS - 0.16, 0.12, 0.13, 0.12);
    } else {
      b.box(PART.trim, sx * (hw + 0.1), s.roof - 0.4, F + 0.15, 0.04, 0.5, 0.04);
    }
    if (!detail) continue;
    const top = s.belt - 0.04;
    const bot = s.clr + 0.12;
    const seam = (z: number) => b.box(PART.trim, sx * (side + 0.002), (top + bot) / 2, z, 0.012, top - bot, 0.015);
    const handle = (z: number) => b.box(s.tier === 'economy' || s.tier === 'service' ? PART.trim : PART.chrome, sx * (side + 0.012), top - 0.12, z, 0.02, 0.035, 0.17);
    if (s.doors === 4) {
      const mid = uC(gb) + (uA(gb) - uC(gb)) * 0.48;
      seam(wsS - 0.04);
      seam(mid);
      seam(Math.max(sr + ar + 0.04, uC(gb) - 0.05));
      handle(mid - 0.22);
      handle(Math.max(sr + ar + 0.04, uC(gb) - 0.05) + 0.25 + (mid - uC(gb)) * 0.0);
    } else if (s.doors === 2) {
      const back = s.cargo ? cS - 0.05 : uC(gb) + (uA(gb) - uC(gb)) * 0.18;
      seam(wsS - 0.04);
      seam(back);
      handle(back + 0.18);
    }
    if (kind === 'van') {
      // the sliding door behind the cab
      seam(cS + (wsS - cS) * 0.55);
      seam(cS + (wsS - cS) * 0.12);
    }
    if (kind === 'taxi') b.box(PART.trim, sx * (side + 0.004), s.belt - 0.2, (sr + sf) / 2, 0.012, 0.08, sf - sr - 2 * ar);
    if (kind === 'bus') {
      // a livery stripe and the doors (glass, on the kerb side and up front)
      b.box(PART.cargo, sx * (side + 0.004), s.belt - 0.3, 0, 0.012, 0.18, s.L - 0.4);
      if (sx > 0)
        for (const z of [F - 1.0, 0.4]) {
          b.box(PART.glass, x + 0.01, (s.clr + s.roof) / 2 + 0.05, z, 0.02, s.roof - s.clr - 0.4, 1.1);
          b.box(PART.trim, x + 0.02, (s.clr + s.roof) / 2 + 0.05, z, 0.02, s.roof - s.clr - 0.4, 0.05);
        }
    }
  }

  // ── kind-specific pieces ──
  if (s.wing === true) {
    const wz = R + 0.28;
    b.box(PART.trim, 0, s.tail + 0.26, wz, s.W - 0.2, 0.035, 0.32, -0.08);
    for (const sx of [-1, 1]) b.box(PART.trim, sx * 0.55, s.tail + 0.13, wz + 0.04, 0.04, 0.25, 0.1);
  } else if (s.wing === 'swan') {
    // a race wing hung from swan necks, with endplates
    const wz = R + 0.22;
    const wy = s.tail + 0.5;
    b.box(PART.custom, 0, wy, wz, s.W - 0.08, 0.04, 0.42, -0.12, 0, 0, '#1c1d20');
    for (const sx of [-1, 1]) {
      b.box(PART.custom, sx * (s.W / 2 - 0.05), wy - 0.06, wz, 0.02, 0.24, 0.5, 0, 0, 0, '#1c1d20');
      b.bar(PART.custom, sx * 0.42, s.tail, wz + 0.55, wy + 0.04, wz + 0.05, 0.03, 0.08, '#1c1d20');
      b.bar(PART.custom, sx * 0.42, wy + 0.04, wz + 0.05, wy + 0.02, wz - 0.05, 0.03, 0.06, '#1c1d20');
    }
  } else if (s.wing === 'duck') {
    b.box(PART.paint, 0, s.tail + 0.03, R + 0.16, s.W - 0.4, 0.04, 0.26, -0.3);
  } else if (s.wing === 'small') {
    b.box(PART.custom, 0, s.tail + 0.08, R + 0.22, s.W - 0.5, 0.025, 0.26, -0.15, 0, 0, '#1c1d20');
  }
  // engine cover louvres behind the glass on the mid-engined cars
  if ((s.tier === 'super' || s.tier === 'hyper') && detail) for (let i = 0; i < (fine ? 7 : 4); i++) b.box(PART.trim, 0, s.tail + 0.005 + i * 0.008, R + 0.55 + i * (fine ? 0.08 : 0.13), cw * 0.55, 0.012, 0.04);
  if (s.vents) for (const sx of [-1, 1]) b.box(PART.grille, sx * 0.3, s.nose + (s.belt - s.nose) * 0.35 + 0.01, F - s.hood * 0.35, 0.34, 0.02, 0.36, hoodSlope);
  if (s.cline) {
    // Bugatti's C: a chrome arc on each flank, sweeping back from the A-pillar and down to the sill
    const sc = (uC(gb) + uA(gb)) / 2 + 0.25;
    const yc = (s.belt + s.clr) / 2 + 0.06;
    const ry = (s.belt - s.clr) / 2 + 0.04;
    const rz = ry * 1.9;
    const n = fine ? 18 : 9;
    for (const sx of [-1, 1])
      for (let i = 0; i < n; i++) {
        const a0 = 1.25 + (i / n) * (2 * Math.PI - 2.5);
        const a1 = 1.25 + ((i + 1) / n) * (2 * Math.PI - 2.5);
        b.bar(PART.custom, sx * (side + 0.01), yc + Math.sin(a0) * ry, sc + Math.cos(a0) * rz, yc + Math.sin(a1) * ry, sc + Math.cos(a1) * rz, 0.03, 0.05, s.cline);
      }
  }
  if (s.spare) {
    // the spare wheel on the tailgate, under a cover
    b.cyl(PART.tyre, 0.36, 0.22, fine ? 28 : 14, 0, s.belt + 0.08, R - 0.1, 'z');
    b.cyl(PART.custom, 0.3, 0.24, fine ? 28 : 14, 0, s.belt + 0.08, R - 0.1, 'z', 0.3, '#1a1a1c');
    b.cyl(PART.chrome, 0.07, 0.25, 12, 0, s.belt + 0.08, R - 0.1, 'z');
  }
  if (s.rails) for (const sx of [-1, 1]) b.box(s.chromeTrim ? PART.chrome : PART.trim, sx * (chw - 0.12), s.roof + 0.1, (rf + rb) / 2, 0.05, 0.05, roofLen * 0.85);
  if (kind === 'taxi') {
    b.box(PART.sign, 0, s.roof + 0.16, (rf + rb) / 2, 0.62, 0.16, 0.24);
    b.box(PART.trim, 0, s.roof + 0.075, (rf + rb) / 2, 0.5, 0.04, 0.18);
  }
  if (s.bed) {
    // the open load bed: side walls, tailgate, floor
    const z0 = R + 0.04;
    const z1 = cS - 0.02;
    for (const sx of [-1, 1]) b.box(PART.paint, sx * (hw - 0.06), s.belt + 0.2, (z0 + z1) / 2, 0.1, 0.4, z1 - z0);
    b.box(PART.paint, 0, s.belt + 0.2, z0 + 0.05, s.W - 0.12, 0.4, 0.08);
    b.box(PART.trim, 0, s.belt + 0.01, (z0 + z1) / 2, s.W - 0.2, 0.03, z1 - z0 - 0.1);
    if (detail) b.box(PART.chrome, 0, s.belt + 0.42, z0 + 0.05, s.W * 0.3, 0.025, 0.09);
  }
  if (s.cargo) {
    // the box body behind the cab, with a roller door at the back
    const z0 = R + 0.02;
    const z1 = cS - 0.08;
    const bh = s.roof + 0.55;
    b.box(PART.cargo, 0, (s.belt + bh) / 2 - 0.1, (z0 + z1) / 2, s.W, bh - s.belt + 0.2, z1 - z0);
    if (detail) for (let i = 1; i < 9; i++) b.box(PART.trim, 0, s.belt + (i / 9) * (bh - s.belt), z0 - 0.005, s.W - 0.3, 0.015, 0.012);
    b.box(PART.trim, 0, s.belt - 0.05, (z0 + z1) / 2, s.W + 0.02, 0.1, z1 - z0);
  }

  // dark wheel-well liners inside the arches
  for (const z of [sf, sr]) {
    const g = new THREE.CylinderGeometry(ar - 0.01, ar - 0.01, s.W - 2 * bev - 0.04, detail ? 14 : 6, 1, true, Math.PI * 0.5 - 1.25, 2.5);
    g.rotateZ(Math.PI / 2);
    g.scale(-1, 1, 1);
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    g.translate(0, s.wr, z);
    b.push(g, PART.trim);
  }

  // ── wheels: tyre, a dark dish, a rim lip, spokes and a hub cap ──
  const wseg = fine ? 32 : detail ? 18 : 8;
  const deform = b.deform;
  b.deform = null;
  for (const z of [sf, sr])
    for (const sx of [-1, 1]) {
      const x = sx * (hw - s.tw / 2 - 0.02);
      const out = x + sx * (s.tw / 2);
      b.cyl(PART.tyre, s.wr, s.tw, wseg, x, s.wr, z, 'x');
      if (kind === 'bus' || kind === 'truck') {
        b.cyl(PART.rim, s.wr * 0.6, 0.02, wseg, out + sx * 0.005, s.wr, z, 'x');
        b.cyl(PART.trim, s.wr * 0.22, 0.04, 8, out + sx * 0.015, s.wr, z, 'x');
        continue;
      }
      b.cyl(PART.trim, s.wr * 0.7, 0.02, wseg, out + sx * 0.002, s.wr, z, 'x');
      const rimPart = s.rim ? PART.custom : PART.rim;
      if (!detail) {
        b.cyl(rimPart, s.wr * 0.6, 0.025, 8, out + sx * 0.008, s.wr, z, 'x', s.wr * 0.6, s.rim);
        continue;
      }
      // a drilled brake disc behind the spokes
      if (fine) b.cyl(PART.chrome, s.wr * 0.56, 0.02, wseg, out - sx * 0.01, s.wr, z, 'x');
      const lip = new THREE.TorusGeometry(s.wr * 0.68, 0.028, fine ? 6 : 4, fine ? 36 : 20);
      lip.rotateY(Math.PI / 2);
      lip.translate(out + sx * 0.012, s.wr, z);
      b.push(lip, rimPart, s.rim);
      const spokes = s.spokes ?? (s.tier === 'super' || s.tier === 'hyper' || s.tier === 'luxury' ? 10 : s.tier === 'premium' ? 7 : 5);
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2;
        const rr = s.wr * 0.36;
        b.box(rimPart, out + sx * 0.012, s.wr + Math.sin(a) * rr, z + Math.cos(a) * rr, 0.025, spokes > 7 ? 0.035 : 0.06, s.wr * 0.66, -a, 0, 0, s.rim);
      }
      b.cyl(PART.chrome, s.wr * 0.13, 0.04, fine ? 16 : 10, out + sx * 0.02, s.wr, z, 'x');
      // a brake calliper peeking through (red on the sporty ones, the maker's colour where it has one)
      const cal = s.caliper ?? (s.tier === 'super' || s.tier === 'hyper' || kind === 'gt' ? '#c8101a' : '#2a2a2e');
      b.box(PART.custom, out - sx * 0.03, s.wr + s.wr * 0.38, z - s.wr * 0.25 * Math.sign(z || 1), 0.04, 0.12, 0.16, 0, 0, 0, cal);
    }

  b.deform = deform;
  // ── an interior, for cars seen through clear glass (and open ones) ──
  if (interior || s.open) {
    // seats scaled to the cabin's headroom (a supercar's are low)
    const hh = s.roof - s.belt;
    const fy = s.belt - 0.3 - Math.max(0, 0.5 - hh) * 0.3;
    const dashZ = wsS - 0.12;
    b.box(PART.cabin, 0, s.belt - 0.06, dashZ, cw - 0.12, 0.24, 0.42);
    b.box(PART.trim, 0, s.belt + 0.07, dashZ + 0.02, cw - 0.3, 0.02, 0.3);
    // steering wheel (left-hand drive) and console
    const sw = new THREE.TorusGeometry(0.17, 0.022, 6, 18);
    sw.rotateX(-0.35);
    sw.translate(-cw * 0.22, s.belt + 0.05, dashZ - 0.32);
    b.push(sw, PART.trim);
    b.box(PART.cabin, 0, fy + 0.1, dashZ - 0.7, 0.22, 0.2, 0.9);
    const frontSeat = dashZ - 1.0;
    for (const sx of [-1, 1]) {
      b.box(PART.seat, sx * cw * 0.22, fy + 0.12, frontSeat, 0.48, 0.12, 0.5);
      const back = 0.2 + hh * 0.75;
      b.box(PART.seat, sx * cw * 0.22, fy + 0.15 + back / 2, frontSeat - 0.25, 0.46, back, 0.12, -0.18);
      b.box(PART.seat, sx * cw * 0.22, fy + 0.2 + back, frontSeat - 0.32, 0.26, 0.15, 0.1, -0.18);
    }
    if (s.doors !== 2 && rf - rb > 1.6) {
      const back = frontSeat - 0.95;
      b.box(PART.seat, 0, fy + 0.12, back, cw - 0.2, 0.12, 0.5);
      b.box(PART.seat, 0, fy + 0.45, back - 0.25, cw - 0.2, 0.6, 0.12, -0.15);
    }
    b.box(PART.cabin, 0, fy - 0.01, (rf + rb) / 2, cw - 0.1, 0.02, rf - rb + 0.2);
  }
  return b.build();
}

// ── the material ───────────────────────────────────────────────────────────────────────────

const PART_GLSL = `
vec3 carPartCol(float p) {
  if (p < 1.5) return vec3(0.035, 0.045, 0.055);   // glass
  if (p < 2.5) return vec3(0.04, 0.042, 0.046);    // black plastic trim
  if (p < 3.5) return vec3(0.82, 0.83, 0.85);      // chrome
  if (p < 4.5) return vec3(0.72, 0.78, 0.84);      // head lamp lens
  if (p < 5.5) return vec3(0.55, 0.03, 0.03);      // tail lamp
  if (p < 6.5) return vec3(0.03, 0.03, 0.032);     // tyre
  if (p < 7.5) return vec3(0.62, 0.64, 0.67);      // alloy rim
  if (p < 8.5) return vec3(0.32, 0.25, 0.19);      // leather seats
  if (p < 9.5) return vec3(0.06, 0.06, 0.065);     // dashboard, carpet
  if (p < 10.5) return vec3(0.85, 0.85, 0.8);      // number plate
  if (p < 11.5) return vec3(0.95, 0.88, 0.6);      // taxi sign, bus destination board
  if (p < 12.5) return vec3(0.9, 0.45, 0.05);      // indicators
  if (p < 13.5) return vec3(0.015, 0.016, 0.018);  // grille mesh
  return vec3(0.9, 0.9, 0.88);                     // cargo box, livery
}`;

function carShader(m: THREE.MeshStandardMaterial, key: string) {
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = nightUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPart;\nattribute vec3 aCol;\nvarying float vPart;\nvarying vec3 vCol;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart;\nvCol = aCol;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying float vPart;\nvarying vec3 vCol;\n${PART_GLSL}`)
      // paint: the instance colour times the baked colour (white, or the paint of a car on show);
      // custom parts (two-tone tops, coloured callipers and badges): the baked colour itself
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vPart < 0.5) diffuseColor.rgb *= vCol; else if (vPart > 14.5) diffuseColor.rgb = vCol; else diffuseColor.rgb = carPartCol(vPart);')
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = vPart < 0.5 || vPart > 14.5 ? 0.22 : vPart < 1.5 ? 0.04 : vPart < 2.5 ? 0.6 : vPart < 3.5 ? 0.12 : vPart < 5.5 ? 0.15 : vPart < 6.5 ? 0.92 : vPart < 7.5 ? 0.28 : vPart < 9.5 ? 0.7 : 0.5;`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = vPart < 0.5 || vPart > 14.5 ? 0.55 : vPart < 1.5 ? 0.85 : (vPart > 2.5 && vPart < 3.5) ? 1.0 : (vPart > 6.5 && vPart < 7.5) ? 0.9 : 0.05;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // lamps: head lamps and signs light up after dark; tail lamps always glow a little
        if (vPart > 3.5 && vPart < 4.5) totalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * (0.15 + uNight * 2.2);
        if (vPart > 4.5 && vPart < 5.5) totalEmissiveRadiance += vec3(1.0, 0.06, 0.03) * (0.25 + uNight * 1.4);
        if (vPart > 10.5 && vPart < 11.5) totalEmissiveRadiance += vec3(1.0, 0.85, 0.45) * (0.2 + uNight * 1.2);
        if (vPart > 11.5 && vPart < 12.5) totalEmissiveRadiance += vec3(1.0, 0.5, 0.05) * 0.15;`,
      );
  };
}

/** The car material: paint from the instance colour, every other part its own finish. */
export function carMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.5, envMapIntensity: 1.2 });
  carShader(m, 'car-body');
  return m;
}

/** See-through tinted glass, for cars on show with their interiors. */
export function carGlassMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: '#1a2630', roughness: 0.03, metalness: 0.6, transparent: true, opacity: 0.38, depthWrite: false });
}

// ── which car, where ────────────────────────────────────────────────────────────────────────

/** Paint by tier: the everyday cars in white, silver, greys and the odd colour; supercars loud. */
const PAINTS: Record<CarTier, [string, number][]> = {
  economy: [['#ececea', 4], ['#b8bcc0', 3], ['#6a6e74', 2], ['#1c1d20', 2], ['#9a1c20', 1.2], ['#2a4a8a', 1.2], ['#c8bca0', 0.8], ['#3a5a3a', 0.5], ['#d8a020', 0.3]],
  mid: [['#f0f0ee', 3.5], ['#16171a', 3], ['#a8acb2', 2.5], ['#4a4e56', 2], ['#1e2e52', 1.4], ['#8a1418', 1], ['#6a5240', 0.6]],
  premium: [['#0e0f12', 3.5], ['#f4f4f0', 3], ['#5a5e66', 2], ['#18284a', 1.5], ['#c0c4c8', 1.5], ['#5a1420', 0.8], ['#2a4a6a', 0.6]],
  luxury: [['#08090b', 5], ['#f6f4ee', 3], ['#b4b6ba', 1.6], ['#3a3c40', 1.4], ['#141c34', 1.2], ['#c8b490', 0.8], ['#1a3028', 0.6], ['#4a1018', 0.4]],
  hyper: [['#0c0c10', 2], ['#1a4ab0', 2], ['#c8c8cc', 1.5], ['#f4f4f2', 1.5], ['#ff6a00', 1], ['#c8101a', 1], ['#1c1d20', 1.2]],
  super: [['#c8101a', 3], ['#f0c000', 2], ['#ff6a00', 1.4], ['#f4f4f2', 1.4], ['#0c0c0e', 1.6], ['#1a4ab0', 1.2], ['#6ac81a', 0.6], ['#5a5e62', 0.8], ['#6a2a8a', 0.3]],
  service: [['#f4f4f2', 5], ['#b8bcc0', 1.5], ['#1c1d20', 1], ['#2a4a8a', 0.6], ['#9a1c20', 0.4]],
};

function weighted<T>(list: [T, number][], r: () => number): T {
  let total = 0;
  for (const [, w] of list) total += w;
  let u = r() * total;
  for (const [v, w] of list) {
    u -= w;
    if (u <= 0) return v;
  }
  return list[list.length - 1][0];
}

export function paintFor(kind: CarKind, r: () => number): THREE.Color {
  if (kind === 'taxi') return new THREE.Color('#e8bc2a');
  if (kind === 'bus') return new THREE.Color(r() < 0.5 ? '#b81e2a' : '#1e5a9a');
  const sp = CAR_SPECS[kind] ?? CAR_SPECS.sedan;
  const c = new THREE.Color(weighted(sp.paints ?? PAINTS[sp.tier], r));
  return c.offsetHSL(0, 0, (r() - 0.5) * 0.03);
}

/**
 * What is on the road, by kind of place: the business district's kerbs are lined with saloons,
 * executive cars and taxis, a few limousines and the rare supercar; the villas' drives with SUVs
 * and grand tourers; the old quarter's lanes with small hatchbacks, vans, pickups and trucks.
 */
export const CAR_MIXES: Record<string, Partial<Record<CarKind, number>>> = {
  downtown: { hatch: 0.07, sedan: 0.17, electric: 0.12, suv: 0.12, coupe: 0.05, luxSedan: 0.12, luxSuv: 0.1, gt: 0.035, super: 0.02, taxi: 0.13, van: 0.02, bus: 0.015, truck: 0.01 },
  marina: { hatch: 0.05, sedan: 0.12, electric: 0.14, suv: 0.12, coupe: 0.08, luxSedan: 0.13, luxSuv: 0.14, gt: 0.06, super: 0.035, taxi: 0.08, van: 0.03 },
  villas: { hatch: 0.04, sedan: 0.1, electric: 0.13, suv: 0.2, coupe: 0.06, luxSedan: 0.13, luxSuv: 0.19, gt: 0.06, super: 0.035, van: 0.04, pickup: 0.015 },
  residences: { hatch: 0.08, sedan: 0.18, electric: 0.14, suv: 0.2, coupe: 0.05, luxSedan: 0.1, luxSuv: 0.12, gt: 0.03, super: 0.01, taxi: 0.06, van: 0.03 },
  mixed: { hatch: 0.26, sedan: 0.24, electric: 0.05, suv: 0.14, coupe: 0.02, pickup: 0.07, van: 0.07, truck: 0.04, taxi: 0.06, bus: 0.025, luxSedan: 0.015, luxSuv: 0.015, gt: 0.003, super: 0.002 },
  souk: { hatch: 0.33, sedan: 0.22, suv: 0.05, pickup: 0.11, van: 0.11, truck: 0.06, taxi: 0.11, bus: 0.01 },
  plain: { hatch: 0.32, sedan: 0.22, suv: 0.12, pickup: 0.16, van: 0.1, truck: 0.06, taxi: 0.02 },
};

export function pickCar(area: string, r: () => number): CarKind {
  const mix = CAR_MIXES[area] ?? CAR_MIXES.mixed;
  return weighted(Object.entries(mix) as [CarKind, number][], r);
}

/** Built geometries, shared by every user (the traffic, the estates, the showrooms). */
const cache = new Map<string, CarGeometry>();
export function sharedCarGeometry(kind: CarKind, detail: 0 | 1 | 2 = 1, interior = false): CarGeometry {
  const key = `${kind}-${detail}-${interior ? 'i' : ''}`;
  let g = cache.get(key);
  if (!g) {
    g = carGeometry(kind, detail, interior);
    cache.set(key, g);
  }
  return g;
}

/**
 * A fleet of moving cars: per kind, an instanced mesh of the full model (near) and one of the
 * light model (far). Each frame: `begin()`, `add()` every car to draw, `end()`.
 */
export class CarFleet {
  readonly group = new THREE.Group();
  private meshes = new Map<string, THREE.InstancedMesh>();
  private fill = new Map<string, number>();
  constructor(counts: Iterable<[CarKind, number]>, material: THREE.Material, shadow: boolean, name = 'cars') {
    for (const [kind, n] of counts)
      for (const detail of [1, 0] as const) {
        const mesh = new THREE.InstancedMesh(sharedCarGeometry(kind, detail).body, material, n);
        mesh.setColorAt(0, new THREE.Color('#fff'));
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.castShadow = shadow && detail === 1;
        mesh.receiveShadow = detail === 1;
        mesh.name = `${name}-${kind}-${detail}`;
        this.meshes.set(`${kind}-${detail}`, mesh);
        this.group.add(mesh);
      }
  }
  begin() {
    this.fill.clear();
  }
  add(kind: CarKind, m: THREE.Matrix4, c: THREE.Color, near: boolean) {
    const key = `${kind}-${near ? 1 : 0}`;
    const mesh = this.meshes.get(key);
    if (!mesh) return;
    const i = this.fill.get(key) ?? 0;
    if (i >= mesh.instanceMatrix.count) return;
    this.fill.set(key, i + 1);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c);
  }
  end() {
    for (const [key, mesh] of this.meshes) {
      const n = this.fill.get(key) ?? 0;
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) continue;
      // upload only the instances in use
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, n * 16);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.clearUpdateRanges();
        mesh.instanceColor.addUpdateRange(0, n * 3);
        mesh.instanceColor.needsUpdate = true;
      }
    }
  }
  dispose() {
    for (const m of this.meshes.values()) m.dispose();
  }
}

/** A small seeded random source (for picking a parked car from its position). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A car on show, baked: the full model with its interior, its paint written into the geometry
 * and placed by `m`, so every car in a showroom can be merged into one mesh (and its glass into
 * another) and drawn in two calls.
 */
export function bakedCar(kind: CarKind, paint: THREE.Color, m: THREE.Matrix4): CarGeometry {
  const g = sharedCarGeometry(kind, 2, true);
  const body = g.body.clone();
  const part = body.getAttribute('aPart') as THREE.BufferAttribute;
  const col = body.getAttribute('aCol') as THREE.BufferAttribute;
  for (let i = 0; i < part.count; i++) if (part.getX(i) < 0.5) col.setXYZ(i, paint.r, paint.g, paint.b);
  body.applyMatrix4(m);
  const glass = g.glass ? g.glass.clone().applyMatrix4(m) : null;
  return { body, glass };
}
