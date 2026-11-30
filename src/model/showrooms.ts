import { type Kit, rng } from './kit';
import { FL, type Spec, at, plant, room, sign } from './venues';
import { BRANDS, type Brand } from '../explorer/carBrands';

/**
 * The makers' showrooms, two to a lot along the downtown strip by the highway, each dressed in
 * its maker's look:
 *
 * - glass on the street and the outer side, a lit fascia with the name, a totem by the kerb;
 * - the line-up inside on lit plinths, two rows either side of a central aisle, the halo model
 *   on a turntable by the window and another out front on the forecourt under the flags;
 * - a back wall in the maker's colour with its emblem, a configurator wall of paint and leather
 *   samples, sales desks (salespeople in dark suits, clients seated), a reception desk, a
 *   lounge, a shelf of merchandise, track lights and a spotlight over each car;
 * - browsers walking among the cars.
 *
 * Every car on show carries its interior and is drawn see-through (the game bakes them into one
 * mesh per lot). Coordinates: each showroom faces +z, centred at (x, z).
 */

const W = 19;
const D = 32;
const H = 7.0;

/** A showroom for one maker; `outer` is the side (+1 east, -1 west) that is glazed. */
export function brandShowroom(k: Kit, x: number, z: number, b: Brand, outer: 1 | -1) {
  const s: Spec = { k, x, z, mix: 'downtown' };
  const { add, human, walk, car, solid, round } = at(s);
  const r = rng(Math.round(x * 13 + z * 7) + 77);
  const L = b.look;
  const dark = isDark(L.facade);
  room(s, W, D, H, { floor: L.floor, glass: ['s', outer > 0 ? 'e' : 'w'], wall: L.facade, roof: L.facade, door: 3.5, fascia: { mat: 'charcoal', c: L.facade }, ceiling: dark ? '#5a5c66' : '#e8eaee' });
  // the name on the fascia in the maker's accent, and a band of light under the roof
  sign(s, 0, H - 0.3, D / 2 + 0.5, Math.min(12, 4 + b.name.length * 0.55), L.accent, L.facade);
  add('box', 'glow', 0, H - 0.75, D / 2 + 0.44, W, 0.06, 0.04, L.accent);
  // the floor: a polished field with a border in the trim colour
  add('box', 'paint', 0, FL + 0.003, 0, W - 0.8, 0.004, D - 0.8, L.trim);
  add('box', 'plinth', 0, FL + 0.006, 0, W - 1.0, 0.004, D - 1.0, L.floor);
  // the back wall in the maker's colour, the emblem lit on it
  add('box', 'wall', 0, FL, -D / 2 + 0.25, W - 0.6, H - FL - 0.1, 0.12, L.wall);
  emblem(s, b, 0, 3.6, -D / 2 + 0.33);
  // track lights down the room and a spotlight over each car
  for (const tx of [-4.2, 0, 4.2]) add('box', 'metal', tx, H - 0.25, 0, 0.12, 0.08, D - 2, '#2a2a2e');
  for (let tz = -D / 2 + 2; tz < D / 2 - 1; tz += 1.6) for (const tx of [-4.2, 4.2]) add('cyl', 'glow', tx, H - 0.38, tz, 0.16, 0.12, 0.16, '#fff6e8');
  // ── the cars: two rows either side of the aisle, the halo model on a turntable by the window
  const models = b.models;
  const slots: [number, number, number][] = [
    [-4.2, -9.5, 0.45],
    [4.2, -9.5, -0.45],
    [-4.2, -3.0, 0.5],
    [4.2, -3.0, -0.5],
    [-4.2, 3.5, 0.55],
    [4.2, 3.5, -0.55],
  ];
  const paint = (m: string, i: number) => pickPaint(m, r, i);
  models.slice(0, 6).forEach((m, i) => {
    const [cx, cz, yaw] = slots[i];
    // a low plinth with a lit edge
    add('box', 'plinth', cx, FL, cz, 3.0, 0.12, 6.0, dark ? '#2a2a2e' : '#f8f8f6', yaw);
    add('box', 'glow', cx, FL + 0.02, cz, 3.1, 0.04, 6.1, L.accent, yaw);
    car(cx, cz, yaw, m, paint(m, i), true, FL + 0.12);
    round(cx, cz, 2.7);
    // its card on a stand at the foot of the plinth
    add('cyl', 'metal', cx + (cx > 0 ? -1 : 1) * 1.8, FL, cz + 2.4, 0.04, 1.0, 0.04, '#c8ccd0');
    add('box', 'glow', cx + (cx > 0 ? -1 : 1) * 1.8, FL + 1.0, cz + 2.4, 0.4, 0.28, 0.02, dark ? '#e8e8f0' : '#20242a', 0);
  });
  // the turntable by the window with the halo model (the first in the line-up, in another paint)
  const halo = models[0];
  add('cyl', 'plinth', 0, FL, 10, 5.8, 0.14, 5.8, dark ? '#1a1a1e' : '#2a2c30');
  add('cyl', 'glow', 0, FL + 0.02, 10, 6.0, 0.06, 6.0, L.accent);
  add('cyl', 'plinth', 0, FL + 0.14, 10, 5.4, 0.02, 5.4, dark ? '#2a2a30' : '#3a3c40');
  car(0, 10, -0.6, halo, paint(halo, 7), true, FL + 0.16);
  round(0, 10, 3.0);
  add('cyl', 'glow', 0, H - 0.12, 10, 3.2, 0.04, 3.2, '#ffffff');
  // ── the back of the room: the configurator wall, sales desks, a merchandise shelf
  add('box', 'glow', 0, 1.6, -D / 2 + 0.36, 5.6, 2.0, 0.04, dark ? '#20283a' : '#1a2230');
  for (let i = 0; i < 12; i++) add('box', 'paint', -2.4 + (i % 6) * 0.95, 2.8 - Math.floor(i / 6) * 0.38, -D / 2 + 0.35, 0.42, 0.24, 0.02, ['#c8101a', '#f0c000', '#1a4ab0', '#5ac81a', '#f4f4f2', '#0c0c0e', '#ff6a00', '#c8c8cc', '#6a1018', '#1a3a2a', '#c8b490', '#5a5e62'][i]);
  for (let i = 0; i < 6; i++) add('box', 'figure', -1.9 + i * 0.75, 0.95, -D / 2 + 0.38, 0.5, 0.36, 0.03, ['#2a1a12', '#c8b8a0', '#6a1a1a', '#1a1a1a', '#e8e0d0', '#3a2a4a'][i]);
  for (const sx of [-1, 1]) {
    const dx = sx * 5.6;
    add('box', 'white', dx, FL, -13.6, 1.8, 0.74, 0.85, dark ? '#1c1c20' : '#fbfbfa');
    add('box', 'glow', dx, FL + 0.76, -13.85, 0.6, 0.38, 0.03, '#9ab8e8');
    human(dx, -14.4, 0, 'sales');
    for (const o of [-0.45, 0.45]) {
      add('box', 'figure', dx + o, FL, -12.75, 0.5, 0.45, 0.5, L.trim === '#c8a020' ? '#3a2a1a' : '#2a2a2e');
      add('box', 'figure', dx + o, FL + 0.45, -12.52, 0.5, 0.5, 0.06, L.trim === '#c8a020' ? '#3a2a1a' : '#2a2a2e');
    }
    if (r() < 0.8) human(dx - 0.45, -12.85, Math.PI, ['business', 'smart'][Math.floor(r() * 2)], true);
    if (r() < 0.5) human(dx + 0.45, -12.85, Math.PI, ['business', 'smart'][Math.floor(r() * 2)], true);
    solid(dx, -13.3, 2.0, 2.0);
  }
  // the merchandise shelf on the inner wall: model cars, helmets, caps, bags
  const ix = -outer * (W / 2 - 0.35);
  add('box', 'trunk', ix, FL, -2, 0.45, 2.2, 8, dark ? '#1c1c20' : '#f4f4f2');
  for (let y = FL + 0.45; y < FL + 2.1; y += 0.5)
    for (let a = -5.6; a < 1.6; a += 0.55) {
      const kind = Math.floor(r() * 3);
      if (kind === 0) add('box', 'paint', ix, y + 0.04, a, 0.12, 0.06, 0.3, ['#c8101a', '#f0c000', '#1a4ab0', '#f4f4f2'][Math.floor(r() * 4)]);
      else if (kind === 1) add('sphere', 'paint', ix, y + 0.14, a, 0.24, 0.26, 0.26, [L.accent, '#0c0c0e', '#f4f4f2'][Math.floor(r() * 3)]);
      else add('box', 'figure', ix, y + 0.08, a, 0.18, 0.16, 0.3, [L.trim, '#2a2a2e'][Math.floor(r() * 2)]);
    }
  solid(ix, -2, 0.6, 8.2);
  // reception by the door, the lounge in the other front corner
  const rx = outer * 6.6;
  add('box', 'white', rx, FL, 12.6, 2.6, 1.05, 0.8, dark ? '#1c1c20' : '#fbfbfa');
  add('box', 'glow', rx, FL + 1.06, 12.6, 2.6, 0.02, 0.8, L.accent);
  solid(rx, 12.6, 2.8, 1.0);
  human(rx, 12.0, 0, 'host');
  const lx = -outer * 6.6;
  for (const [ox, oz, yaw] of [
    [0, 13.6, Math.PI],
    [-outer * 1.7, 11.8, outer * Math.PI / 2],
  ] as const) {
    add('box', 'figure', lx + ox, FL, oz, yaw === Math.PI ? 2.4 : 0.9, 0.42, yaw === Math.PI ? 0.9 : 2.4, L.trim === '#c8a020' ? '#3a2a1a' : dark ? '#3a3a40' : '#2a2a2e');
    add('box', 'figure', lx + ox + (yaw === Math.PI ? 0 : -outer * 0.38), FL + 0.42, oz + (yaw === Math.PI ? 0.38 : 0), yaw === Math.PI ? 2.4 : 0.16, 0.42, yaw === Math.PI ? 0.16 : 2.4, L.trim === '#c8a020' ? '#3a2a1a' : dark ? '#3a3a40' : '#2a2a2e');
  }
  add('box', 'plinth', lx, FL, 12, 1.2, 0.36, 0.8, L.trim);
  solid(lx - outer * 0.6, 12.6, 3.4, 3.2);
  human(lx, 13.25, Math.PI, 'business', true);
  human(lx - outer * 1.38, 11.8, outer * Math.PI / 2, 'smart', true);
  plant(s, outer * (W / 2 - 0.8), -14.8, true, dark ? '#1c1c20' : '#f4f4f2');
  plant(s, -outer * (W / 2 - 0.8), 14.4, true, dark ? '#1c1c20' : '#f4f4f2');
  // browsers and a salesperson walking among the cars
  walk([[0, 6.0], [0, -11.8]], 'business', 0.6);
  walk([[-outer * 7.5, 6.5], [-outer * 7.5, -11]], 'smart', 0.55);
  walk([[outer * 7.5, 9], [outer * 7.5, -10.5]], 'sales', 0.7);
  walk([[-6.5, 0.25], [6.5, 0.25]], 'business', 0.5);
  // ── outside: the forecourt with a car on a plinth, the flags and the totem
  add('box', 'paving', 0, 0.2, D / 2 + 6, W, 0.06, 10, dark ? '#3a3a40' : '#e4e2dc');
  const front = models[Math.min(1, models.length - 1)];
  add('box', 'plinth', 0, 0.26, D / 2 + 6.5, 6.4, 0.16, 3.4, '#2a2c30');
  add('box', 'glow', 0, 0.28, D / 2 + 6.5, 6.5, 0.04, 3.5, L.accent);
  car(0, D / 2 + 6.5, -Math.PI / 2 + 0.25 * outer, front, paint(front, 9), true, 0.42);
  solid(0, D / 2 + 6.5, 6.4, 3.4);
  for (const fx of [-8.2, -4.6, 4.6, 8.2]) {
    add('cyl', 'metal', fx, 0.2, D / 2 + 10.4, 0.1, 8, 0.1, '#d8dadc');
    add('box', 'paint', fx + 0.7, 6.6, D / 2 + 10.4, 1.3, 1.9, 0.02, L.facade);
    add('box', 'glow', fx + 0.7, 7.0, D / 2 + 10.38, 0.8, 0.36, 0.02, L.accent);
  }
  const tx = outer * (W / 2 - 1.2);
  add('box', 'charcoal', tx, 0.2, D / 2 + 9.5, 1.4, 6.5, 0.6, L.facade);
  add('box', 'glow', tx, 4.6, D / 2 + 9.82, 1.0, 1.6, 0.02, L.accent);
  emblem(s, b, tx, 3.0, D / 2 + 9.84, 0.5);
  solid(tx, D / 2 + 9.5, 1.4, 0.6);
}

