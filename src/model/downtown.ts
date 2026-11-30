import { type Kit, rng } from './kit';
import { type P2, edges, WHITE } from './buildings';
import { person, tree } from './site';
import { hotel } from './venues';
import { bistro, diner, fineDining } from './dining';
import { STRIP, showroomLot } from './showrooms';

/**
 * A Dubai-style downtown in the manner of a sales model: a supertall needle on a Y-shaped plan
 * with spiralling setbacks, a lit lake with a fountain, a vast mall, an arcaded souk of domes,
 * clusters of glass towers with lit floors and blue light strips, sand-coloured "old town"
 * courtyard blocks with pools, a ring boulevard of palms, and a highway with an elevated metro.
 * Everything stands on the ground at y = 0; x from -680 to 680, z from -560 to 560.
 */

const COOL = ['#8fb8e8', '#a8c8f0', '#c0d8f5', '#7aa6e0', '#b8d0f0'];
const WARM = ['#ffc56e', '#ffd08a', '#ffdba6', '#ffb95c', '#ffe7c2'];
const DIM = '#1c3352';
const SAND = ['#e6cfa6', '#dcc196', '#ead7b4', '#d8b98a', '#e9d2b0', '#d2b083', '#f0dfc2', '#cfa878'];
const TRIM = ['#f4ead6', '#c87a4a', '#f4ead6', '#9a6a44', '#ffffff'];

function pick<T>(a: T[], r: () => number) {
  return a[Math.floor(r() * a.length)];
}

type Rect = { x: number; z: number; w: number; d: number };

/**
 * `interiors` (the game): the mall and the souk are built hollow with doors and rooms you can walk
 * into, and the Needle gets a lobby with a lift up to a viewing deck. The demo builds them solid.
 * Either way every other piece is the same (the interiors use their own random numbers).
 */
export function buildDowntown(k: Kit, opts: { interiors?: boolean } = {}) {
  const open = !!opts.interiors;
  k.mix = 'downtown';
  const r = rng(21);
  const keep: Rect[] = [];
  // the ground: pale paving with lawns laid over it
  k.add('box', 'paving', 0, 0, 0, 1360, 0.2, 1120, '#d9d4c9');
  // ── the supertall and its park
  k.add('cyl', 'lawn', 0, 0.2, -60, 230, 0.1, 230, '#5a8c40');
  k.add('cyl', 'paving', 0, 0.2, -60, 120, 0.14, 120, '#e8e3d8');
  for (let q = 0; q < 6; q++) {
    const a = (q / 6) * Math.PI * 2;
    k.add('box', 'paving', Math.sin(a) * 85, 0.2, -60 + Math.cos(a) * 85, 4, 0.13, 60, '#e8e3d8', a);
    k.add('box', 'water', Math.sin(a) * 75, 0.25, -60 + Math.cos(a) * 75, 3, 0.2, 40, '#43c3e6', a + 0.3);
  }
  for (let q = 0; q < 36; q++) {
    const a = (q / 36) * Math.PI * 2;
    palm(k, Math.sin(a) * 105, 0.3, -60 + Math.cos(a) * 105, 11 + r() * 3, r);
  }
  for (let q = 0; q < 70; q++) {
    const a = r() * Math.PI * 2;
    const d = 62 + r() * 48;
    if (Math.abs(Math.sin(a * 3)) < 0.2) continue;
    tree(k, Math.sin(a) * d, 0.3, -60 + Math.cos(a) * d, 6 + r() * 3, r);
  }
  supertall(k, 0, -60, r);
  if (open) needleLobbyAndDeck(k, 0, -60);
  k.solidRound(0, -60, open ? 12.5 : 16);
  for (const a of [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 + (4 * Math.PI) / 3])
    for (const f of [0.35, 0.7, 1]) k.solidRound(Math.cos(a) * 44 * f, -60 - Math.sin(a) * 44 * f, 9);
  keep.push({ x: 0, z: -60, w: 240, d: 240 });
  // ── the lake with its fountain, promenades and a boardwalk
  lake(k, r);
  keep.push({ x: 40, z: 110, w: 460, d: 160 });
  // ── the mall beside the lake, and the souk across it
  mall(k, 320, 10, r, open);
  if (!open) k.solid(320, 10, 260, 180);
  k.solid(330, 10 - 90 - 40, 200, 50);
  keep.push({ x: 320, z: 10, w: 300, d: 230 });
  souk(k, 40, 215, r, open);
  if (!open) k.solid(40, 215, 230, 34);
  keep.push({ x: 40, z: 215, w: 260, d: 60 });
  // ── glass towers round the core
  const spots: [number, number, number][] = [
    [-180, -230, 72], [-90, -260, 60], [10, -270, 84], [110, -250, 66], [210, -230, 78], [300, -200, 56],
    [-280, -150, 48], [-300, -40, 64], [-280, 70, 52], [-200, 30, 70], [-190, -110, 58],
    [180, -110, 76], [190, -10, 64], [470, -170, 50], [500, -60, 44], [470, 180, 40],
    [-420, -260, 46], [-460, -120, 38], [380, -280, 62], [-380, 40, 42],
  ];
  const plans: Plan[] = ['rect', 'chamfer', 'round', 'rect', 'chamfer', 'slim'];
  spots.forEach(([x, z, floors], i) => {
    const plan = plans[i % plans.length];
    const w = plan === 'slim' ? 22 : 30 + r() * 10;
    const d = plan === 'slim' ? 22 : 26 + r() * 10;
    glassTower(k, { x, z, w, d, floors, plan, seed: rng(500 + i), twist: i === 4 ? 0.017 : 0, setbacks: i % 3 === 1, glow: i % 2 ? '#7ab8ff' : '#b49bff', crown: (['spire', 'slope', 'helipad', 'crownRing'] as const)[i % 4] });
    k.solid(x, z, w, d);
    keep.push({ x, z, w: w + 16, d: d + 16 });
  });
  // the tower beside the lake with a curved crown, and a pair of linked towers
  glassTower(k, { x: 190, z: 95, w: 34, d: 28, floors: 72, plan: 'chamfer', seed: rng(900), glow: '#ffd27a', crown: 'slope', setbacks: true });
  k.solid(190, 95, 34, 28);
  keep.push({ x: 190, z: 95, w: 50, d: 44 });
  // ── old town: sand-coloured courtyard blocks in a street grid, south and west
  const empty: Rect[] = [];
  oldTown(k, keep, r, empty);
  // in the game, places to eat and to buy a car on lots the street grid left empty (none of the
  // rest moves: they use their own random numbers)
  if (open) {
    const lot = (x: number, z: number) => empty.some((e) => e.x === x && e.z === z);
    const venues: [number, number, (k: Kit, x: number, z: number) => void][] = [
      [569, 107, fineDining],
      [631, -17, hotel],
      [321, -327, bistro],
      [259, -389, diner],
    ];
    for (const [x, z, build] of venues) if (lot(x, z)) build(k, x, z);
    // the makers' showrooms along the strip by the highway, two to a lot
    for (const st of STRIP) if (lot(st.lot[0], st.lot[1])) showroomLot(k, st.lot[0], st.lot[1], st.brands);
  }
  // ── roads: the ring boulevard, the highway with its elevated metro, streets
  ring(k, r);
  highway(k, r);
  // people along the lake promenade
  for (let i = 0; i < 160; i++) {
    const a = r() * Math.PI * 2;
    person(k.moving, 40 + Math.cos(a) * (200 + r() * 6), 0.3, 110 + Math.sin(a) * (70 + r() * 6), r);
  }
}

// ───────────────────────────── the supertall ─────────────────────────────

/**
 * A Y-shaped supertall: three wings round a hexagonal core, setting back one wing at a time as
 * it climbs so the setbacks spiral; every floor's windows lit cool white, silver fins on the
 * wings, blue light at the wing ends, and a spire.
 */
