import { describe, expect, it } from 'vitest';
import ep01 from '../src/director/episodes/ep01.json';
import test4 from '../src/director/episodes/test4.json';
import { type Anchors, cubicBezierEase, evalShotCamera, resolvePoint } from '../src/director/camera';
import { handPosition } from '../src/director/actorRig';
import { countdownLabel } from '../src/director/loreProps';
import { poseAt } from '../src/director/poses';
import { type Episode, type Pose, episodeLength, shotAt, validateEpisode } from '../src/director/schema';
import { MOODS, moodById } from '../src/explorer/moods';
import { undersideY } from '../src/director/Megastructure';

const T4 = test4 as unknown as Episode;
const E1 = ep01 as unknown as Episode;
const anchors: Anchors = {
  lumen: [-110, 0, -18],
  lumenTop: [-110, 258, -18],
  decks: [-110, 328, -18],
  lake: [-36, 0, -18],
  island: [-36, 0, -18],
  palace: [36, 0, -590],
  palaceCourt: [48.5, 3, -578],
  portal: [36, 0, -524],
};

describe('episode manifests', () => {
  it('the test reel is valid: 4 shots of 2.5 s, 10 s at 30 fps, 1080x1920', () => {
    expect(validateEpisode(T4)).toEqual([]);
    expect(T4.shots).toHaveLength(4);
    expect(T4.shots.every((s) => s.dur === 2.5)).toBe(true);
    expect(episodeLength(T4)).toEqual({ seconds: 10, frames: 300 });
    expect([T4.width, T4.height, T4.fps]).toEqual([1080, 1920, 30]);
  });

  it('the test reel opens on the megastructure and ends on the night warning', () => {
    expect(T4.shots[0].camera.preset).toBe('god_wide');
    expect(T4.shots[1].camera.preset).toBe('low_hero');
    const s3 = T4.shots[2];
    expect(s3.mood).toBe('golden_sunset');
    expect(s3.actors?.map((a) => [a.id, a.face])).toEqual([
      ['hero', 'shocked'],
      ['sidekick', 'worried'],
    ]);
    expect(s3.props?.[0].kind).toBe('monument');
    expect(s3.props?.[0].text).toEqual(['NEVER LOOK UP', 'NEVER CROSS']);
    const s4 = T4.shots[3];
    expect(s4.mood).toBe('bioluminescent_night');
    expect(s4.props?.some((p) => p.kind === 'monitor' && typeof p.countdown === 'number')).toBe(true);
  });

  it('episode 1 has 18-25 valid shots and uses every mood', () => {
    expect(validateEpisode(E1, { minShots: 18, maxShots: 25 })).toEqual([]);
    expect(new Set(E1.shots.map((s) => s.mood))).toEqual(new Set(['golden_sunset', 'crisp_cloud_day', 'bioluminescent_night', 'industrial_haze', 'crimson_alarm']));
    expect(new Set(E1.shots.map((s) => s.camera.preset)).size).toBe(5);
  });

  it('validation catches bad manifests', () => {
    const bad = JSON.parse(JSON.stringify(T4)) as Episode;
    bad.shots[0].dur = 9;
    bad.shots[1].mood = 'noon' as never;
    bad.shots[2].actors![0].id = 'stranger';
    bad.shots[2].actors![1].face = 'grin' as never;
    bad.shots[3].props![0].kind = 'sofa' as never;
    bad.shots[3].id = bad.shots[0].id;
    const p = validateEpisode(bad).join('\n');
    for (const s of ['duration', 'unknown mood', 'not in the cast', 'unknown face', 'unknown prop', 'duplicate id']) expect(p).toContain(s);
    expect(validateEpisode(T4, { minShots: 18 })).toContain('fewer than 18 shots');
  });

  it('every manifest point resolves against the set anchors', () => {
    for (const e of [T4, E1])
      for (const s of e.shots) {
        for (const k of ['from', 'to', 'lookFrom', 'lookTo'] as const) expect(resolvePoint(s.camera[k], anchors).every(Number.isFinite)).toBe(true);
        for (const a of s.actors ?? []) expect(resolvePoint(a.at, anchors).every(Number.isFinite)).toBe(true);
      }
  });
});

describe('timeline', () => {
  it('maps time to shots with progress, clamped at the ends', () => {
    expect(shotAt(T4, 0)).toMatchObject({ index: 0, u: 0, start: 0 });
    expect(shotAt(T4, 1.25)).toMatchObject({ index: 0, u: 0.5 });
    expect(shotAt(T4, 2.5)).toMatchObject({ index: 1, u: 0, start: 2.5 });
    expect(shotAt(T4, 9.999).index).toBe(3);
    expect(shotAt(T4, 50)).toMatchObject({ index: 3, u: 1 });
    // frame f of 300 at 30 fps is t = f / 30
    expect(shotAt(T4, 150 / 30).index).toBe(2);
  });
});

