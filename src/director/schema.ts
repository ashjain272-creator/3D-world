/**
 * The Episode Shot Manifest: a short vertical story as a list of shots, each with a camera move,
 * a mood, and the actors and lore props in frame. Positions are given relative to named anchors
 * of the set (they move with the seed), optionally in a frame that faces another anchor.
 */

export type Vec3 = [number, number, number];

/** A point: absolute, or `o` metres from anchor `a` (in a frame whose +z points at `face`, if given). */
export type Point = Vec3 | { a: string; o?: Vec3; face?: string };

export type CameraPreset = 'god_wide' | 'low_hero' | 'ots' | 'tracking_walk' | 'macro_prop';
export type DirectorMood = 'golden_sunset' | 'crisp_cloud_day' | 'bioluminescent_night' | 'industrial_haze' | 'crimson_alarm';
export type Face = 'neutral' | 'worried' | 'shocked' | 'angry' | 'clenched' | 'smirk';
export type Pose = 'idle_breathe' | 'walk' | 'point_up' | 'look_up' | 'climb' | 'raise_hand' | 'freeze_shock';
export type PropKind = 'monument' | 'blueprint' | 'monitor' | 'photo';

export interface ShotCamera {
  preset: CameraPreset;
  from: Point;
  to: Point;
  /** Where the camera looks at the start and the end of the shot. */
  lookFrom: Point;
  lookTo: Point;
  /** Vertical field of view at the start and end (degrees). */
  fov?: [number, number];
  /** Cubic-bezier easing of the move (CSS-style x1, y1, x2, y2). */
  ease?: [number, number, number, number];
  /** Bezier control points of the path (else the preset shapes them). */
  c1?: Point;
  c2?: Point;
}

export interface ShotActor {
  id: string;
  at: Point;
  /** Facing: radians, or towards an anchor. */
  yaw?: number;
  faceTo?: Point;
  pose: Pose;
  face: Face;
  /** Walk from `at` to `to` over the shot. */
  to?: Point;
  prop?: PropKind;
}

export interface ShotProp {
  kind: PropKind;
  at: Point;
  yaw?: number;
  faceTo?: Point;
  /** Carved or printed lines (monument, photo caption). */
  text?: string[];
  /** Countdown start, seconds (monitor). */
  countdown?: number;
  scale?: number;
}

export interface Shot {
  id: string;
  /** Seconds. */
  dur: number;
  mood: DirectorMood;
  camera: ShotCamera;
  actors?: ShotActor[];
  props?: ShotProp[];
  /** One-word captions, evenly spread over the shot (burned in by the exporter). */
  words?: string[];
  note?: string;
}

export interface CastMember {
  name: string;
  role: 'hero' | 'sidekick' | 'antagonist';
  shirt: string;
  pants: string;
  skin: string;
  hair: string;
  longHair?: boolean;
  jacket?: string;
}

export interface Episode {
  id: string;
  title: string;
  fps: number;
  width: number;
  height: number;
  seed: string;
  cast: Record<string, CastMember>;
  shots: Shot[];
}

const MOODS: DirectorMood[] = ['golden_sunset', 'crisp_cloud_day', 'bioluminescent_night', 'industrial_haze', 'crimson_alarm'];
const PRESETS: CameraPreset[] = ['god_wide', 'low_hero', 'ots', 'tracking_walk', 'macro_prop'];
const FACES: Face[] = ['neutral', 'worried', 'shocked', 'angry', 'clenched', 'smirk'];
const POSES: Pose[] = ['idle_breathe', 'walk', 'point_up', 'look_up', 'climb', 'raise_hand', 'freeze_shock'];
const PROPS: PropKind[] = ['monument', 'blueprint', 'monitor', 'photo'];

const isPoint = (p: unknown): boolean =>
  (Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Number.isFinite(v))) ||
  (!!p && typeof p === 'object' && typeof (p as { a?: unknown }).a === 'string' && ((p as { o?: unknown }).o === undefined || isPoint((p as { o: unknown }).o)));

/** Problems with a manifest (empty when it is valid). */
export function validateEpisode(e: Episode, opts: { minShots?: number; maxShots?: number } = {}): string[] {
  const out: string[] = [];
  if (!e || typeof e !== 'object') return ['not an object'];
  if (!e.id) out.push('missing id');
  if (!(e.fps > 0)) out.push('fps must be positive');
  if (!(e.width > 0 && e.height > 0)) out.push('width and height must be positive');
  if (!Array.isArray(e.shots) || !e.shots.length) return [...out, 'no shots'];
  if (opts.minShots && e.shots.length < opts.minShots) out.push(`fewer than ${opts.minShots} shots`);
  if (opts.maxShots && e.shots.length > opts.maxShots) out.push(`more than ${opts.maxShots} shots`);
  const ids = new Set<string>();
  e.shots.forEach((s, i) => {
    const at = `shot ${i + 1} (${s.id})`;
    if (ids.has(s.id)) out.push(`${at}: duplicate id`);
    ids.add(s.id);
    if (!(s.dur >= 2 && s.dur <= 4.5)) out.push(`${at}: duration ${s.dur}s outside 2-4.5s`);
    if (!MOODS.includes(s.mood)) out.push(`${at}: unknown mood ${s.mood}`);
    const c = s.camera;
    if (!c || !PRESETS.includes(c.preset)) out.push(`${at}: unknown camera preset`);
    else for (const k of ['from', 'to', 'lookFrom', 'lookTo'] as const) if (!isPoint(c[k])) out.push(`${at}: camera.${k} is not a point`);
    if (c?.fov && !(c.fov.every((f) => f > 5 && f < 120))) out.push(`${at}: fov out of range`);
    if (c?.ease && !(c.ease.length === 4 && c.ease[0] >= 0 && c.ease[0] <= 1 && c.ease[2] >= 0 && c.ease[2] <= 1)) out.push(`${at}: ease x values must be in 0..1`);
    for (const a of s.actors ?? []) {
      if (!e.cast?.[a.id]) out.push(`${at}: actor ${a.id} not in the cast`);
      if (!FACES.includes(a.face)) out.push(`${at}: unknown face ${a.face}`);
      if (!POSES.includes(a.pose)) out.push(`${at}: unknown pose ${a.pose}`);
      if (!isPoint(a.at)) out.push(`${at}: actor ${a.id} position is not a point`);
    }
    for (const p of s.props ?? []) {
      if (!PROPS.includes(p.kind)) out.push(`${at}: unknown prop ${p.kind}`);
      if (!isPoint(p.at)) out.push(`${at}: prop ${p.kind} position is not a point`);
    }
  });
  return out;
}

/** Total length (seconds) and frame count. */
export function episodeLength(e: Episode): { seconds: number; frames: number } {
  const seconds = e.shots.reduce((a, s) => a + s.dur, 0);
  return { seconds, frames: Math.round(seconds * e.fps) };
}

/** Which shot a time falls in, and how far through it (0..1). */
export function shotAt(e: Episode, t: number): { index: number; shot: Shot; u: number; local: number; start: number } {
  let start = 0;
  for (let i = 0; i < e.shots.length; i++) {
    const s = e.shots[i];
    if (t < start + s.dur || i === e.shots.length - 1) {
      const local = Math.max(0, Math.min(s.dur, t - start));
      return { index: i, shot: s, u: local / s.dur, local, start };
    }
    start += s.dur;
  }
  throw new Error('no shots');
}