function supertall(k: Kit, x: number, z: number, r: () => number) {
  const fh = 4;
  const tiers = 24;
  const perTier = 6;
  const wings = [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 + (4 * Math.PI) / 3];
  const len = [44, 44, 44];
  const wide = 17;
  let y = 0;
  for (let t = 0; t < tiers; t++) {
    if (t > 2) len[t % 3] = Math.max(6, len[t % 3] - 5.2);
    const wscale = t < 18 ? 1 : 1 - (t - 17) * 0.09;
    const ww = wide * wscale;
    const h = perTier * fh;
    // the core and the three wings of this tier, in silver glass
    k.add('oct', 'glass', x, y, z, 26 * wscale, h, 26 * wscale, '#56687c', Math.PI / 8);
    wings.forEach((a, i) => {
      const L = len[i];
      if (L < 7) return;
      const cx = x + Math.cos(a) * L * 0.5;
      const cz = z - Math.sin(a) * L * 0.5;
      k.add('box', 'glass', cx, y, cz, L, h, ww, '#56687c', a);
      // the rounded wing end
      k.add('cyl', 'glass', x + Math.cos(a) * L, y, z - Math.sin(a) * L, ww, h, ww, '#56687c');
      const dx = Math.cos(a);
      const dz = -Math.sin(a);
      const nx = -dz;
      const nz = dx;
      for (let f = 0; f < perTier; f++) {
        const fy = y + f * fh;
        for (const s of [-1, 1]) {
          // the long sides: lit window strips and a silver floor line
          const nseg = Math.max(1, Math.round(L / 4.4));
          for (let q = 0; q < nseg; q++) {
            const a2 = 6 + ((L - 6) * (q + 0.5)) / nseg;
            k.add('box', 'window', x + dx * a2 + nx * s * (ww / 2 + 0.06), fy + 0.6, z + dz * a2 + nz * s * (ww / 2 + 0.06), (L - 6) / nseg - 0.5, fh - 1.1, 0.1, r() < 0.82 ? pick(COOL, r) : DIM, a);
          }
          k.add('box', 'white', x + dx * (L / 2 + 3) + nx * s * (ww / 2 + 0.12), fy, z + dz * (L / 2 + 3) + nz * s * (ww / 2 + 0.12), L - 6, 0.3, 0.3, '#e6eef6', a);
        }
        // the wing end, lit blue
        if (f % 2 === 0) k.add('box', 'glow', x + dx * (L + ww / 2 + 0.05), fy + 0.8, z + dz * (L + ww / 2 + 0.05), 0.1, fh - 1.4, ww * 0.35, '#5f8fd0', a);
      }
      // silver fins up the wing sides
      for (const s of [-1, 1])
        for (let q = 0; q < L - 6; q += 8) k.add('box', 'white', x + dx * (6 + q) + nx * s * (ww / 2 + 0.25), y, z + dz * (6 + q) + nz * s * (ww / 2 + 0.25), 0.4, h, 0.5, '#dfe8f0', a);
    });
    // a silver ring at each setback
    k.add('oct', 'white', x, y + h - 0.6, z, 27 * wscale, 0.6, 27 * wscale, '#e6eef6', Math.PI / 8);
    y += h;
  }
  // the spire, tapering in stages, with lights
  let sw = 9;
  for (let q = 0; q < 8; q++) {
    k.add('cyl', 'white', x, y, z, sw, 26, sw, '#9fb0c2');
    k.add('cyl', 'glow', x, y + 24, z, sw + 0.3, 0.3, sw + 0.3, '#6f94c4');
    y += 26;
    sw *= 0.78;
  }
  k.add('cone', 'metal', x, y, z, 1.6, 40, 1.6, '#d8dee6');
  k.add('sphere', 'glow', x, y + 40, z, 2, 2, 2, '#ff4040');
  // a base pavilion, lit
  for (const a of wings) k.add('box', 'window', x + Math.cos(a) * 60, 0.2, z - Math.sin(a) * 60, 30, 6, 14, '#ffe2ae', a);
}

// ───────────────────────────── glass towers ─────────────────────────────

type Plan = 'rect' | 'chamfer' | 'round' | 'slim';

interface GlassOpts {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  plan: Plan;
  seed: () => number;
  twist?: number;
  setbacks?: boolean;
  glow: string;
  crown: 'spire' | 'slope' | 'helipad' | 'crownRing';
}

function planPts(plan: Plan, w: number, d: number): P2[] {
  const a = w / 2;
  const b = d / 2;
  if (plan === 'round') {
    const out: P2[] = [];
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * Math.PI * 2;
      out.push([Math.cos(t) * a, Math.sin(t) * b]);
    }
    return out;
  }
  if (plan === 'chamfer') {
    const c = Math.min(a, b) * 0.35;
    return [[a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c], [-a + c, -b], [a - c, -b]];
  }
  return [[a, -b], [a, b], [-a, b], [-a, -b]];
}

/**
 * A glass tower: on every floor a band of windows lit in cool whites (a few dark or warm), a
 * crisp white floor line and slim mullions; blue or violet light strips up the corners; set
 * backs or a twist on some; and a crown (a spire, a sloping top, a helipad, or a lit ring).
 */
function glassTower(k: Kit, o: GlassOpts) {
  const { x, z, floors, seed: r } = o;
  const fh = 3.8;
  const twist = o.twist ?? 0;
  const scaleAt = (f: number) => (o.setbacks ? (f < floors * 0.55 ? 1 : f < floors * 0.8 ? 0.84 : 0.68) : 1);
  let runStart = 0;
  for (let f = 0; f <= floors; f++) {
    const s = scaleAt(f);
    // the glass core, one piece per run of identical floors (one per floor when twisting)
    if (f === floors || scaleAt(runStart) !== s || twist) {
      const s0 = scaleAt(runStart);
      const h = (f - runStart) * fh || fh;
      const rot = twist * runStart;
      if (o.plan === 'round') k.add('cyl', 'glass', x, runStart * fh, z, o.w * s0 - 0.6, h, o.d * s0 - 0.6, '#5d7a96');
      else {
        k.add('box', 'glass', x, runStart * fh, z, o.w * s0 - 0.6, h, o.d * s0 - (o.plan === 'chamfer' ? 6 : 0.6), '#5d7a96', rot);
        if (o.plan === 'chamfer') k.add('box', 'glass', x, runStart * fh, z, o.w * s0 - 6, h, o.d * s0 - 0.6, '#5d7a96', rot);
      }
      runStart = f;
    }
    if (f === floors) break;
    const rot = twist * f;
    const pts = planPts(o.plan, o.w * s, o.d * s).map(([px, pz]) => [px * Math.cos(rot) + pz * Math.sin(rot), -px * Math.sin(rot) + pz * Math.cos(rot)] as P2);
    const y = f * fh;
    for (const e of edges(pts, x, z)) {
      const nseg = Math.max(1, Math.round(e.L / 4));
      const sl = e.L / nseg;
      for (let q = 0; q < nseg; q++) {
        const a = -e.L / 2 + sl * (q + 0.5);
        const lit = r() < 0.6 ? (r() < 0.15 ? pick(WARM, r) : pick(COOL, r)) : DIM;
        k.add('box', 'window', e.mx + e.dx * a + e.nx * 0.05, y + 0.5, e.mz + e.dz * a + e.nz * 0.05, sl - 0.4, fh - 0.95, 0.1, lit, e.yaw);
      }
      k.add('box', 'white', e.mx + e.nx * 0.12, y, e.mz + e.nz * 0.12, e.L + 0.1, 0.24, 0.3, '#eef2f6', e.yaw);
    }
  }
  // mullions and the light strips up the corners (on the base plan, untwisted, unset)
  if (!twist) {
    const pts = planPts(o.plan, o.w * scaleAt(0), o.d * scaleAt(0));
    const H0 = (o.setbacks ? Math.ceil(floors * 0.55) : floors) * fh;
    for (const e of edges(pts, x, z)) {
      const nseg = Math.max(1, Math.round(e.L / 4));
      for (let q = 1; q < nseg; q++) {
        const a = -e.L / 2 + (e.L * q) / nseg;
        k.add('box', 'white', e.mx + e.dx * a + e.nx * 0.14, 0, e.mz + e.dz * a + e.nz * 0.14, 0.14, H0, 0.2, '#e6edf4', e.yaw);
      }
      k.add('box', 'glow', e.mx + e.dx * (e.L / 2) + e.nx * 0.2, 0, e.mz + e.dz * (e.L / 2) + e.nz * 0.2, 0.25, H0, 0.25, o.glow, e.yaw);
    }
  }
  // the lobby, lit
  k.add('box', 'window', x, 0, z, o.w + 0.4, fh * 1.6, o.d + 0.4, '#ffe6bc');
  // the crown
  const H = floors * fh;
  const st = scaleAt(floors - 1);
  const cw = o.w * st;
  const cd = o.d * st;
  if (o.crown === 'spire') {
    k.add('box', 'white', x, H, z, cw * 0.6, 6, cd * 0.6, '#eef2f6', twist * floors);
    k.add('cone', 'metal', x, H + 6, z, 2.2, 34, 2.2, '#d8dee6');
    k.add('sphere', 'glow', x, H + 40, z, 1.2, 1.2, 1.2, '#ff4040');
  } else if (o.crown === 'slope') {
    for (let q = 0; q < 6; q++) k.add('box', 'glass', x, H + q * 3, z - (q * cd) / 14, cw - 0.6, 3, cd * (1 - q / 7), '#5d7a96');
    k.add('box', 'glow', x, H + 18, z - cd * 0.4, cw, 0.3, 0.5, o.glow);
  } else if (o.crown === 'helipad') {
    k.add('box', 'white', x, H, z, cw * 0.7, 4, cd * 0.7, '#eef2f6');
    k.add('cyl', 'charcoal', x, H + 4, z, cw * 0.65, 0.5, cw * 0.65, '#3b3e44');
    k.add('cyl', 'glow', x, H + 4.5, z, cw * 0.64, 0.05, cw * 0.64, '#7cff9a');
    k.add('cyl', 'charcoal', x, H + 4.5, z, cw * 0.6, 0.08, cw * 0.6, '#3b3e44');
  } else {
    for (let q = 0; q < 3; q++) k.add(o.plan === 'round' ? 'cyl' : 'box', 'white', x, H + q * 3.2, z, cw - q * 2, 0.5, cd - q * 2, '#eef2f6', twist * floors);
    k.add(o.plan === 'round' ? 'cyl' : 'box', 'glow', x, H + 9.8, z, cw - 6, 0.3, cd - 6, o.glow, twist * floors);
  }
}

