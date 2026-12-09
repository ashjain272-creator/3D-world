import type { Pose } from './schema';

/**
 * Story poses as pure functions of time (seconds): angles in radians about the body's x axis
 * (negative swings a limb forward and up), elbows and knees relative to the limb above, the head's
 * pitch (negative looks up) and yaw; `walk` is the stride cadence (0 standing) for the walk cycle.
 */
export interface PoseAngles {
  shoulderL: number;
  shoulderR: number;
  elbowL: number;
  elbowR: number;
  hipL: number;
  hipR: number;
  kneeL: number;
  kneeR: number;
  headPitch: number;
  headYaw: number;
  walk: number;
  /** Small rise and fall of the whole body (breathing, a step). */
  bob: number;
}

const rest = (): PoseAngles => ({ shoulderL: 0, shoulderR: 0, elbowL: -0.12, elbowR: -0.12, hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, headPitch: 0, headYaw: 0, walk: 0, bob: 0 });

export function poseAt(pose: Pose, t: number, phase = 0): PoseAngles {
  const p = rest();
  const s = (f: number, a = 1) => Math.sin(t * f + phase) * a;
  const breathe = s(1.6, 0.015);
  switch (pose) {
    case 'idle_breathe':
      p.shoulderL = 0.04 + s(1.3, 0.03);
      p.shoulderR = -0.04 - s(1.3, 0.03);
      p.headPitch = s(0.7, 0.04);
      p.headYaw = s(0.4, 0.08);
      p.bob = breathe;
      break;
    case 'walk':
      p.walk = 9;
      break;
    case 'point_up':
      // the right arm thrown up at the sky, the head tipped back after it
      p.shoulderR = -2.75 + s(2.0, 0.04);
      p.elbowR = -0.08;
      p.shoulderL = 0.25;
      p.elbowL = -0.5;
      p.headPitch = -0.5 + s(1.2, 0.03);
      p.headYaw = 0.12;
      p.bob = breathe;
      break;
    case 'look_up':
      p.shoulderL = 0.15;
      p.shoulderR = 0.12;
      p.elbowL = -0.35;
      p.elbowR = -0.3;
      p.headPitch = -0.62 + s(0.9, 0.04);
      p.headYaw = s(0.5, 0.1) - 0.08;
      p.bob = breathe;
      break;
    case 'climb': {
      const c = s(3.2);
      p.shoulderL = -2.5 + c * 0.35;
      p.shoulderR = -2.5 - c * 0.35;
      p.elbowL = -0.5 - Math.max(0, c) * 0.6;
      p.elbowR = -0.5 - Math.max(0, -c) * 0.6;
      p.hipL = -0.6 - Math.max(0, -c) * 0.5;
      p.hipR = -0.6 - Math.max(0, c) * 0.5;
      p.kneeL = 0.9 + Math.max(0, -c) * 0.5;
      p.kneeR = 0.9 + Math.max(0, c) * 0.5;
      p.headPitch = -0.35;
      break;
    }
    case 'raise_hand':
      p.shoulderR = -2.85;
      p.elbowR = -0.35 + s(6.0, 0.35);
      p.headPitch = -0.1;
      p.bob = breathe;
      break;
    case 'freeze_shock':
      // hands up before the chest, the head pulled back, a tremor
      p.shoulderL = -0.7;
      p.shoulderR = -0.7;
      p.elbowL = -1.7;
      p.elbowR = -1.7;
      p.headPitch = -0.28 + s(31.0, 0.012);
      p.headYaw = s(27.0, 0.01);
      break;
  }
  return p;
}
