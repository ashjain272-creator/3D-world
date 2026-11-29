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

type Spec = { k: Kit; x: number; z: number; mix: string };

const FL = 0.35; // floor top

function at(s: Spec) {
  const { k, x, z } = s;
  let n = 0;
  const add = (shape: Shape, mat: Mat, dx: number, y: number, dz: number, sx: number, sy: number, sz: number, c: string, yaw = 0) => k.add(shape, mat, x + dx, y, z + dz, sx, sy, sz, c, yaw);
  const human = (dx: number, dz: number, yaw: number, role: string, sit = false, y = FL) => {
    n++;
    k.humans?.push({ x: x + dx, y, z: z + dz, yaw, mix: s.mix, role, seed: Math.round((x + dx) * 977 + (z + dz) * 131 + n * 7), sit });
  };
  const walk = (path: [number, number][], role: string, speed = 1.0) => {
    n++;
    k.walkers?.push({ path: path.map(([a, b]) => [x + a, z + b] as [number, number]), y: FL, mix: s.mix, role, seed: Math.round(x * 31 + z * 17 + n * 7919), speed });
  };
  const car = (dx: number, dz: number, yaw: number, kind: string, color: string, show = false, y = FL) => k.cars?.push({ x: x + dx, y, z: z + dz, yaw, area: s.mix, seed: Math.round((x + dx) * 13 + (z + dz) * 7), kind, color, show });
  const solid = (dx: number, dz: number, w: number, d: number) => k.solid(x + dx, z + dz, w, d);
  const round = (dx: number, dz: number, r: number) => k.solidRound(x + dx, z + dz, r);
  return { add, human, walk, car, solid, round };
}