/** The maker's emblem, as a lit shape: a shield, a roundel, a star, an oval, a hexagon or wings. */
function emblem(s: Spec, b: Brand, x: number, y: number, z: number, scale = 1) {
  const { add } = at(s);
  const c = b.look.accent;
  const t = b.look.trim;
  const S = scale;
  switch (b.id) {
    case 'lamborghini':
      add('box', 'gold', x, y - 0.7 * S, z, 1.2 * S, 1.6 * S, 0.04, t);
      add('box', 'charcoal', x, y - 0.55 * S, z + 0.02, 1.0 * S, 1.3 * S, 0.02, '#0c0c0e');
      add('box', 'gold', x, y - 0.1 * S, z + 0.03, 0.5 * S, 0.3 * S, 0.02, t);
      break;
    case 'ferrari':
      add('box', 'paint', x, y - 0.75 * S, z, 1.0 * S, 1.5 * S, 0.04, '#f0c000');
      add('box', 'charcoal', x, y - 0.35 * S, z + 0.02, 0.3 * S, 0.7 * S, 0.02, '#0c0c0e');
      for (const k of [0, 1, 2]) add('box', 'paint', x - 0.3 * S + k * 0.3 * S, y + 0.65 * S, z + 0.02, 0.28 * S, 0.1 * S, 0.02, ['#1a8a3a', '#f4f4f2', '#c8101a'][k]);
      break;
    case 'bugatti':
      add('cyl', 'paint', x, y, z, 1.6 * S, 0.04, 0.9 * S, '#c8101a');
      add('cyl', 'white', x, y, z + 0.02, 1.45 * S, 0.02, 0.78 * S, '#f4f4f2');
      break;
    case 'bmw':
    case 'porsche':
    case 'mercedes':
    case 'rolls':
      add('cyl', 'metal', x, y, z, 1.4 * S, 0.04, 1.4 * S, '#c8ccd0');
      add('cyl', 'paint', x, y, z + 0.02, 1.2 * S, 0.02, 1.2 * S, b.id === 'bmw' ? '#1a1a1c' : b.id === 'rolls' ? '#0c0c14' : '#2a2a2e');
      if (b.id === 'bmw')
        for (const [qx, qy, q] of [
          [-1, 1, 0],
          [1, -1, 0],
          [1, 1, 1],
          [-1, -1, 1],
        ])
          add('box', 'paint', x + qx * 0.22 * S, y + qy * 0.22 * S, z + 0.03, 0.42 * S, 0.42 * S, 0.01, q ? '#f4f4f2' : '#1a6ad8');
      else for (let i = 0; i < 3; i++) add('box', 'metal', x, y, z + 0.03, 0.06 * S, 1.0 * S, 0.01, '#e8eaec', i * ((2 * Math.PI) / 3));
      break;
    default:
      // wings either side of a badge (Bentley, Aston Martin), or a plain lit plate
      add('box', 'glow', x, y, z, 0.7 * S, 0.5 * S, 0.04, c);
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) add('box', 'metal', x + sx * (0.55 + i * 0.22) * S, y + 0.1 * S - i * 0.06 * S, z, 0.2 * S, 0.06 * S, 0.02, t);
  }
}

