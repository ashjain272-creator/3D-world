import { Canvas } from '@react-three/fiber';
import { ModelEstates } from './EstatesView';
import { type Estates, estateSpots } from './modelEstates';
import { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import type { Planet, Settlement, StarSystem } from '../sim/types';
import { useApp } from '../state/store';
import { City } from './City';
import { TerrainMesh } from './Landscape';
import { Vegetation } from './FloraScene';
import { Fauna } from './Fauna';
import { Highways } from './Highways';
import type { HighwayData } from './roadNetwork';
import { type ColliderGrid, type Layout, districtLookup } from './layout';
import type { VegetationData } from './vegetation';
import { Inhabitants } from './People';
import { Crowd } from './Crowd';
import { CloudPlatforms } from './CloudPlatforms';
import type { CloudCity } from './cloudCity';
import { Player } from './Player';
import { SkyWeather } from './SkyWeather';
import { PostFX } from '../ui/components/PostFX';
import { setDetail } from './env';
import { sceneDebug } from './explorerStore';
import { DrawDistance, ShadowThrottle } from './lod';
import { AdaptiveResolution } from './AdaptiveResolution';
import type { TerrainData } from './terrain';

interface Props {
  planet: Planet;
  system: StarSystem;
  settlement?: Settlement;
  terrain: TerrainData;
  layout: Layout;
  vegetation: VegetationData;
  colliders: ColliderGrid;
  civColor: string;
  /** Gas/ice giant visit: floating platforms instead of terrain. */
  cloud?: CloudCity;
  /** Elevated multi-level road network (futuristic cities). */
  highways?: HighwayData | null;
  /** The model estates beside a futuristic city. */
  estates?: Estates | null;
  locationKey: string;
  onInteract: () => void;
  onPick: (id: string) => void;
  onReady?: () => void;
}

export function ExplorerScene(p: Props) {
  const quality = useApp((s) => s.settings.quality);
  // where you can stand above the ground: highway decks, and the estates' raised floors
  const surface = useMemo(() => {
    const a = p.highways?.surface;
    const b = p.estates?.surface;
    if (!a || !b) return a ?? b;
    return (x: number, z: number, y: number) => {
      const u = a(x, z, y);
      const v = b(x, z, y);
      return u === null ? v : v === null ? u : Math.max(u, v);
    };
  }, [p.highways, p.estates]);
  const districtAt = useMemo(() => districtLookup(p.layout), [p.layout]);
  const spots = useMemo(() => (p.layout.features?.modelEstates ? estateSpots(p.layout.features.modelEstates) : []), [p.layout]);
  // shader detail is baked into materials when they are built; remount the scene when quality changes
  setDetail(quality);
  return (
    <Canvas
      key={quality}
      shadows={quality !== 'low' ? { type: THREE.PCFSoftShadowMap } : false}
      camera={{ fov: 62, near: 0.3, far: 6000, position: [0, 40, 260] }}
      dpr={quality === 'low' ? 0.75 : quality === 'medium' ? [1, 1.5] : [1, 2]}
      gl={{ antialias: quality !== 'low', powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.9 }}
      data-testid="explorer-canvas"
      onCreated={(state) => {
        // diagnostics hook for automated visual checks
        (sceneDebug as { scene?: unknown; gl?: unknown }).scene = state.scene;
        (sceneDebug as { scene?: unknown; gl?: unknown }).gl = state.gl;
        requestAnimationFrame(() => requestAnimationFrame(() => p.onReady?.()));
      }}
    >
      <Suspense fallback={null}>
        <SkyWeather planet={p.planet} system={p.system} quality={quality} warm={p.terrain.look.vegetation === 'cactus'} cold={(p.terrain.look.snow ?? 0) >= 0.45} bounce={(p.terrain.look.snow ?? 0) >= 0.45 ? '#dfe8f2' : p.terrain.look.mid} />
        {p.cloud ? (
          <CloudPlatforms city={p.cloud} planet={p.planet} />
        ) : (
          <>
            <TerrainMesh t={p.terrain} layout={p.layout} waterColor={p.planet.palette.shallow} />
            <Vegetation data={p.vegetation} t={p.terrain} layout={p.layout} quality={quality} />
            <Fauna t={p.terrain} quality={quality} city={!!p.settlement} />
          </>
        )}
        {p.highways && <Highways data={p.highways} quality={quality} civColor={p.civColor} districtAt={districtAt} />}
        <City layout={p.layout} t={p.terrain} quality={quality} civColor={p.civColor} />
        {p.estates && <ModelEstates data={p.estates} y0={p.terrain.flatHeight} quality={quality} />}
        <DrawDistance groundY={p.terrain.flatHeight} />
        {quality !== 'low' && <ShadowThrottle />}
        {quality !== 'low' && <AdaptiveResolution maxDpr={quality === 'high' ? 2 : 1.5} />}
        {p.settlement && <Inhabitants settlementId={p.settlement.id} layout={p.layout} t={p.terrain} onPick={p.onPick} spots={spots} floor={p.estates?.surface} />}
        {(p.settlement || p.cloud) && <Crowd layout={p.layout} t={p.terrain} population={p.settlement?.population ?? 3000} quality={quality} planetId={p.planet.id} />}
        <PostFX quality={quality} bloom={0.6} threshold={0.82} grade={1} />
        <Player t={p.terrain} layout={p.layout} colliders={p.colliders} onInteract={p.onInteract} spawnKey={p.locationKey} surface={surface} blocked={p.highways?.blocked} />
      </Suspense>
    </Canvas>
  );
}