/** A room: floor, four walls (glass or solid) with a doorway in the front (+z) wall, roof. */
function room(s: Spec, w: number, d: number, h: number, o: { floor: string; glass: ('n' | 's' | 'e' | 'w')[]; wall: string; roof: string; door: number; fascia?: { mat: Mat; c: string }; ceiling?: string }) {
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
function sign(s: Spec, dx: number, y: number, dz: number, len: number, c: string, back = '#16171a', yaw = 0) {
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
function dish(s: Spec, px: number, y: number, pz: number, kind: number, fine: boolean) {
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
function glass(s: Spec, px: number, y: number, pz: number, red: boolean) {
  const { add } = at(s);
  add('cyl', 'railing', px, y, pz, 0.05, 0.002, 0.05, '#e8f4f8');
  add('cyl', 'railing', px, y, pz, 0.008, 0.1, 0.008, '#e8f4f8');
  add('cyl', 'railing', px, y + 0.1, pz, 0.075, 0.09, 0.075, '#e8f4f8');
  if (red) add('cyl', 'paint', px, y + 0.11, pz, 0.06, 0.03, 0.06, '#5a0a18');
}

/**
 * A round table set for `seats`, a tablecloth to the floor, a chair at each place, a plate, a
 * glass and cutlery; diners at most places (seated, facing in).
 */
function roundTable(s: Spec, cx: number, cz: number, seats: number, r: () => number, o: { fine: boolean; cloth: string; chair: string; diners: string[]; rot?: number }) {
  const { add, human, round } = at(s);
  const R = seats > 2 ? 0.75 : 0.55;
  add('cyl', 'white', cx, FL, cz, R * 2, 0.76, R * 2, o.cloth);
  round(cx, cz, R + 0.1);
  if (o.fine) {
    // a candle and a little vase of flowers
    add('cyl', 'white', cx, FL + 0.76, cz, 0.04, 0.12, 0.04, '#f8f4e8');
    add('sphere', 'glow', cx, FL + 0.9, cz, 0.03, 0.05, 0.03, '#ffc870');
    add('cyl', 'railing', cx + 0.12, FL + 0.76, cz, 0.06, 0.12, 0.06, '#e0f0f4');
    add('sphere', 'paint', cx + 0.12, FL + 0.92, cz, 0.08, 0.06, 0.08, ['#e85a8a', '#f4f0e8', '#d82a3a'][Math.floor(r() * 3)]);
  }
  const rot = o.rot ?? 0;
  for (let i = 0; i < seats; i++) {
    const a = rot + (i / seats) * Math.PI * 2;
    const ux = Math.sin(a);
    const uz = Math.cos(a);
    const ch = R + 0.35;
    // a chair facing in: seat, back, legs as a block
    add('box', o.fine ? 'figure' : 'trunk', cx + ux * ch, FL, cz + uz * ch, 0.46, 0.45, 0.46, o.chair, a);
    add('box', o.fine ? 'figure' : 'trunk', cx + ux * (ch + 0.2), FL + 0.45, cz + uz * (ch + 0.2), 0.46, o.fine ? 0.62 : 0.45, 0.07, o.chair, a);
    // the place setting
    const pd = R - 0.22;
    dish(s, cx + ux * pd, FL + 0.76, cz + uz * pd, Math.floor(r() * 6), o.fine);
    add('box', 'metal', cx + ux * pd + uz * 0.2, FL + 0.765, cz + uz * pd - ux * 0.2, 0.02, 0.006, 0.18, '#c8ccd0', a);
    add('box', 'metal', cx + ux * pd - uz * 0.2, FL + 0.765, cz + uz * pd + ux * 0.2, 0.02, 0.006, 0.18, '#c8ccd0', a);
    if (o.fine) glass(s, cx + ux * (pd - 0.18) - uz * 0.16, FL + 0.76, cz + uz * (pd - 0.18) + ux * 0.16, r() < 0.6);
    else add('cyl', 'railing', cx + ux * (pd - 0.16) - uz * 0.15, FL + 0.76, cz + uz * (pd - 0.16) + ux * 0.15, 0.07, 0.12, 0.07, '#e0f0f4');
    if (r() < 0.8) human(cx + ux * (ch + 0.08), cz + uz * (ch + 0.08), a + Math.PI, o.diners[Math.floor(r() * o.diners.length)], true);
  }
}

/** A square café table (cloth to the floor) for two or four. */
function squareTable(s: Spec, cx: number, cz: number, seats: 2 | 4, r: () => number, o: { cloth: string; chair: string; diners: string[]; food: 'bistro' | 'diner' }) {
  const { add, human, solid } = at(s);
  const W = seats === 4 ? 1.1 : 0.8;
  add('box', 'white', cx, FL, cz, W, 0.76, W, o.cloth);
  add('box', 'white', cx, FL + 0.76, cz, W + 0.04, 0.01, W + 0.04, o.food === 'bistro' ? '#f4f0e6' : '#e8e4dc');
  solid(cx, cz, W + 0.2, W + 0.2);
  for (let i = 0; i < seats; i++) {
    const a = (i / seats) * Math.PI * 2 + (seats === 2 ? Math.PI / 2 : 0);
    const ux = Math.sin(a);
    const uz = Math.cos(a);
    const ch = W / 2 + 0.4;
    add('box', 'trunk', cx + ux * ch, FL, cz + uz * ch, 0.42, 0.45, 0.42, o.chair, a);
    add('box', 'trunk', cx + ux * (ch + 0.19), FL + 0.45, cz + uz * (ch + 0.19), 0.42, 0.45, 0.05, o.chair, a);
    const pd = W / 2 - 0.2;
    const px = cx + ux * pd;
    const pz = cz + uz * pd;
    const y = FL + 0.77;
    const kind = Math.floor(r() * 4);
    if (o.food === 'bistro' && kind === 0) {
      // a pizza on its board
      add('cyl', 'trunk', px, y, pz, 0.34, 0.015, 0.34, '#a87a4a');
      add('cyl', 'white', px, y + 0.015, pz, 0.3, 0.015, 0.3, '#e8b860');
      add('cyl', 'paint', px, y + 0.03, pz, 0.26, 0.004, 0.26, '#c8401a');
      for (let q = 0; q < 6; q++) add('cyl', 'paint', px + Math.cos(q) * 0.08, y + 0.034, pz + Math.sin(q) * 0.08, 0.04, 0.004, 0.04, q % 2 ? '#f4ecd0' : '#7a1a10');
    } else if (kind === 1 || o.food === 'diner') {
      // a burger and fries
      add('cyl', 'white', px, y, pz, 0.26, 0.015, 0.26, '#fbfbf8');
      add('hemi', 'trunk', px - 0.04, y + 0.06, pz, 0.12, 0.08, 0.12, '#c88a3a');
      add('cyl', 'trunk', px - 0.04, y + 0.045, pz, 0.12, 0.022, 0.12, '#4a2416');
      add('cyl', 'leaf', px - 0.04, y + 0.04, pz, 0.13, 0.006, 0.13, '#5aa03a');
      add('cyl', 'trunk', px - 0.04, y + 0.015, pz, 0.12, 0.025, 0.12, '#c88a3a');
      for (let q = 0; q < 7; q++) add('box', 'paint', px + 0.07 + (q % 3) * 0.015, y + 0.02, pz - 0.03 + q * 0.012, 0.012, 0.012, 0.08, '#f0c040', q * 0.5);
      if (o.food === 'diner') {
        // a milkshake
        add('cyl', 'railing', px + 0.12, y, pz + 0.12, 0.08, 0.18, 0.08, '#e8f4f8');
        add('cyl', 'paint', px + 0.12, y + 0.01, pz + 0.12, 0.07, 0.16, 0.07, ['#f4b8c8', '#f4ecd8', '#7a4a2a'][q0(r)]);
        add('sphere', 'white', px + 0.12, y + 0.19, pz + 0.12, 0.07, 0.04, 0.07, '#fbfbf8');
      }
    } else {
      dish(s, px, y, pz, kind === 2 ? 3 : 1, false);
      // coffee
      add('cyl', 'white', px + ux * 0.0 - uz * 0.18, y, pz + ux * 0.18, 0.08, 0.06, 0.08, '#fbfbf8');
      add('cyl', 'paint', px - uz * 0.18, y + 0.061, pz + ux * 0.18, 0.06, 0.002, 0.06, '#4a2a16');
    }
    if (r() < 0.75) human(cx + ux * (ch + 0.05), cz + uz * (ch + 0.05), a + Math.PI, o.diners[Math.floor(r() * o.diners.length)], true);
  }
}
const q0 = (r: () => number) => Math.floor(r() * 3);

/** A chandelier: a gold ring of lit globes in two tiers on a rod. */
function chandelier(s: Spec, cx: number, cz: number, top: number, size: number) {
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
function plant(s: Spec, cx: number, cz: number, tall: boolean, pot = '#2a2a2e') {
  const { add } = at(s);
  add('cyl', 'charcoal', cx, FL, cz, 0.6, 0.6, 0.6, pot);
  if (tall) {
    add('cyl', 'trunk', cx, FL + 0.6, cz, 0.06, 1.2, 0.06, '#5b4636');
    add('sphere', 'leaf', cx, FL + 2.0, cz, 0.9, 1.1, 0.9, '#3e7a32');
  } else add('sphere', 'leaf', cx, FL + 0.95, cz, 0.75, 0.75, 0.75, '#4a8a3a');
}

// ── the showrooms ───────────────────────────────────────────────────────────────────────

/** The prestige showroom: supercars and limousines on lit turntables behind glass. */
export function prestigeShowroom(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'downtown' };
  const { add, human, walk, car } = at(s);
  const r = rng(9101);
  const W = 40;
  const D = 30;
  const H = 7.2;
  room(s, W, D, H, { floor: '#f4f4f2', glass: ['s', 'e', 'w'], wall: '#1c1d20', roof: '#f6f6f4', door: 6, fascia: { mat: 'charcoal', c: '#121316' } , ceiling: '#d8dce4' });
  // the brand on the fascia and on the dark back wall
  sign(s, 0, H - 0.25, D / 2 + 0.5, 12, '#f0f0f0', '#121316');
  add('box', 'glow', 0, 3.2, -D / 2 + 0.2, 10, 2.2, 0.06, '#e8e8ea');
  add('box', 'charcoal', 0, 3.0, -D / 2 + 0.24, 10.6, 2.6, 0.04, '#0c0c0e');
  // ceiling light lines and a spotlight disc over each turntable
  for (let a = -W / 2 + 4; a < W / 2; a += 4) add('box', 'glow', a, H - 0.08, 0, 0.12, 0.04, D - 4, '#f4f6ff');
  // cars on turntables, with a lit ring at the base
  const stage: [number, number, number, string, string][] = [
    [-11, -4, 0.7, 'super', '#c8101a'],
    [0, -6, -0.4, 'gt', '#b8bcc2'],
    [11, -4, -0.8, 'super', '#f0c000'],
    [-11, 6, 2.4, 'luxSedan', '#08090b'],
    [11, 6, -2.2, 'luxSuv', '#f6f4ee'],
  ];
  for (const [cx, cz, yaw, kind, color] of stage) {
    add('cyl', 'plinth', cx, FL, cz, 7, 0.14, 7, '#2a2c30');
    add('cyl', 'glow', cx, FL + 0.02, cz, 7.2, 0.06, 7.2, '#bcd4ff');
    add('cyl', 'plinth', cx, FL + 0.14, cz, 6.6, 0.02, 6.6, '#3a3c40');
    car(cx, cz, yaw, kind, color, true, FL + 0.16);
    add('cyl', 'glow', cx, H - 0.1, cz, 2.2, 0.04, 2.2, '#ffffff');
    at(s).round(cx, cz, 3.4);
  }
  // sales desks along the east side: a white desk, a screen, chairs; staff and clients
  for (const dz of [-8, 0, 8]) {
    const dx = 16;
    add('box', 'white', dx, FL, dz, 1.0, 0.74, 2.2, '#fbfbfa');
    add('box', 'glow', dx + 0.2, FL + 0.76, dz, 0.04, 0.45, 0.7, '#9ab8e8');
    human(dx + 1.0, dz, -Math.PI / 2, 'sales');
    add('box', 'figure', dx - 0.95, FL, dz - 0.45, 0.5, 0.45, 0.5, '#3a2a22');
    add('box', 'figure', dx - 0.95, FL, dz + 0.45, 0.5, 0.45, 0.5, '#3a2a22');
    if (r() < 0.8) human(dx - 0.95, dz - 0.45, Math.PI / 2, 'business', true);
    if (r() < 0.5) human(dx - 0.95, dz + 0.45, Math.PI / 2, 'smart', true);
    at(s).solid(dx, dz, 1.2, 2.4);
  }
  // the lounge: leather sofas round a low table, plants, and a coffee bar with a barista
  for (const [sx, sz, yaw] of [
    [-15.5, -10, Math.PI / 2],
    [-12.5, -12.5, 0],
  ] as const) {
    add('box', 'figure', sx, FL, sz, yaw ? 0.9 : 2.4, 0.42, yaw ? 2.4 : 0.9, '#4a2e20');
    add('box', 'figure', sx + (yaw ? -0.4 : 0), FL + 0.42, sz + (yaw ? 0 : -0.4), yaw ? 0.18 : 2.4, 0.4, yaw ? 2.4 : 0.18, '#4a2e20');
  }
  add('box', 'plinth', -12.5, FL, -10, 1.4, 0.38, 0.9, '#1c1d20');
  human(-15.5, -10.4, Math.PI / 2, 'business', true);
  human(-12.9, -12.5, 0, 'smart', true);
  add('box', 'white', -17, FL, 4, 1.0, 1.05, 4, '#f4f2ee');
  add('box', 'metal', -17.2, FL + 1.05, 3, 0.4, 0.5, 0.5, '#9aa0a6');
  human(-18.6, 4, Math.PI / 2, 'waiter');
  at(s).solid(-17, 4, 1.2, 4.2);
  for (const [px, pz] of [
    [-18.5, -13.5],
    [18.5, -13.5],
    [-18.5, 13.5],
    [18.5, 13.5],
  ])
    plant(s, px, pz, true, '#f4f4f2');
  // browsers walking round the cars
  walk([[-5, 10], [-5, -1], [5, -1], [5, 10]], 'business', 0.7);
  walk([[-15, 1], [-6, 1], [-6, -10]], 'smart', 0.6);
  walk([[15, 1], [6, 1], [6, 10]], 'business', 0.65);
  walk([[-2, 12], [-2, 3]], 'sales', 0.8);
  // the forecourt: two cars on low plinths and the brand's flags
  for (const [cx, yaw, kind, color] of [
    [-12, 0.5, 'gt', '#141c34'],
    [12, -0.5, 'coupe', '#f4f4f0'],
  ] as const) {
    add('box', 'plinth', cx, 0.2, D / 2 + 5.5, 6, 0.15, 3.4, '#2a2c30');
    car(cx, D / 2 + 5.5, yaw - Math.PI / 2, kind, color, true, 0.35);
    at(s).solid(cx, D / 2 + 5.5, 6, 3.4);
  }
  for (const fx of [-19, -6, 6, 19]) {
    add('cyl', 'metal', fx, 0.2, D / 2 + 8.5, 0.12, 9, 0.12, '#d8dadc');
    add('box', 'paint', fx + 0.75, 7.5, D / 2 + 8.5, 1.4, 1.8, 0.02, '#16171a');
    add('box', 'glow', fx + 0.75, 7.9, D / 2 + 8.48, 0.9, 0.3, 0.02, '#e8e8ea');
  }
}

/** The mainstream dealer: a glass-fronted hall, a forecourt of cars for sale, a service bay. */
export function motorDealer(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'mixed' };
  const { add, human, walk, car } = at(s);
  const r = rng(9202);
  const W = 40;
  const D = 22;
  const H = 6.2;
  // the hall sits at the back of the lot; the forecourt is in front
  const hall: Spec = { k, x, z: z - 7, mix: 'mixed' };
  room(hall, W, D, H, { floor: '#e4e6e8', glass: ['s'], wall: '#f2f2f0', roof: '#f4f4f2', door: 6, fascia: { mat: 'glow', c: '#2a6ad8' } , ceiling: '#d4d8de' });
  sign(s, 0, H - 0.2, -7 + D / 2 + 0.5, 10, '#ffffff', '#1a4ab0');
  const h = at(hall);
  for (let a = -W / 2 + 3; a < W / 2; a += 5) h.add('box', 'glow', a, H - 0.08, 0, 0.3, 0.04, D - 3, '#f8f8ff');
  const inside: [number, number, number, string][] = [
    [-13, 1, 0.6, 'sedan'],
    [-4.5, 3, -0.5, 'electric'],
    [4.5, 1, 0.5, 'suv'],
    [13, 3, -0.6, 'hatch'],
  ];
  for (const [cx, cz, yaw, kind] of inside) {
    h.car(cx, cz, yaw, kind, ['#f4f4f2', '#1e2e52', '#8a1418', '#a8acb2'][Math.floor(r() * 4)], true);
    h.round(cx, cz, 2.6);
  }
  // desks with salespeople and customers, and the service reception at the back
  for (const dx of [-12, 0, 12]) {
    h.add('box', 'white', dx, FL, -6.5, 2.0, 0.74, 0.9, '#fbfbfa');
    h.add('box', 'glow', dx, FL + 0.76, -6.7, 0.6, 0.4, 0.04, '#9ab8e8');
    h.human(dx, -7.4, 0, 'sales');
    h.add('box', 'trunk', dx - 0.4, FL, -5.6, 0.45, 0.45, 0.45, '#2a2e36');
    if (r() < 0.7) h.human(dx - 0.4, -5.6, Math.PI, 'casual', true);
    h.solid(dx, -6.5, 2.2, 1.1);
  }
  h.add('box', 'charcoal', 17.5, 0.2, -10.9, 4, 4.2, 0.1, '#3a3e44');
  h.add('box', 'white', 15.5, FL, -8.5, 3.5, 1.05, 0.8, '#e8e8ea');
  h.human(15.5, -9.4, 0, 'worker');
  walk([[-8, -4], [-8, 6.5], [8, 6.5], [8, -4]].map(([a, b]) => [a, b - 7] as [number, number]), 'casual', 0.6);
  walk([[-16, -3], [-16, 6]].map(([a, b]) => [a, b - 7] as [number, number]), 'smart', 0.6);
  // the forecourt: two rows of cars for sale, nose out, under bunting
  const kinds = ['hatch', 'sedan', 'suv', 'electric', 'coupe', 'pickup', 'hatch', 'sedan', 'suv'];
  for (let i = 0; i < 9; i++) {
    const cx = -18 + i * 4.5;
    car(cx, 9.5, -Math.PI / 2, kinds[i], ['#f4f4f2', '#1c1d20', '#a8acb2', '#8a1418', '#2a4a8a', '#4a4e56'][Math.floor(r() * 6)]);
    if (i % 2 === 0) car(cx + 2.2, 16, -Math.PI / 2, kinds[(i + 4) % 9], ['#f4f4f2', '#1c1d20', '#a8acb2', '#6a5240'][Math.floor(r() * 4)]);
  }
  for (const fx of [-20, 0, 20]) add('cyl', 'metal', fx, 0.2, 21, 0.12, 6, 0.12, '#d8dadc');
  for (let a = -20; a < 20; a += 0.8) add('box', 'paint', a, 5.6 - Math.sin(((a + 20) % 20) / 20 * Math.PI) * 0.6, 21, 0.3, 0.35, 0.02, ['#d8301a', '#f0c000', '#2a6ad8', '#f4f4f2'][Math.floor((a + 20) / 0.8) % 4]);
  walk([[-18, 12.8], [18, 12.8]], 'sales', 0.7);
  walk([[-10, 12.8], [6, 12.8]], 'casual', 0.55);
  human(-3, 18.5, Math.PI, 'casual');
}

/** A used-car lot: rows of everyday cars under bunting, a cabin office. */
export function usedCarLot(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'souk' };
  const { add, human, walk, car } = at(s);
  const r = rng(9303);
  add('box', 'asphalt', 0, 0.2, 0, 46, 0.06, 42, '#46494e');
  for (let i = 0; i < 8; i++) add('box', 'paint', -17.5 + i * 5, 0.27, -4, 0.12, 0.02, 5, '#f2f2f2');
  const kinds = ['hatch', 'sedan', 'hatch', 'suv', 'van', 'pickup', 'sedan', 'hatch'];
  const tired = ['#c8bca0', '#9a1c20', '#6a6e74', '#b8bcc0', '#2a4a8a', '#3a5a3a', '#ececea', '#d8a020'];
  for (const row of [-4, 6, 15])
    for (let i = 0; i < 8; i++) {
      if (r() < 0.15) continue;
      car(-15 + i * 5 - 2.5, row, Math.PI / 2 * (row > 0 ? -1 : 1), kinds[Math.floor(r() * kinds.length)], tired[Math.floor(r() * tired.length)], false, 0.26);
      // a price card behind the windscreen
      add('box', 'glow', -15 + i * 5 - 2.5, 1.25, row + (row > 0 ? 0.55 : -0.55), 0.35, 0.22, 0.01, '#f8e858');
    }
  // the cabin office and its sign
  add('box', 'wall', 0, 0.2, -16, 9, 3, 4, '#f0ece2');
  add('box', 'window', -1.8, 1.2, -13.98, 2.4, 1.2, 0.05, '#ffe6bc');
  add('box', 'charcoal', 2.3, 0.2, -13.98, 1.0, 2.1, 0.05, '#4a3a2a');
  at(s).solid(0, -16, 9, 4);
  sign(s, 0, 3.6, -14, 7, '#f8d830', '#2a2a2e');
  // bunting all round
  for (const [ax, az, bx, bz] of [
    [-22, -20, 22, -20],
    [-22, 20, 22, 20],
    [-22, -20, -22, 20],
    [22, -20, 22, 20],
  ]) {
    add('cyl', 'metal', ax, 0.2, az, 0.1, 4.5, 0.1, '#c8ccd0');
    const n = Math.round(Math.hypot(bx - ax, bz - az) / 0.7);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      add('box', 'paint', ax + (bx - ax) * t, 4.0 - Math.sin(((t * 4) % 1) * Math.PI) * 0.4, az + (bz - az) * t, 0.2, 0.24, 0.02, ['#d8301a', '#f0c000', '#2a6ad8', '#2a9a4a'][i % 4], Math.atan2(-(bz - az), bx - ax));
    }
  }
  human(1.5, -13.2, Math.PI, 'smart');
  walk([[-18, 1], [18, 1]], 'smart', 0.6);
  walk([[-14, 10.5], [10, 10.5]], 'casual', 0.5);
  walk([[12, 1], [12, 10.5]], 'worker', 0.5);
}