describe('camera', () => {
  it('cubic-bezier easing is monotonic with fixed ends; linear is the identity', () => {
    const e = cubicBezierEase(0.45, 0, 0.2, 1);
    expect(e(0)).toBe(0);
    expect(e(1)).toBe(1);
    let prev = 0;
    for (let x = 0.01; x <= 1; x += 0.01) {
      const y = e(x);
      expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = y;
    }
    const lin = cubicBezierEase(0, 0, 1, 1);
    for (const x of [0.1, 0.37, 0.8]) expect(lin(x)).toBeCloseTo(x, 4);
  });

  it('a face frame puts +z towards the faced anchor', () => {
    const p = resolvePoint({ a: 'lumen', face: 'lake', o: [0, 2, 10] }, anchors);
    expect(p[0]).toBeCloseTo(-100);
    expect(p[1]).toBe(2);
    expect(p[2]).toBeCloseTo(-18);
    expect(() => resolvePoint({ a: 'nowhere' }, anchors)).toThrow();
  });

  it('starts and ends exactly on the manifest points, and is pure', () => {
    for (const s of [...T4.shots, ...E1.shots]) {
      const a = evalShotCamera(s, 0, anchors);
      const b = evalShotCamera(s, 1, anchors);
      const from = resolvePoint(s.camera.from, anchors);
      const to = resolvePoint(s.camera.to, anchors);
      for (let i = 0; i < 3; i++) {
        expect(a.pos[i]).toBeCloseTo(from[i], 6);
        expect(b.pos[i]).toBeCloseTo(to[i], 6);
      }
      expect(evalShotCamera(s, 0.37, anchors)).toEqual(evalShotCamera(s, 0.37, anchors));
    }
  });

  it('moves smoothly: no jump between neighbouring frames', () => {
    for (const s of T4.shots) {
      const frames = Math.round(s.dur * 30);
      const span = Math.hypot(...[0, 1, 2].map((i) => resolvePoint(s.camera.to, anchors)[i] - resolvePoint(s.camera.from, anchors)[i]));
      let prev = evalShotCamera(s, 0, anchors).pos;
      for (let f = 1; f <= frames; f++) {
        const p = evalShotCamera(s, f / frames, anchors).pos;
        const step = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
        expect(step).toBeLessThan(Math.max(0.5, span * 0.12));
        prev = p;
      }
    }
  });

  it('the god_wide crane rises late (a slow start)', () => {
    const s = T4.shots[0];
    const y0 = evalShotCamera(s, 0, anchors).pos[1];
    const y1 = evalShotCamera(s, 1, anchors).pos[1];
    const yQuarter = evalShotCamera(s, 0.25, anchors).pos[1];
    expect((yQuarter - y0) / (y1 - y0)).toBeLessThan(0.25);
  });
});

describe('moods, poses and props', () => {
  it('every director mood resolves; night and alarm are genuinely dark', () => {
    for (const id of ['golden_sunset', 'crisp_cloud_day', 'bioluminescent_night', 'industrial_haze', 'crimson_alarm']) expect(moodById(id)).not.toBeNull();
    const night = moodById('bioluminescent_night')!;
    expect(night.hemiIntensity).toBeLessThan(0.1);
    expect(night.envIntensity).toBeLessThan(0.15);
    expect(night.elev).toBeLessThan(0);
    // the explorer's own presets are unchanged
    expect(Object.keys(MOODS).sort()).toEqual(['cinematic_night', 'crimson_alarm', 'crisp_stylized_day', 'golden_hour']);
  });

  it('poses are pure functions of time and point_up raises the right arm', () => {
    const all: Pose[] = ['idle_breathe', 'walk', 'point_up', 'look_up', 'climb', 'raise_hand', 'freeze_shock'];
    for (const p of all) {
      expect(poseAt(p, 1.3, 0.2)).toEqual(poseAt(p, 1.3, 0.2));
      expect(Object.values(poseAt(p, 0.7)).every(Number.isFinite)).toBe(true);
    }
    expect(poseAt('point_up', 1).shoulderR).toBeLessThan(-2.5);
    expect(poseAt('look_up', 1).headPitch).toBeLessThan(-0.4);
    expect(poseAt('walk', 1).walk).toBeGreaterThan(0);
    // the hand rises above the head when the arm points up
    expect(handPosition(-2.75, -0.08)[1]).toBeGreaterThan(1.9);
    expect(handPosition(0, 0)[1]).toBeCloseTo(0.88, 5);
  });

  it('the monitor countdown runs down on the shot clock and stops at zero', () => {
    expect(countdownLabel(14.5, 0)).toBe('00:14.50');
    expect(countdownLabel(14.5, 1.5)).toBe('00:13.00');
    expect(countdownLabel(90, 0)).toBe('01:30.00');
    expect(countdownLabel(5, 9)).toBe('00:00.00');
  });

  it('lift shafts meet a deck underside that tapers from rim to hub', () => {
    const d = { x: 0, z: 0, r: 62 };
    expect(undersideY(d, 0)).toBeCloseTo(-2.4 - 62 * 0.55);
    expect(undersideY(d, 70)).toBe(-2.4);
    expect(undersideY(d, 30)).toBeLessThan(undersideY(d, 50));
  });
});