// ───────────────────────────── the lake ─────────────────────────────

function lake(k: Kit, r: () => number) {
  const cx = 40;
  const cz = 110;
  // a promenade edge, then the water: a long basin with rounded lobes
  for (const [shape, x, z, w, d] of [
    ['box', cx, cz, 320, 120],
    ['cyl', cx - 160, cz - 10, 150, 150],
    ['cyl', cx + 160, cz + 10, 130, 130],
  ] as const) {
    k.add(shape, 'paving', x, 0.2, z, w + 14, 0.2, d + 14, '#ece7dc');
    k.add(shape, 'white', x, 0.2, z, w + 2, 0.45, d + 2, '#f4f1ea');
  }
  for (const [shape, x, z, w, d] of [
    ['box', cx, cz, 320, 120],
    ['cyl', cx - 160, cz - 10, 150, 150],
    ['cyl', cx + 160, cz + 10, 130, 130],
  ] as const)
    k.add(shape, 'water', x, 0.3, z, w, 0.45, d, '#36b4ff');
  // the fountain: arcs of jets lit white and blue, rings of light in the water
  for (let q = 0; q < 70; q++) {
    const t = q / 69;
    const a = Math.PI * (0.15 + t * 0.7);
    const fx = cx + Math.cos(a) * 140;
    const fz = cz + 40 - Math.sin(a) * 60;
    const h = 8 + Math.abs(Math.sin(t * Math.PI * 4)) * 30;
    k.moving.add('cone', 'glow', fx, 0.75, fz, 1.1, h, 1.1, q % 3 ? '#e8f6ff' : '#9fd4ff');
  }
  for (let q = 0; q < 40; q++) k.add('cyl', 'glow', cx - 130 + q * 6.5, 0.76, cz + 10 + Math.sin(q * 0.6) * 12, 1.6, 0.04, 1.6, '#7ad8ff');
  // a boardwalk across, with lamps; palms round the promenade
  k.add('box', 'trunk', cx - 40, 0.6, cz, 6, 0.4, 130, '#a07a52');
  for (let q = -60; q <= 60; q += 10) k.add('sphere', 'glow', cx - 43, 2.4, cz + q, 0.5, 0.5, 0.5, '#ffe2b0');
  for (let q = 0; q < 50; q++) {
    const a = (q / 50) * Math.PI * 2;
    palm(k, cx + Math.cos(a) * 236, 0.4, cz + Math.sin(a) * 82, 10 + r() * 3, r);
  }
}

// ───────────────────────────── the mall ─────────────────────────────

/**
 * The mall: a vast four-storey block of cream panels with lit glass bands, glazed entrance halls,
 * a roof of long barrel skylights, and a multi-storey car park beside it.
 */
function mall(k: Kit, x: number, z: number, r: () => number, open = false) {
  const W = 260;
  const D = 180;
  const H = 30;
  // open (the game): doors 12 to 16 m wide and 4.6 m high on three sides, under the entrance halls
  const doors = { w: [z - 6, z + 6], s: [x - 8, x + 8], e: [z - 46, z - 34] };
  const DH = 4.6;
  const inGap = (face: 'n' | 's' | 'e' | 'w', a: number, pad = 0) => face !== 'n' && a > doors[face][0] - pad && a < doors[face][1] + pad;
  if (!open) k.add('box', 'sand', x, 0.2, z, W, H, D, '#ece3d2');
  else mallShell(k, x, z, W, D, H, doors, DH);
  for (const y of [5, 13, 21]) {
    if (!open) k.add('box', 'window', x, y, z, W + 0.3, 3.4, D + 0.3, '#ffe0b0');
    else {
      // the glass bands as strips on the outside of the walls (the doors are lower)
      for (const s of [-1, 1]) {
        k.add('box', 'window', x, y, z + s * (D / 2 + 0.05), W + 0.3, 3.4, 0.2, '#ffe0b0');
        k.add('box', 'window', x + s * (W / 2 + 0.05), y, z, 0.2, 3.4, D + 0.3, '#ffe0b0');
      }
    }
    if (!open) k.add('box', 'white', x, y + 3.4, z, W + 1, 0.6, D + 1, WHITE);
    else
      for (const s of [-1, 1]) {
        k.add('box', 'white', x, y + 3.4, z + s * (D / 2 + 0.1), W + 1, 0.6, 0.8, WHITE);
        k.add('box', 'white', x + s * (W / 2 + 0.1), y + 3.4, z, 0.8, 0.6, D + 1, WHITE);
      }
  }
  // vertical panels over the glass bands (above the doors, where there are doors)
  for (let a = -W / 2; a <= W / 2; a += 6)
    for (const s of [-1, 1]) {
      const gap = open && s > 0 && inGap('s', x + a, 1);
      k.add('box', 'sand', x + a, gap ? DH + 0.4 : 0.2, z + s * (D / 2 + 0.3), 1.2, gap ? H - DH - 0.2 : H, 0.6, '#f2ebdd');
    }
  for (let a = -D / 2; a <= D / 2; a += 6)
    for (const s of [-1, 1]) {
      const gap = open && inGap(s < 0 ? 'w' : 'e', z + a, 1);
      k.add('box', 'sand', x + s * (W / 2 + 0.3), gap ? DH + 0.4 : 0.2, z + a, 0.6, gap ? H - DH - 0.2 : H, 1.2, '#f2ebdd');
    }
  // glazed entrance halls with canopies
  for (const [ex, ez, w, d] of [
    [x - W / 2 - 8, z, 16, 40],
    [x, z + D / 2 + 8, 50, 16],
    [x + W / 2 + 8, z - 40, 16, 34],
  ]) {
    if (open) mallHall(k, ex, ez, w, d, x, z, DH);
    else k.add('box', 'window', ex, 0.2, ez, w, 18, d, '#ffe6bc');
    k.add('box', 'white', ex, 18.2, ez, w + 4, 1, d + 4, WHITE);
    k.add('box', 'glow', ex, 18, ez, w + 2, 0.15, d + 2, '#fff1d6');
  }
  // the roof: barrel skylights and plant
  k.add('box', 'white', x, H + 0.2, z, W + 2, 0.8, D + 2, '#f4f1ea');
  for (let a = -D / 2 + 20; a < D / 2 - 10; a += 28) {
    k.add('box', 'glass', x, H + 1, z + a, W - 40, 3, 10, '#8fb6d0');
    k.add('box', 'glow', x, H + 4, z + a, W - 42, 0.2, 1, '#e6f2ff');
  }
  k.add('hemi', 'glass', x - 60, H + 1, z, 40, 24, 40, '#8fb6d0');
  // the car park
  for (let lv = 0; lv < 4; lv++) {
    k.add('box', 'white', x + 10, 0.2 + lv * 3.4, z - D / 2 - 40, 200, 0.4, 50, '#e8e6e0');
    for (let a = -95; a <= 95; a += 2.8)
      if (r() < 0.6) {
        const cz = z - D / 2 - 40 + (r() < 0.5 ? -12 : 12);
        const c = pick(['#f4f4f4', '#1a1a1a', '#8a9098', '#b0202a', '#1e3c6e'], r);
        // (in the game, a detailed car nosed into its bay)
        if (k.cars) k.cars.push({ x: x + 10 + a, y: 0.6 + lv * 3.4, z: cz, yaw: cz < z - D / 2 - 40 ? Math.PI / 2 : -Math.PI / 2, area: 'downtown', seed: Math.round(a * 7 + lv * 1013 + cz * 31) });
        else k.add('box', 'car', x + 10 + a, 0.6 + lv * 3.4, cz, 1.8, 1.2, 4.2, c);
      }
    k.add('box', 'glow', x + 10, 3.2 + lv * 3.4, z - D / 2 - 15, 200, 0.1, 0.2, '#fff0d0');
  }
  for (let a = -96; a <= 96; a += 12) for (const s of [-1, 1]) k.add('box', 'white', x + 10 + a, 0.2, z - D / 2 - 40 + s * 24, 0.8, 13.6, 0.8, '#e8e6e0');
  if (open) mallInterior(k, x, z, W, D, H, doors);
}

// ───────────────────────────── the souk ─────────────────────────────