// ── the restaurants ─────────────────────────────────────────────────────────────────────

/** Fine dining: glass pavilion, white tablecloths, chandeliers, an open kitchen and a terrace. */
export function fineDining(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'downtown' };
  const { add, human, walk, solid } = at(s);
  const r = rng(9404);
  const W = 34;
  const D = 26;
  const H = 5.0;
  room(s, W, D, H, { floor: '#4a3226', glass: ['s', 'e'], wall: '#e8dcc8', roof: '#f2ede4', door: 3, fascia: { mat: 'gold', c: '#c8a050' } , ceiling: '#5a4430' });
  sign(s, 0, H - 0.25, D / 2 + 0.5, 6, '#ffd890', '#1a1410');
  // a dark stone plinth band outside, warm downlights inside
  add('box', 'stone', 0, 0.2, D / 2 + 0.6, W + 1, 0.3, 0.8, '#3a3632');
  for (let a = -W / 2 + 2; a < W / 2; a += 4) for (let b = -D / 2 + 3; b < D / 2; b += 4) add('cyl', 'glow', a, H - 0.06, b, 0.18, 0.03, 0.18, '#ffe0b0');
  const tables: [number, number, number][] = [];
  for (const cx of [-10.5, -5.5, 5.5, 10.5]) for (const cz of [-4.5, 0, 4.5]) tables.push([cx, cz, (cx + cz) % 2 === 0 ? 4 : 2]);
  for (const [cx, cz, n] of tables) roundTable(s, cx, cz, Math.abs(cx) > 8 && cz === 0 ? 4 : n === 4 ? 4 : 2, r, { fine: true, cloth: '#fbfaf6', chair: '#5a1a24', diners: ['business', 'business', 'smart'], rot: Math.abs(cx) > 8 ? Math.PI / 4 : 0 });
  for (const [cx, cz] of [
    [-8, -2.25],
    [8, -2.25],
    [-8, 2.25],
    [8, 2.25],
  ])
    chandelier(s, cx, cz, H, 1.0);
  // the bar along the west wall: counter, backlit shelves of bottles, stools, a bartender
  add('box', 'stone', -14.6, FL, 0.5, 1.0, 1.08, 11, '#2a2420');
  add('box', 'gold', -14.6, FL + 1.08, 0.5, 1.1, 0.05, 11.1, '#c8a050');
  add('box', 'glow', -16.75, 1.4, 0.5, 0.04, 2.6, 10, '#ffcc88');
  for (let b = -4.5; b < 5.5; b += 0.32) for (const y of [1.6, 2.4, 3.2]) add('cyl', 'railing', -16.55, y, b + 0.5, 0.09, 0.32, 0.09, ['#3a7a3a', '#7a2a1a', '#e8d8a0', '#2a2a4a'][Math.floor(r() * 4)]);
  for (const y of [1.55, 2.35, 3.15]) add('box', 'railing', -16.5, y, 0.5, 0.3, 0.03, 10, '#e8f4f8');
  solid(-14.6, 0.5, 1.2, 11.2);
  human(-15.9, 0.5, Math.PI / 2, 'waiterFine');
  for (let b = -4; b <= 5; b += 1.5) {
    add('cyl', 'metal', -13.6, FL, b, 0.08, 0.72, 0.08, '#c8a050');
    add('cyl', 'figure', -13.6, FL + 0.72, b, 0.42, 0.08, 0.42, '#5a1a24');
    if (r() < 0.45) human(-13.4, b, -Math.PI / 2, 'business', true, FL + 0.3);
  }
  // the grand piano by the window
  add('box', 'charcoal', 12.5, FL + 0.65, 9.5, 1.5, 0.3, 2.0, '#0a0a0c', 0.3);
  add('box', 'charcoal', 12.5, FL + 0.95, 9.0, 1.4, 0.04, 1.2, '#0a0a0c', 0.3);
  for (const [lx, lz] of [
    [12.0, 8.8],
    [13.1, 9.3],
    [12.4, 10.3],
  ])
    add('cyl', 'charcoal', lx, FL, lz, 0.1, 0.65, 0.1, '#0a0a0c');
  add('box', 'white', 12.1, FL + 0.7, 8.6, 1.2, 0.05, 0.2, '#f4f4f0', 0.3);
  add('box', 'charcoal', 11.8, FL, 7.9, 0.9, 0.45, 0.4, '#0a0a0c', 0.3);
  human(11.75, 7.75, 0.3, 'business', true);
  solid(12.5, 9.4, 2.0, 2.4);
  // the open kitchen behind the pass: steel counters, ranges with flames, a hood, chefs
  add('box', 'metal', 0, FL, -8.2, 16, 1.0, 0.8, '#c8ccd0');
  add('box', 'metal', 0, FL + 1.0, -8.2, 16.2, 0.04, 0.9, '#e0e4e8');
  for (let a = -7; a <= 7; a += 1.4) add('box', 'glow', a, 2.4, -8.2, 0.5, 0.06, 0.25, '#ff9a40');
  for (let a = -6; a <= 6; a += 2) dish(s, a, FL + 1.04, -8.1, Math.floor(r() * 6), true);
  solid(0, -8.2, 16.2, 1.0);
  add('box', 'metal', 0, FL, -12.4, 26, 0.95, 0.9, '#b8bcc0');
  for (let a = -9; a <= 9; a += 3) {
    add('box', 'charcoal', a, FL, -11.4, 1.6, 0.92, 1.0, '#2a2c30');
    for (const o of [-0.4, 0.4]) add('cyl', 'glow', a + o, FL + 0.93, -11.4, 0.28, 0.02, 0.28, '#ff7a20');
    add('cyl', 'metal', a + 0.4, FL + 0.95, -11.4, 0.3, 0.14, 0.3, '#9aa0a6');
  }
  add('box', 'metal', 0, 3.2, -11.8, 22, 0.9, 1.6, '#c8ccd0');
  solid(0, -12.4, 26, 0.9);
  for (const cx of [-6, 0, 6]) human(cx, -10.3, Math.PI, 'chef');
  human(-3, -9.0, 0, 'chef');
  walk([[-10, -10.3], [10, -10.3]], 'chef', 0.5);
  // waiters carrying plates between the pass and the tables (along the aisles)
  for (const [tx, tz] of [
    [-8, 2.25],
    [8, -2.25],
    [-8, -2.25],
    [8, 6.75],
    [-3, 6.75],
  ])
    walk([[tx < 0 ? -1.5 : 1.5, -7.2], [tx < 0 ? -1.5 : 1.5, tz], [tx, tz]], 'waiterFine', 1.0);
  // the maître d' at the podium, the doorman at the door
  add('box', 'trunk', 3.2, FL, 11.2, 0.7, 1.1, 0.5, '#2a1a12');
  add('box', 'glow', 3.2, FL + 1.12, 11.2, 0.3, 0.02, 0.2, '#ffe0b0');
  human(3.2, 10.6, 0, 'waiterFine');
  // the canopy, a red carpet and the doorman
  add('box', 'charcoal', 0, 3.4, D / 2 + 2.6, 4.4, 0.18, 5, '#1a1410');
  add('box', 'gold', 0, 3.32, D / 2 + 2.6, 4.5, 0.08, 5.1, '#c8a050');
  for (const sx of [-2, 2]) add('cyl', 'gold', sx, 0.2, D / 2 + 4.9, 0.1, 3.2, 0.1, '#c8a050');
  add('box', 'paint', 0, 0.21, D / 2 + 2.6, 2.2, 0.02, 5, '#7a1020');
  human(2.4, D / 2 + 3.5, Math.PI * 0.85, 'doorman');
  // the terrace: a deck with umbrella tables, planters and a string of lights
  add('box', 'trunk', 0, 0.2, D / 2 + 6, W, 0.12, 8, '#8a6a4a');
  for (const cx of [-13, -8, 8, 13]) {
    roundTable({ ...s, z: z + D / 2 + 6 - 0.0 }, cx, 0, 2, r, { fine: true, cloth: '#fbfaf6', chair: '#2a2a2e', diners: ['smart', 'business', 'smart'], rot: Math.PI / 2 });
    add('cyl', 'metal', cx, 0.32, D / 2 + 6, 0.06, 2.4, 0.06, '#c8ccd0');
    add('cone', 'white', cx, 2.5, D / 2 + 6, 3.2, 0.7, 3.2, '#f4ecd8');
  }
  for (let a = -W / 2; a <= W / 2; a += 0.9) add('sphere', 'glow', a, 3.0 - Math.sin(((a + W / 2) % 8.5) / 8.5 * Math.PI) * 0.4, D / 2 + 9.8, 0.08, 0.1, 0.08, '#ffd890');
  for (const cx of [-W / 2, -W / 4, W / 4, W / 2]) add('cyl', 'metal', cx, 0.2, D / 2 + 9.8, 0.06, 3.0, 0.06, '#3a3e44');
  for (const cx of [-16, -4.5, 4.5, 16]) plant(s, cx, D / 2 + 9.6, false, '#d8d0c0');
  walk([[-4, D / 2 + 1.5], [-4, D / 2 + 5], [-10.5, D / 2 + 5]], 'waiterFine', 0.9);
}

