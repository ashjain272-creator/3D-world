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
export type MoodId = 'golden_hour' | 'crisp_stylized_day' | 'cinematic_night' | 'crimson_alarm' | DirectorMoodId;
/** The director's five story moods (see src/director). */
export type DirectorMoodId = 'golden_sunset' | 'crisp_cloud_day' | 'bioluminescent_night' | 'industrial_haze';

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

export const MOODS: Record<'golden_hour' | 'crisp_stylized_day' | 'cinematic_night' | 'crimson_alarm', Mood> = {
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

/**
 * The director's story moods. Night and alarm drop the sun, the sky's fill and the reflections
 * to almost nothing, so ground, sandstone and plazas sink into cool shadow and the lit windows,
 * lamps and screens carry the frame.
 * - golden_sunset: a sun 12° up, deep amber light, long shadows, a gold-to-blue sky;
 * - crisp_cloud_day: a high clean sun, bright cumulus, cool clear air;
 * - bioluminescent_night: a dim teal moon, near-black fill, a deep blue-green haze;
 * - industrial_haze: a weak copper sun through warm smog, low contrast, short views;
 * - crimson_alarm: (shared with the explorer's presets) a blood-red dusk.
 */
export const DIRECTOR_MOODS: Record<DirectorMoodId, Mood> = {
  golden_sunset: {
    ...MOODS.golden_hour,
    id: 'golden_sunset',
    elev: Math.sin((12 * Math.PI) / 180),
    sun: '#ff9a48',
    sunIntensity: 3.8,
    hemiIntensity: 0.42,
    horizon: '#ffb878',
    mid: '#e8d6c0',
    zenith: '#3a74c4',
    fog: '#eaa070',
    grade: { contrast: 1.18, vibrance: 0.36, shadow: [0.82, 0.92, 1.12], highlight: [1.14, 0.99, 0.82] },
  },
  crisp_cloud_day: {
    ...MOODS.crisp_stylized_day,
    id: 'crisp_cloud_day',
    elev: Math.sin((48 * Math.PI) / 180),
    zenith: '#2c78dc',
    mid: '#9ccaf6',
    horizon: '#d2e8ff',
  },
  bioluminescent_night: {
    ...MOODS.cinematic_night,
    id: 'bioluminescent_night',
    moonIntensity: 0.32,
    hemiSky: '#123850',
    hemiGround: '#05080a',
    hemiIntensity: 0.03,
    zenith: '#010409',
    horizon: '#06202a',
    mid: '#03121c',
    fog: '#062030',
    envIntensity: 0.05,
    grade: { contrast: 1.2, vibrance: 0.3, shadow: [0.76, 0.96, 1.14], highlight: [1.12, 1.0, 0.86] },
    bloom: { intensity: 0.7, threshold: 1.05 },
  },
  industrial_haze: {
    id: 'industrial_haze',
    elev: Math.sin((28 * Math.PI) / 180),
    azimuth: 0.9,
    sun: '#ffb070',
    sunIntensity: 2.0,
    moonIntensity: 0,
    hemiSky: '#a89a88',
    hemiGround: '#5a4a3a',
    hemiIntensity: 0.55,
    zenith: '#7a7a78',
    horizon: '#c8a888',
    mid: '#b0a090',
    fog: '#b89878',
    fogNear: 40,
    fogFar: 1300,
    envIntensity: 0.3,
    grade: { contrast: 1.04, vibrance: 0.1, shadow: [0.98, 0.94, 0.9], highlight: [1.08, 1.0, 0.9] },
    bloom: { intensity: 0.45, threshold: 1.05 },
  },
};

const ALL: Record<MoodId, Mood> = { ...MOODS, ...DIRECTOR_MOODS } as Record<MoodId, Mood>;

const fromUrl = (() => {
  try {
    const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '').get('mood');
    return q && q in ALL ? (q as MoodId) : null;
  } catch {
    return null;
  }
})();

/** The chosen preset (null: follow the clock and the weather). */
export const moodState: { id: MoodId | null; version: number } = { id: fromUrl, version: 0 };

export function setMood(id: MoodId | null): void {
  moodState.id = id && id in ALL ? id : null;
  moodState.version++;
}

export function activeMood(): Mood | null {
  return moodState.id ? ALL[moodState.id] : null;
}

/** The sun's direction for a preset. */
/** Every preset, the explorer's and the director's. */
export function moodById(id: string): Mood | null {
  return (ALL as Record<string, Mood>)[id] ?? null;
}

export function moodSunDir(m: Mood, out: THREE.Vector3): THREE.Vector3 {
  const c = Math.sqrt(Math.max(0, 1 - m.elev * m.elev));
  return out.set(Math.cos(m.azimuth) * c, m.elev, Math.sin(m.azimuth) * c).normalize();
}
