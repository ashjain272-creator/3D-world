import { type Kit, type Mat, type Shape, rng } from './kit';

/**
 * Places to eat and to buy a car, built on empty lots of the downtown street grid (the game only):
 *
 * - a prestige showroom of supercars and limousines on turntables, glass on three sides, with
 *   sales desks, a lounge and a coffee bar; a mainstream dealer with its forecourt of cars for
 *   sale and a service reception; and a used-car lot under bunting with a cabin office;
 * - a fine-dining restaurant (white tablecloths, plated courses, candles, chandeliers, a bar, a
 *   grand piano, an open kitchen with its pass; waiters in waistcoats and bow ties carrying
 *   plates between the pass and the tables, a doorman at the canopy, a terrace); a neighbourhood
 *   bistro under a striped awning (black-aproned waiters, pastries at the counter, pizzas and
 *   burgers); and a chrome roadside diner (booths, a counter with stools, a cook at the hatch);
 * - a hotel with a double-height lobby: reception, a chandelier, a lounge, a porte-cochère with
 *   doormen and a bellhop's trolley.
 *
 * Each faces +z (the street on the lot's south side), centred on (x, z). Everything inside
 * stands on a raised floor; walls block movement and leave a doorway.
 */

export type Spec = { k: Kit; x: number; z: number; mix: string };

export const FL = 0.35; // floor top

export function at(s: Spec) {
  const { k, x, z } = s;
  let n = 0;
  const add = (shape: Shape, mat: Mat, dx: number, y: number, dz: number, sx: number, sy: number, sz: number, c: string, yaw = 0) => k.add(shape, mat, x + dx, y, z + dz, sx, sy, sz, c, yaw);
  const human = (dx: number, dz: number, yaw: number, role: string, sit = false, y = FL) => {
    n++;
    k.humans?.push({ x: x + dx, y, z: z + dz, yaw, mix: s.mix, role, seed: Math.round((x + dx) * 977 + (z + dz) * 131 + n * 7), sit });
  };
  const walk = (path: [number, number][], role: string, speed = 1.0, tray = false) => {
    n++;
    k.walkers?.push({ path: path.map(([a, b]) => [x + a, z + b] as [number, number]), y: FL, mix: s.mix, role, seed: Math.round(x * 31 + z * 17 + n * 7919), speed, tray });
  };
  const car = (dx: number, dz: number, yaw: number, kind: string, color: string, show = false, y = FL) => k.cars?.push({ x: x + dx, y, z: z + dz, yaw, area: s.mix, seed: Math.round((x + dx) * 13 + (z + dz) * 7), kind, color, show });
  const solid = (dx: number, dz: number, w: number, d: number) => k.solid(x + dx, z + dz, w, d);
  const round = (dx: number, dz: number, r: number) => k.solidRound(x + dx, z + dz, r);
  return { add, human, walk, car, solid, round };
}

