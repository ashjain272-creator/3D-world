import * as THREE from 'three';

/**
 * Cinematic lighting presets. With none chosen the sky follows the simulation clock and weather
 * as always; with one chosen (URL `?mood=golden_hour`, or `window.__genesis.mood('…')`) the sun's
 * height and colour, the fill light, the sky, the fog and the colour grade are set by the preset.
 *
 * - golden_hour: a low amber sun (about 21°) with crisp shadows, cool sky-blue fill in the shade,
 *   richer colour and a warm scattering haze instead of grey;
 * - crisp_stylized_day: a high clean sun, deep blue sky, clear air;
 * - cinematic_night: moonlight from a cool low angle, almost no fill, a dark navy haze, so lit
 *   windows, lamps and fountains carry the picture;
 * - crimson_alarm: a sun just down, a blood-red sky and haze, the city lit and pulsing red.
 */
export type MoodId = 'golden_hour' | 'crisp_stylized_day' | 'cinematic_night' | 'crimson_alarm';

export interface Mood {
  id: MoodId;
  /** Sun elevation (sin of the angle above the horizon) and azimuth (radians, from +x towards +z). */
  elev: number;
  azimuth: number;
  /** Overrides for how dark it is (drives lit windows and lamps); else from the sun's height. */
  night?: number;
  sun: string;
  sunIntensity: number;
  /** The cool moon that takes over the shadows at night. */
  moonIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  zenith: string;
  horizon: string;
  /** The pale band between horizon and zenith. */
  mid?: string;
  /** The haze: its colour (the horizon blends into it), start and end distances (metres). */
  fog: string;
  fogNear: number;
  fogFar: number;
  envIntensity: number;
  /** Colour grade: contrast, vibrance, shadow and highlight tints; bloom strength and threshold. */
  grade: { contrast: number; vibrance: number; shadow: [number, number, number]; highlight: [number, number, number] };
  bloom: { intensity: number; threshold: number };
  /** A slow pulse of the fill light (the alarm). */
  pulse?: number;
}

export const MOODS: Record<MoodId, Mood> = {
  golden_hour: {
    id: 'golden_hour',
    elev: Math.sin((21 * Math.PI) / 180),
    azimuth: -0.55,
    sun: '#ffb062',
    sunIntensity: 3.6,
    moonIntensity: 0,
    hemiSky: '#86b4ff',
    hemiGround: '#9a7048',
    hemiIntensity: 0.5,
    zenith: '#3c84d8',
    horizon: '#ffcf98',
    mid: '#cfe2e6',
    fog: '#f0b88a',
    fogNear: 120,
    fogFar: 3200,
    envIntensity: 0.5,
    grade: { contrast: 1.15, vibrance: 0.32, shadow: [0.84, 0.94, 1.1], highlight: [1.1, 1.0, 0.86] },
    bloom: { intensity: 0.5, threshold: 1.05 },
  },
  crisp_stylized_day: {
    id: 'crisp_stylized_day',
    elev: Math.sin((52 * Math.PI) / 180),
    azimuth: -0.9,
    sun: '#fff2de',
    sunIntensity: 3.1,
    moonIntensity: 0,
    hemiSky: '#a8ccff',
    hemiGround: '#8a7a64',
    hemiIntensity: 0.62,
    zenith: '#2a72d6',
    horizon: '#c6e2ff',
    mid: '#8ec0f2',
    fog: '#cfe4fb',
    fogNear: 200,
    fogFar: 3800,
    envIntensity: 0.55,
    grade: { contrast: 1.12, vibrance: 0.26, shadow: [0.88, 0.96, 1.08], highlight: [1.04, 1.01, 0.96] },
    bloom: { intensity: 0.4, threshold: 1.05 },
  },
  cinematic_night: {
    id: 'cinematic_night',
    elev: -0.45,
    azimuth: -0.55,
    night: 1,
    sun: '#ffb062',
    sunIntensity: 0,
    moonIntensity: 0.55,
    hemiSky: '#203660',
    hemiGround: '#0e0c0a',
    hemiIntensity: 0.05,
    zenith: '#02050e',
    horizon: '#0c1830',
    fog: '#0b1528',
    fogNear: 90,
    fogFar: 2400,
    envIntensity: 0.1,
    grade: { contrast: 1.18, vibrance: 0.24, shadow: [0.8, 0.9, 1.16], highlight: [1.12, 1.0, 0.84] },
    bloom: { intensity: 0.6, threshold: 1.05 },
  },
  crimson_alarm: {
    id: 'crimson_alarm',
    elev: 0.07,
    azimuth: 0.4,
    night: 0.85,
    sun: '#ff3a1a',
    sunIntensity: 1.1,
    moonIntensity: 0.2,
    hemiSky: '#a0181a',
    hemiGround: '#2a0806',
    hemiIntensity: 0.22,
    zenith: '#1a0204',
    horizon: '#e0381e',
    mid: '#6a1012',
    fog: '#8a1c14',
    fogNear: 70,
    fogFar: 2000,
    envIntensity: 0.18,
    grade: { contrast: 1.22, vibrance: 0.2, shadow: [0.9, 0.78, 0.82], highlight: [1.16, 0.92, 0.84] },
    bloom: { intensity: 0.65, threshold: 1.05 },
    pulse: 0.45,
  },
};

const fromUrl = (() => {
  try {
    const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '').get('mood');
    return q && q in MOODS ? (q as MoodId) : null;
  } catch {
    return null;
  }
})();

/** The chosen preset (null: follow the clock and the weather). */
export const moodState: { id: MoodId | null; version: number } = { id: fromUrl, version: 0 };

export function setMood(id: MoodId | null): void {
  moodState.id = id && id in MOODS ? id : null;
  moodState.version++;
}

export function activeMood(): Mood | null {
  return moodState.id ? MOODS[moodState.id] : null;
}

/** The sun's direction for a preset. */
export function moodSunDir(m: Mood, out: THREE.Vector3): THREE.Vector3 {
  const c = Math.sqrt(Math.max(0, 1 - m.elev * m.elev));
  return out.set(Math.cos(m.azimuth) * c, m.elev, Math.sin(m.azimuth) * c).normalize();
}