/** A two-storey souk across the lake: sand walls, arcades of arches, domes, wind towers, lanterns. */
function souk(k: Kit, x: number, z: number, r: () => number, open = false) {
  const W = 230;
  const D = 34;
  // open (the game): every third arch of the arcade is a doorway into a covered market street
  const doorway = (i: number) => open && i % 3 === 1;
  if (!open) k.add('box', 'sand', x, 0.2, z, W, 12, D, '#e2c79c');
  else soukShell(k, x, z, W, D, doorway);
  k.add('box', 'sand', x, 12.2, z, W - 12, 0.8, D - 6, '#d9bc8e');
  let arch = 0;
  for (let a = -W / 2 + 4; a < W / 2 - 2; a += 5, arch++) {
    for (const [y, h] of [
      [1, 4.2],
      [7, 3],
    ] as const) {
      // (the colour is drawn either way, so the random sequence stays the same)
      const col = r() < 0.85 ? pick(WARM, r) : DIM;
      if (y === 1 && doorway(arch)) continue;
      k.add('box', 'window', x + a, y, z - D / 2 - 0.06, 2.6, h, 0.1, col);
      k.add('hemi', 'window', x + a, y + h, z - D / 2 - 0.06, 2.6, 2.4, 0.1, '#ffd08a');
    }
    // crenellations along the parapet
    k.add('box', 'sand', x + a, 12.2, z - D / 2 + 0.4, 1.6, 1.4, 0.8, '#e2c79c');
  }
  for (let q = 0; q < 7; q++) {
    const dx = x - W / 2 + 20 + q * ((W - 40) / 6);
    k.add('oct', 'sand', dx, 12.2, z, 12, 3, 12, '#e2c79c');
    k.add('hemi', 'sand', dx, 15.2, z, 11, 14, 11, '#eadbbd');
    k.add('cone', 'gold', dx, 22, z, 0.6, 3, 0.6, '#d8b25a');
  }
  for (const s of [-1, 1]) {
    k.add('box', 'sand', x + s * (W / 2 - 6), 0.2, z, 10, 24, 10, '#dcc196');
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) k.add('box', 'charcoal', x + s * (W / 2 - 6) + Math.sin(a) * 5.05, 18, z + Math.cos(a) * 5.05, 4, 5, 0.1, '#3a2c20', a);
  }
  if (open) soukInterior(k, x, z, W, D, doorway);
}

// ───────────────────────────── old town ─────────────────────────────

/**
 * Old town: a grid of streets lined with palms and lamps, filled with sand-coloured courtyard
 * blocks of five to nine floors: arched windows lit warm, crenellated parapets, wind towers and
 * roof pergolas, a pool and palms in each courtyard.
 */
function oldTown(k: Kit, keep: Rect[], r: () => number, empty?: Rect[]) {
  const free = (x: number, z: number, w: number, d: number) => keep.every((q) => Math.abs(x - q.x) > (q.w + w) / 2 + 6 || Math.abs(z - q.z) > (q.d + d) / 2 + 6);
  const inRing = (x: number, z: number) => ((x - 0) / 470) ** 2 + ((z - 30) / 370) ** 2;
  const cell = 62;
  for (let gx = -640 + cell / 2; gx < 660; gx += cell)
    for (let gz = -420 + cell / 2; gz < 540; gz += cell) {
      const e = inRing(gx, gz);
      if (e > 0.82 && e < 1.25) continue; // the ring boulevard runs here
      const w = 40 + r() * 6;
      const d = 38 + r() * 6;
      if (!free(gx, gz, w, d)) continue;
      // south and west of the core: old town; elsewhere, smaller glass mid-rises
      if (gz > 120 || gx < -330) {
        courtyardBlock(k, gx, gz, w, d, 5 + Math.floor(r() * 5), r);
        k.solid(gx, gz, w, d);
      } else if (r() < 0.7) {
        glassTower(k, { x: gx, z: gz, w: 26, d: 24, floors: 14 + Math.floor(r() * 16), plan: r() < 0.5 ? 'rect' : 'chamfer', seed: rng(Math.round(gx * 3 + gz)), glow: '#7ab8ff', crown: 'crownRing' });
        k.solid(gx, gz, 26, 24);
      } else empty?.push({ x: gx, z: gz, w, d });
      keep.push({ x: gx, z: gz, w, d });
      // the streets along this cell's south and east sides, with lane marks and the odd car
      k.add('box', 'asphalt', gx, 0.21, gz + cell / 2, cell + 9, 0.05, 9, '#3c4046');
      k.add('box', 'asphalt', gx + cell / 2, 0.21, gz, 9, 0.05, cell + 9, '#3c4046');
      for (let a = -cell / 2 + 4; a < cell / 2; a += 12) {
        k.add('box', 'paint', gx + a, 0.27, gz + cell / 2, 3, 0.02, 0.15, '#f2f2f2');
        k.add('box', 'paint', gx + cell / 2, 0.27, gz + a, 0.15, 0.02, 3, '#f2f2f2');
      }
      if (r() < 0.5) car(k, gx + (r() - 0.5) * cell, gz + cell / 2 + (r() < 0.5 ? -2.2 : 2.2), r() < 0.5 ? 0 : Math.PI, r);
      if (r() < 0.5) car(k, gx + cell / 2 + (r() < 0.5 ? -2.2 : 2.2), gz + (r() - 0.5) * cell, Math.PI / 2, r);
      // street palms and lamps along the block edges
      for (let a = -cell / 2 + 6; a < cell / 2; a += 12) {
        palm(k, gx + a, 0.2, gz + cell / 2 - 4, 8 + r() * 2, r);
        k.add('cyl', 'metal', gx + a + 6, 0.2, gz + cell / 2 - 4, 0.15, 6, 0.15, '#9aa0a6');
        k.add('sphere', 'glow', gx + a + 6, 6.3, gz + cell / 2 - 4, 0.5, 0.5, 0.5, '#ffe2b0');
      }
    }
}

/**
 * One old-town block, varied so no two read alike: wings of different heights round a courtyard;
 * one of three window styles (arched, rectangular behind timber screens, or tall arched bays with
 * balconies); trim in cream, terracotta or timber; a domed corner tower on some; wind towers,
 * pergolas, a rooftop pool or a domed pavilion on the roofs; a pool, palms and trees inside.
 */
