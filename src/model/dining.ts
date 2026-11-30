import { type Kit, rng } from './kit';
import { FL, type Spec, at, chandelier, dish, glass, plant, room, sign } from './venues';

/**
 * The restaurants, furnished as real ones are: chairs with legs, seats, upholstered backs and
 * rails; pedestal tables under draped cloths; banquettes along the walls; tables set close
 * together with aisles the staff walk; bars, wine walls, service stations, art, curtains, rugs,
 * coffered ceilings. Furniture is true to size (a dining chair's seat 0.46 m up and 0.45 m deep,
 * a table 0.75 m high), and seated diners bend at the knee and elbow (see the humanoid's pose).
 *
 * - Aurum (fine dining): ivory mess-jacketed waiters (some carrying trays of cloches), a maître
 *   d' in a dinner jacket, a sommelier, a bartender; an open kitchen behind its pass; about a
 *   hundred and thirty covers in round four-tops and a window banquette.
 * - Café Lune (bistro): marble tables on cast-iron stands, bentwood chairs, a leather banquette,
 *   gilt mirrors, a counter of pastries, waiters in waistcoats and long aprons.
 * - Route 9 (diner): vinyl booths with chrome trim, a counter with stools, a jukebox, waitresses
 *   in pastel uniforms with coffee pots and trays, cooks at the hatch.
 *
 * Each faces +z (the street), centred on its lot. Coordinates are the lot's.
 */

type Style = 'fine' | 'arm' | 'bistro' | 'stool' | 'diner';

/** Local (lx, lz) turned by yaw (which turns +z towards (sin, cos)). */
const turn = (yaw: number, lx: number, lz: number): [number, number] => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];

/**
 * A chair whose seat is centred at (cx, cz), facing yaw (the way its sitter looks). Returns where
 * the sitter's hips go (a little behind the seat's centre, the thighs reaching forward over it).
 */
function chair(s: Spec, cx: number, cz: number, yaw: number, style: Style, cloth: string, wood: string): [number, number] {
  const { add } = at(s);
  const P = (lx: number, lz: number) => {
    const [dx, dz] = turn(yaw, lx, lz);
    return [cx + dx, cz + dz] as const;
  };
  const box = (lx: number, y: number, lz: number, sx: number, sy: number, sz: number, mat: 'trunk' | 'figure' | 'metal' | 'charcoal', c: string) => {
    const [x, z] = P(lx, lz);
    add('box', mat, x, y, z, sx, sy, sz, c, yaw);
  };
  const leg = (lx: number, lz: number, h: number, mat: 'trunk' | 'metal', c: string, r = 0.035) => {
    const [x, z] = P(lx, lz);
    add('cyl', mat, x, FL, z, r, h, r, c);
  };
  if (style === 'fine' || style === 'arm') {
    for (const lx of [-0.2, 0.2]) for (const lz of [-0.19, 0.19]) leg(lx, lz, 0.4, 'trunk', wood, 0.04);
    box(0, FL + 0.38, 0, 0.47, 0.05, 0.46, 'trunk', wood);
    box(0, FL + 0.43, 0.01, 0.46, 0.07, 0.45, 'figure', cloth);
    // the back: two posts, an upholstered panel and a top rail, leaning back a little
    for (const lx of [-0.2, 0.2]) box(lx, FL + 0.43, -0.215, 0.045, 0.6, 0.045, 'trunk', wood);
    box(0, FL + 0.52, -0.225, 0.38, 0.42, 0.05, 'figure', cloth);
    box(0, FL + 1.0, -0.225, 0.46, 0.05, 0.06, 'trunk', wood);
    if (style === 'arm')
      for (const lx of [-0.25, 0.25]) {
        box(lx, FL + 0.62, -0.02, 0.06, 0.04, 0.42, 'trunk', wood);
        box(lx, FL + 0.45, 0.17, 0.04, 0.18, 0.04, 'trunk', wood);
      }
  } else if (style === 'bistro') {
    // bentwood: four legs, a round seat, a hooped back
    for (const lx of [-0.16, 0.16]) for (const lz of [-0.15, 0.17]) leg(lx, lz, 0.44, 'trunk', wood, 0.03);
    const [sx, sz] = P(0, 0.01);
    add('cyl', 'trunk', sx, FL + 0.44, sz, 0.42, 0.04, 0.42, cloth);
    add('cyl', 'trunk', sx, FL + 0.2, sz, 0.34, 0.015, 0.34, wood);
    for (const lx of [-0.15, 0.15]) {
      const [x, z] = P(lx, -0.17);
      add('cyl', 'trunk', x, FL + 0.46, z, 0.028, 0.42, 0.028, wood);
    }
    for (let i = -2; i <= 2; i++) box(i * 0.07, FL + 0.84 - Math.abs(i) * 0.012, -0.18 - (2 - Math.abs(i)) * 0.012, 0.075, 0.035, 0.03, 'trunk', wood);
    box(0, FL + 0.66, -0.175, 0.28, 0.025, 0.025, 'trunk', wood);
  } else if (style === 'stool') {
    const [x, z] = P(0, 0);
    add('cyl', 'metal', x, FL, z, 0.4, 0.03, 0.4, '#2a2a2e');
    add('cyl', 'metal', x, FL, z, 0.06, 0.74, 0.06, '#b8bcc0');
    add('cyl', 'metal', x, FL + 0.3, z, 0.36, 0.02, 0.36, '#b8bcc0');
    add('cyl', 'figure', x, FL + 0.72, z, 0.42, 0.08, 0.42, cloth);
    box(0, FL + 0.8, -0.18, 0.3, 0.22, 0.04, 'figure', cloth);
  } else {
    // a diner's chrome-and-vinyl chair
    for (const lx of [-0.19, 0.19]) for (const lz of [-0.18, 0.18]) leg(lx, lz, 0.42, 'metal', '#d0d4d8', 0.025);
    box(0, FL + 0.41, 0, 0.44, 0.08, 0.44, 'figure', cloth);
    box(0, FL + 0.62, -0.2, 0.42, 0.34, 0.06, 'figure', cloth);
    box(0, FL + 0.62, -0.235, 0.44, 0.36, 0.02, 'metal', '#d0d4d8');
  }
  return P(0, -0.12) as [number, number];
}

/** A table's cloth: a disc or square at 0.75 m with a drop round its edge (or none). */
function clothedTop(s: Spec, cx: number, cz: number, shape: 'round' | 'square', size: number, cloth: string, drop: number, yaw = 0) {
  const { add } = at(s);
  const top = FL + 0.75;
  if (shape === 'round') {
    add('cyl', 'white', cx, top - drop, cz, size * 2 + 0.04, drop + 0.012, size * 2 + 0.04, cloth);
  } else {
    add('box', 'white', cx, top - drop, cz, size * 2 + 0.04, drop + 0.012, size * 2 + 0.04, cloth, yaw);
  }
}

/** A pedestal under a table: a column on a cross or disc foot (cast iron or dark wood). */
function pedestal(s: Spec, cx: number, cz: number, c: string, foot: 'cross' | 'disc') {
  const { add } = at(s);
  add('cyl', 'charcoal', cx, FL, cz, 0.09, 0.73, 0.09, c);
  if (foot === 'disc') add('cyl', 'charcoal', cx, FL, cz, 0.55, 0.04, 0.55, c);
  else for (const a of [0, Math.PI / 2]) add('box', 'charcoal', cx, FL, cz, 0.62, 0.05, 0.07, c, a);
}

/**
 * A full place setting at the edge of a table facing the sitter at angle a (the direction from
 * the table's centre to the sitter): charger and plate (with a course on it, or a folded napkin),
 * forks to the left, knives and a spoon to the right, a bread plate and roll, water and wine.
 */
