import { useFrame, useThree } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { skyAt, skyFragment, skyPalette, skyVertex } from './skyDome';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { drawDistance } from './lod';
import { Rng } from '../sim/rng';
import { localHour } from '../sim/time';
import type { Planet, StarSystem } from '../sim/types';
import { getWorld } from '../state/store';
import { glowSprite } from '../cosmos/planetTexture';
import { nightUniform } from './City';
import { playerState } from './explorerStore';
import { NOISE_GLSL, env as envU, fixedClock } from './env';
import { activeMood, moodState, moodSunDir } from './moods';

/** Where the moon's light comes from at night: high and to one side, cool, for soft silhouettes. */
const MOON_DIR = new THREE.Vector3(-0.45, 0.62, -0.32).normalize();
const MOON_COL = new THREE.Color('#86a4ff');
const tmpCol = new THREE.Color();


export interface Environment {
  sunDir: THREE.Vector3;
  night: number;
}

/**
 * Sky, sun, moonlight, fog and weather, all derived from the simulation
 * clock and the planet's atmosphere and current weather.
 */
export function SkyWeather({ planet, system, quality, warm = false, cold = false, bounce }: { planet: Planet; system: StarSystem; quality: 'low' | 'medium' | 'high'; warm?: boolean; cold?: boolean; bounce?: string }) {
  const bounceCol = useMemo(() => new THREE.Color(bounce ?? '#6a5a48'), [bounce]);
  const { scene, gl } = useThree();
  const envTimer = useRef(0);
  const envElev = useRef(99);
  const envMood = useRef(-1);
  const envRT = useRef<THREE.WebGLRenderTarget | null>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const moonLight = useRef<THREE.DirectionalLight>(null);
  const flash = useRef(0);
  const sunPos = useRef(new THREE.Vector3(0, 1, 0));
  const fogColor = useMemo(() => new THREE.Color(), []);
  const weather = planet.environment.weather;
  const stars = useRef<THREE.Points>(null);
  const sky = useRef<THREE.Mesh>(null);
  const clouds = useRef<THREE.Mesh>(null);
  const cloudMat = useMemo(() => cloudMaterial(), []);
  useEffect(() => () => cloudMat.dispose(), [cloudMat]);
  const palette = useMemo(() => skyPalette(planet, system.star.spectralClass), [planet, system.star.spectralClass]);
  const skyCols = useMemo(() => ({ zenith: new THREE.Color(), horizon: new THREE.Color(), ground: new THREE.Color(), sun: new THREE.Color() }), []);
  const skyUniforms = useMemo(
    () => ({
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGround: { value: new THREE.Color() },
      uSun: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunSize: { value: 0.0016 * Math.max(0.6, Math.min(2.2, system.star.radius / Math.max(0.3, planet.orbit))) },
      uDay: { value: 1 },
      uMid: { value: new THREE.Color() },
      uMidW: { value: 0 },
    }),
    [system.star.radius, planet.orbit],
  );
  // A tiny copy of the sky is rendered to an environment map every few seconds, so glass,
  // metal and water pick up real sky colour and everything gains soft ambient shading.
  const envRig = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({ vertexShader: skyVertex.replace('gl_Position.z = gl_Position.w;', ''), fragmentShader: skyFragment, uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false })));
    return { pmrem, scene: s };
  }, [gl, skyUniforms]);
  useEffect(
    () => () => {
      envRig.pmrem.dispose();
      envRT.current?.dispose();
      envRT.current = null;
      scene.environment = null;
    },
    [envRig, scene],
  );
  const cityGlow = useRef<THREE.PointLight>(null);
  const tilt = (planet.axialTilt / 90) * 0.4;

  useEffect(() => {
    scene.fog = new THREE.Fog('#9fb8d0', 60, 900);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame((_, dt) => {
    const w = getWorld();
    // a cinematic preset (see moods.ts) fixes the sun, the sky, the haze and the fill; without
    // one the sky follows the simulation clock and the weather
    const mood = activeMood();
    const h = localHour(w.time, planet.dayLengthHours);
    const ang = ((h - 6) / 24) * Math.PI * 2; // sunrise at 6
    let elev = Math.sin(ang);
    if (mood) {
      moodSunDir(mood, sunPos.current);
      elev = mood.elev;
    } else sunPos.current.set(Math.cos(ang) * 0.9, elev, tilt + 0.25).normalize();
    skyAt(palette, elev, skyCols);
    skyUniforms.uMidW.value = mood?.mid ? 1 : 0;
    if (mood?.mid) skyUniforms.uMid.value.set(mood.mid);
    if (mood) {
      skyCols.zenith.lerp(tmpCol.set(mood.zenith), 0.85);
      skyCols.horizon.lerp(tmpCol.set(mood.horizon), 0.85);
      skyCols.sun.set(mood.sun);
    }
    skyUniforms.uZenith.value.copy(skyCols.zenith);
    skyUniforms.uHorizon.value.copy(skyCols.horizon);
    skyUniforms.uGround.value.copy(skyCols.ground);
    skyUniforms.uSun.value.copy(skyCols.sun);
    skyUniforms.uSunDir.value.copy(sunPos.current);
    if (sky.current) sky.current.position.set(playerState.x, playerState.y, playerState.z);
    const night = mood?.night ?? 1 - THREE.MathUtils.smoothstep(elev, -0.12, 0.18);
    const day = 1 - night;
    nightUniform.value = night;
    // reflections dim with the light: a dark sky must not light the city from its env map
    if (scene.environment) scene.environmentIntensity = mood?.envIntensity ?? 0.42 * (0.22 + 0.78 * day);
    if (quality === 'high') {
      envTimer.current -= dt;
      // refresh only when the light has actually changed (and never more than every 4 s); with a
      // fixed clock, whenever the preset changes
      const moodKey = moodState.version;
      if (fixedClock.t !== null && moodKey !== envMood.current) {
        envMood.current = moodKey;
        envTimer.current = 0;
        envElev.current = 99;
      }
      if (envTimer.current <= 0 && Math.abs(elev - envElev.current) > 0.03) {
        envTimer.current = 4;
        envElev.current = elev;
        const rt = envRig.pmrem.fromScene(envRig.scene, 0, 0.1, 200);
        envRT.current?.dispose();
        envRT.current = rt;
        scene.environment = rt.texture;
      }
    }
    // the shared shader clock: live, or fixed for deterministic frames (see env.ts)
    if (fixedClock.t !== null) envU.uTime.value = fixedClock.t;
    else envU.uTime.value += dt;
    envU.uDay.value = day;
    envU.uSky.value.copy(skyCols.horizon).lerp(skyCols.zenith, 0.45);
    // a preset's sky colour for reflections and clouds: its pale band, leaning to the zenith
    if (mood?.mid) envU.uSky.value.set(mood.mid).lerp(skyCols.zenith, 0.35);
    envU.uSun.value.copy(skyCols.sun);
    const env = getWorld().planets[planet.id]?.environment ?? planet.environment;
    const wx = env.weather;
    const overcast = mood ? 0 : wx === 'storm' ? 0.65 : wx === 'rain' ? 0.45 : wx === 'cloudy' ? 0.3 : wx === 'fog' ? 0.35 : wx === 'dust' ? 0.4 : wx === 'snow' ? 0.35 : 0;
    envU.uCover.value += ((wx === 'storm' ? 0.95 : wx === 'rain' ? 0.82 : wx === 'snow' ? 0.78 : wx === 'fog' ? 0.7 : wx === 'cloudy' ? 0.66 : wx === 'dust' ? 0.25 : 0.38) - envU.uCover.value) * Math.min(1, dt * 0.5);
    envU.uWind.value = wx === 'storm' ? 3 : wx === 'rain' || wx === 'dust' || wx === 'snow' ? 1.8 : 1;
    if (clouds.current) clouds.current.position.set(playerState.x, 0, playerState.z);
    // after dark the shadow-casting light becomes the moon: low, cool and dim, so the ground and
    // the walls fall into night instead of staying sunlit grey
    const moonUp = mood ? (mood.sunIntensity === 0 ? 1 : 0) : THREE.MathUtils.smoothstep(night, 0.55, 0.85);
    if (sun.current) {
      const useMoon = moonUp > 0;
      const dir = useMoon ? MOON_DIR : sunPos.current;
      sun.current.position.set(playerState.x + dir.x * 300, playerState.y + Math.max(0.05, dir.y) * 300, playerState.z + dir.z * 300);
      sun.current.target.position.set(playerState.x, playerState.y, playerState.z);
      sun.current.target.updateMatrixWorld();
      if (useMoon) {
        sun.current.color.copy(MOON_COL);
        sun.current.intensity = (mood?.moonIntensity ?? 0.36) * moonUp * (1 - overcast * 0.6);
      } else if (mood) {
        sun.current.color.set(mood.sun);
        sun.current.intensity = mood.sunIntensity;
      } else {
        const warm = 1 - THREE.MathUtils.smoothstep(elev, 0.05, 0.45);
        sun.current.color.copy(skyCols.sun).lerp(tmpCol.set('#ff9a5a'), warm * 0.4);
        // the low sun still lights the land: golden hour rather than an abrupt fade
        const sunUp = THREE.MathUtils.smoothstep(elev, -0.05, 0.12);
        sun.current.intensity = Math.max(day, sunUp * 0.8) * 2.6 * (1 - overcast * 0.7);
      }
    }
    if (cityGlow.current) {
      // the warm spill of the streets around you at night
      cityGlow.current.position.set(playerState.x, playerState.y + 14, playerState.z);
      cityGlow.current.intensity = night * 9;
    }
    if (moonLight.current) {
      moonLight.current.intensity = 0;
      moonLight.current.position.set(playerState.x - 200, playerState.y + 260, playerState.z - 120);
      moonLight.current.target.position.set(playerState.x, playerState.y, playerState.z);
      moonLight.current.target.updateMatrixWorld();
    }
    if (flash.current > 0) flash.current = Math.max(0, flash.current - dt * 3);
    if (wx === 'storm' && !mood && fixedClock.t === null && Math.random() < dt * 0.15) flash.current = 1;
    if (hemi.current) {
      if (mood) {
        const pulse = mood.pulse ? 1 + mood.pulse * Math.sin(envU.uTime.value * 3.2) : 1;
        hemi.current.intensity = mood.hemiIntensity * pulse;
        hemi.current.color.set(mood.hemiSky);
        hemi.current.groundColor.set(mood.hemiGround);
      } else {
        // the sky's fill all but goes at night (the moon and the city's lights take over)
        hemi.current.intensity = (quality !== 'high' ? 0.06 + day * 0.76 : 0.035 + day * 0.465) + flash.current * 2;
        hemi.current.color.copy(skyCols.zenith).lerp(skyCols.horizon, 0.5).lerp(tmpCol.set('#34466e'), night * 0.6);
        // light bouncing off the ground takes the ground's colour: warm off sand, cool-white off snow
        hemi.current.groundColor.copy(skyCols.ground).lerp(bounceCol, (warm || cold ? 0.75 : 0.45) * day);
      }
    }
    // fog colour follows the sky: day tint → dusk orange → night navy
    const dusk = Math.max(0, 1 - Math.abs(elev) / 0.25) * day;
    // fog takes the horizon colour of this world's sky
    fogColor.copy(skyCols.horizon);
    void dusk;
    if (overcast) fogColor.lerp(new THREE.Color(wx === 'dust' ? '#a08060' : warm ? '#c8a878' : cold ? '#b8c8d8' : '#7a8490'), overcast * day * 0.8);
    // deserts sit in a warm, dusty haze; frozen worlds in a crisp blue one
    if (warm) fogColor.lerp(new THREE.Color('#e0b888'), 0.28 * day);
    if (cold) fogColor.lerp(new THREE.Color('#a8c4e0'), 0.2 * day);
    if (mood) fogColor.set(mood.fog);
    // the sky's horizon is the haze's colour, so distant ground melts into the sky with no band
    // (the dome adds 12% at the horizon line)
    skyUniforms.uHorizon.value.copy(fogColor).multiplyScalar(1 / 1.12);
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(fogColor);
      const dense = wx === 'fog' ? 0.25 : wx === 'dust' ? 0.35 : wx === 'storm' ? 0.5 : wx === 'snow' ? 0.85 : wx === 'rain' ? 0.65 : 1;
      // a long, clear haze so a whole city reads from the air
      // on foot the haze closes in to match the shorter draw distance; from the air it opens out
      const reach = 0.5 + 0.5 * drawDistance.t;
      scene.fog.near = (mood ? mood.fogNear : 80 * dense) * reach;
      scene.fog.far = (mood ? mood.fogFar * (quality === 'low' ? 0.45 : 1) : (quality === 'low' ? 1100 : 2600) * dense) * reach;
    }
    scene.background = fogColor;
    if (stars.current) (stars.current.material as THREE.PointsMaterial).opacity = night * (1 - overcast);
  });

  const shadowSize = quality === 'high' ? 2048 : 1024;
  return (
    <>
      <mesh ref={sky} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[3000, 32, 16]} />
        <shaderMaterial vertexShader={skyVertex} fragmentShader={skyFragment} uniforms={skyUniforms} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>
      <Stars ref={stars as never} radius={1800} depth={200} count={3000} factor={20} saturation={0.2} fade />
      <SkyMoons planet={planet} />
      <hemisphereLight ref={hemi} args={['#bcd8f4', '#3a3226', 0.6]} />
      <directionalLight
        ref={sun}
        castShadow={quality !== 'low'}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-120}
        shadow-camera-right={120}
        shadow-camera-top={120}
        shadow-camera-bottom={-120}
        shadow-camera-near={10}
        shadow-camera-far={700}
        shadow-bias={-0.0006}
        shadow-normalBias={quality === 'high' ? 0.06 : 0.12}
      />
      <directionalLight ref={moonLight} color="#8aa8ff" />
      <pointLight ref={cityGlow} color="#ffc890" distance={60} decay={1.4} intensity={0} />
      {planet.atmosphere.pressure > 0.15 && (
        <mesh ref={clouds} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={cloudMat} renderOrder={-1} frustumCulled={false}>
          <planeGeometry args={[9000, 9000, 1, 1]} />
        </mesh>
      )}
      {planet.atmosphere.pressure > 0.15 && quality !== 'low' && <CloudPuffs />}
      {cold && <Aurora />}
      <Weather kind={weather} planetId={planet.id} quality={quality} />
    </>
  );
}

