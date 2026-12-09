import { Bloom, DepthOfField, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, Effect, ToneMappingMode } from 'postprocessing';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { activeMood } from '../../explorer/moods';
import { nightUniform } from '../../explorer/night';
import * as THREE3 from 'three';
import type * as THREE from 'three';
import type { Quality } from '../../state/settings';

/**
 * Post-processing by quality tier:
 *  - low: none (plain renderer output);
 *  - medium: bloom;
 *  - high: bloom, SMAA anti-aliasing, a subtle vignette, and optional depth of field.
 * Tone mapping is applied at the end of the chain (the renderer's own tone
 * mapping does not reach the composer's render targets).
 */
/**
 * Colour grade, applied after tone mapping:
 *  - an S-curve for contrast that protects shadows and highlights,
 *  - split toning (cool shadows, warm highlights) — the classic
 *    teal/amber complementary pairing that separates forms,
 *  - saturation weighted to leave skin-like mid tones alone,
 *  - a touch of lift so blacks never crush to pure black.
 */
class GradeEffect extends Effect {
  constructor(strength: number) {
    super(
      'GradeEffect',
      /* glsl */ `
      uniform float uStrength;
      uniform float uCurve;
      uniform float uVibrance;
      uniform vec3 uShadow;
      uniform vec3 uHigh;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec3 s = c * c * (3.0 - 2.0 * c);
        c = mix(c, s, uCurve * uStrength);
        c *= mix(uShadow, vec3(1.0), smoothstep(0.0, 0.45, l));
        c *= mix(vec3(1.0), uHigh, smoothstep(0.5, 1.0, l));
        // vibrance: lifts the muted colours more than the already saturated ones, and leaves
        // skin-like mid tones gentler
        float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float mx = max(c.r, max(c.g, c.b));
        float mn = min(c.r, min(c.g, c.b));
        float satNow = (mx - mn) / max(mx, 1e-4);
        float sat = 1.0 + uVibrance * uStrength * (1.0 - satNow) * (1.0 - abs(l2 - 0.5) * 1.2);
        c = mix(vec3(l2), c, sat);
        c = c * 0.97 + 0.018;
        outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
      }`,
      {
        blendFunction: BlendFunction.NORMAL,
        uniforms: new Map<string, THREE3.Uniform>([
          ['uStrength', new THREE3.Uniform(strength)],
          ['uCurve', new THREE3.Uniform(0.35)],
          ['uVibrance', new THREE3.Uniform(0.22)],
          ['uShadow', new THREE3.Uniform(new THREE3.Vector3(0.86, 0.97, 1.08))],
          ['uHigh', new THREE3.Uniform(new THREE3.Vector3(1.07, 1.01, 0.9))],
        ]),
      },
    );
  }
}

/**
 * Follows the lighting each frame: the grade takes the cinematic preset's contrast, vibrance and
 * tints (or the default teal/amber split); bloom stays thresholded at HDR level so only real
 * lights glow (lit windows, lamps, beacons, fountain jets), a touch stronger after dark.
 */
function Tuner({ grade, bloom, baseIntensity, baseThreshold }: { grade: GradeEffect | null; bloom: React.MutableRefObject<BloomEffectT | null>; baseIntensity: number; baseThreshold: number }) {
  useFrame(() => {
    const m = activeMood();
    const n = nightUniform.value;
    if (grade) {
      const u = grade.uniforms;
      if (m) {
        u.get('uCurve')!.value = 0.35 + (m.grade.contrast - 1) * 2.2;
        u.get('uVibrance')!.value = m.grade.vibrance;
        (u.get('uShadow')!.value as THREE3.Vector3).set(...m.grade.shadow);
        (u.get('uHigh')!.value as THREE3.Vector3).set(...m.grade.highlight);
      } else {
        u.get('uCurve')!.value = 0.42;
        u.get('uVibrance')!.value = 0.22;
        (u.get('uShadow')!.value as THREE3.Vector3).set(0.86, 0.97, 1.08);
        (u.get('uHigh')!.value as THREE3.Vector3).set(1.07, 1.01, 0.9);
      }
    }
    const b = bloom.current;
    if (b) {
      b.intensity = m ? m.bloom.intensity : baseIntensity * (0.75 + 0.35 * n);
      b.luminanceMaterial.threshold = m ? m.bloom.threshold : baseThreshold;
    }
  });
  return null;
}

type BloomEffectT = { intensity: number; luminanceMaterial: { threshold: number } };

function Grade({ strength, bloom, baseIntensity, baseThreshold }: { strength: number; bloom: React.MutableRefObject<BloomEffectT | null>; baseIntensity: number; baseThreshold: number }) {
  const fx = useMemo(() => new GradeEffect(strength), [strength]);
  return (
    <>
      <primitive object={fx} dispose={null} />
      <Tuner grade={fx} bloom={bloom} baseIntensity={baseIntensity} baseThreshold={baseThreshold} />
    </>
  );
}

export function PostFX({ quality, bloom = 0.9, threshold = 0.72, dofTarget, grade = 0 }: { quality: Quality; bloom?: number; threshold?: number; dofTarget?: THREE.Vector3 | null; grade?: number }) {
  const bloomRef = useRef<BloomEffectT | null>(null);
  if (quality === 'low') return null;
  const tuned = grade ? <Grade strength={grade} bloom={bloomRef} baseIntensity={bloom} baseThreshold={threshold} /> : <></>;
  if (quality === 'medium')
    return (
      <EffectComposer multisampling={0}>
        <Bloom ref={bloomRef as never} intensity={bloom} luminanceThreshold={threshold} luminanceSmoothing={0.25} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        {tuned}
        <Vignette eskil={false} offset={0.32} darkness={0.38} />
      </EffectComposer>
    );
  return (
    <EffectComposer multisampling={0}>
      <Bloom ref={bloomRef as never} intensity={bloom} luminanceThreshold={threshold} luminanceSmoothing={0.25} mipmapBlur />
      {dofTarget ? <DepthOfField target={dofTarget} focalLength={0.04} bokehScale={3} height={480} /> : <></>}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {tuned}
      <Vignette eskil={false} offset={0.3} darkness={0.42} />
      <SMAA />
    </EffectComposer>
  );
}