/** A room: floor, four walls (glass or solid) with a doorway in the front (+z) wall, roof. */
export function room(s: Spec, w: number, d: number, h: number, o: { floor: string; glass: ('n' | 's' | 'e' | 'w')[]; wall: string; roof: string; door: number; fascia?: { mat: Mat; c: string }; ceiling?: string }) {
  const { add, solid } = at(s);
  add('box', 'plinth', 0, 0.2, 0, w, FL - 0.2, d, o.floor);
  s.k.floors.push({ x: s.x, z: s.z, w, d, y: FL });
  const t = 0.3;
  const side = (face: 'n' | 's' | 'e' | 'w') => {
    const alongX = face === 'n' || face === 's';
    const len = alongX ? w : d;
    const off = face === 'n' ? -d / 2 : face === 's' ? d / 2 : face === 'w' ? -w / 2 : w / 2;
    const glass = o.glass.includes(face);
    const segs: [number, number][] = face === 's' ? [[-len / 2, -o.door / 2], [o.door / 2, len / 2]] : [[-len / 2, len / 2]];
    for (const [a, b] of segs) {
      const c = (a + b) / 2;
      const L = b - a;
      const px = alongX ? c : off;
      const pz = alongX ? off : c;
      if (glass) {
        add('box', 'railing', px, FL, pz, alongX ? L : 0.08, h - FL, alongX ? 0.08 : L, '#cfe4ee');
        // mullions every 3 m, a sill and a head
        for (let m = a; m <= b + 0.01; m += Math.max(1, L / Math.max(1, Math.round(L / 3))))
          add('box', 'metal', alongX ? m : off, FL, alongX ? off : m, 0.1, h - FL, 0.1, '#3a3e44');
        add('box', 'metal', px, FL, pz, alongX ? L : 0.16, 0.12, alongX ? 0.16 : L, '#3a3e44');
      } else add('box', 'wall', px, 0.2, pz, alongX ? L : t, h - 0.2, alongX ? t : L, o.wall);
      solid(px, pz, alongX ? L : 0.4, alongX ? 0.4 : L);
    }
  };
  for (const f of ['n', 's', 'e', 'w'] as const) side(f);
  // the roof, with a deep fascia; inside, a lit ceiling (so the room glows through its windows after dark)
  add('box', 'white', 0, h, 0, w + 0.8, 0.5, d + 0.8, o.roof);
  if (o.ceiling) add('box', 'glow', 0, h - 0.03, 0, w - 0.4, 0.02, d - 0.4, o.ceiling);
  if (o.fascia) {
    add('box', o.fascia.mat, 0, h - 0.05, d / 2 + 0.42, w + 0.84, 0.6, 0.06, o.fascia.c);
    add('box', o.fascia.mat, 0, h - 0.05, -d / 2 - 0.42, w + 0.84, 0.6, 0.06, o.fascia.c);
    add('box', o.fascia.mat, w / 2 + 0.42, h - 0.05, 0, 0.06, 0.6, d + 0.84, o.fascia.c);
    add('box', o.fascia.mat, -w / 2 - 0.42, h - 0.05, 0, 0.06, 0.6, d + 0.84, o.fascia.c);
  }
}

/** A sign of glowing letters: a dark panel with a lit band (`text` only sets its length). */
export function sign(s: Spec, dx: number, y: number, dz: number, len: number, c: string, back = '#16171a', yaw = 0) {
  const { add } = at(s);
  add('box', 'charcoal', dx, y, dz, len + 0.6, 1.1, 0.12, back, yaw);
  // letters: short lit blocks with gaps, as a name reads from a distance
  const r = rng(Math.round(len * 100 + dx * 7));
  let a = -len / 2;
  while (a < len / 2 - 0.2) {
    const lw = 0.25 + r() * 0.35;
    const px = a + lw / 2;
    add('box', 'glow', dx + Math.cos(yaw) * px, y + 0.25, dz - Math.sin(yaw) * px, lw, 0.6, 0.06, c, yaw);
    a += lw + 0.12 + (r() < 0.15 ? 0.3 : 0);
  }
}

// ── plated food ──────────────────────────────────────────────────────────────────────────