function SkyMoons({ planet }: { planet: Planet }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!group.current) return;
    const h = localHour(getWorld().time, planet.dayLengthHours);
    group.current.position.set(playerState.x, playerState.y, playerState.z);
    group.current.rotation.z = ((h - 18) / 24) * Math.PI * 2;
  });
  return (
    <group ref={group}>
      {planet.moons.slice(0, 3).map((m, i) => {
        const a = 0.6 + i * 0.7;
        const r = 1400;
        const size = 40 + m.radius * 260;
        return (
          <mesh key={m.name} position={[Math.cos(a) * r, Math.sin(a) * r * 0.6 + 200, -600 - i * 200]}>
            <sphereGeometry args={[size, 24, 16]} />
            <meshBasicMaterial color={m.color} fog={false} />
          </mesh>
        );
      })}
    </group>
  );
}

function Weather({ kind, planetId, quality }: { kind: Planet['environment']['weather']; planetId: string; quality: 'low' | 'medium' | 'high' }) {
  const live = useRef(kind);
  const ref = useRef<THREE.Points>(null);
  const N = quality === 'low' ? 1200 : 3500;
  const geo = useMemo(() => {
    const rng = new Rng(3);
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = rng.range(-60, 60);
      pos[i * 3 + 1] = rng.range(0, 50);
      pos[i * 3 + 2] = rng.range(-60, 60);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [N]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((_, dt) => {
    live.current = getWorld().planets[planetId]?.environment.weather ?? kind;
    const k = live.current;
    const pts = ref.current;
    if (!pts) return;
    const active = k === 'rain' || k === 'storm' || k === 'snow' || k === 'dust';
    pts.visible = active;
    if (!active) return;
    const mat = pts.material as THREE.PointsMaterial;
    const fall = k === 'snow' ? 2.5 : k === 'dust' ? 0.6 : 38;
    const drift = k === 'dust' ? 14 : k === 'snow' ? 1.2 : k === 'storm' ? 6 : 1.5;
    mat.color.set(k === 'dust' ? '#c8a070' : k === 'snow' ? '#ffffff' : '#a8c0e0');
    mat.size = k === 'snow' ? 0.2 : k === 'dust' ? 0.3 : 0.16;
    mat.opacity = k === 'dust' ? 0.5 : k === 'snow' ? 0.6 : 0.75;
    const arr = geo.attributes.position.array as Float32Array;
    for (let i = 0; i < N; i++) {
      arr[i * 3 + 1] -= fall * dt;
      arr[i * 3] += drift * dt;
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] += 50;
      if (arr[i * 3] > 60) arr[i * 3] -= 120;
    }
    geo.attributes.position.needsUpdate = true;
    pts.position.set(playerState.x, playerState.y - 5, playerState.z);
  });
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial transparent depthWrite={false} sizeAttenuation map={glowSprite()} />
    </points>
  );
}

