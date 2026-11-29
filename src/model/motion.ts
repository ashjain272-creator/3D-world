import * as THREE from 'three';
import type { Mat, Shape } from './kit';

/**
 * The moving parts of the model estates (in the game): cars on the boulevards, the ring road and
 * the highway; the metro train; the fountain's jets; people walking the lake promenade. Each mover
 * is a set of pieces around its own origin (front along local +x) and a pose for any time t, in
 * the estate's own coordinates. Poses are pure functions of time.
 */
export interface MPiece {
  shape: Shape;
  mat: Mat;
  m: THREE.Matrix4;
  c: THREE.Color;
}

export interface MPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Uniform scale (0 hides the mover). */
  s?: number;
  /** Extra stretch along y (fountain jets). */
  sy?: number;
}

export interface MMover {
  pieces: MPiece[];
  pose: (t: number) => MPose;
}

type P2 = [number, number];

function piece(shape: Shape, mat: Mat, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, yaw = 0): MPiece {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));
  return { shape, mat, m, c: new THREE.Color(color) };
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CAR_COLOURS = ['#f4f4f4', '#1a1a1a', '#8a9098', '#b0202a', '#1e3c6e', '#d8d2c4', '#2f4f3f', '#c8c8cc'];

/** A model car, front along +x, the same as the still ones. */
function carPieces(color: string): MPiece[] {
  const out = [
    piece('box', 'car', 0, 0.3, 0, 4.4, 0.75, 1.85, color),
    piece('box', 'carGlass', -0.3, 1.05, 0, 2.4, 0.62, 1.7, '#1b222a'),
    piece('box', 'car', -0.3, 1.66, 0, 2.2, 0.08, 1.6, color),
  ];
  for (const s of [-1, 1]) {
    out.push(piece('box', 'glow', 2.21, 0.65, s * 0.65, 0.05, 0.16, 0.36, '#fff6e0'));
    out.push(piece('box', 'glow', -2.21, 0.7, s * 0.65, 0.05, 0.14, 0.4, '#ff2a2a'));
  }
  for (const a of [-1.4, 1.4]) for (const s of [-1, 1]) out.push(piece('cyl', 'charcoal', a, 0, s * 0.85, 0.66, 0.3, 0.66, '#1a1a1a'));
  return out;
}

/** A polyline moved sideways by `o` (along (dz, -dx), as the boulevards place their lanes). */
function offsetLine(pts: P2[], o: number, closed: boolean): P2[] {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [p[0] + (dz / l) * o, p[1] - (dx / l) * o] as P2;
  });
}

/**
 * Drive along a path at a steady speed: round and round a closed path, or along an open one and
 * back to its start (shrinking away over the last few metres so the jump is not seen).
 */