function placeSetting(s: Spec, px: number, pz: number, a: number, r: () => number, o: { fine: boolean; served: boolean; wine: boolean }) {
  const { add } = at(s);
  const y = FL + 0.762;
  const ux = Math.sin(a);
  const uz = Math.cos(a);
  // left of the sitter (who faces -u) is (uz, -ux) turned... the sitter's left is +(−uz, ux)
  const lx = -uz;
  const lz = ux;
  if (o.fine) add('cyl', 'gold', px, y, pz, 0.32, 0.008, 0.32, '#c8a050');
  if (o.served) dish(s, px, y + 0.004, pz, Math.floor(r() * 6), o.fine);
  else {
    add('cyl', 'white', px, y + 0.004, pz, 0.28, 0.012, 0.28, '#fbfbf8');
    // a napkin folded into a fan on the plate
    add('cone', 'white', px, y + 0.016, pz, 0.08, 0.13, 0.05, '#f8f6f0', a);
  }
  for (const k of [1, 2]) add('box', 'metal', px + lx * (0.15 + k * 0.025), y + 0.003, pz + lz * (0.15 + k * 0.025), 0.016, 0.006, 0.19, '#c8ccd0', a);
  for (const k of [1, 2]) add('box', 'metal', px - lx * (0.15 + k * 0.025), y + 0.003, pz - lz * (0.15 + k * 0.025), 0.014, 0.006, 0.21, '#c8ccd0', a);
  // bread plate with a roll, up and to the left
  add('cyl', 'white', px + lx * 0.2 - ux * 0.2, y, pz + lz * 0.2 - uz * 0.2, 0.13, 0.01, 0.13, '#fbfbf8');
  add('sphere', 'trunk', px + lx * 0.2 - ux * 0.2, y + 0.025, pz + lz * 0.2 - uz * 0.2, 0.07, 0.045, 0.05, '#c88a4a');
  // water tumbler and a wine glass, up and to the right
  add('cyl', 'railing', px - lx * 0.16 - ux * 0.22, y, pz - lz * 0.16 - uz * 0.22, 0.065, 0.11, 0.065, '#e0f0f4');
  if (o.wine) glass(s, px - lx * 0.24 - ux * 0.17, y, pz - lz * 0.24 - uz * 0.17, r() < 0.65);
}

/**
 * A round table for `seats` on a pedestal, clothed with a drop, chairs round it, settings, and
 * diners in most seats; `solidR` blocks the table and its chairs for walking.
 */
function roundTable(s: Spec, cx: number, cz: number, R: number, seats: number, r: () => number, o: { style: Style; cloth: string; upholstery: string; wood: string; fine: boolean; diners: string[]; rot?: number; occupancy?: number; candle?: boolean }) {
  const { add, human, round } = at(s);
  pedestal(s, cx, cz, '#2a2420', 'cross');
  clothedTop(s, cx, cz, 'round', R, o.cloth, o.fine ? 0.38 : 0.02);
  if (o.candle !== false) {
    add('cyl', 'railing', cx, FL + 0.762, cz, 0.08, 0.1, 0.08, '#e8f0f2');
    add('cyl', 'white', cx, FL + 0.765, cz, 0.04, 0.07, 0.04, '#f8f4e8');
    add('sphere', 'glow', cx, FL + 0.85, cz, 0.025, 0.04, 0.025, '#ffc870');
    if (o.fine) {
      add('cyl', 'railing', cx + 0.13, FL + 0.762, cz - 0.05, 0.06, 0.14, 0.06, '#e0f0f4');
      add('sphere', 'paint', cx + 0.13, FL + 0.93, cz - 0.05, 0.08, 0.07, 0.08, ['#e85a8a', '#f4f0e8', '#d82a3a', '#f4c8d8'][Math.floor(r() * 4)]);
      add('sphere', 'leaf', cx + 0.15, FL + 0.9, cz - 0.02, 0.06, 0.04, 0.05, '#4a7a3a');
    }
  }
  const rot = o.rot ?? 0;
  const occ = o.occupancy ?? 0.75;
  const served = r() < 0.7;
  for (let i = 0; i < seats; i++) {
    const a = rot + (i / seats) * Math.PI * 2;
    const ux = Math.sin(a);
    const uz = Math.cos(a);
    const d = R + 0.24;
    const [hx, hz] = chair(s, cx + ux * d, cz + uz * d, a + Math.PI, o.style, o.upholstery, o.wood);
    placeSetting(s, cx + ux * (R - 0.2), cz + uz * (R - 0.2), a, r, { fine: o.fine, served, wine: o.fine || r() < 0.4 });
    if (r() < occ) human(hx, hz, a + Math.PI, o.diners[Math.floor(r() * o.diners.length)], true);
  }
  round(cx, cz, R + 0.62);
}

/** A square table for two or four on a pedestal. */
function squareTable(s: Spec, cx: number, cz: number, half: number, seats: 2 | 4, r: () => number, o: { style: Style; cloth: string | null; top: string; upholstery: string; wood: string; diners: string[]; food: 'fine' | 'bistro' | 'diner'; yaw?: number; skip?: number[] }) {
  const { add, human, solid } = at(s);
  const yaw = o.yaw ?? 0;
  pedestal(s, cx, cz, '#1e1e20', o.cloth ? 'cross' : 'disc');
  if (o.cloth) clothedTop(s, cx, cz, 'square', half, o.cloth, 0.3, yaw);
  else {
    // a marble top with a brass edge
    add('box', 'stone', cx, FL + 0.72, cz, half * 2, 0.03, half * 2, o.top, yaw);
    add('box', 'gold', cx, FL + 0.705, cz, half * 2 + 0.02, 0.015, half * 2 + 0.02, '#b8904a', yaw);
  }
  const served = r() < 0.7;
  for (let i = 0; i < seats; i++) {
    if (o.skip?.includes(i)) continue;
    const a = yaw + (i / seats) * Math.PI * 2 + (seats === 2 ? 0 : 0);
    const ux = Math.sin(a);
    const uz = Math.cos(a);
    const d = half + 0.24;
    const [hx, hz] = chair(s, cx + ux * d, cz + uz * d, a + Math.PI, o.style, o.upholstery, o.wood);
    const px = cx + ux * (half - 0.18);
    const pz = cz + uz * (half - 0.18);
    if (o.food === 'fine') placeSetting(s, px, pz, a, r, { fine: true, served, wine: true });
    else bistroPlate(s, px, pz, a, r, o.food);
    if (r() < 0.75) human(hx, hz, a + Math.PI, o.diners[Math.floor(r() * o.diners.length)], true);
  }
  solid(cx, cz, half * 2 + 1.2, half * 2 + 1.2);
}

