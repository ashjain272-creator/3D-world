import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { City } from '../explorer/City';
import { CloudPlatforms } from '../explorer/CloudPlatforms';
import { generateCloudCity } from '../explorer/cloudCity';
import { setDetail, fixedClock } from '../explorer/env';
import { playerState, sceneDebug } from '../explorer/explorerStore';
import { Vegetation } from '../explorer/FloraScene';
import { Highways } from '../explorer/Highways';
import { TerrainMesh } from '../explorer/Landscape';
import { airportRect, coastLine, desertFlats, districtLookup, estateSites, generateLayout, palaceSurface, settlementRadius } from '../explorer/layout';
import { moodState, setMood, type MoodId } from '../explorer/moods';
import { generateHighways } from '../explorer/roadNetwork';
import { SkyWeather } from '../explorer/SkyWeather';
import { generateTerrain } from '../explorer/terrain';
import { generateVegetation } from '../explorer/vegetation';
import { generateUniverse } from '../sim/generate/universe';
import type { Biome, Settlement } from '../sim/types';
import { setWorldRef } from '../state/store';
import { PostFX } from '../ui/components/PostFX';
import { ActorRig } from './actorRig';
import { type Anchors, evalShotCamera, resolvePoint } from './camera';
import { makeLoreProp, type LoreProp } from './loreProps';
import { Megastructure } from './Megastructure';
import { type Episode, episodeLength, shotAt, validateEpisode, type CastMember } from './schema';

/**
 * Director Mode (`?mode=director&episode=test4&w=1080&h=1920`): renders an episode manifest on
 * the explorer's own city, with no HUD, one frame at a time. The exporter calls
 * `window.__DIRECTOR_SEEK__(frame, fps)`, which sets every clock in the scene to t = frame / fps,
 * places the camera, actors and props for that instant and renders; `__DIRECTOR_FRAME__()` then
 * returns the canvas as a PNG data URL.
 */

const EPISODES = import.meta.glob('./episodes/*.json', { eager: true, import: 'default' }) as Record<string, Episode>;

export function loadEpisode(name: string): Episode | null {
  return EPISODES[`./episodes/${name}.json`] ?? null;
}

function flatsFor(s: Settlement, biome: Biome) {
  const sites = estateSites(s);
  const out = [...(airportRect(s) ? [airportRect(s)!] : []), ...(biome === 'desert' || biome === 'wasteland' ? desertFlats(s) : []), ...sites.map((e) => ({ ...e.rect, ground: 'sand' as const }))];
  return out.length ? out : undefined;
}

/** The set: a futuristic capital (palm island, palace, downtown lake), and the decks hung over it. */
function buildSet(seed: string, quality: 'low' | 'medium' | 'high') {
  const { world } = generateUniverse(seed);
  setWorldRef(world);
  const all = Object.values(world.settlements);
  const s = all.find((x) => x.style === 'futuristic' && x.kind === 'capital') ?? all.find((x) => x.style === 'futuristic') ?? all[0];
  const planet = world.planets[s.planetId];
  const system = world.systems[planet.systemId];
  const region = planet.regions[s.regionIndex];
  const civ = world.civs[s.civId];
  const layout = generateLayout(s);
  const terrain = generateTerrain(planet, s.regionIndex, region.biome, settlementRadius(s) + 20, coastLine(s), flatsFor(s, region.biome), layout.features?.palm?.land);
  const vegetation = generateVegetation(terrain, layout, quality);
  const highways = generateHighways(layout, terrain);
  const y0 = terrain.flatHeight;
  sceneDebug.buildings = layout.buildings.map((b) => ({ x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, kind: b.kind, district: b.district, tone: b.tone }));
  const downtown = layout.buildings.filter((b) => b.district === 'downtown');
  const sig = [...downtown].sort((a, b) => b.h - a.h)[0] ?? { x: 0, z: 0, h: 200 };
  const deckY = y0 + sig.h + 70;
  const cloud = generateCloudCity(planet);
  const offset: [number, number, number] = [sig.x, deckY, sig.z];
  const lake = layout.features?.lakes?.[0] ?? { x: sig.x + 60, z: sig.z, rx: 40, rz: 40 };
  const palm = layout.features?.palm;
  const anchors: Anchors = {
    lumen: [sig.x, y0, sig.z],
    lumenTop: [sig.x, y0 + sig.h, sig.z],
    decks: [sig.x, deckY, sig.z],
    lake: [lake.x, y0, lake.z],
    island: [lake.x, terrain.height(lake.x + 9, lake.z), lake.z],
  };
  if (palm) {
    const p = palm.palace;
    const surf = palaceSurface(palm, y0);
    const cx = p.x + 12.5;
    const cz = p.z + 12.5;
    anchors.palace = [p.x, y0, p.z];
    anchors.palaceCourt = [cx, surf(cx, cz, y0 + 10) ?? y0 + 3, cz];
    anchors.portal = [p.x, y0, p.z + p.d / 2 + 6];
  } else {
    anchors.palace = [lake.x, y0, lake.z - 120];
    anchors.palaceCourt = [lake.x, y0, lake.z - 120];
    anchors.portal = [lake.x, y0, lake.z - 110];
  }
  // the towers the decks' cables and shafts tie into: downtown, near the decks
  const towers = downtown.filter((b) => b.h > 50 && Math.hypot(b.x - sig.x, b.z - sig.z) < 360).map((b) => ({ x: b.x, z: b.z, h: b.h }));
  return { world, s, planet, system, region, civColor: civ?.color ?? '#6fd6ff', layout, terrain, vegetation, highways, y0, cloud, offset, anchors, towers };
}

