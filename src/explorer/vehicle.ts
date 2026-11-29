import type { CityFeatures } from './layout';
import { metroTrain } from './cityFeatures';

/**
 * Getting about faster than on foot: a car you can drive anywhere on the ground and on the
 * highway decks, and the city metro, which you board at a station and ride from stop to stop.
 * The rules are plain functions of state and input so they can be tested.
 */

export interface CarState {
  x: number;
  z: number;
  yaw: number;
  /** Forward speed, m/s (negative reversing). */
  speed: number;
}

export interface CarInput {
  /** -1 (brake / reverse) to 1 (accelerate). */
  throttle: number;
  /** -1 (right) to 1 (left). */
  steer: number;
  boost: boolean;
}

export const CAR = { accel: 11, brake: 26, top: 30, boost: 46, reverse: 9, drag: 0.35, radius: 1.6 };

/**
 * One step of driving: speed from throttle and drag, turning that grows with speed (a parked car
 * cannot spin on the spot), then the move, pushed out of anything solid by `resolve`; running into
 * something sheds most of the speed.
 */
export function stepCar(c: CarState, inp: CarInput, dt: number, resolve: (x: number, z: number) => [number, number]): CarState {
  let v = c.speed;
  const top = inp.boost ? CAR.boost : CAR.top;
  if (inp.throttle > 0) v += (v < 0 ? CAR.brake : CAR.accel) * inp.throttle * dt;
  else if (inp.throttle < 0) v += (v > 0 ? -CAR.brake : -CAR.accel * 0.6) * -inp.throttle * dt;
  else v -= Math.sign(v) * Math.min(Math.abs(v), (2 + Math.abs(v) * CAR.drag) * dt);
  v = Math.max(-CAR.reverse, Math.min(top, v));
  const grip = Math.min(1, Math.abs(v) / 6) * (1 - Math.min(0.5, Math.abs(v) / 90));
  const yaw = c.yaw + inp.steer * grip * 1.7 * dt * Math.sign(v || 1);
  const tx = c.x + Math.sin(yaw) * v * dt;
  const tz = c.z + Math.cos(yaw) * v * dt;
  const [x, z] = resolve(tx, tz);
  const blocked = Math.hypot(x - tx, z - tz) > 0.05;
  return { x, z, yaw, speed: blocked ? v * 0.35 : v };
}

/** The station nearest (x, z), if you stand within boarding distance of its stair towers. */
export function stationNear(f: CityFeatures, x: number, z: number, reach = 22): number | null {
  let best: number | null = null;
  let bd = reach;
  f.metro.stations.forEach((sx, i) => {
    const d = Math.hypot(x - (sx + 8), z - f.metro.z);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

export interface MetroRide {
  /** Which train, and whether you are still on the platform waiting for it. */
  train: 0 | 1;
  waiting: boolean;
  /** Asked to get off: you do at the next stop. */
  alight: boolean;
  station: number;
}

/**
 * Board at a station: you wait for whichever of the two trains next stops there (both run the
 * whole line, one on each track), and ride it.
 */
export function boardAt(f: CityFeatures, station: number, t: number): MetroRide {
  const sx = f.metro.stations[station];
  // the train that reaches this station soonest
  let best: 0 | 1 = 0;
  let bt = Infinity;
  for (const i of [0, 1] as const) {
    const pose = metroTrain(f, i);
    for (let dtt = 0; dtt < 400; dtt += 0.5)
      if (Math.abs(pose(t + dtt).x - sx) < 1) {
        if (dtt < bt) {
          bt = dtt;
          best = i;
        }
        break;
      }
  }
  return { train: best, waiting: true, alight: false, station };
}

/** Where the train is and whether it stands at a station (index), for a ride in progress. */
export function trainAt(f: CityFeatures, ride: MetroRide, t: number, y0: number) {
  const p = metroTrain(f, ride.train, y0)(t);
  const prev = metroTrain(f, ride.train, y0)(t - 0.25);
  const stopped = Math.hypot(p.x - prev.x, p.z - prev.z) < 0.01;
  const at = f.metro.stations.findIndex((sx) => Math.abs(p.x - sx) < 1.5);
  return { pose: p, stopped, station: stopped && at >= 0 ? at : null };
}

/** Where you step off at a station: the foot of its stair tower, on the boulevard's pavement. */
export function stationExit(f: CityFeatures, station: number): { x: number; z: number } {
  return { x: f.metro.stations[station] + 8, z: f.spineZ + 16 };
}