/** The neighbourhood bistro: a striped awning, pavement tables, a counter of pastries. */
export function bistro(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'mixed' };
  const { add, walk } = at(s);
  const r = rng(9505);
  const W = 24;
  const D = 18;
  const H = 4.4;
  const b: Spec = { k, x, z: z - 3, mix: 'mixed' };
  room(b, W, D, H, { floor: '#9a7050', glass: ['s'], wall: '#b8644a', roof: '#3a3a3e', door: 2.4, fascia: { mat: 'charcoal', c: '#1e3a2a' } , ceiling: '#5a4434' });
  const B = at(b);
  sign(s, 0, H - 0.2, -3 + D / 2 + 0.5, 6, '#f4e8c8', '#1e3a2a');
  // the striped awning over the windows
  for (let a = -W / 2; a < W / 2; a += 1) add('box', 'paint', a + 0.5, H - 1.2, -3 + D / 2 + 1.1, 1.0, 0.05, 2.0, Math.floor(a) % 2 ? '#1e5a3a' : '#f4f0e6', 0);
  // pendant lamps, a chalkboard, the counter with its pastry case and coffee machine
  for (let a = -9; a <= 9; a += 3) for (const c of [-3, 3]) {
    B.add('cyl', 'metal', a, H - 1.0, c, 0.02, 1.0, 0.02, '#1a1a1a');
    B.add('cone', 'charcoal', a, H - 1.3, c, 0.5, 0.3, 0.5, '#1e3a2a');
    B.add('sphere', 'glow', a, H - 1.32, c, 0.16, 0.12, 0.16, '#ffd8a0');
  }
  B.add('box', 'charcoal', 0, 1.4, -D / 2 + 0.2, 4, 1.6, 0.06, '#1a2420');
  for (let i = 0; i < 6; i++) B.add('box', 'paint', -1.4 + (i % 2) * 1.4, 2.6 - Math.floor(i / 2) * 0.45, -D / 2 + 0.24, 1.0 + (i % 3) * 0.3, 0.06, 0.01, '#e8e4d8');
  B.add('box', 'trunk', 7, FL, -6.2, 8, 1.05, 0.9, '#5a3a24');
  B.add('box', 'railing', 5.5, FL + 1.05, -6.2, 4, 0.45, 0.7, '#e8f4f8');
  for (let i = 0; i < 12; i++) B.add(i % 3 === 0 ? 'hemi' : 'cyl', 'trunk', 4 + (i % 6) * 0.6, FL + 1.1, -6.35 + Math.floor(i / 6) * 0.3, 0.2, 0.08, 0.2, ['#d8a050', '#a85a2a', '#f4e0b0', '#8a3a1a'][i % 4]);
  B.add('box', 'metal', 9.5, FL + 1.05, -6.3, 1.1, 0.55, 0.55, '#c8ccd0');
  B.solid(7, -6.2, 8.2, 1.1);
  B.human(6.5, -7.1, 0, 'waiter');
  B.human(9.4, -7.1, 0, 'waiter');
  // tables inside
  for (const [cx, cz, n] of [
    [-8, -4, 4],
    [-3, -4, 2],
    [-8, 1, 2],
    [-3, 1, 4],
    [2.5, 1, 2],
    [7.5, 1, 4],
    [-8, 5.5, 2],
    [2.5, 5.5, 2],
    [7.5, 5.5, 2],
  ] as const)
    squareTable(b, cx, cz, n, r, { cloth: r() < 0.5 ? '#c8303a' : '#f4f0e6', chair: '#3a2416', diners: ['casual', 'smart', 'casual'], food: 'bistro' });
  // waiters doing the rounds from the counter
  for (const [tx, tz] of [
    [-5.5, -1.5],
    [5, 3.2],
    [-5.5, 3.2],
  ])
    walk([[5, -3 - 5.2], [5, -3 + tz], [tx, -3 + tz]].map(([a, c]) => [a, c] as [number, number]), 'waiter', 0.9);
  // pavement tables in front, under the awning
  for (const cx of [-9, -5, 5, 9]) squareTable({ ...s, z: z - 3 + D / 2 + 2.5 }, cx, 0, 2, r, { cloth: '#f4f0e6', chair: '#2a2a2e', diners: ['casual', 'smart'], food: 'bistro' });
  walk([[0, -3 + D / 2 - 0.5], [0, -3 + D / 2 + 4.2], [-7, -3 + D / 2 + 4.2]], 'waiter', 0.8);
}