/** A plate and what is on it, `kind` choosing the dish; centred at (px, y, pz). */
export function dish(s: Spec, px: number, y: number, pz: number, kind: number, fine: boolean) {
  const { add } = at(s);
  add('cyl', 'white', px, y, pz, fine ? 0.3 : 0.26, 0.02, fine ? 0.3 : 0.26, '#fbfbf8');
  if (fine) add('cyl', 'white', px, y + 0.004, pz, 0.31, 0.012, 0.31, '#e8e2d6');
  const t = y + 0.02;
  switch (kind % 6) {
    case 0: // steak, greens, a swoosh of jus
      add('box', 'trunk', px, t, pz, 0.11, 0.035, 0.08, '#5a2a1a', 0.4);
      add('sphere', 'leaf', px + 0.06, t + 0.015, pz + 0.04, 0.05, 0.04, 0.05, '#4a8a2a');
      add('cyl', 'paint', px - 0.05, t, pz - 0.03, 0.09, 0.004, 0.03, '#6a1a10');
      add('cyl', 'white', px - 0.06, t, pz + 0.05, 0.05, 0.02, 0.05, '#f0e0b0');
      break;
    case 1: // pasta with a basil leaf
      add('hemi', 'white', px, t, pz, 0.15, 0.06, 0.15, '#f0c860');
      add('sphere', 'leaf', px + 0.02, t + 0.05, pz, 0.03, 0.01, 0.025, '#2a7a2a');
      add('sphere', 'paint', px - 0.03, t + 0.04, pz + 0.02, 0.03, 0.02, 0.03, '#c8301a');
      break;
    case 2: // fish, lemon, asparagus
      add('box', 'white', px, t, pz, 0.14, 0.03, 0.07, '#f2e6d6', -0.3);
      add('sphere', 'paint', px + 0.08, t + 0.01, pz - 0.03, 0.035, 0.02, 0.035, '#f0d020');
      for (let i = 0; i < 3; i++) add('box', 'leaf', px - 0.02 + i * 0.02, t, pz + 0.06, 0.012, 0.012, 0.12, '#5a9a3a', 0.2);
      break;
    case 3: // salad
      add('hemi', 'leaf', px, t, pz, 0.15, 0.07, 0.15, '#6ab040');
      add('sphere', 'paint', px + 0.03, t + 0.05, pz - 0.02, 0.03, 0.03, 0.03, '#d8301a');
      add('sphere', 'paint', px - 0.04, t + 0.05, pz + 0.01, 0.025, 0.025, 0.025, '#f4f0e0');
      break;
    case 4: // chocolate cake with a berry
      add('cyl', 'trunk', px, t, pz, 0.09, 0.06, 0.09, '#3a1a10');
      add('cyl', 'white', px, t + 0.06, pz, 0.09, 0.006, 0.09, '#5a2a18');
      add('sphere', 'paint', px, t + 0.075, pz, 0.025, 0.025, 0.025, '#b0102a');
      add('cyl', 'paint', px + 0.06, t, pz + 0.06, 0.06, 0.003, 0.02, '#f4e8d0');
      break;
    default: // risotto with shavings
      add('cyl', 'white', px, t, pz, 0.16, 0.025, 0.16, '#efe0b0');
      for (let i = 0; i < 4; i++) add('box', 'white', px + Math.cos(i * 1.6) * 0.04, t + 0.025, pz + Math.sin(i * 1.6) * 0.04, 0.03, 0.004, 0.015, '#f8f2dc', i);
  }
}

/** A wine glass (and, half the time, wine in it). */
export function glass(s: Spec, px: number, y: number, pz: number, red: boolean) {
  const { add } = at(s);
  add('cyl', 'railing', px, y, pz, 0.05, 0.002, 0.05, '#e8f4f8');
  add('cyl', 'railing', px, y, pz, 0.008, 0.1, 0.008, '#e8f4f8');
  add('cyl', 'railing', px, y + 0.1, pz, 0.075, 0.09, 0.075, '#e8f4f8');
  if (red) add('cyl', 'paint', px, y + 0.11, pz, 0.06, 0.03, 0.06, '#5a0a18');
}

/** A chandelier: a gold ring of lit globes in two tiers on a rod. */
export function chandelier(s: Spec, cx: number, cz: number, top: number, size: number) {
  const { add } = at(s);
  const y = top - 1.3 * size;
  add('cyl', 'metal', cx, y, cz, 0.04, top - y, 0.04, '#b89a50');
  for (const [r, dy, n] of [
    [0.7 * size, 0, 10],
    [0.42 * size, 0.35 * size, 7],
  ] as const) {
    add('cyl', 'gold', cx, y + dy, cz, r * 2, 0.05, r * 2, '#c8a050');
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      add('sphere', 'glow', cx + Math.cos(a) * r, y + dy + 0.12, cz + Math.sin(a) * r, 0.12 * size, 0.16 * size, 0.12 * size, '#ffe2a8');
    }
  }
  add('sphere', 'glow', cx, y - 0.15, cz, 0.22 * size, 0.3 * size, 0.22 * size, '#fff0c8');
}