function courtyardBlock(k: Kit, x: number, z: number, w: number, d: number, floors: number, r: () => number) {
  const fh = 3.4;
  const col = pick(SAND, r);
  const trim = pick(TRIM, r);
  const style = Math.floor(r() * 3);
  const t = 10; // wing depth round the courtyard
  // the four wings: centre, size, floors, and the outward face (normal and length)
  const wings = [
    { cx: x, cz: z - d / 2 + t / 2, bw: w, bd: t, nx: 0, nz: -1, L: w, yaw: Math.PI },
    { cx: x, cz: z + d / 2 - t / 2, bw: w, bd: t, nx: 0, nz: 1, L: w, yaw: 0 },
    { cx: x - w / 2 + t / 2, cz: z, bw: t, bd: d - 2 * t, nx: -1, nz: 0, L: d - 2 * t, yaw: -Math.PI / 2 },
    { cx: x + w / 2 - t / 2, cz: z, bw: t, bd: d - 2 * t, nx: 1, nz: 0, L: d - 2 * t, yaw: Math.PI / 2 },
  ].map((wg) => ({ ...wg, f: Math.max(3, floors - Math.floor(r() * 3)) }));
  for (const wg of wings) {
    const H = wg.f * fh;
    k.add('box', 'sand', wg.cx, 0.2, wg.cz, wg.bw, H, wg.bd, col);
    // the outward face: ground-floor shopfronts behind an arcade, then the upper floors' windows
    const fx = wg.cx + wg.nx * (wg.bw / 2 + 0.06);
    const fz = wg.cz + wg.nz * (wg.bd / 2 + 0.06);
    const along = (a: number): [number, number] => [fx + (wg.nz !== 0 ? a : 0), fz + (wg.nx !== 0 ? a : 0)];
    const [sx, sz] = along(0);
    k.add('box', 'window', sx, 0.2, sz, wg.nz !== 0 ? wg.L : 0.12, fh - 0.5, wg.nx !== 0 ? wg.L : 0.12, '#ffd59a');
    for (let a = -wg.L / 2; a <= wg.L / 2 + 0.01; a += 4) {
      const [px, pz] = along(a);
      k.add('box', 'sand', px + wg.nx * 0.4, 0.2, pz + wg.nz * 0.4, 0.8, fh, 0.8, col);
    }
    const n = Math.floor(wg.L / (style === 2 ? 5 : 3.6));
    for (let f = 1; f < wg.f; f++) {
      const y = 0.2 + f * fh + 0.45;
      for (let q = 0; q < n; q++) {
        const a = -wg.L / 2 + (wg.L / n) * (q + 0.5);
        const [wx, wz] = along(a);
        const c = r() < 0.8 ? pick(WARM, r) : DIM;
        if (style === 0) {
          k.add('box', 'window', wx, y, wz, 1.4, 1.8, 0.1, c, wg.yaw);
          k.add('hemi', 'window', wx, y + 1.8, wz, 1.4, 1.4, 0.1, c, wg.yaw);
        } else if (style === 1) {
          k.add('box', 'window', wx, y, wz, 1.6, 2.2, 0.1, c, wg.yaw);
          // a timber screen over the lower half
          k.add('box', 'trunk', wx + wg.nx * 0.08, y, wz + wg.nz * 0.08, 1.8, 1.1, 0.08, '#8a5a34', wg.yaw);
        } else {
          k.add('box', 'window', wx, y - 0.2, wz, 2.2, 2.4, 0.1, c, wg.yaw);
          k.add('hemi', 'window', wx, y + 2.2, wz, 2.2, 2, 0.1, c, wg.yaw);
          if (f % 2 === 1) {
            k.add('box', 'sand', wx + wg.nx * 0.7, y - 0.5, wz + wg.nz * 0.7, wg.nz !== 0 ? 3 : 1.4, 0.25, wg.nx !== 0 ? 3 : 1.4, trim);
            k.add('box', 'railing', wx + wg.nx * 1.35, y - 0.25, wz + wg.nz * 1.35, wg.nz !== 0 ? 3 : 0.05, 0.9, wg.nx !== 0 ? 3 : 0.05, '#e8e0d0');
          }
        }
      }
      // a trim band every other floor
      if (f % 2 === 0) k.add('box', 'sand', wg.cx, 0.2 + f * fh, wg.cz, wg.bw + 0.5, 0.3, wg.bd + 0.5, trim);
    }
    // parapet with crenellations along the outward face
    k.add('box', 'sand', wg.cx, H + 0.2, wg.cz, wg.bw + 0.4, 0.7, wg.bd + 0.4, trim);
    for (let a = -wg.L / 2; a < wg.L / 2; a += 1.8) {
      const [px, pz] = along(a);
      k.add('box', 'sand', px - wg.nx * 0.3, H + 0.9, pz - wg.nz * 0.3, 0.9, 0.7, 0.9, col);
    }
  }
  // a domed corner tower on some blocks
  if (r() < 0.45) {
    const sx = r() < 0.5 ? -1 : 1;
    const sz = r() < 0.5 ? -1 : 1;
    const H = (floors + 3) * fh;
    const tx = x + sx * (w / 2 - 4.5);
    const tz = z + sz * (d / 2 - 4.5);
    k.add('box', 'sand', tx, 0.2, tz, 9.6, H, 9.6, col);
    for (let f = 2; f < floors + 3; f++) for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const c = r() < 0.85 ? pick(WARM, r) : DIM;
      k.add('box', 'window', tx + Math.sin(a) * 4.86, 0.2 + f * fh + 0.5, tz + Math.cos(a) * 4.86, 1.4, 1.8, 0.1, c, a);
      k.add('hemi', 'window', tx + Math.sin(a) * 4.86, 0.2 + f * fh + 2.3, tz + Math.cos(a) * 4.86, 1.4, 1.4, 0.1, c, a);
    }
    k.add('box', 'sand', tx, H + 0.2, tz, 10.4, 0.8, 10.4, trim);
    k.add('oct', 'sand', tx, H + 1, tz, 7, 2, 7, col);
    k.add('hemi', r() < 0.5 ? 'gold' : 'sand', tx, H + 3, tz, 6.6, 8, 6.6, r() < 0.5 ? '#d8b25a' : '#efe2c8');
    k.add('cone', 'gold', tx, H + 7, tz, 0.4, 2.4, 0.4, '#d8b25a');
  }
  // the roof: a wind tower, a pergola, and a rooftop pool or a domed pavilion
  const top = wings[1].f * fh;
  const roofKind = Math.floor(r() * 3);
  if (roofKind === 0) {
    const tx = x + (r() - 0.5) * (w - 14);
    k.add('box', 'sand', tx, top + 0.2, z + d / 2 - 5, 4, 8, 4, col);
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) k.add('box', 'charcoal', tx + Math.sin(a) * 2.03, top + 5, z + d / 2 - 5 + Math.cos(a) * 2.03, 2.4, 2.6, 0.1, '#3a2c20', a);
  } else if (roofKind === 1) {
    k.add('box', 'white', x, top + 0.9, z + d / 2 - 5, w * 0.5, 0.5, 6, '#f4f1ea');
    k.add('box', 'water', x, top + 1.1, z + d / 2 - 5, w * 0.45, 0.4, 4.6, '#43c3e6');
    for (let q = 0; q < 5; q++) k.add('box', 'white', x - w * 0.2 + q * w * 0.1, top + 0.9, z + d / 2 - 1.5, 0.7, 0.35, 1.8, '#fbfaf7');
  } else {
    const px = x - w / 2 + 6;
    k.add('oct', 'sand', px, top + 0.9, z + d / 2 - 5, 6, 3.4, 6, trim);
    k.add('hemi', 'sand', px, top + 4.3, z + d / 2 - 5, 5.6, 6, 5.6, '#efe2c8');
  }
  for (let q = 0; q < 5; q++) k.add('box', 'trunk', x + w / 2 - 4, wings[3].f * fh + 3.2, z - 4 + q * 2, 6, 0.15, 0.2, '#8a6a4a');
  // the courtyard: lawn, a lit pool, palms and a tree
  k.add('box', 'lawn', x, 0.2, z, w - 2 * t, 0.15, d - 2 * t, '#5a8c40');
  k.add('box', 'white', x, 0.25, z, (w - 2 * t) * 0.6, 0.3, (d - 2 * t) * 0.45, '#f4f1ea');
  k.add('box', 'water', x, 0.3, z, (w - 2 * t) * 0.55, 0.35, (d - 2 * t) * 0.4, '#43c3e6');
  for (const s of [-1, 1]) palm(k, x + s * (w / 2 - t - 3), 0.3, z, 7, r);
  tree(k, x, 0.3, z + (d / 2 - t - 3), 5, r);
}

// ───────────────────────────── roads ─────────────────────────────

function ring(k: Kit, r: () => number) {
  const n = 72;
  const rx = 470;
  const rz = 370;
  const cz = 30;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const ax = Math.cos(a0) * rx;
    const az = cz + Math.sin(a0) * rz;
    const bx = Math.cos(a1) * rx;
    const bz = cz + Math.sin(a1) * rz;
    const L = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / L;
    const dz = (bz - az) / L;
    const yaw = Math.atan2(-dz, dx);
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const nx = dz;
    const nz = -dx;
    k.add('box', 'asphalt', mx, 0.22, mz, L + 1, 0.06, 30, '#3c4046', yaw);
    k.add('box', 'lawn', mx, 0.22, mz, L + 1, 0.2, 4, '#5a8c40', yaw);
    for (const s of [-1, 1]) {
      k.add('box', 'white', mx + nx * s * 15.2, 0.22, mz + nz * s * 15.2, L + 1, 0.25, 0.4, WHITE, yaw);
      k.add('box', 'paint', mx + nx * s * 8.5, 0.29, mz + nz * s * 8.5, L * 0.5, 0.02, 0.15, '#f2f2f2', yaw);
      if (r() < 0.8) car(k.moving, mx + nx * s * (r() < 0.5 ? 5.5 : 11.5), mz + nz * s * (r() < 0.5 ? 5.5 : 11.5), yaw + (s > 0 ? Math.PI : 0), r);
    }
    palm(k, mx, 0.4, mz, 10 + r() * 2, r);
    if (i % 2 === 0)
      for (const s of [-1, 1]) {
        k.add('cyl', 'metal', mx + nx * s * 16.5, 0.2, mz + nz * s * 16.5, 0.2, 9, 0.2, '#9aa0a6');
        k.add('box', 'glow', mx + nx * s * 15, 9, mz + nz * s * 15, 0.8, 0.2, 0.5, '#fff0d0', yaw);
      }
  }
}

