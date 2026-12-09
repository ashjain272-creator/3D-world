import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MOODS, activeMood, moodSunDir, moodState, setMood } from '../src/explorer/moods';
import { env, stylizeWater } from '../src/explorer/env';

describe('cinematic lighting presets', () => {
  it('offers the four looks, each with a sun at its intended height', () => {
    expect(Object.keys(MOODS).sort()).toEqual(['cinematic_night', 'crimson_alarm', 'crisp_stylized_day', 'golden_hour']);
    const d = new THREE.Vector3();
    // golden hour: a low sun, 18–24° up, warm, with crisp light and a cool fill
    const g = MOODS.golden_hour;
    const deg = (Math.asin(moodSunDir(g, d).y) * 180) / Math.PI;
    expect(deg).toBeGreaterThan(18);
    expect(deg).toBeLessThan(24);
    expect(d.length()).toBeCloseTo(1, 5);
    const sun = new THREE.Color(g.sun);
    expect(sun.r).toBeGreaterThan(sun.b * 1.5);
    const fill = new THREE.Color(g.hemiSky);
    expect(fill.b).toBeGreaterThan(fill.r);
    // night: no sun, a dim moon, almost no fill, a dark haze, lights at full
    const n = MOODS.cinematic_night;
    expect(n.sunIntensity).toBe(0);
    expect(n.moonIntensity).toBeGreaterThan(0);
    expect(n.hemiIntensity).toBeLessThan(0.1);
    expect(n.night).toBe(1);
    expect(new THREE.Color(n.fog).getHSL({ h: 0, s: 0, l: 0 }).l).toBeLessThan(0.12);
    // bloom only for real lights: thresholds at HDR level
    for (const m of Object.values(MOODS)) expect(m.bloom.threshold).toBeGreaterThanOrEqual(1.0);
  });

  it('switches presets on and off', () => {
    const before = moodState.id;
    setMood('crimson_alarm');
    expect(activeMood()?.id).toBe('crimson_alarm');
    setMood('nonsense' as never);
    expect(activeMood()).toBeNull();
    setMood(before);
  });
});

describe('stylised water', () => {
  it('patches a standard material with time-driven ripples, Fresnel sky, depth and rim', () => {
    const m = stylizeWater(new THREE.MeshStandardMaterial(), { edges: true, key: 'test' });
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\n#include <worldpos_vertex>',
      fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>',
    };
    m.onBeforeCompile(shader as never, undefined as never);
    expect(shader.uniforms.uTime).toBe(env.uTime);
    expect(shader.fragmentShader).toContain('fr = pow');
    expect(shader.fragmentShader).toContain('rim');
    expect(shader.fragmentShader).toContain('streak');
    expect(m.customProgramCacheKey()).toContain('stylized-water|test|true');
  });
});