/**
 * A drifting cloud deck: fbm coverage driven by the weather, lit by the sun
 * colour, fading into the horizon. Drawn on a plane 420 m up that follows
 * the player.
 */
function cloudMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: envU.uTime, uCover: envU.uCover, uSky: envU.uSky, uSun: envU.uSun, uDay: envU.uDay },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        w.y += 420.0;
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uCover; uniform float uDay; uniform vec3 uSky; uniform vec3 uSun;
      varying vec3 vW;
      ${NOISE_GLSL}
      void main() {
        vec2 p = vW.xz * 0.0011 + vec2(uTime * 0.004, uTime * 0.0015);
        float n = efbm(p) * 0.65 + efbm(p * 2.7 + 5.0) * 0.35;
        float edge = 0.74 - uCover * 0.52;
        float a = smoothstep(edge, edge + 0.22, n);
        float thick = smoothstep(edge, edge + 0.5, n);
        float dist = length(vW.xz - cameraPosition.xz);
        a *= 1.0 - smoothstep(1800.0, 4200.0, dist);
        vec3 lit = mix(uSky, vec3(1.0), 0.75) * mix(vec3(1.0), uSun, 0.35);
        vec3 shade = mix(uSky * 0.55, vec3(0.42, 0.45, 0.5), uCover);
        vec3 col = mix(lit, shade, thick * (0.45 + 0.5 * uCover)) * (0.1 + 0.9 * uDay);
        gl_FragColor = vec4(col, a * 0.92);
      }`,
  });
}

/**
 * Aurora over frozen worlds: two rippling curtains of light high in the sky,
 * green at the base fading to violet at the top, visible only after dark.
 */
function Aurora() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: { uTime: envU.uTime, uNight: nightUniform },
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            p.z += sin(p.x * 0.004 + uTime * 0.12) * 180.0 + sin(p.x * 0.011 - uTime * 0.2) * 60.0;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform float uNight;
          varying vec2 vUv;
          float h(float x) { x = fract(x * 0.1031); x *= x + 33.33; x *= x + x; return fract(x); }
          float n(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
          void main() {
            float x = vUv.x * 60.0;
            float rays = n(x * 3.0 + uTime * 0.6) * 0.6 + n(x * 9.0 - uTime * 1.1) * 0.4;
            float band = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
            float pulse = 0.6 + 0.4 * n(vUv.x * 8.0 + uTime * 0.25);
            vec3 col = mix(vec3(0.1, 1.0, 0.55), vec3(0.6, 0.3, 1.0), smoothstep(0.25, 0.9, vUv.y));
            float a = band * rays * pulse * smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
            gl_FragColor = vec4(col * a * uNight * 0.75, 1.0);
          }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    g.current.position.set(playerState.x, 0, playerState.z);
    // a cinematic preset other than night keeps its own sky
    const m = activeMood();
    g.current.visible = !m || m.id === 'cinematic_night';
  });
  return (
    <group ref={g}>
      <mesh material={mat} position={[0, 520, -900]} rotation={[0.25, 0.3, 0]} frustumCulled={false}>
        <planeGeometry args={[2600, 420, 120, 1]} />
      </mesh>
      <mesh material={mat} position={[300, 600, -1300]} rotation={[0.2, -0.4, 0]} frustumCulled={false}>
        <planeGeometry args={[2200, 380, 100, 1]} />
      </mesh>
    </group>
  );
}

/**
 * Soft, layered stylised clouds: clusters of round puffs at two heights (about 260 m and 620 m),
 * drifting with the shared clock (so they are a pure function of time) and wrapping round the
 * viewer. Each puff is a camera-facing disc shaded light on top, cool in its belly, warm on the
 * sun side, and dimmed to dark silhouettes at night.
 */
function CloudPuffs() {
  const { geo, mat } = useMemo(() => {
    const rng = new Rng(77);
    const clusters = 46;
    const per = 9;
    const n = clusters * per;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    const off = new Float32Array(n * 4);
    for (let c = 0; c < clusters; c++) {
      const high = c % 3 === 0;
      const cx = rng.range(-2600, 2600);
      const cz = rng.range(-2600, 2600);
      const cy = high ? rng.range(560, 700) : rng.range(220, 320);
      const size = high ? rng.range(90, 150) : rng.range(45, 85);
      for (let k = 0; k < per; k++) {
        const i = (c * per + k) * 4;
        off[i] = cx + rng.range(-2.4, 2.4) * size;
        off[i + 1] = cy + rng.range(-0.05, 0.35) * size * (k < 4 ? 0.4 : 1);
        off[i + 2] = cz + rng.range(-0.8, 0.8) * size;
        off[i + 3] = size * rng.range(0.55, 1.05);
      }
    }
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: { uTime: envU.uTime, uSky: envU.uSky, uSun: envU.uSun, uDay: envU.uDay, uCover: envU.uCover },
      vertexShader: /* glsl */ `
        attribute vec4 aOff;
        uniform float uTime;
        varying vec2 vUv;
        varying float vFade;
        varying float vBase;
        void main() {
          vUv = uv;
          vec3 c = aOff.xyz;
          vBase = fract(aOff.x * 0.013) * 0.25 + 0.1;
          // drift with the wind, wrapping in a 5.2 km square round the viewer
          c.x += uTime * (aOff.y > 450.0 ? 3.0 : 5.5);
          c.xz = cameraPosition.xz + mod(c.xz - cameraPosition.xz + 2600.0, 5200.0) - 2600.0;
          vec4 mv = viewMatrix * vec4(c, 1.0);
          mv.xy += position.xy * aOff.w * vec2(1.7, 1.0);
          vFade = 1.0 - smoothstep(1800.0, 2600.0, length(c.xz - cameraPosition.xz));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSky; uniform vec3 uSun; uniform float uDay; uniform float uCover;
        varying vec2 vUv;
        varying float vFade;
        varying float vBase;
        void main() {
          vec2 p = vUv - 0.5;
          float d = length(p) * 2.0;
          // a flat-bottomed puff (cumulus sit on a level base)
          float a = smoothstep(1.0, 0.5, d) * smoothstep(-0.12, 0.04, p.y + vBase);
          if (a < 0.01) discard;
          // lit crown, cooler belly, a warm rim from the sun
          float top = smoothstep(-0.5, 0.5, p.y);
          vec3 lit = mix(uSky * 0.75 + vec3(0.25), vec3(1.0, 0.97, 0.94), 0.65) * mix(vec3(1.0), uSun, 0.45);
          vec3 belly = mix(uSky * 0.55, vec3(0.55, 0.6, 0.72), 0.4);
          vec3 col = mix(belly, lit, top);
          col += uSun * 0.25 * smoothstep(0.6, 1.0, d) * top;
          col *= 0.08 + 0.92 * uDay;
          gl_FragColor = vec4(col, a * vFade * (0.55 + 0.4 * uCover));
        }`,
    });
    return { geo: g, mat: m };
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={-1} />;
}