function highway(k: Kit, r: () => number) {
  const z = -500;
  k.add('box', 'asphalt', 0, 0.22, z, 1360, 0.06, 56, '#383c42');
  k.add('box', 'white', 0, 0.22, z, 1360, 1.0, 1.2, '#e8e6e0');
  for (const s of [-1, 1]) {
    k.add('box', 'white', 0, 0.22, z + s * 28, 1360, 0.8, 0.6, '#e8e6e0');
    for (const lane of [6, 10.5, 15, 19.5, 24]) {
      for (let x = -670; x < 670; x += 12) k.add('box', 'paint', x, 0.29, z + s * (lane - 2.25), 4, 0.02, 0.15, '#f2f2f2');
      for (let x = -670; x < 670; x += 18 + r() * 40) car(k.moving, x, z + s * lane, s > 0 ? Math.PI : 0, r);
    }
  }
  // overhead sign gantries
  for (const x of [-450, -150, 150, 450]) {
    for (const s of [-1, 1]) k.add('box', 'metal', x, 0.2, z + s * 29, 0.6, 9, 0.6, '#9aa0a6');
    k.add('box', 'metal', x, 8.6, z, 0.8, 0.8, 58, '#9aa0a6');
    for (const s of [-1, 1]) k.add('box', 'glow', x + 0.6, 6.4, z + s * 14, 0.1, 2.6, 18, '#2e8a4a');
  }
  // the elevated metro: piers, a deck, a train, and a station with a gold shell
  const mz = z + 46;
  for (let x = -660; x <= 660; x += 30) k.add('cyl', 'white', x, 0.2, mz, 2.2, 12, 2.2, '#e8e6e0');
  k.add('box', 'white', 0, 12, mz, 1360, 1.6, 9, '#eeece6');
  k.add('box', 'glow', 0, 12.1, mz + 4.6, 1360, 0.2, 0.1, '#7ab8ff');
  for (let c = 0; c < 5; c++) {
    k.moving.add('box', 'white', -200 + c * 22, 13.6, mz - 2, 21, 3.4, 3, '#f4f4f4');
    k.moving.add('box', 'window', -200 + c * 22, 14.8, mz - 3.55, 20, 1.3, 0.1, '#cfe6ff');
  }
  k.add('hemi', 'gold', 120, 12, mz, 90, 22, 22, '#d8b25a');
  k.add('box', 'window', 120, 13.6, mz, 80, 4, 18, '#ffe6bc');
}

// ───────────────────────────── small things ─────────────────────────────

/**
 * A date palm: a tapered, ringed trunk; a crown of arching fronds (each rising then drooping, in
 * two segments), a cluster of dates, and a little lean.
 */
export function palm(k: Kit, x: number, y: number, z: number, h: number, r: () => number) {
  const lean = (r() - 0.5) * 0.6;
  const lx = Math.sin(lean) * h * 0.12;
  // the trunk: three tapering stages with rings where they meet
  for (let q = 0; q < 3; q++) {
    const rad = 0.62 - q * 0.1;
    k.add('cyl', 'trunk', x + (lx * q) / 3, y + (h * q) / 3, z, rad, h / 3 + 0.05, rad, q % 2 ? '#8a6a4a' : '#7d5f42');
    k.add('cyl', 'trunk', x + (lx * q) / 3, y + (h * q) / 3, z, rad + 0.12, 0.18, rad + 0.12, '#6a5038');
  }
  const tx = x + lx;
  const ty = y + h;
  const col = pick(['#4a7d34', '#567f3a', '#3f6f2e', '#5f8a3e', '#4f8838'], r);
  const n = 12;
  for (let q = 0; q < n; q++) {
    const a = (q / n) * Math.PI * 2 + r() * 0.25;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    // inner segment: rising a little from the crown
    const l1 = 2.1;
    const t1 = -0.35 + r() * 0.2;
    k.add('box', 'leaf', tx + sa * l1 * 0.5, ty + 0.2, z + ca * l1 * 0.5, 0.75, 0.1, l1, col, a, t1);
    // outer segment: arching down, a little narrower and lighter
    const ex = tx + sa * l1;
    const ey = ty + 0.2 - Math.sin(t1) * l1;
    const l2 = 2.6;
    const t2 = 0.55 + r() * 0.35;
    k.add('box', 'leaf', ex + sa * l2 * 0.5 * Math.cos(t2), ey - Math.sin(t2) * l2 * 0.5, z + ca * l1 + ca * l2 * 0.5 * Math.cos(t2), 0.6, 0.08, l2, col, a, t2);
  }
  k.add('sphere', 'leaf', tx, ty, z, 1.2, 0.9, 1.2, col);
  for (let q = 0; q < 4; q++) k.add('sphere', 'trunk', tx + Math.sin(q * 1.6) * 0.55, ty - 0.45, z + Math.cos(q * 1.6) * 0.55, 0.45, 0.6, 0.45, '#c88a3a');
}

const CAR_COLOURS = ['#f4f4f4', '#1a1a1a', '#8a9098', '#b0202a', '#1e3c6e', '#d8d2c4', '#2f4f3f', '#c8c8cc'];

/** A car pointing along local +x when yaw is 0, with head and tail lights. */
function car(k: Kit, x: number, z: number, yaw: number, r: () => number) {
  const c = pick(CAR_COLOURS, r);
  if (k.cars) {
    k.cars.push({ x, y: 0, z, yaw, area: k.mix === 'mall' || k.mix === 'souk' ? 'downtown' : k.mix, seed: Math.round(x * 131 + z * 17) });
    return;
  }
  const fx = Math.cos(yaw);
  const fz = -Math.sin(yaw);
  k.add('box', 'car', x, 0.5, z, 4.4, 0.75, 1.85, c, yaw);
  k.add('box', 'carGlass', x - fx * 0.3, 1.25, z - fz * 0.3, 2.4, 0.6, 1.7, '#1b222a', yaw);
  k.add('box', 'glow', x + fx * 2.21, 0.85, z + fz * 2.21, 0.05, 0.16, 1.4, '#fff6e0', yaw);
  k.add('box', 'glow', x - fx * 2.21, 0.9, z - fz * 2.21, 0.05, 0.14, 1.5, '#ff2a2a', yaw);
}

// ───────────────────────────── interiors (the game) ─────────────────────────────

/** The mall's walls, 2 m thick, with doors (built in place of the solid block). */
function mallShell(k: Kit, x: number, z: number, W: number, D: number, H: number, doors: { w: number[]; s: number[]; e: number[] }, DH: number) {
  const t = 2;
  const col = '#ece3d2';
  // a wall along one face, with gaps where the doors are (the upper part runs over them)
  const wall = (face: 'n' | 's' | 'e' | 'w') => {
    const alongX = face === 'n' || face === 's';
    const len = alongX ? W : D - 2 * t;
    const c = alongX ? x : z;
    const off = face === 'n' ? z - D / 2 + t / 2 : face === 's' ? z + D / 2 - t / 2 : face === 'w' ? x - W / 2 + t / 2 : x + W / 2 - t / 2;
    const gap = face === 'n' ? null : doors[face];
    const seg = (a0: number, a1: number, y: number, h: number) => {
      if (a1 - a0 < 0.05) return;
      const m = (a0 + a1) / 2;
      if (alongX) {
        k.add('box', 'sand', m, y, off, a1 - a0, h, t, col);
        if (y < 1) k.solid(m, off, a1 - a0, t);
      } else {
        k.add('box', 'sand', off, y, m, t, h, a1 - a0, col);
        if (y < 1) k.solid(off, m, t, a1 - a0);
      }
    };
    const a0 = c - len / 2;
    const a1 = c + len / 2;
    if (gap) {
      seg(a0, gap[0], 0.2, DH);
      seg(gap[1], a1, 0.2, DH);
      seg(a0, a1, 0.2 + DH, H - DH);
    } else seg(a0, a1, 0.2, H);
  };
  for (const f of ['n', 's', 'e', 'w'] as const) wall(f);
  // a ceiling over the two shopping floors (well below the roof), so the inside reads as a mall
  // rather than a hangar
  k.add('box', 'white', x, 18.5, z, W - 2 * t, 0.4, D - 2 * t, '#f4f1ea');
}

/** An entrance hall, hollow: glass on three sides, the door through the outer side. */
function mallHall(k: Kit, ex: number, ez: number, w: number, d: number, mx: number, mz: number, DH: number) {
  // which side faces away from the mall: that one gets the door
  const outX = Math.abs(ex - mx) > Math.abs(ez - mz);
  const sx = Math.sign(ex - mx);
  const sz = Math.sign(ez - mz);
  const glass = '#ffe6bc';
  const pane = (cx: number, cz: number, pw: number, pd: number, y = 0.2, h = 18) => {
    k.add('box', 'window', cx, y, cz, pw, h, pd, glass);
    if (y < 1) k.solid(cx, cz, pw, pd);
  };
  if (outX) {
    for (const s of [-1, 1]) pane(ex, ez + (s * d) / 2, w, 0.3);
    const fx = ex + (sx * w) / 2;
    pane(fx, ez - d / 4 - 3, 0.3, d / 2 - 6);
    pane(fx, ez + d / 4 + 3, 0.3, d / 2 - 6);
    pane(fx, ez, 0.3, 12, 0.2 + DH, 18 - DH);
  } else {
    for (const s of [-1, 1]) pane(ex + (s * w) / 2, ez, 0.3, d);
    const fz = ez + (sz * d) / 2;
    pane(ex - w / 4 - 4, fz, w / 2 - 8, 0.3);
    pane(ex + w / 4 + 4, fz, w / 2 - 8, 0.3);
    pane(ex, fz, 16, 0.3, 0.2 + DH, 18 - DH);
  }
  k.add('box', 'paving', ex, 0.2, ez, w, 0.1, d, '#efe9dc');
}

const SHOP_SIGNS = ['#ff5a5a', '#5ad1ff', '#ffd25a', '#a57bff', '#5aff9c', '#ff8ad1', '#ffffff'];