type SetData = ReturnType<typeof buildSet>;

function outfitOf(c: CastMember) {
  return {
    shirt: new THREE.Color(c.shirt),
    pants: new THREE.Color(c.pants),
    skin: new THREE.Color(c.skin),
    hair: new THREE.Color(c.hair),
    longHair: !!c.longHair,
    garb: c.jacket ? 1 : 0,
    jacket: c.jacket ? new THREE.Color(c.jacket) : undefined,
  };
}

const yawTo = (from: number[], to: number[]) => Math.atan2(to[0] - from[0], to[2] - from[2]);

/** Lives inside the canvas: owns the actors and props, and answers seeks. */
function Director({ ep, set, onReady }: { ep: Episode; set: SetData; onReady: () => void }) {
  const { camera, scene, advance, gl } = useThree();
  const root = useMemo(() => new THREE.Group(), []);
  const rigs = useMemo(() => {
    const m = new Map<string, ActorRig>();
    for (const [id, c] of Object.entries(ep.cast)) {
      const r = new ActorRig(outfitOf(c), c.name);
      r.group.visible = false;
      root.add(r.group);
      m.set(id, r);
    }
    return m;
  }, [ep, root]);
  const props = useRef(new Map<string, LoreProp>());
  const handProps = useRef(new Map<string, THREE.Object3D>());
  const last = useRef<{ frame: number; shot: number }>({ frame: -99, shot: -1 });

  useEffect(() => {
    scene.add(root);
    // warm accent pools: the palace portal and courtyard, and the base of the tower
    const warm: THREE.PointLight[] = [];
    const add = (p: number[], i: number, d: number) => {
      const l = new THREE.PointLight('#ffb468', i, d, 1.4);
      l.position.set(p[0], p[1], p[2]);
      root.add(l);
      warm.push(l);
    };
    const a = set.anchors;
    add([a.portal[0], a.portal[1] + 6, a.portal[2]], 60, 46);
    add([a.palaceCourt[0] - 6, a.palaceCourt[1] + 7, a.palaceCourt[2] - 6], 40, 36);
    for (const [dx, dz] of [[16, 0], [-16, 0], [0, 16], [0, -16]]) add([a.lumen[0] + dx, a.lumen[1] + 5, a.lumen[2] + dz], 50, 34);
    // a key light for the actors: from beside the camera, aimed at them (warm by day, cool at night)
    const key = new THREE.SpotLight('#ffd8b0', 0, 30, 0.5, 0.6, 1.2);
    key.castShadow = false;
    root.add(key, key.target);

    const place = (t: number, frame: number) => {
      const { index, shot, u, local } = shotAt(ep, t);
      fixedClock.t = t;
      (sceneDebug as { flightTime?: number }).flightTime = t;
      if (moodState.id !== shot.mood) setMood(shot.mood as MoodId);
      const cam = evalShotCamera(shot, u, a);
      const pc = camera as THREE.PerspectiveCamera;
      pc.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
      pc.fov = cam.fov;
      pc.near = 0.1;
      pc.far = 9000;
      pc.updateProjectionMatrix();
      pc.lookAt(cam.target[0], cam.target[1], cam.target[2]);
      pc.updateMatrixWorld();
      // shadows and level of detail centre on what the camera looks at (within reach)
      const look = new THREE.Vector3(...cam.target).sub(pc.position);
      const reach = Math.min(look.length(), 140);
      const focus = pc.position.clone().add(look.normalize().multiplyScalar(reach));
      playerState.x = focus.x;
      playerState.y = Math.min(focus.y, set.y0 + 40);
      playerState.z = focus.z;
      // actors
      for (const r of rigs.values()) r.group.visible = false;
      for (const act of shot.actors ?? []) {
        const r = rigs.get(act.id);
        if (!r) continue;
        const p0 = resolvePoint(act.at, a);
        const p1 = act.to ? resolvePoint(act.to, a) : p0;
        const pos = [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u, p0[2] + (p1[2] - p0[2]) * u];
        r.group.visible = true;
        r.group.position.set(pos[0], pos[1], pos[2]);
        r.group.rotation.y = act.to ? yawTo(p0, p1) : act.faceTo ? yawTo(pos, resolvePoint(act.faceTo, a)) : (act.yaw ?? 0);
        r.setFace(act.face);
        r.setPose(act.to ? 'walk' : act.pose, local, act.id.length * 0.7);
        const key = `${act.id}:${act.prop ?? ''}`;
        for (const [k, o] of handProps.current) o.visible = k === key;
        if (act.prop && !handProps.current.has(key)) {
          const lp = makeLoreProp(act.prop, { countdown: 90 });
          lp.group.scale.setScalar(0.32);
          lp.group.position.set(0, -0.45, 0.06);
          r.hand.add(lp.group);
          handProps.current.set(key, lp.group);
        }
      }
      // the key light falls on the actors, or else on the props in frame
      const subjects = (shot.actors ?? []).map((x) => rigs.get(x.id)?.group.position).filter((p): p is THREE.Vector3 => !!p);
      if (!subjects.length) for (const sp of shot.props ?? []) subjects.push(new THREE.Vector3(...resolvePoint(sp.at, a)));
      key.intensity = 0;
      if (subjects.length) {
        const c = new THREE.Vector3();
        for (const p of subjects) c.add(p);
        c.divideScalar(subjects.length).add(new THREE.Vector3(0, 1.4, 0));
        const side = new THREE.Vector3().subVectors(c, pc.position).cross(new THREE.Vector3(0, 1, 0)).normalize();
        key.position.copy(pc.position).addScaledVector(side, -2.2).add(new THREE.Vector3(0, 2.2, 0));
        key.target.position.copy(c);
        key.target.updateMatrixWorld();
        const night = shot.mood === 'bioluminescent_night' || shot.mood === 'crimson_alarm';
        key.color.set(night ? '#9fd8ff' : '#ffd2a0');
        // the same light on the subject at any distance (the actors' shots are framed at about 6 m)
        const fall = Math.min(4, Math.max(0.12, (key.position.distanceTo(c) / 6) ** 2));
        key.distance = Math.max(30, key.position.distanceTo(c) * 2);
        key.intensity = (night ? 18 : 70) * fall;
      }
      // props: built the first time their shot is shown
      for (const p of props.current.values()) p.group.visible = false;
      (shot.props ?? []).forEach((sp, i) => {
        const key = `${index}:${i}`;
        let lp = props.current.get(key);
        if (!lp) {
          lp = makeLoreProp(sp.kind, { text: sp.text, countdown: sp.countdown });
          root.add(lp.group);
          props.current.set(key, lp);
        }
        const at = resolvePoint(sp.at, a);
        lp.group.visible = true;
        lp.group.position.set(at[0], at[1], at[2]);
        lp.group.rotation.y = sp.faceTo ? yawTo(at, resolvePoint(sp.faceTo, a)) : (sp.yaw ?? 0);
        lp.group.scale.setScalar(sp.scale ?? 1);
        lp.update(local);
      });
      return { index, shot: shot.id, frame };
    };

    const seek = async (frame: number, fps = ep.fps) => {
      const t = frame / fps;
      const info = shotAt(ep, t);
      // a cut or a jump: settle the sky's smoothing and the shadows over a few steps first
      if (frame !== last.current.frame + 1 || info.index !== last.current.shot) {
        for (const back of [1.5, 1, 0.5, 0.25, 1 / fps]) {
          place(Math.max(info.start, t - back), frame);
          advance(Math.max(info.start, t - back) - 0.0001 * back);
        }
      }
      const out = place(t, frame);
      advance(t);
      last.current = { frame, shot: info.index };
      return out;
    };
    const w = window as unknown as Record<string, unknown>;
    w.__DIRECTOR_SEEK__ = seek;
    // a free camera for setting up shots: anchors by name, offsets in metres
    w.__DIRECTOR_ANCHORS__ = a;
    w.__DIRECTOR_PEEK__ = (pos: number[], target: number[], fov = 50) => {
      const pc = camera as THREE.PerspectiveCamera;
      pc.position.set(pos[0], pos[1], pos[2]);
      pc.fov = fov;
      pc.updateProjectionMatrix();
      pc.lookAt(target[0], target[1], target[2]);
      pc.updateMatrixWorld();
      playerState.x = target[0];
      playerState.y = target[1];
      playerState.z = target[2];
      advance((fixedClock.t ?? 0) + 0.001);
    };
    w.__DIRECTOR_FRAME__ = (type = 'image/png', q?: number) => gl.domElement.toDataURL(type, q);
    const len = episodeLength(ep);
    let start = 0;
    w.__DIRECTOR_INFO__ = {
      id: ep.id,
      title: ep.title,
      fps: ep.fps,
      width: ep.width,
      height: ep.height,
      seconds: len.seconds,
      frames: len.frames,
      shots: ep.shots.map((s) => {
        const o = { id: s.id, start, dur: s.dur, mood: s.mood, words: s.words ?? [], note: s.note ?? '' };
        start += s.dur;
        return o;
      }),
    };
    // compile everything with the first shot in place, then report ready
    seek(0).then(() => {
      gl.compile(scene, camera);
      return seek(0);
    }).then(() => {
      last.current.frame = -99;
      onReady();
    });
    return () => {
      scene.remove(root);
      for (const l of warm) root.remove(l);
    };
  }, [ep, set, rigs, root, scene, camera, advance, gl, onReady]);
  return null;
}