/** A chrome roadside diner: booths along the windows, a counter with stools, a neon sign. */
export function diner(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'mixed' };
  const { add, car } = at(s);
  const r = rng(9606);
  const W = 26;
  const D = 13;
  const H = 4.2;
  const b: Spec = { k, x, z: z - 6, mix: 'mixed' };
  room(b, W, D, H, { floor: '#f0f0ec', glass: ['s', 'e', 'w'], wall: '#d8dadc', roof: '#c8ccd0', door: 2.2, fascia: { mat: 'paint', c: '#c8102e' } , ceiling: '#c8ccc8' });
  const B = at(b);
  // a black-and-white chequered floor
  for (let a = -W / 2 + 0.5; a < W / 2; a += 1) for (let c = -D / 2 + 0.5; c < D / 2; c += 1) if ((Math.floor(a) + Math.floor(c)) % 2 === 0) B.add('box', 'paint', a, FL + 0.003, c, 1, 0.004, 1, '#1a1a1c');
  // chrome bands outside and the neon sign on the roof
  add('box', 'metal', 0, 1.0, -6 + D / 2 + 0.16, W, 0.5, 0.06, '#d8dadc');
  add('box', 'paint', 0, 0.75, -6 + D / 2 + 0.17, W, 0.12, 0.06, '#c8102e');
  sign(s, 0, H + 1.0, -6 + D / 2 - 1, 9, '#ff4a8a', '#16171a');
  add('box', 'glow', 0, H + 1.9, -6 + D / 2 - 1, 6, 0.12, 0.06, '#4ad8ff');
  for (const sx of [-4, 4]) add('box', 'metal', sx, H, -6 + D / 2 - 1, 0.1, 1.5, 0.1, '#9aa0a6');
  // booths along the front windows
  for (let a = -10.5; a <= 10.5; a += 3.5) {
    if (Math.abs(a) < 1.5) continue;
    B.add('box', 'white', a, FL, 4.8, 1.2, 0.74, 0.8, '#f4f0e6');
    B.add('box', 'metal', a, FL + 0.74, 4.8, 1.24, 0.03, 0.84, '#c8ccd0');
    for (const o of [-1, 1]) {
      B.add('box', 'figure', a + o * 1.05, FL, 4.8, 0.55, 0.45, 0.9, '#b8102a');
      B.add('box', 'figure', a + o * 1.35, FL + 0.45, 4.8, 0.14, 0.7, 0.9, '#b8102a');
      if (r() < 0.75) B.human(a + o * 1.05, 4.8, o > 0 ? -Math.PI / 2 : Math.PI / 2, ['casual', 'worker', 'casual'][Math.floor(r() * 3)], true);
      const px = a + o * 0.35;
      B.add('cyl', 'white', px, FL + 0.77, 4.8, 0.26, 0.015, 0.26, '#fbfbf8');
      B.add('hemi', 'trunk', px, FL + 0.82, 4.8, 0.12, 0.08, 0.12, '#c88a3a');
      B.add('cyl', 'trunk', px, FL + 0.8, 4.8, 0.12, 0.022, 0.12, '#4a2416');
      B.add('cyl', 'paint', px, FL + 0.785, 4.6, 0.07, 0.17, 0.07, ['#f4b8c8', '#f4ecd8', '#7a4a2a'][Math.floor(r() * 3)]);
    }
    B.solid(a, 4.8, 3.2, 1.0);
  }
  // the counter with its stools, the pie case, the hatch to the kitchen
  B.add('box', 'white', 0, FL, -2.2, 18, 1.05, 0.7, '#f4f0e6');
  B.add('box', 'paint', 0, FL + 0.4, -1.84, 18, 0.12, 0.02, '#c8102e');
  B.add('box', 'metal', 0, FL + 1.05, -2.2, 18.2, 0.04, 0.85, '#d8dadc');
  B.solid(0, -2.2, 18.2, 0.9);
  for (let a = -8; a <= 8; a += 1.6) {
    B.add('cyl', 'metal', a, FL, -1.2, 0.1, 0.72, 0.1, '#d8dadc');
    B.add('cyl', 'figure', a, FL + 0.72, -1.2, 0.44, 0.1, 0.44, '#b8102a');
    if (r() < 0.4) B.human(a, -1.0, Math.PI, ['worker', 'casual'][Math.floor(r() * 2)], true, FL + 0.3);
  }
  B.add('box', 'railing', 6.5, FL + 1.09, -2.3, 2.4, 0.5, 0.6, '#e8f4f8');
  for (let i = 0; i < 3; i++) B.add('cyl', 'trunk', 5.7 + i * 0.8, FL + 1.12, -2.3, 0.5, 0.08, 0.5, ['#c87a3a', '#8a2a3a', '#e8c070'][i]);
  B.add('box', 'wall', 0, 0.2, -4.2, 26, 4, 0.2, '#d8dadc');
  B.add('box', 'charcoal', 0, 1.6, -4.1, 6, 1.0, 0.04, '#2a2a2e');
  B.add('box', 'glow', 0, 2.75, -4.1, 6, 0.12, 0.04, '#ffd8a0');
  B.human(-1.5, -5.0, 0, 'chef');
  B.human(2.0, -5.0, 0, 'chef');
  B.human(-3, -3.2, 0, 'waiter');
  B.walk([[-6, -3.2], [6, -3.2]], 'waiter', 0.6);
  B.walk([[-1, 3.5], [-9, 3.5]], 'waiter', 0.9);
  B.walk([[1, 3.5], [9, 3.5]], 'waiter', 0.9);
  // the car park out front: pickups, hatchbacks, a lorry
  const kinds = ['pickup', 'hatch', 'sedan', 'pickup', 'suv', 'van'];
  for (let i = 0; i < 6; i++) car(-12.5 + i * 5, 10, Math.PI / 2, kinds[i], ['#9a1c20', '#ececea', '#2a4a8a', '#6a6e74', '#1c1d20', '#f4f4f2'][Math.floor(r() * 6)], false, 0.2);
  car(14, -2, 0, 'truck', '#f4f4f2', false, 0.2);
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