/**
 * Inside the mall: a polished floor; shopfronts lit room by room round the walls with signs above;
 * a gallery round the upper floor on white columns with glass railings; a court in the middle with
 * a fountain, palms in planters, benches, kiosks and escalators; light strips in the ceiling; and
 * shoppers.
 */
function mallInterior(k: Kit, x: number, z: number, W: number, D: number, H: number, doors: { w: number[]; s: number[]; e: number[] }) {
  const r = rng(77);
  const t = 2;
  const prevMix = k.mix;
  k.mix = 'mall';
  void H; // the interior ceiling stands well below the roof
  const iw = W - 2 * t;
  const id = D - 2 * t;
  // the floor stands 0.9 m up (the lake's end runs under the mall's footprint), a step up from
  // the doors; everything inside stands on it
  const fl = 0.9;
  k.add('box', 'paving', x, 0, z, iw, fl, id, '#efe9dc');
  k.floors.push({ x, z, w: iw, d: id, y: fl });
  for (let a = -iw / 2 + 10; a < iw / 2; a += 20) k.add('box', 'paving', x + a, fl + 0.01, z, 0.4, 0.02, id, '#d8cfbd');
  // shopfronts round the walls, ground floor and gallery
  const front = (face: 'n' | 's' | 'e' | 'w') => {
    const alongX = face === 'n' || face === 's';
    const len = alongX ? iw : id;
    const c = alongX ? x : z;
    const off = face === 'n' ? z - id / 2 + 0.08 : face === 's' ? z + id / 2 - 0.08 : face === 'w' ? x - iw / 2 + 0.08 : x + iw / 2 - 0.08;
    const gap = face === 'n' ? null : doors[face];
    for (let a = c - len / 2 + 6; a < c + len / 2 - 4; a += 9) {
      if (gap && a > gap[0] - 5 && a < gap[1] + 5) continue;
      for (const [y, h] of [
        [1, 3.6],
        [9.6, 3.8],
      ] as const) {
        const px = alongX ? a : off;
        const pz = alongX ? off : a;
        k.add('box', 'window', px, y, pz, alongX ? 7.4 : 0.12, h, alongX ? 0.12 : 7.4, ['#ffe6bc', '#fff2dc', '#ffd8a0', '#e8f2ff'][Math.floor(r() * 4)]);
        k.add('box', 'glow', px, y + h + 0.3, pz, alongX ? 5 : 0.14, 0.6, alongX ? 0.14 : 5, SHOP_SIGNS[Math.floor(r() * SHOP_SIGNS.length)]);
      }
    }
  };
  for (const f of ['n', 's', 'e', 'w'] as const) front(f);
  // the upper gallery: a white slab round the walls on columns, glass railing on its inner edge
  const g = 12;
  const gy = 8.8;
  for (const s of [-1, 1]) {
    k.add('box', 'white', x, gy, z + s * (id / 2 - g / 2), iw, 0.5, g, '#f8f6f2');
    k.add('box', 'white', x + s * (iw / 2 - g / 2), gy, z, g, 0.5, id - 2 * g, '#f8f6f2');
    k.add('box', 'railing', x, gy + 0.5, z + s * (id / 2 - g), iw - 2 * g, 1.1, 0.06, '#d8ecf2');
    k.add('box', 'railing', x + s * (iw / 2 - g), gy + 0.5, z, 0.06, 1.1, id - 2 * g, '#d8ecf2');
    k.add('box', 'white', x, gy + 1.6, z + s * (id / 2 - g), iw - 2 * g, 0.08, 0.12, WHITE);
    k.add('box', 'white', x + s * (iw / 2 - g), gy + 1.6, z, 0.12, 0.08, id - 2 * g, WHITE);
    // (no column in front of a door)
    const clearOf = (v: number, d: number[]) => v < d[0] - 4 || v > d[1] + 4;
    for (let a = -iw / 2 + g; a <= iw / 2 - g; a += 12) {
      if (s > 0 && !clearOf(x + a, doors.s)) continue;
      k.add('cyl', 'white', x + a, fl, z + s * (id / 2 - g), 0.9, gy - fl, 0.9, '#f8f6f2');
      k.solidRound(x + a, z + s * (id / 2 - g), 0.5);
    }
    for (let a = -id / 2 + g + 12; a <= id / 2 - g - 12; a += 12) {
      if (!clearOf(z + a, s < 0 ? doors.w : doors.e)) continue;
      k.add('cyl', 'white', x + s * (iw / 2 - g), fl, z + a, 0.9, gy - fl, 0.9, '#f8f6f2');
      k.solidRound(x + s * (iw / 2 - g), z + a, 0.5);
    }
    k.add('box', 'glow', x, gy - 0.05, z + s * (id / 2 - g / 2), iw - 4, 0.05, 0.6, '#fff1d6');
  }
  // light strips in the ceiling
  // coffers in the ceiling over the court
  for (let a = -60; a <= 60; a += 20)
    for (let b = -40; b <= 40; b += 20) {
      k.add('box', 'white', x + a, 17.9, z + b, 18, 0.6, 18, '#ece8e0');
      k.add('box', 'glow', x + a, 17.85, z + b, 12, 0.05, 12, '#fbf6ec');
    }
  // light panels over the shop aisles all round
  for (let a = -iw / 2 + 8; a < iw / 2 - 4; a += 10)
    for (const s of [-1, 1]) k.add('box', 'glow', x + a, 18.45, z + s * (id / 2 - 20), 6, 0.05, 3, '#fbf6ec');
  // the court: a fountain, planters with palms, benches, kiosks, escalators
  const fz = z + 10;
  k.add('cyl', 'white', x, fl, fz, 16, 0.7, 16, WHITE);
  k.add('cyl', 'water', x, fl + 0.3, fz, 15, 0.45, 15, '#43c3e6');
  k.add('cyl', 'white', x, fl, fz, 2.4, 2.4, 2.4, WHITE);
  for (let q = 0; q < 12; q++) {
    const a = (q / 12) * Math.PI * 2;
    k.add('cone', 'glow', x + Math.sin(a) * 4.5, fl + 0.7, fz + Math.cos(a) * 4.5, 0.35, 3 + (q % 3), 0.35, '#e8f6ff');
  }
  k.add('cone', 'glow', x, fl + 2.4, fz, 0.6, 6, 0.6, '#e8f6ff');
  k.solidRound(x, fz, 8);
  for (const [ox, oz] of [
    [-40, -30],
    [40, -30],
    [-40, 40],
    [40, 40],
    [-80, 5],
    [80, 5],
  ]) {
    k.add('box', 'white', x + ox, fl, z + oz, 3, 1, 3, WHITE);
    palm(k, x + ox, fl + 1, z + oz, 7, r);
    k.solidRound(x + ox, z + oz, 1.8);
    for (const s of [-1, 1]) {
      k.add('box', 'stone', x + ox + s * 4, fl, z + oz, 0.8, 0.45, 2.6, '#d8cfbd');
      k.add('box', 'trunk', x + ox + s * 4, fl + 0.45, z + oz, 0.8, 0.08, 2.6, '#8a6a4a');
    }
  }
  for (const [ox, oz] of [
    [-20, -20],
    [20, -20],
    [-60, 30],
    [60, 30],
  ]) {
    k.add('box', 'trunk', x + ox, fl, z + oz, 3.2, 1.1, 2.2, '#6a4a30');
    k.add('box', 'glow', x + ox, fl + 2.4, z + oz, 3.6, 0.4, 2.6, SHOP_SIGNS[Math.floor(r() * SHOP_SIGNS.length)]);
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.add('cyl', 'metal', x + ox + s * 1.5, fl + 1.1, z + oz + q * 1, 0.08, 1.3, 0.08, '#c0c4c8');
    k.add('box', 'white', x + ox, fl + 2.4, z + oz, 3.8, 0.2, 2.8, WHITE);
    k.solid(x + ox, z + oz, 3.2, 2.2);
  }
  // escalators up to the gallery on both long sides of the court
  for (const s of [-1, 1]) {
    const ex = x + s * 30;
    const ez = z + id / 2 - g - 9;
    const run = 15;
    const tilt = Math.atan2(gy - fl, run);
    k.add('box', 'metal', ex, fl + (gy - fl) / 2 - Math.sin(tilt) * 0.3, ez, 2, 0.6, Math.hypot(run, gy - fl), '#b8bcc2', 0, tilt);
    for (const q of [-1, 1]) k.add('box', 'railing', ex + q * 1.05, fl + 0.7 + (gy - fl) / 2, ez, 0.06, 1, Math.hypot(run, gy - fl), '#d8ecf2', 0, tilt);
    k.solid(ex, ez, 2.4, run);
  }
  // shoppers
  for (let i = 0; i < 90; i++) {
    const px = x + (r() - 0.5) * (iw - 30);
    const pz = z + (r() - 0.5) * (id - 30);
    if (Math.hypot(px - x, pz - fz) < 9) continue;
    person(k, px, fl + 0.05, pz, r);
  }
  k.mix = prevMix;
}