/** A bistro or diner plate: pizza, burger and fries, salad or a pastry with coffee. */
function bistroPlate(s: Spec, px: number, pz: number, a: number, r: () => number, kind: 'bistro' | 'diner') {
  const { add } = at(s);
  const y = FL + 0.75;
  const k = Math.floor(r() * 4);
  const ox = Math.cos(a) * 0.14;
  const oz = -Math.sin(a) * 0.14;
  if (kind === 'bistro' && k === 0) {
    add('cyl', 'trunk', px, y, pz, 0.34, 0.015, 0.34, '#a87a4a');
    add('cyl', 'white', px, y + 0.015, pz, 0.3, 0.014, 0.3, '#e8b860');
    add('cyl', 'paint', px, y + 0.029, pz, 0.26, 0.004, 0.26, '#c8401a');
    for (let q = 0; q < 7; q++) add('cyl', 'paint', px + Math.cos(q * 0.9) * 0.08, y + 0.033, pz + Math.sin(q * 0.9) * 0.08, 0.04, 0.004, 0.04, q % 3 ? '#f4ecd0' : '#2a6a2a');
  } else if (k === 1 || kind === 'diner') {
    add('cyl', 'white', px, y, pz, 0.27, 0.014, 0.27, '#fbfbf8');
    add('hemi', 'trunk', px - 0.04, y + 0.062, pz, 0.12, 0.08, 0.12, '#c88a3a');
    add('cyl', 'paint', px - 0.04, y + 0.058, pz, 0.13, 0.006, 0.13, '#f0c020');
    add('cyl', 'trunk', px - 0.04, y + 0.04, pz, 0.12, 0.022, 0.12, '#4a2416');
    add('cyl', 'leaf', px - 0.04, y + 0.034, pz, 0.135, 0.006, 0.135, '#5aa03a');
    add('cyl', 'trunk', px - 0.04, y + 0.014, pz, 0.12, 0.022, 0.12, '#c88a3a');
    for (let q = 0; q < 8; q++) add('box', 'paint', px + 0.07 + (q % 3) * 0.015, y + 0.02, pz - 0.035 + q * 0.011, 0.012, 0.012, 0.08, '#f0c040', q * 0.5);
  } else if (k === 2) {
    add('cyl', 'white', px, y, pz, 0.26, 0.014, 0.26, '#fbfbf8');
    add('hemi', 'leaf', px, y + 0.014, pz, 0.17, 0.07, 0.17, '#6ab040');
    add('sphere', 'paint', px + 0.03, y + 0.06, pz - 0.02, 0.03, 0.03, 0.03, '#d8301a');
    add('sphere', 'paint', px - 0.04, y + 0.06, pz + 0.01, 0.025, 0.025, 0.025, '#f4f0e0');
  } else {
    add('cyl', 'white', px, y, pz, 0.18, 0.012, 0.18, '#fbfbf8');
    add('hemi', 'trunk', px, y + 0.012, pz, 0.11, 0.06, 0.07, '#d8a050');
  }
  // coffee or a soft drink
  if (kind === 'diner') {
    add('cyl', 'railing', px + ox, y, pz + oz, 0.08, 0.16, 0.08, '#e8f4f8');
    add('cyl', 'paint', px + ox, y + 0.01, pz + oz, 0.07, 0.13, 0.07, ['#5a2a14', '#f4b8c8', '#f4ecd8'][Math.floor(r() * 3)]);
  } else {
    add('cyl', 'white', px + ox, y, pz + oz, 0.12, 0.008, 0.12, '#fbfbf8');
    add('cyl', 'white', px + ox, y + 0.008, pz + oz, 0.075, 0.06, 0.075, '#fbfbf8');
    add('cyl', 'paint', px + ox, y + 0.066, pz + oz, 0.06, 0.003, 0.06, '#5a3016');
  }
}

/**
 * A banquette along a wall: a long upholstered seat and a tall buttoned back, with 2-tops in
 * front and a chair opposite each; diners on the banquette face out into the room. `along` is
 * the wall's direction (x or z), `out` the side the room is on (+1/-1).
 */
function banquette(s: Spec, x0: number, z0: number, len: number, along: 'x' | 'z', out: 1 | -1, r: () => number, o: { cloth: string | null; upholstery: string; tone: string; wood: string; chairStyle: Style; diners: string[]; food: 'fine' | 'bistro'; pitch: number; tops?: string }) {
  const { add, human } = at(s);
  // the room faces +out along the other axis
  const yaw = along === 'x' ? (out > 0 ? 0 : Math.PI) : out > 0 ? Math.PI / 2 : -Math.PI / 2;
  const P = (a: number, d: number): [number, number] => (along === 'x' ? [x0 + a, z0 + d * out] : [x0 + d * out, z0 + a]);
  const W = (_a: number, _d: number, sa: number, sd: number) => (along === 'x' ? [sa, sd] : [sd, sa]);
  // the seat, its plinth and the back with its buttoned channels
  {
    const [x, z] = P(0, 0.3);
    const [sx, sz] = W(0, 0, len, 0.6);
    add('box', 'trunk', x, FL, z, sx, 0.4, sz, o.wood);
    add('box', 'figure', x, FL + 0.4, z, sx, 0.08, sz, o.upholstery);
    const [bx, bz] = P(0, 0.06);
    const [bsx, bsz] = W(0, 0, len, 0.14);
    add('box', 'figure', bx, FL + 0.48, bz, bsx, 0.62, bsz, o.upholstery);
    const [tx, tz] = P(0, 0.04);
    const [tsx, tsz] = W(0, 0, len + 0.04, 0.12);
    add('box', 'trunk', tx, FL + 1.1, tz, tsx, 0.05, tsz, o.wood);
    for (let a = -len / 2 + 0.25; a < len / 2; a += 0.25) {
      const [cx, cz] = P(a, 0.135);
      const [csx, csz] = W(0, 0, 0.02, 0.01);
      add('box', 'figure', cx, FL + 0.5, cz, csx, 0.56, csz, o.tone);
    }
  }
  const n = Math.max(1, Math.floor(len / o.pitch));
  for (let i = 0; i < n; i++) {
    const a = -len / 2 + o.pitch * (i + 0.5);
    const [tx, tz] = P(a, 0.98);
    pedestal(s, tx, tz, '#1e1e20', o.cloth ? 'cross' : 'disc');
    if (o.cloth) clothedTop(s, tx, tz, 'square', 0.36, o.cloth, 0.3, yaw);
    else {
      add('box', 'stone', tx, FL + 0.72, tz, 0.66, 0.03, 0.66, o.tops ?? '#ece8e0', yaw);
      add('box', 'gold', tx, FL + 0.705, tz, 0.68, 0.015, 0.68, '#b8904a', yaw);
    }
    // the sitter on the banquette faces out; the chair opposite faces the wall
    const [sx, sz] = P(a, 0.42);
    const [ox, oz] = P(a, 1.58);
    const [hx, hz] = chair(s, ox, oz, yaw + Math.PI, o.chairStyle, o.upholstery, o.wood);
    const [p1x, p1z] = P(a, 0.82);
    const [p2x, p2z] = P(a, 1.14);
    if (o.food === 'fine') {
      placeSetting(s, p1x, p1z, yaw + Math.PI, r, { fine: true, served: r() < 0.6, wine: true });
      placeSetting(s, p2x, p2z, yaw, r, { fine: true, served: r() < 0.6, wine: true });
    } else {
      bistroPlate(s, p1x, p1z, yaw + Math.PI, r, 'bistro');
      bistroPlate(s, p2x, p2z, yaw, r, 'bistro');
    }
    if (r() < 0.8) human(sx, sz, yaw, o.diners[Math.floor(r() * o.diners.length)], true);
    if (r() < 0.7) human(hx, hz, yaw + Math.PI, o.diners[Math.floor(r() * o.diners.length)], true);
  }
  // blocks: the banquette and its tables and chairs
  const [bx, bz] = P(0, 0.95);
  const [bw, bd] = W(0, 0, len, 1.95);
  s.k.solid(s.x + bx, s.z + bz, bw, bd);
}

/** A framed picture on a wall facing `yaw` (into the room). */
function picture(s: Spec, x: number, y: number, z: number, w: number, h: number, yaw: number, r: () => number, frame = '#b8904a') {
  const { add } = at(s);
  add('box', 'gold', x, y, z, w + 0.12, h + 0.12, 0.05, frame, yaw);
  const [ox, oz] = turn(yaw, 0, 0.03);
  const palette = [
    ['#2a4a6a', '#c8a060', '#e8dcc0'],
    ['#6a2a2a', '#d8b080', '#2a2a2a'],
    ['#3a5a3a', '#e8d8a0', '#8a6a4a'],
    ['#1a1a2a', '#c84a3a', '#e8e0d0'],
  ][Math.floor(r() * 4)];
  add('box', 'paint', x + ox, y, z + oz, w, h, 0.01, palette[0], yaw);
  // a few strokes of colour
  for (let i = 0; i < 3; i++) {
    const [px, pz] = turn(yaw, (r() - 0.5) * w * 0.6, 0.04);
    add('box', 'paint', x + px, y + (r() - 0.5) * h * 0.5, z + pz, w * (0.2 + r() * 0.3), h * (0.15 + r() * 0.25), 0.008, palette[1 + (i % 2)], yaw);
  }
}