/** A potted plant: a planter and a clipped shrub (or a slim tree). */
export function plant(s: Spec, cx: number, cz: number, tall: boolean, pot = '#2a2a2e') {
  const { add } = at(s);
  add('cyl', 'charcoal', cx, FL, cz, 0.6, 0.6, 0.6, pot);
  if (tall) {
    add('cyl', 'trunk', cx, FL + 0.6, cz, 0.06, 1.2, 0.06, '#5b4636');
    add('sphere', 'leaf', cx, FL + 2.0, cz, 0.9, 1.1, 0.9, '#3e7a32');
  } else add('sphere', 'leaf', cx, FL + 0.95, cz, 0.75, 0.75, 0.75, '#4a8a3a');
}

/** A hotel: a tower over a double-height lobby with reception, a chandelier and a lounge. */
export function hotel(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'downtown' };
  const { add, human, walk, car } = at(s);
  const r = rng(9707);
  const W = 34;
  const D = 24;
  const H = 8.4;
  const b: Spec = { k, x, z: z - 6, mix: 'downtown' };
  room(b, W, D, H, { floor: '#efe8de', glass: ['s'], wall: '#e8e0d4', roof: '#e8e0d4', door: 4, fascia: { mat: 'gold', c: '#c8a050' } , ceiling: '#bcae94' });
  const B = at(b);
  // the tower above: bands of glass between white floor plates, a lit crown
  const floors = 16;
  for (let f = 0; f < floors; f++) {
    const y = H + 0.5 + f * 3.4;
    add('box', 'glass', 0, y, -6, W - 2, 3.0, D - 2, '#7aa6c8');
    add('box', 'white', 0, y + 3.0, -6, W - 1.4, 0.4, D - 1.4, '#f4f0e8');
  }
  add('box', 'glow', 0, H + 0.5 + floors * 3.4 + 0.2, -6, W - 2, 0.3, D - 2, '#ffe0a0');
  sign(s, 0, H + 0.5 + floors * 3.4 - 1.2, -6 + D / 2 - 0.6, 12, '#ffe0a0', '#1a1410');
  // marble floor bands, columns, the reception desk with its backlit wall
  for (let a = -W / 2 + 3; a < W / 2; a += 6) B.add('box', 'paint', a, FL + 0.003, 0, 0.3, 0.004, D, '#c8b8a0');
  for (const cx of [-10, -4, 4, 10]) {
    B.add('cyl', 'stone', cx, FL, 3, 0.9, H - FL, 0.9, '#f4ede0');
    B.round(cx, 3, 0.5);
  }
  B.add('box', 'stone', 0, FL, -8.5, 10, 1.1, 1.0, '#3a3430');
  B.add('box', 'gold', 0, FL + 1.1, -8.5, 10.1, 0.05, 1.05, '#c8a050');
  B.add('box', 'glow', 0, 2.5, -D / 2 + 0.2, 12, 3.6, 0.05, '#ffe2b0');
  B.solid(0, -8.5, 10.2, 1.2);
  for (const cx of [-3, 0, 3]) B.human(cx, -9.5, 0, 'sales');
  B.human(-1.5, -7.4, Math.PI, 'business');
  B.human(2.2, -7.3, Math.PI, 'smart');
  // the great chandelier and a round ottoman under it
  chandelier(b, 0, 0, H, 2.2);
  B.add('cyl', 'figure', 0, FL, 0, 3.6, 0.45, 3.6, '#5a1a24');
  B.add('cyl', 'leaf', 0, FL + 0.45, 0, 1.0, 0.9, 1.0, '#3e7a32');
  B.round(0, 0, 1.9);
  B.human(1.6, 0.8, 1.1, 'smart', true);
  B.human(-1.4, -1.0, -2.2, 'business', true);
  // the lounge: armchairs round low tables, a lobby bar with a waiter
  for (const [cx, cz] of [
    [-12, -3],
    [12, -3],
    [-12, 6],
    [12, 6],
  ]) {
    B.add('box', 'plinth', cx, FL, cz, 1.2, 0.4, 1.2, '#1c1d20');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const ax = cx + Math.sin(a) * 1.5;
      const az = cz + Math.cos(a) * 1.5;
      B.add('box', 'figure', ax, FL, az, 0.85, 0.45, 0.85, '#c8b8a0', a);
      B.add('box', 'figure', ax + Math.sin(a) * 0.38, FL + 0.45, az + Math.cos(a) * 0.38, 0.85, 0.5, 0.15, '#c8b8a0', a);
      if (r() < 0.6) B.human(ax, az, a + Math.PI, ['business', 'smart'][Math.floor(r() * 2)], true);
    }
    B.add('cyl', 'white', cx, FL + 0.4, cz, 0.1, 0.1, 0.1, '#fbfbf8');
    B.solid(cx, cz, 1.4, 1.4);
  }
  B.add('box', 'stone', 15.5, FL, -8, 1.0, 1.08, 6, '#2a2420');
  B.add('box', 'glow', 16.8, 1.6, -8, 0.04, 2.0, 5.5, '#ffcc88');
  B.solid(15.5, -8, 1.2, 6.2);
  B.human(16.3, -8, -Math.PI / 2, 'waiterFine');
  // lifts at the back
  for (const cx of [-14, -11]) {
    B.add('box', 'metal', cx, FL, -D / 2 + 0.2, 2, 2.6, 0.08, '#b8a070');
    B.add('box', 'glow', cx, 3.2, -D / 2 + 0.2, 0.6, 0.15, 0.06, '#ffe0a0');
  }
  for (const [px, pz] of [
    [-16, 10.5],
    [16, 10.5],
    [-16, -10.5],
    [-6, -10.5],
  ])
    plant(b, px, pz, true, '#c8a050');
  B.walk([[0, 10], [-2, 6.5], [-7, 6.5], [-7, -6]], 'business', 0.8);
  B.walk([[6, 10], [6, -5]], 'smart', 0.7);
  B.walk([[-12, -5.5], [12, -5.5]], 'waiterFine', 0.8);
  // the porte-cochère: a canopy on columns over the drop-off, doormen, the bellhop's trolley
  add('box', 'white', 0, 5.6, 12.5, 16, 0.6, 9, '#f4f0e8');
  add('box', 'gold', 0, 5.5, 12.5, 16.1, 0.12, 9.1, '#c8a050');
  for (let a = -6; a <= 6; a += 1.5) add('cyl', 'glow', a, 5.48, 12.5, 0.2, 0.03, 0.2, '#ffe8c0');
  for (const cx of [-7.5, 7.5]) for (const cz of [9, 16]) add('cyl', 'stone', cx, 0.2, cz, 0.6, 5.4, 0.6, '#f4ede0');
  add('box', 'paint', 0, 0.21, 9, 4, 0.02, 3, '#7a1020');
  human(-2.6, 7.4, Math.PI, 'doorman');
  human(2.6, 7.4, Math.PI, 'doorman');
  add('box', 'gold', 4.5, 0.4, 8, 1.0, 0.04, 0.6, '#c8a050');
  for (const [hx, hz] of [
    [4.05, 7.75],
    [4.95, 7.75],
    [4.05, 8.25],
    [4.95, 8.25],
  ])
    add('cyl', 'gold', hx, 0.4, hz, 0.04, 1.6, 0.04, '#c8a050');
  add('box', 'gold', 4.5, 2.0, 8, 1.0, 0.04, 0.04, '#c8a050');
  for (let i = 0; i < 3; i++) add('box', 'charcoal', 4.5, 0.45 + i * 0.4, 8, 0.75, 0.38, 0.45, ['#2a2a2e', '#7a2a1a', '#1e3a5a'][i]);
  human(5.6, 8.6, -2.6, 'doorman');
  car(-3.5, 12.5, 0, 'luxSedan', '#08090b', false, 0.2);
  car(4.5, 13.5, Math.PI, 'luxSuv', '#f6f4ee', false, 0.2);
  human(-1.6, 11.2, Math.PI / 2, 'business');
  walk([[-1.2, 11.5], [-1.2, 7.8]], 'business', 0.6);
}