/** The souk's walls: a back wall, end walls, the arcade front with doorways (in place of the block). */
function soukShell(k: Kit, x: number, z: number, W: number, D: number, doorway: (i: number) => boolean) {
  const col = '#e2c79c';
  const t = 1.5;
  k.add('box', 'sand', x, 0.2, z + D / 2 - t / 2, W, 12, t, col);
  k.solid(x, z + D / 2 - t / 2, W, t);
  for (const s of [-1, 1]) {
    k.add('box', 'sand', x + s * (W / 2 - t / 2), 0.2, z, t, 12, D, col);
    k.solid(x + s * (W / 2 - t / 2), z, t, D);
  }
  // the front: piers between the doorways up to the arch heads, a solid band above
  const fz = z - D / 2 + t / 2;
  let from = x - W / 2;
  let i = 0;
  for (let a = -W / 2 + 4; a < W / 2 - 2; a += 5, i++) {
    if (!doorway(i)) continue;
    const d0 = x + a - 1.3;
    const d1 = x + a + 1.3;
    k.add('box', 'sand', (from + d0) / 2, 0.2, fz, d0 - from, 5.4, t, col);
    k.solid((from + d0) / 2, fz, d0 - from, t);
    k.add('hemi', 'sand', x + a, 4.2, fz, 2.6, 2.4, t, col);
    from = d1;
  }
  k.add('box', 'sand', (from + x + W / 2) / 2, 0.2, fz, x + W / 2 - from, 5.4, t, col);
  k.solid((from + x + W / 2) / 2, fz, x + W / 2 - from, t);
  k.add('box', 'sand', x, 5.6, fz, W, 6.6, t, col);
  k.add('box', 'sand', x, 11.6, z, W - 2 * t, 0.6, D - 2 * t, '#d9bc8e');
}

/**
 * Inside the souk: a covered street of stalls under lanterns: counters piled with goods under
 * striped awnings along the back wall, carpets hung above them, spice sacks and brass lamps, and
 * people browsing.
 */
function soukInterior(k: Kit, x: number, z: number, W: number, D: number, doorway: (i: number) => boolean) {
  const r = rng(91);
  const back = z + D / 2 - 1.5;
  k.add('box', 'paving', x, 0.2, z, W - 3, 0.1, D - 3, '#cdb48a');
  const goods = ['#c8562e', '#e8a030', '#7a3a1a', '#d8c060', '#3a7a4a', '#a83a5a', '#e8e0c8'];
  for (let a = -W / 2 + 6; a < W / 2 - 6; a += 6) {
    const sx = x + a;
    const sz = back - 2.4;
    k.add('box', 'trunk', sx, 0.2, sz, 4.6, 1, 1.8, '#7a5232');
    for (let q = 0; q < 6; q++) k.add('box', 'figure', sx - 1.8 + (q % 3) * 1.8, 1.2, sz - 0.4 + Math.floor(q / 3) * 0.7, 1.2, 0.3 + r() * 0.3, 0.5, goods[Math.floor(r() * goods.length)]);
    // a striped awning
    for (let q = 0; q < 4; q++) k.add('box', 'figure', sx - 1.8 + q * 1.2, 3.1, sz - 0.6, 1.2, 0.08, 2.6, q % 2 ? '#f4ead6' : ['#b0202a', '#1e5c8e', '#2f6f3f'][Math.floor(a / 6 + 50) % 3], 0, -0.25);
    // a carpet hung on the back wall above the stall
    k.add('box', 'figure', sx, 4, back - 0.08, 3.4, 4.5, 0.06, ['#8a1a22', '#1a3a6a', '#6a4a1a', '#4a1a5a'][Math.floor(r() * 4)]);
    k.add('box', 'gold', sx, 4.2, back - 0.12, 3, 0.15, 0.06, '#d8b25a');
    // spice sacks in front
    for (let q = 0; q < 3; q++) k.add('cyl', 'figure', sx - 1.2 + q * 1.2, 0.2, sz - 1.6, 0.7, 0.7, 0.7, goods[Math.floor(r() * goods.length)]);
  }
  k.solid(x, back - 2.4, W - 6, 3.2);
  // lanterns down the middle
  for (let a = -W / 2 + 5; a < W / 2 - 4; a += 7) {
    k.add('cyl', 'metal', x + a, 9, z - 2, 0.04, 2.6, 0.04, '#5a4a3a');
    k.add('oct', 'gold', x + a, 8.2, z - 2, 0.7, 0.9, 0.7, '#d8b25a');
    k.add('sphere', 'glow', x + a, 8.65, z - 2, 0.5, 0.6, 0.5, '#ffb860');
  }
  // a warm light strip along the ceiling of the street
  k.add('box', 'glow', x, 11.5, z - 2, W - 8, 0.05, 1.2, '#ffd9a0');
  // people browsing
  const prevMix = k.mix;
  k.mix = 'souk';
  for (let i = 0; i < 45; i++) person(k, x + (r() - 0.5) * (W - 12), 0.3, z - 6 + r() * 6, r);
  k.mix = prevMix;
  void doorway;
}

/**
 * The Needle's lobby and viewing deck: a glass lobby on the side facing the lake with lift doors
 * in the core; and up at 360 m a deck all round the core, between the wings, with a glass railing,
 * lights and telescopes. The lift takes you up and back down.
 */
function needleLobbyAndDeck(k: Kit, x: number, z: number) {
  // the lobby: glass walls, a door in the outer side, a white roof, a stone floor
  const z0 = z + 12;
  const z1 = z + 26;
  const glass = '#e8f2ff';
  for (const s of [-1, 1]) {
    k.add('box', 'window', x + s * 7, 0.2, (z0 + z1) / 2, 0.3, 6, z1 - z0, glass);
    k.solid(x + s * 7, (z0 + z1) / 2, 0.3, z1 - z0);
    k.add('box', 'window', x + s * 4.6, 0.2, z1, 4.8, 6, 0.3, glass);
    k.solid(x + s * 4.6, z1, 4.8, 0.3);
  }
  k.add('box', 'window', x, 3.8, z1, 4.4, 2.4, 0.3, glass);
  k.add('box', 'white', x, 6.2, (z0 + z1) / 2, 15, 0.5, z1 - z0 + 1, WHITE);
  k.add('box', 'glow', x, 6.15, (z0 + z1) / 2, 13, 0.05, z1 - z0 - 1, '#fff1d6');
  k.add('box', 'stone', x, 0.2, (z0 + z1) / 2, 14, 0.1, z1 - z0, '#e2dccf');
  // the lift doors in the core, ground and deck
  const deckY = 360;
  for (const y of [0.2, deckY]) {
    k.add('box', 'metal', x, y, z + 12.3, 3.2, 3.4, 0.4, '#c0c8d0');
    k.add('box', 'glow', x, y + 0.1, z + 12.52, 2.4, 3, 0.05, '#9ac4ff');
    k.add('box', 'glow', x, y + 3.6, z + 12.52, 1.6, 0.3, 0.05, '#ffffff');
  }
  // the deck: a ring slab round the core, a glass railing, lights, telescopes
  k.add('cyl', 'white', x, deckY - 0.8, z, 48, 0.8, 48, '#eef2f6');
  for (let q = 0; q < 36; q++) {
    const a = (q / 36) * Math.PI * 2;
    const rx = x + Math.sin(a) * 23.6;
    const rz = z + Math.cos(a) * 23.6;
    k.add('box', 'railing', rx, deckY, rz, 4.2, 1.2, 0.06, '#d8ecf2', a + Math.PI / 2);
    k.add('box', 'white', rx, deckY + 1.2, rz, 4.2, 0.08, 0.14, WHITE, a + Math.PI / 2);
    if (q % 3 === 0) k.add('box', 'glow', x + Math.sin(a) * 23.2, deckY + 0.05, z + Math.cos(a) * 23.2, 0.5, 0.08, 0.5, '#fff0d0');
  }
  for (const a of [Math.PI * 1.15, Math.PI * 0.85, Math.PI * 1.85, Math.PI * 0.15]) {
    const tx = x + Math.sin(a) * 21.5;
    const tz = z + Math.cos(a) * 21.5;
    k.add('cyl', 'metal', tx, deckY, tz, 0.15, 1.2, 0.15, '#5a6068');
    k.add('cyl', 'metal', tx, deckY + 1.2, tz, 0.35, 0.8, 0.35, '#3a4048', a);
  }
  k.decks.push({ x, z, r0: 12.5, r1: 23.2, y: deckY });
  // the wings pass through the deck: they block you up there as at the foot of the tower
  const wings = [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 + (4 * Math.PI) / 3];
  for (const a of wings) for (const rr of [14, 18.5, 23]) k.solidRound(x + Math.cos(a) * rr, z - Math.sin(a) * rr, 8.7);
  k.lifts.push({ a: { x, y: 0.2, z: z + 14.2 }, b: { x, y: deckY, z: z + 17, yaw: 0 }, back: { x, z: z + 17.5, yaw: 0 } });
}