/** Curtains drawn either side of each pane of a glass wall (along x at z, or along z at x). */
function curtains(s: Spec, a0: number, a1: number, at0: number, along: 'x' | 'z', h: number, c: string, step = 3, door = 0) {
  const { add } = at(s);
  for (let a = a0; a <= a1 + 0.01; a += step)
    for (const o of [-0.35, 0.35]) {
      // (none across the doorway)
      if (door && Math.abs(a + o) < door / 2 + 0.4) continue;
      for (let f = 0; f < 3; f++) {
        const aa = a + o + (f - 1) * 0.12;
        const off = (f % 2 ? 0.05 : 0) * (at0 > 0 ? -1 : 1);
        if (along === 'x') add('box', 'figure', aa, FL, at0 + off, 0.13, h - FL - 0.2, 0.06, f % 2 ? c : shade(c));
        else add('box', 'figure', at0 + off, FL, aa, 0.06, h - FL - 0.2, 0.13, f % 2 ? c : shade(c));
      }
    }
  // the rail
  if (along === 'x') add('box', 'gold', (a0 + a1) / 2, h - 0.2, at0, a1 - a0 + 1, 0.05, 0.05, '#b8904a');
  else add('box', 'gold', at0, h - 0.2, (a0 + a1) / 2, 0.05, 0.05, a1 - a0 + 1, '#b8904a');
}
const shade = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.round(v * 0.82));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
};

/** A waiter's service station: a sideboard with stacked plates, napkins, carafes and a lamp. */
function serviceStation(s: Spec, x: number, z: number, yaw: number, wood: string) {
  const { add, solid } = at(s);
  add('box', 'trunk', x, FL, z, 1.4, 0.92, 0.55, wood, yaw);
  add('box', 'stone', x, FL + 0.92, z, 1.44, 0.03, 0.58, '#2a2624', yaw);
  for (let i = 0; i < 3; i++) {
    const [ox, oz] = turn(yaw, -0.45 + i * 0.12, 0);
    add('cyl', 'white', x + ox, FL + 0.95, z + oz, 0.26, 0.012 * (6 + i * 2), 0.26, '#fbfbf8');
  }
  for (let i = 0; i < 3; i++) {
    const [ox, oz] = turn(yaw, 0.15 + i * 0.16, 0.08);
    add('cyl', 'railing', x + ox, FL + 0.95, z + oz, 0.09, 0.26, 0.09, '#e0f0f4');
  }
  const [ox, oz] = turn(yaw, 0.15, -0.12);
  add('box', 'white', x + ox, FL + 0.95, z + oz, 0.5, 0.12, 0.16, '#f8f6f0', yaw);
  solid(x, z, yaw % Math.PI === 0 ? 1.5 : 0.65, yaw % Math.PI === 0 ? 0.65 : 1.5);
}

// ── Aurum ───────────────────────────────────────────────────────────────────────────────