function isDark(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 110;
}

/** Each car on show in one of its maker's paints, not two the same in a row. */
const PAINT: Record<string, string[]> = {
  lambo: ['#5ac81a', '#ff6a00', '#f0c000', '#5a5e62', '#7a1a8a', '#0c0c0e'],
  ferrari: ['#c8101a', '#f0c000', '#c8101a', '#0c0c0e', '#1a3a7a', '#f4f4f2'],
  bugatti: ['#1a4ab0', '#c8c8cc', '#0c0c10', '#ff6a00', '#6a1018'],
  koenigsegg: ['#f4f4f2', '#1c1d20', '#ff6a00', '#c8c8cc'],
  pagani: ['#1a2a4a', '#c8101a', '#2a2a2e'],
  mclaren: ['#ff7a1a', '#f4f4f2', '#1a4ab0', '#0c0c0e'],
  rolls: ['#f6f4ee', '#141c34', '#08090b', '#4a1018'],
  bentley: ['#1a3a2a', '#f6f4ee', '#141c34', '#08090b'],
  porsche: ['#c8ccd0', '#c81a1a', '#2a9ad8', '#7ab82a', '#0c0c0e', '#f4f4f2'],
  merc: ['#08090b', '#f4f4f2', '#5a5e62', '#b4b6ba', '#3a3c40'],
  bmw: ['#1a6a4a', '#f4f4f2', '#1a4ab0', '#08090b', '#5a5e62', '#b4b6ba'],
  aston: ['#1a3a2a', '#c8e81a', '#c8ccd0', '#08090b'],
};
function pickPaint(model: string, r: () => number, i: number) {
  const list = PAINT[model.split('-')[0]] ?? ['#f4f4f2', '#08090b'];
  return list[(i + Math.floor(r() * 2)) % list.length];
}

/** The strip: which makers stand on which lot (two to a lot, west and east halves). */
export const STRIP: { lot: [number, number]; brands: [string, string] }[] = [
  { lot: [507, -327], brands: ['bugatti', 'koenigsegg'] },
  { lot: [631, -327], brands: ['lamborghini', 'ferrari'] },
  { lot: [507, -389], brands: ['mclaren', 'pagani'] },
  { lot: [-299, -389], brands: ['rolls', 'bentley'] },
  { lot: [-237, -389], brands: ['mercedes', 'bmw'] },
  { lot: [-51, -389], brands: ['porsche', 'aston'] },
];

/** Build the showrooms of one lot of the strip (the lot is centred at (x, z)). */
export function showroomLot(k: Kit, x: number, z: number, brands: [string, string]) {
  brands.forEach((id, i) => {
    const b = BRANDS.find((q) => q.id === id);
    if (b) brandShowroom(k, x + (i ? 10.25 : -10.25), z - 8, b, i ? 1 : -1);
  });
}