export function DirectorApp() {
  const q = new URLSearchParams(location.search);
  const name = q.get('episode') ?? 'test4';
  const ep = useMemo(() => loadEpisode(name), [name]);
  const quality = (q.get('q') as 'low' | 'medium' | 'high' | null) ?? 'high';
  const width = Number(q.get('w')) || ep?.width || 1080;
  const height = Number(q.get('h')) || ep?.height || 1920;
  const [fonts, setFonts] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // lore props are drawn on canvases: their fonts must be loaded first
    Promise.all(['900 150px "Inter Variable"', '700 40px "JetBrains Mono"', '500 26px "JetBrains Mono"', '400 20px "JetBrains Mono"'].map((f) => document.fonts.load(f).catch(() => undefined)))
      .then(() => document.fonts.ready)
      .then(() => setFonts(true));
  }, []);
  const problems = useMemo(() => (ep ? validateEpisode(ep) : [`no episode named ${name}`]), [ep, name]);
  setDetail(quality);
  const set = useMemo(() => (ep && fonts ? buildSet(ep.seed, quality) : null), [ep, fonts, quality]);
  useEffect(() => {
    (window as unknown as { __DIRECTOR_READY__: boolean }).__DIRECTOR_READY__ = ready;
    if (problems.length) (window as unknown as { __DIRECTOR_ERROR__: string[] }).__DIRECTOR_ERROR__ = problems;
  }, [ready, problems]);
  if (problems.length) return <pre style={{ color: '#f66', padding: 20 }}>{problems.join('\n')}</pre>;
  if (!ep || !set) return null;
  const districtAt = districtLookup(set.layout);
  const cloudLayout = { ...set.cloud.layout, landmarks: [] };
  return (
    <div style={{ width, height, position: 'fixed', left: 0, top: 0, background: '#000' }} data-director-ready={ready ? '1' : '0'}>
      <Canvas
        frameloop="never"
        shadows={quality !== 'low' ? { type: THREE.PCFSoftShadowMap } : false}
        dpr={1}
        style={{ width, height }}
        camera={{ fov: 50, near: 0.1, far: 9000, position: [0, 200, 400] }}
        gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.9 }}
        onCreated={(state) => {
          state.gl.setSize(width, height, false);
          (sceneDebug as { scene?: unknown }).scene = state.scene;
        }}
      >
        <Suspense fallback={null}>
          <SkyWeather planet={set.planet} system={set.system} quality={quality} warm={set.terrain.look.vegetation === 'cactus'} cold={(set.terrain.look.snow ?? 0) >= 0.45} bounce={set.terrain.look.mid} />
          <TerrainMesh t={set.terrain} layout={set.layout} waterColor={set.planet.palette.shallow} />
          <Vegetation data={set.vegetation} t={set.terrain} layout={set.layout} quality={quality} />
          {set.highways && <Highways data={set.highways} quality={quality} civColor={set.civColor} districtAt={districtAt} />}
          <City layout={set.layout} t={set.terrain} quality={quality} civColor={set.civColor} />
          <CloudPlatforms city={set.cloud} planet={set.planet} offset={set.offset} sea={false} anchors={false} />
          <group position={set.offset}>
            <City layout={cloudLayout} t={set.cloud.terrain} quality={quality} civColor={set.civColor} />
          </group>
          <Megastructure decks={set.cloud.decks} offset={set.offset} towers={set.towers} y0={set.y0} />
          <PostFX quality={quality} bloom={0.55} threshold={1.05} grade={1} />
          <Director ep={ep} set={set} onReady={() => setReady(true)} />
        </Suspense>
      </Canvas>
    </div>
  );
}