export function fineDining(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'downtown' };
  const { add, human, walk, solid } = at(s);
  const r = rng(9404);
  const W = 34;
  const D = 26;
  const H = 5.0;
  const WOOD = '#3a2418';
  const VELVET = '#5a1a24';
  const CLOTH = '#fbfaf6';
  room(s, W, D, H, { floor: '#3e2a1e', glass: ['s', 'e'], wall: '#e8dcc8', roof: '#f2ede4', door: 3, fascia: { mat: 'gold', c: '#c8a050' }, ceiling: '#5a4430' });
  sign(s, 0, H - 0.25, D / 2 + 0.5, 6, '#ffd890', '#1a1410');
  add('box', 'stone', 0, 0.2, D / 2 + 0.6, W + 1, 0.3, 0.8, '#3a3632');
  // the ceiling: deep coffers between beams, a downlight in each
  for (let a = -W / 2 + 3.4; a < W / 2; a += 3.4) add('box', 'white', a, H - 0.42, 0, 0.3, 0.4, D - 0.6, '#efe6d6');
  for (let b = -D / 2 + 3.25; b < D / 2; b += 3.25) add('box', 'white', 0, H - 0.42, b, W - 0.6, 0.4, 0.3, '#efe6d6');
  for (let a = -W / 2 + 1.7; a < W / 2; a += 3.4) for (let b = -D / 2 + 1.6; b < D / 2; b += 3.25) add('cyl', 'glow', a, H - 0.06, b, 0.2, 0.03, 0.2, '#ffe0b0');
  // a wainscot of dark wood panels on the solid walls, gilt-framed pictures above it, sconces
  add('box', 'trunk', -W / 2 + 0.2, FL, 0, 0.08, 1.1, D - 0.4, WOOD);
  for (let b = -D / 2 + 1; b < D / 2; b += 1.2) add('box', 'gold', -W / 2 + 0.25, FL + 1.1, b, 0.04, 0.03, 1.1, '#b8904a');
  // rugs under the dining room, bordered in gold
  for (const [rx, rz, rw, rd] of [
    [-4.2, 1.2, 15.5, 16.2],
    [7.0, 1.2, 9.5, 16.2],
  ]) {
    add('box', 'paint', rx, FL + 0.004, rz, rw, 0.006, rd, '#c8a050');
    add('box', 'paint', rx, FL + 0.008, rz, rw - 0.4, 0.006, rd - 0.4, '#5a1e22');
    add('box', 'paint', rx, FL + 0.011, rz, rw - 1.4, 0.004, rd - 1.4, '#6a2a2a');
  }
  // curtains at the windows (front and east)
  curtains(s, -15.5, 15.5, D / 2 - 0.25, 'x', H, '#e8dcc0', 3, 3);
  curtains(s, -11.5, 11.5, W / 2 - 0.25, 'z', H, '#e8dcc0');
  // ── the dining room: round four- and two-tops in a grid with aisles
  const cols = [-9.6, -6.0, -2.4, 3.4, 7.0, 10.6];
  const rows = [-5.2, -1.6, 2.0, 5.6];
  let t = 0;
  for (const cx of cols)
    for (const cz of rows) {
      const four = (t++ + (cx > 0 ? 1 : 0)) % 3 !== 2;
      roundTable(s, cx, cz, four ? 0.6 : 0.45, four ? 4 : 2, r, { style: four ? 'fine' : 'arm', cloth: CLOTH, upholstery: VELVET, wood: WOOD, fine: true, diners: ['business', 'business', 'smart', 'smart'], rot: four ? Math.PI / 4 : Math.PI / 2 });
    }
  for (const cx of [-9.6, -6.0, 7.0, 10.6]) roundTable(s, cx, 9.2, 0.6, 4, r, { style: 'fine', cloth: CLOTH, upholstery: VELVET, wood: WOOD, fine: true, diners: ['business', 'smart'], rot: Math.PI / 4 });
  // the window banquette down the east side
  banquette(s, W / 2 - 0.3, 1.6, 15.4, 'z', -1, r, { cloth: CLOTH, upholstery: '#4a1a20', tone: '#3a1218', wood: WOOD, chairStyle: 'arm', diners: ['business', 'smart'], food: 'fine', pitch: 1.92 });
  // chandeliers over the room
  for (const cx of [-7.8, -0.4, 5.2, 10.6]) for (const cz of [-3.4, 3.8]) chandelier(s, cx, cz, H - 0.4, cx === -0.4 ? 1.3 : 0.9);
  // ── the bar along the west wall: counter, back bar of lit shelves and a mirror, stools
  add('box', 'trunk', -14.2, FL, 0, 0.9, 1.08, 12, WOOD);
  for (let b = -5.6; b <= 5.6; b += 0.8) add('box', 'gold', -13.74, FL + 0.15, b, 0.02, 0.8, 0.5, '#8a6a3a');
  add('box', 'stone', -14.2, FL + 1.08, 0, 1.1, 0.05, 12.2, '#2a2420');
  add('box', 'gold', -13.66, FL + 0.08, 0, 0.06, 0.06, 12, '#c8a050');
  add('box', 'trunk', -16.5, FL, 0, 0.6, 0.95, 12, '#2a1a12');
  add('box', 'glass', -16.75, 1.4, 0, 0.04, 2.0, 11, '#c8d8e0');
  add('box', 'glow', -16.7, 1.3, 0, 0.03, 0.05, 11, '#ffcc88');
  for (const y of [1.55, 2.25, 2.95]) {
    add('box', 'railing', -16.55, y, 0, 0.32, 0.03, 11, '#e8f4f8');
    add('box', 'glow', -16.7, y + 0.6, 0, 0.02, 0.03, 11, '#ffcc88');
  }
  for (let b = -5.3; b < 5.4; b += 0.26) for (const y of [1.58, 2.28, 2.98]) add('cyl', 'railing', -16.55, y, b, 0.08, 0.3 + (Math.floor(b * 7) % 3) * 0.04, 0.08, ['#2a5a2a', '#6a1a12', '#d8c890', '#2a2a3a', '#8a5a1a'][Math.floor(r() * 5)]);
  // glasses hanging over the bar and the taps
  for (let b = -4.5; b <= 4.5; b += 0.3) add('cyl', 'railing', -14.4, 2.6, b, 0.07, 0.12, 0.07, '#e8f4f8');
  add('box', 'metal', -14.4, 2.75, 0, 0.5, 0.04, 10, '#b8a070');
  solid(-13.78, 0, 1.75, 12.3);
  solid(-16.5, 0, 0.7, 12.2);
  human(-15.4, -1.5, Math.PI / 2, 'bartender');
  human(-15.4, 2.8, Math.PI / 2, 'bartender');
  for (let b = -5; b <= 5; b += 1.25) {
    const [hx, hz] = chair(s, -13.15, b, -Math.PI / 2, 'stool', VELVET, WOOD);
    if (r() < 0.45) human(hx - 0.0, hz, -Math.PI / 2, ['business', 'smart'][Math.floor(r() * 2)], true, FL + 0.3);
    if (r() < 0.5) glass(s, -13.9, FL + 1.105, b, true);
  }
  // the wine wall: a lit glass cellar of bottles in the north-west corner, the sommelier by it
  add('box', 'trunk', -16.4, FL, -10.2, 0.9, 3.8, 4.6, '#1a120c');
  add('box', 'railing', -15.93, FL + 0.1, -10.2, 0.04, 3.5, 4.3, '#d8ecf2');
  add('box', 'glow', -16.82, FL + 0.1, -10.2, 0.02, 3.5, 4.3, '#3a2a1a');
  for (let y = FL + 0.3; y < FL + 3.5; y += 0.22)
    for (let b = -12.2; b < -8.2; b += 0.16) add('sphere', 'paint', -16.05, y, b, 0.07, 0.07, 0.07, ['#2a3a1a', '#4a0a12', '#1a2a12', '#5a4a1a'][Math.floor(r() * 4)]);
  solid(-16.4, -10.2, 1.0, 4.7);
  walk([[-14.6, -9.8], [-14.6, -7.0], [-11.6, -7.0], [-11.6, -3.4], [-8.0, -3.4]], 'sommelier', 0.6);
  // ── the open kitchen behind the pass
  add('box', 'metal', 0, FL, -8.2, 22, 1.0, 0.8, '#c8ccd0');
  add('box', 'stone', 0, FL + 1.0, -8.2, 22.2, 0.04, 0.9, '#e8e8e4');
  add('box', 'metal', 0, 2.6, -8.2, 22, 0.08, 0.5, '#9aa0a6');
  for (let a = -10; a <= 10; a += 1.25) add('box', 'glow', a, 2.55, -8.2, 0.45, 0.04, 0.22, '#ff8a3a');
  for (let a = -9; a <= 9; a += 1.5) dish(s, a, FL + 1.04, -8.1, Math.floor(r() * 6), true);
  solid(0, -8.2, 22.2, 1.0);
  add('box', 'metal', 0, FL, -12.5, 26, 0.95, 0.8, '#b8bcc0');
  for (let a = -11; a <= 11; a += 2.75) {
    add('box', 'charcoal', a, FL, -11.4, 1.8, 0.92, 1.0, '#2a2c30');
    add('box', 'metal', a, FL + 0.92, -11.4, 1.8, 0.03, 1.0, '#6a6e74');
    for (const o of [-0.45, 0.45]) {
      add('cyl', 'glow', a + o, FL + 0.95, -11.25, 0.3, 0.02, 0.3, '#ff6a18');
      add('cyl', 'metal', a + o, FL + 0.97, -11.25, 0.36, 0.16, 0.36, '#9aa0a6');
    }
    add('box', 'metal', a, FL + 0.3, -10.88, 1.6, 0.4, 0.02, '#c8ccd0');
  }
  // shelves of pans and tubs on the back wall, a hood, a tall fridge at each end
  for (let a = -11; a <= 11; a += 0.55) add('cyl', 'metal', a, 2.0, -12.7, 0.22, 0.12, 0.22, '#8a9096');
  add('box', 'metal', 0, 1.9, -12.75, 26, 0.04, 0.4, '#b8bcc0');
  add('box', 'metal', 0, 3.3, -11.6, 24, 0.9, 1.8, '#c8ccd0');
  for (const a of [-14.3, 14.3]) {
    add('box', 'metal', a, FL, -12, 1.4, 2.2, 0.9, '#d0d4d8');
    add('box', 'metal', a, FL + 1.1, -11.54, 0.03, 1.0, 0.02, '#8a9096');
  }
  solid(0, -12.3, 30, 1.3);
  for (const cx of [-7, -2.5, 2.5, 7]) human(cx, -10.3, Math.PI, 'chef');
  human(-4.5, -9.0, 0, 'chef');
  human(4.5, -9.0, 0, 'chef');
  walk([[-11, -10.0], [11, -10.0]], 'chef', 0.5);
  // service stations at the kitchen corners
  serviceStation(s, -12.6, -7.6, 0, WOOD);
  serviceStation(s, 13.2, -7.6, 0, WOOD);
  // ── the staff on the floor: waiters carrying from the pass along the aisles, some with trays
  const aisles = [-3.4, 0.2, 3.8, 7.4];
  const spots: [number, number][] = [
    [-7.8, aisles[0]],
    [-4.2, aisles[1]],
    [5.2, aisles[0]],
    [8.8, aisles[2]],
    [-7.8, aisles[2]],
    [1.6, aisles[3]],
    [12.4, aisles[1]],
    [-4.2, aisles[3]],
  ];
  spots.forEach(([tx, tz], i) => {
    const ax = tx < 0 ? -0.1 : 0.9;
    walk([[ax, -7.0], [ax, tz], [tx, tz]], 'waiterFine', 0.95, i % 2 === 0);
  });
  // waiters at tables, taking orders and pouring
  for (const [wx, wz, wy] of [
    [-6.0, -3.4, Math.PI],
    [3.4, 0.2, 0],
    [10.6, 3.8, Math.PI],
    [-9.6, 7.4, Math.PI],
  ])
    human(wx + 0.6, wz, wy, 'waiterFine');
  // the maître d' at the host stand inside the door, guests arriving
  add('box', 'trunk', 2.6, FL, 11.2, 0.8, 1.15, 0.55, '#2a1a12');
  add('box', 'gold', 2.6, FL + 1.15, 11.2, 0.84, 0.03, 0.6, '#c8a050');
  add('sphere', 'glow', 2.75, FL + 1.25, 11.2, 0.12, 0.1, 0.12, '#ffe0b0');
  solid(2.6, 11.2, 0.9, 0.7);
  human(2.6, 10.55, 0, 'maitre');
  human(1.0, 11.6, -2.2, 'business');
  human(1.5, 12.1, -2.6, 'smart');
  // the grand piano with its pianist, by the window
  add('box', 'charcoal', 13.5, FL + 0.65, 10.6, 1.5, 0.3, 2.0, '#0a0a0c', 0.3);
  add('box', 'charcoal', 13.5, FL + 0.95, 10.1, 1.4, 0.04, 1.2, '#0a0a0c', 0.3);
  for (const [lx, lz] of [
    [13.0, 9.9],
    [14.1, 10.4],
    [13.4, 11.4],
  ])
    add('cyl', 'charcoal', lx, FL, lz, 0.1, 0.65, 0.1, '#0a0a0c');
  add('box', 'white', 13.1, FL + 0.7, 9.7, 1.2, 0.05, 0.2, '#f4f4f0', 0.3);
  add('box', 'charcoal', 12.8, FL, 9.0, 0.9, 0.45, 0.4, '#0a0a0c', 0.3);
  human(12.75, 8.85, 0.3, 'maitre', true);
  solid(13.5, 10.4, 2.2, 2.6);
  // plants and a pair of tall urns of flowers at the door
  for (const [px, pz] of [
    [-16, 11.8],
    [-11.8, 11.8],
    [16, -7],
  ])
    plant(s, px, pz, true, '#2a2420');
  for (const ux of [-2.4, 4.6]) {
    add('cyl', 'stone', ux, FL, 12.2, 0.5, 0.9, 0.5, '#e8e0d0');
    add('sphere', 'paint', ux, FL + 1.25, 12.2, 0.9, 0.7, 0.9, '#f4f0e8');
    add('sphere', 'paint', ux + 0.2, FL + 1.4, 12.1, 0.4, 0.35, 0.4, '#e85a8a');
  }
  // the canopy, a red carpet and the doorman
  add('box', 'charcoal', 0, 3.4, D / 2 + 2.6, 4.4, 0.18, 5, '#1a1410');
  add('box', 'gold', 0, 3.32, D / 2 + 2.6, 4.5, 0.08, 5.1, '#c8a050');
  for (const sx of [-2, 2]) add('cyl', 'gold', sx, 0.2, D / 2 + 4.9, 0.1, 3.2, 0.1, '#c8a050');
  add('box', 'paint', 0, 0.21, D / 2 + 2.6, 2.2, 0.02, 5, '#7a1020');
  human(2.4, D / 2 + 3.5, Math.PI * 0.85, 'doorman');
  // ── the terrace: a deck, two-tops under umbrellas, planters, a string of lights
  add('box', 'trunk', 0, 0.2, D / 2 + 6, W, 0.12, 8, '#8a6a4a');
  const deck: Spec = { ...s, z: z + D / 2 + 6 };
  for (const cx of [-13.5, -9, 9, 13.5]) {
    roundTable({ ...deck, k }, cx, 0, 0.45, 2, r, { style: 'arm', cloth: CLOTH, upholstery: '#e8e0d0', wood: '#2a2a2e', fine: true, diners: ['smart', 'business'], rot: Math.PI / 2, candle: false });
    add('cyl', 'metal', cx, 0.32, D / 2 + 6, 0.06, 2.4, 0.06, '#c8ccd0');
    add('cone', 'white', cx, 2.5, D / 2 + 6, 3.2, 0.7, 3.2, '#f4ecd8');
  }
  for (let a = -W / 2; a <= W / 2; a += 0.9) add('sphere', 'glow', a, 3.0 - Math.sin((((a + W / 2) % 8.5) / 8.5) * Math.PI) * 0.4, D / 2 + 9.8, 0.08, 0.1, 0.08, '#ffd890');
  for (const cx of [-W / 2, -W / 4, W / 4, W / 2]) add('cyl', 'metal', cx, 0.2, D / 2 + 9.8, 0.06, 3.0, 0.06, '#3a3e44');
  for (const cx of [-16, -5, 5, 16]) plant(s, cx, D / 2 + 9.6, false, '#d8d0c0');
  walk([[-4, D / 2 + 1.5], [-4, D / 2 + 4.4], [-11.2, D / 2 + 4.4]], 'waiterFine', 0.9, true);
}