function drive(pts: P2[], closed: boolean, speed: number, phase: number, reverse: boolean, y: number): (t: number) => MPose {
  const line = closed ? [...pts, pts[0]] : pts;
  const dist = [0];
  for (let i = 1; i < line.length; i++) dist.push(dist[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const L = dist[dist.length - 1];
  return (t) => {
    let s = (((phase * L + t * speed) % L) + L) % L;
    if (reverse) s = L - s;
    let i = 1;
    while (i < dist.length - 1 && dist[i] < s) i++;
    const a = line[i - 1];
    const b = line[i];
    const u = (s - dist[i - 1]) / (dist[i] - dist[i - 1] || 1);
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const edge = closed ? 1 : Math.min(1, s / 8, (L - s) / 8);
    return { x: a[0] + dx * u, y, z: a[1] + dz * u, yaw: Math.atan2(-dz, dx) + (reverse ? Math.PI : 0), s: Math.max(0, edge) };
  };
}

/** Traffic on the Residences boulevard (the same lanes as the still cars of the demo). */
export function residencesMotion(): MMover[] {
  const r = rng(31);
  const road: P2[] = [[-152, -138], [-152, 92]];
  for (let q = 1; q <= 8; q++) {
    const a = Math.PI + (q / 8) * (Math.PI / 2);
    road.push([-122 + Math.cos(a) * 30, 92 - Math.sin(a) * 30]);
  }
  road.push([173, 122]);
  const out: MMover[] = [];
  for (const s of [-1, 1])
    for (const lane of [4, 8.6]) {
      const line = offsetLine(road, s * lane, false);
      for (let k = 0; k < 8; k++)
        out.push({ pieces: carPieces(CAR_COLOURS[Math.floor(r() * CAR_COLOURS.length)]), pose: drive(line, false, lane < 6 ? 11 : 14, k / 8 + r() * 0.05, s > 0, 0) });
    }
  return out;
}

/** Downtown: ring-road and highway traffic, the metro train, the fountain, promenade walkers. */
export function downtownMotion(): MMover[] {
  const r = rng(47);
  const out: MMover[] = [];
  // the ring boulevard, both directions, two lanes each
  const ring: P2[] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    ring.push([Math.cos(a) * 470, 30 + Math.sin(a) * 370]);
  }
  for (const s of [-1, 1])
    for (const lane of [5.5, 11.5]) {
      const line = offsetLine(ring, s * lane, true);
      for (let k = 0; k < 18; k++) out.push({ pieces: carPieces(CAR_COLOURS[Math.floor(r() * CAR_COLOURS.length)]), pose: drive(line, true, lane < 8 ? 12 : 15, k / 18 + r() * 0.03, s > 0, 0.2) });
    }
  // the highway: five lanes each way
  for (const s of [-1, 1])
    for (const lane of [6, 10.5, 15, 19.5, 24]) {
      const z = -500 + s * lane;
      for (let k = 0; k < 7; k++) out.push({ pieces: carPieces(CAR_COLOURS[Math.floor(r() * CAR_COLOURS.length)]), pose: drive([[-670, z], [670, z]], false, 18 + lane * 0.6, k / 7 + r() * 0.05, s > 0, 0.2) });
    }
  // the metro train: five cars shuttling along the viaduct, stopping at the station
  const train: MPiece[] = [];
  for (let c = 0; c < 5; c++) {
    train.push(piece('box', 'white', -44 + c * 22, 0, 0, 21, 3.4, 3, '#f4f4f4'));
    train.push(piece('box', 'window', -44 + c * 22, 1.2, -1.55, 20, 1.3, 0.1, '#cfe6ff'));
    train.push(piece('box', 'window', -44 + c * 22, 1.2, 1.55, 20, 1.3, 0.1, '#cfe6ff'));
  }
  const stops = [-560, 120, 560];
  const legs: { a: number; b: number; time: number }[] = [];
  for (let i = 0; i < stops.length - 1; i++) legs.push({ a: stops[i], b: stops[i + 1], time: (Math.abs(stops[i + 1] - stops[i]) / 18) * 1.3 });
  const dwell = 12;
  const oneWay = legs.reduce((s, l) => s + l.time + dwell, 0);
  out.push({
    pieces: train,
    pose: (t) => {
      let u = t % (oneWay * 2);
      const back = u >= oneWay;
      if (back) u -= oneWay;
      let x = stops[0];
      for (const l of back ? [...legs].reverse() : legs) {
        const a = back ? l.b : l.a;
        const b = back ? l.a : l.b;
        if (u < dwell) {
          x = a;
          break;
        }
        u -= dwell;
        if (u < l.time) {
          const k = u / l.time;
          x = a + (b - a) * k * k * (3 - 2 * k);
          break;
        }
        u -= l.time;
        x = b;
      }
      return { x, y: 13.6, z: -456, yaw: 0 };
    },
  });
  // the fountain: seventy jets rising and falling in waves along the arc
  for (let q = 0; q < 70; q++) {
    const t0 = q / 69;
    const a = Math.PI * (0.15 + t0 * 0.7);
    const fx = 40 + Math.cos(a) * 140;
    const fz = 150 - Math.sin(a) * 60;
    const h = 8 + Math.abs(Math.sin(t0 * Math.PI * 4)) * 30;
    out.push({
      pieces: [piece('cone', 'glow', 0, 0, 0, 1.1, 1, 1.1, q % 3 ? '#e8f6ff' : '#9fd4ff')],
      pose: (t) => ({ x: fx, y: 0.75, z: fz, yaw: 0, sy: h * (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.4 - q * 0.32))) }),
    });
  }
  // people strolling round the lake, both ways
  const CLOTHES = ['#f4f4f2', '#1e2a3a', '#c8102e', '#4aa3d8', '#2f4f3f', '#e8a030', '#6a4a8a', '#d8d2c4'];
  for (let i = 0; i < 160; i++) {
    const a0 = r() * Math.PI * 2;
    const ra = 200 + r() * 6;
    const rb = 70 + r() * 6;
    const dir = r() < 0.5 ? 1 : -1;
    const w = (1.1 + r() * 0.4) / 140;
    const h = 1.55 + r() * 0.3;
    out.push({
      pieces: [
        piece('cyl', 'figure', 0, 0, 0, 0.42, h * 0.82, 0.32, CLOTHES[Math.floor(r() * CLOTHES.length)]),
        piece('sphere', 'figure', 0, h * 0.9, 0, 0.26, 0.3, 0.26, ['#e8c4a0', '#c89870', '#8a5a3a', '#f0d0b0'][Math.floor(r() * 4)]),
      ],
      pose: (t) => {
        const a = a0 + dir * w * t;
        return { x: 40 + Math.cos(a) * ra, y: 0.3 + Math.abs(Math.sin(t * 6 + i)) * 0.05, z: 110 + Math.sin(a) * rb, yaw: Math.atan2(-dir * Math.cos(a) * rb, -dir * Math.sin(a) * ra) };
      },
    });
  }
  return out;
}