// ── Café Lune ───────────────────────────────────────────────────────────────────────────

export function bistro(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'mixed' };
  const { add, walk } = at(s);
  const r = rng(9505);
  const W = 24;
  const D = 18;
  const H = 4.4;
  const WOOD = '#4a2e1c';
  const LEATHER = '#6a2a1a';
  const b: Spec = { k, x, z: z - 3, mix: 'mixed' };
  room(b, W, D, H, { floor: '#9a7050', glass: ['s'], wall: '#b8644a', roof: '#3a3a3e', door: 2.4, fascia: { mat: 'charcoal', c: '#1e3a2a' }, ceiling: '#5a4434' });
  const B = at(b);
  sign(s, 0, H - 0.2, -3 + D / 2 + 0.5, 6, '#f4e8c8', '#1e3a2a');
  // a striped awning over the windows and brass rails across them
  for (let a = -W / 2; a < W / 2; a += 1) add('box', 'paint', a + 0.5, H - 1.2, -3 + D / 2 + 1.1, 1.0, 0.05, 2.0, Math.floor(a) % 2 ? '#1e5a3a' : '#f4f0e6');
  for (const sx of [-1, 1]) B.add('box', 'gold', sx * 6.6, FL + 1.0, D / 2 - 0.2, 10.2, 0.03, 0.03, '#b8904a');
  // a chequered floor of terracotta and cream by the counter, wood elsewhere
  for (let a = 2.5; a < 11.8; a += 0.5) for (let c = -8.7; c < -4.6; c += 0.5) if ((Math.round(a * 2) + Math.round(c * 2)) % 2 === 0) B.add('box', 'paint', a, FL + 0.004, c, 0.5, 0.004, 0.5, '#e8dcc8');
  // brick courses on the walls, a dado rail, gilt mirrors and posters
  for (let y = 0.8; y < H - 0.4; y += 0.32) {
    B.add('box', 'paint', -W / 2 + 0.17, y, 0, 0.01, 0.025, D - 0.4, '#8a4a34');
    B.add('box', 'paint', 0, y, -D / 2 + 0.17, W - 0.4, 0.025, 0.01, '#8a4a34');
  }
  B.add('box', 'trunk', -W / 2 + 0.2, FL, 0, 0.06, 1.0, D - 0.4, WOOD);
  for (const mz of [-5, 0, 5]) {
    B.add('box', 'gold', -W / 2 + 0.22, 2.4, mz, 0.05, 1.5, 1.1, '#b8904a');
    B.add('box', 'glass', -W / 2 + 0.25, 2.4, mz, 0.02, 1.36, 0.96, '#c8d8e0');
  }
  for (const [px, wy] of [
    [-6, 1],
    [-2, 1],
    [2, 1],
  ])
    picture(b, px, 2.6, -D / 2 + 0.2, 0.8, 1.1, 0, r, wy ? '#1a1a1a' : '#b8904a');
  // pendant lamps
  for (let a = -9; a <= 9; a += 3)
    for (const c of [-3, 1.5, 5.5]) {
      B.add('cyl', 'metal', a, H - 1.0, c, 0.02, 1.0, 0.02, '#1a1a1a');
      B.add('cone', 'charcoal', a, H - 1.3, c, 0.5, 0.3, 0.5, '#1e3a2a');
      B.add('sphere', 'glow', a, H - 1.32, c, 0.16, 0.12, 0.16, '#ffd8a0');
    }
  // the chalkboard menu
  B.add('box', 'trunk', -1.5, 1.4, -D / 2 + 0.2, 4.2, 1.8, 0.06, WOOD);
  B.add('box', 'charcoal', -1.5, 1.5, -D / 2 + 0.24, 4, 1.6, 0.02, '#1a2420');
  for (let i = 0; i < 8; i++) B.add('box', 'paint', -3 + (i % 2) * 1.9, 2.8 - Math.floor(i / 2) * 0.35, -D / 2 + 0.26, 1.0 + (i % 3) * 0.3, 0.05, 0.005, '#e8e4d8');
  // the counter: pastry case, coffee machine, grinders, cups, the till; shelves of jars behind
  B.add('box', 'trunk', 7, FL, -6.2, 8.4, 1.05, 0.8, '#5a3a24');
  B.add('box', 'stone', 7, FL + 1.05, -6.2, 8.5, 0.04, 0.85, '#ece8e0');
  B.add('box', 'railing', 5.0, FL + 1.09, -6.1, 3.6, 0.5, 0.6, '#e8f4f8');
  B.add('box', 'glow', 5.0, FL + 1.58, -6.1, 3.6, 0.02, 0.5, '#fff0d8');
  for (let i = 0; i < 18; i++) B.add(i % 3 === 0 ? 'hemi' : 'cyl', 'trunk', 3.5 + (i % 6) * 0.55, FL + 1.12 + Math.floor(i / 12) * 0.22, -6.25 + (Math.floor(i / 6) % 2) * 0.28, 0.2, 0.08, 0.2, ['#d8a050', '#a85a2a', '#f4e0b0', '#8a3a1a', '#e85a8a', '#f4f0e0'][i % 6]);
  B.add('box', 'metal', 9.3, FL + 1.09, -6.3, 1.2, 0.5, 0.55, '#c8ccd0');
  B.add('box', 'charcoal', 9.3, FL + 1.3, -6.0, 0.9, 0.08, 0.1, '#2a2a2e');
  for (const o of [-0.3, 0.3]) B.add('cyl', 'metal', 9.3 + o, FL + 1.12, -5.92, 0.08, 0.14, 0.08, '#2a2a2e');
  B.add('box', 'charcoal', 10.6, FL + 1.09, -6.2, 0.4, 0.28, 0.3, '#2a2a2e');
  B.add('box', 'trunk', 7, FL, -D / 2 + 0.3, 8.4, 0.9, 0.5, WOOD);
  for (const y of [1.6, 2.2, 2.8]) {
    B.add('box', 'trunk', 7, y, -D / 2 + 0.25, 8, 0.04, 0.35, WOOD);
    for (let a = 3.3; a < 10.8; a += 0.32) B.add('cyl', 'railing', a, y + 0.02, -D / 2 + 0.25, 0.14, 0.2 + ((a * 10) % 3) * 0.04, 0.14, ['#e8d8a0', '#c87a3a', '#3a6a3a', '#e8e0d0'][Math.floor(r() * 4)]);
  }
  B.solid(7, -6.2, 8.6, 1.0);
  B.human(6.0, -7.1, 0, 'waiter');
  B.human(9.3, -7.1, 0, 'bartender');
  B.human(4.0, -5.3, Math.PI, 'casual');
  // the leather banquette down the west wall, marble two-tops in front
  banquette(b, -W / 2 + 0.25, 0.6, 15, 'z', 1, r, { cloth: null, upholstery: LEATHER, tone: '#4a1a10', wood: WOOD, chairStyle: 'bistro', diners: ['casual', 'smart', 'casual'], food: 'bistro', pitch: 1.65 });
  // marble tables on cast-iron stands in the middle, bentwood chairs
  const tables: [number, number, 2 | 4][] = [
    [-6.4, -3.6, 2],
    [-3.2, -3.6, 2],
    [-0.0, -3.6, 4],
    [-6.4, -0.4, 4],
    [-3.2, -0.4, 2],
    [0.4, -0.2, 2],
    [3.6, -1.6, 2],
    [6.8, -1.6, 4],
    [10.0, -1.6, 2],
    [-6.4, 3.0, 2],
    [-3.2, 3.0, 4],
    [0.4, 3.0, 2],
    [3.6, 1.8, 2],
    [6.8, 1.8, 2],
    [10.0, 1.8, 4],
    [-5.4, 6.2, 2],
    [-2.2, 6.2, 2],
    [5.2, 5.4, 4],
    [9.0, 5.4, 2],
  ];
  for (const [cx, cz, n] of tables) squareTable(b, cx, cz, n === 4 ? 0.42 : 0.33, n, r, { style: 'bistro', cloth: null, top: r() < 0.5 ? '#ece8e0' : '#e0dcd4', upholstery: '#5a3a24', wood: WOOD, diners: ['casual', 'smart', 'casual'], food: 'bistro', yaw: n === 2 ? Math.PI / 2 : Math.PI / 4 });
  // plants and a coat stand by the door
  for (const [px, pz] of [
    [-11, 8.2],
    [11, 8.2],
  ])
    plant(b, px, pz, true, '#1e3a2a');
  B.add('cyl', 'trunk', 2.2, FL, 8.3, 0.06, 1.8, 0.06, WOOD);
  for (let i = 0; i < 3; i++) B.add('box', 'figure', 2.2 + Math.cos(i * 2) * 0.15, FL + 1.35, 8.3 + Math.sin(i * 2) * 0.15, 0.2, 0.5, 0.12, ['#2a2a3a', '#7a5a3a', '#3a1a1a'][i]);
  // waiters doing the rounds from the counter, with trays and plates
  const routes: [number, number][] = [
    [-4.8, -2.0],
    [5.2, 0.1],
    [-1.6, 1.3],
    [8.4, 3.6],
    [-3.2, 4.6],
  ];
  routes.forEach(([tx, tz], i) => walk([[2.0, -3 - 5.2], [2.0, -3 + tz], [tx, -3 + tz]], 'waiter', 0.85, i % 2 === 0));
  // pavement tables in front, under the awning
  for (const cx of [-9.5, -6, 6, 9.5]) squareTable({ ...s, z: z - 3 + D / 2 + 2.5 }, cx, 0, 0.33, 2, r, { style: 'bistro', cloth: null, top: '#ece8e0', upholstery: '#2a2a2e', wood: '#1a1a1a', diners: ['casual', 'smart'], food: 'bistro', yaw: Math.PI / 2 });
  walk([[0, -3 + D / 2 - 0.5], [0, -3 + D / 2 + 4.3], [-7.5, -3 + D / 2 + 4.3]], 'waiter', 0.8, true);
}

// ── Route 9 ─────────────────────────────────────────────────────────────────────────────

export function diner(k: Kit, x: number, z: number) {
  const s: Spec = { k, x, z, mix: 'mixed' };
  const { add, car } = at(s);
  const r = rng(9606);
  const W = 26;
  const D = 13;
  const H = 4.2;
  const b: Spec = { k, x, z: z - 6, mix: 'mixed' };
  room(b, W, D, H, { floor: '#f0f0ec', glass: ['s', 'e', 'w'], wall: '#d8dadc', roof: '#c8ccd0', door: 2.2, fascia: { mat: 'paint', c: '#c8102e' }, ceiling: '#c8ccc8' });
  const B = at(b);
  for (let a = -W / 2 + 0.5; a < W / 2; a += 1) for (let c = -D / 2 + 0.5; c < D / 2; c += 1) if ((Math.floor(a) + Math.floor(c)) % 2 === 0) B.add('box', 'paint', a, FL + 0.003, c, 1, 0.004, 1, '#1a1a1c');
  // chrome bands outside, the neon sign on the roof, a neon tube round the ceiling inside
  add('box', 'metal', 0, 1.0, -6 + D / 2 + 0.16, W, 0.5, 0.06, '#d8dadc');
  add('box', 'paint', 0, 0.75, -6 + D / 2 + 0.17, W, 0.12, 0.06, '#c8102e');
  sign(s, 0, H + 1.0, -6 + D / 2 - 1, 9, '#ff4a8a', '#16171a');
  add('box', 'glow', 0, H + 1.9, -6 + D / 2 - 1, 6, 0.12, 0.06, '#4ad8ff');
  for (const sx of [-4, 4]) add('box', 'metal', sx, H, -6 + D / 2 - 1, 0.1, 1.5, 0.1, '#9aa0a6');
  for (const [cx, cz, sx, sz] of [
    [0, -D / 2 + 0.3, W - 0.6, 0.05],
    [0, D / 2 - 0.3, W - 0.6, 0.05],
    [-W / 2 + 0.3, 0, 0.05, D - 0.6],
    [W / 2 - 0.3, 0, 0.05, D - 0.6],
  ])
    B.add('box', 'glow', cx, H - 0.25, cz, sx, 0.06, sz, '#ff5aa8');
  // booths along the front windows: tufted red vinyl with chrome edges, formica tables
  for (let a = -10.5; a <= 10.5; a += 3.5) {
    if (Math.abs(a) < 1.5) continue;
    B.add('box', 'charcoal', a, FL, 4.8, 0.12, 0.72, 0.12, '#c8ccd0');
    B.add('box', 'white', a, FL + 0.72, 4.8, 1.25, 0.04, 0.8, '#f4ecd8');
    B.add('box', 'metal', a, FL + 0.7, 4.8, 1.29, 0.03, 0.84, '#d8dcdf');
    // the napkin dispenser, ketchup and mustard, salt and pepper
    B.add('box', 'metal', a, FL + 0.74, 4.5, 0.12, 0.14, 0.08, '#d8dcdf');
    B.add('cyl', 'paint', a + 0.12, FL + 0.74, 4.5, 0.05, 0.18, 0.05, '#c8101a');
    B.add('cyl', 'paint', a - 0.12, FL + 0.74, 4.5, 0.05, 0.18, 0.05, '#f0c020');
    for (const o of [-1, 1]) {
      B.add('box', 'figure', a + o * 1.0, FL, 4.8, 0.6, 0.45, 1.0, '#b8102a');
      B.add('box', 'metal', a + o * 1.0, FL + 0.44, 4.8, 0.62, 0.02, 1.02, '#d8dcdf');
      B.add('box', 'figure', a + o * 1.36, FL + 0.45, 4.8, 0.16, 0.75, 1.0, '#b8102a');
      for (let c = 4.45; c < 5.2; c += 0.25) B.add('box', 'figure', a + o * 1.27, FL + 0.5, c, 0.01, 0.65, 0.015, '#8a0a1a');
      B.add('box', 'metal', a + o * 1.36, FL + 1.2, 4.8, 0.18, 0.03, 1.02, '#d8dcdf');
      if (r() < 0.75) B.human(a + o * 1.08, 4.8, o > 0 ? -Math.PI / 2 : Math.PI / 2, ['casual', 'worker', 'casual'][Math.floor(r() * 3)], true);
      bistroPlate(b, a + o * 0.35, 4.8, o > 0 ? Math.PI / 2 : -Math.PI / 2, r, 'diner');
    }
    B.solid(a, 4.8, 3.3, 1.1);
  }
  // the counter with stools, a pie case and the coffee station; the hatch to the kitchen behind
  B.add('box', 'white', 0, FL, -2.2, 18, 1.05, 0.7, '#f4f0e6');
  B.add('box', 'paint', 0, FL + 0.4, -1.84, 18, 0.12, 0.02, '#c8102e');
  B.add('box', 'metal', 0, FL + 1.05, -2.2, 18.2, 0.04, 0.85, '#d8dadc');
  B.solid(0, -2.2, 18.2, 0.9);
  for (let a = -8; a <= 8; a += 1.6) {
    const [hx, hz] = chair(b, a, -1.25, Math.PI, 'stool', '#b8102a', '#1a1a1a');
    if (r() < 0.45) B.human(hx, hz, Math.PI, ['worker', 'casual'][Math.floor(r() * 2)], true, FL + 0.3);
    if (r() < 0.5) bistroPlate(b, a, -2.05, 0, r, 'diner');
  }
  B.add('box', 'railing', 6.5, FL + 1.09, -2.3, 2.4, 0.5, 0.6, '#e8f4f8');
  for (let i = 0; i < 3; i++) B.add('cyl', 'trunk', 5.7 + i * 0.8, FL + 1.12, -2.3, 0.5, 0.08, 0.5, ['#c87a3a', '#8a2a3a', '#e8c070'][i]);
  for (const cx of [-6.5, -5.8]) {
    B.add('cyl', 'railing', cx, FL + 1.09, -2.4, 0.18, 0.22, 0.18, '#e8f4f8');
    B.add('cyl', 'paint', cx, FL + 1.1, -2.4, 0.16, 0.12, 0.16, '#3a1a0a');
  }
  B.add('box', 'wall', 0, 0.2, -4.2, 26, 4, 0.2, '#d8dadc');
  B.add('box', 'charcoal', 0, 1.6, -4.1, 6, 1.0, 0.04, '#2a2a2e');
  B.add('box', 'glow', 0, 2.75, -4.1, 6, 0.12, 0.04, '#ffd8a0');
  for (let i = 0; i < 5; i++) B.add('box', 'white', -2 + i, 2.25, -4.05, 0.3, 0.2, 0.01, '#f8f4e8');
  B.human(-1.5, -5.0, 0, 'chef');
  B.human(2.0, -5.0, 0, 'chef');
  B.human(-3, -3.2, 0, 'diner');
  // the jukebox in the corner, glowing
  B.add('box', 'paint', -12, FL, -5.3, 1.0, 1.5, 0.7, '#8a1a1a');
  B.add('hemi', 'glow', -12, FL + 1.5, -5.3, 1.0, 0.6, 0.7, '#ffb84a');
  B.add('box', 'glow', -12, FL + 0.9, -4.94, 0.6, 0.4, 0.02, '#4ad8ff');
  B.solid(-12, -5.3, 1.1, 0.8);
  // waitresses with coffee pots and trays
  B.walk([[-6, -3.2], [6, -3.2]], 'diner', 0.6);
  B.walk([[-1, 3.5], [-9.6, 3.5]], 'diner', 0.9, true);
  B.walk([[1, 3.5], [9.6, 3.5]], 'diner', 0.9, true);
  // the car park out front: pickups, hatchbacks, a lorry
  const kinds = ['pickup', 'hatch', 'sedan', 'pickup', 'suv', 'van'];
  for (let i = 0; i < 6; i++) car(-12.5 + i * 5, 10, Math.PI / 2, kinds[i], ['#9a1c20', '#ececea', '#2a4a8a', '#6a6e74', '#1c1d20', '#f4f4f2'][Math.floor(r() * 6)], false, 0.2);
  car(14, -2, 0, 'truck', '#f4f4f2', false, 0.2);
}
