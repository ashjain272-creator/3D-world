import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type EstatePlace, buildEstates, estatePlaces } from '../../explorer/modelEstates';
import { playerCommands } from '../../explorer/explorerStore';
import { ExplorerScene } from '../../explorer/ExplorerScene';
import { Minimap } from '../../explorer/Minimap';
import { TOPICS, respond, type Topic } from '../../explorer/dialogue';
import { playerState, sceneDebug, useExplorer } from '../../explorer/explorerStore';
import { airportRect, buildColliderGrid, estateSites, coastLine, desertFlats, generateLayout, settlementRadius, wildLayout, groundWildLayout } from '../../explorer/layout';
import { generateVegetation } from '../../explorer/vegetation';
import { generateCloudCity } from '../../explorer/cloudCity';
import { generateHighways } from '../../explorer/roadNetwork';
import { generateTerrain } from '../../explorer/terrain';
import { OCC_COLORS } from '../../explorer/People';
import { hasSurface } from '../../sim/generate/cosmos';
import { OCCUPATIONS } from '../../sim/data/society';
import { formatDate, localHour } from '../../sim/time';
import type { Biome, Planet, Settlement } from '../../sim/types';
import { ageOf, fmtPop, fullName } from '../../sim/world';
import { sim } from '../../state/runner';
import { navigate, useRoute } from '../../state/router';
import { getWorld, useApp, useWorldVersion } from '../../state/store';
import { Icon } from '../components/Icons';
import { moodLabel } from '../components/common';
import { TouchControls } from '../components/TouchControls';

interface Target {
  planet: Planet;
  settlement?: Settlement;
  regionIndex: number;
  key: string;
  /** Gas or ice giant: visit the floating platforms in the cloud deck. */
  cloud?: boolean;
}

function resolveTarget(parts: string[]): Target | null {
  const w = getWorld();
  if (parts[0] && w.settlements[parts[0]]) {
    const s = w.settlements[parts[0]];
    return { planet: w.planets[s.planetId], settlement: s, regionIndex: s.regionIndex, key: s.id };
  }
  if (parts[0] && w.planets[parts[0]] && hasSurface(w.planets[parts[0]].type)) {
    const p = w.planets[parts[0]];
    const ri = Math.max(0, Math.min(p.regions.length - 1, Number(parts[1] ?? 0) || 0));
    const s = Object.values(w.settlements).find((x) => x.planetId === p.id && x.regionIndex === ri);
    if (s) return { planet: p, settlement: s, regionIndex: ri, key: s.id };
    return { planet: p, regionIndex: ri, key: `${p.id}:${ri}` };
  }
  if (parts[0] && w.planets[parts[0]]) {
    const p = w.planets[parts[0]];
    return { planet: p, regionIndex: 0, key: `${p.id}:cloud`, cloud: true };
  }
  return null;
}

/** Ground the terrain levels for a settlement: its airfield, and in a desert its camp and camel track. */
function flatsFor(s: Settlement | undefined, biome: Biome, sites = s ? estateSites(s) : []) {
  if (!s) return undefined;
  const out = [...(airportRect(s) ? [airportRect(s)!] : []), ...(biome === 'desert' || biome === 'wasteland' ? desertFlats(s) : []), ...sites.map((e) => ({ ...e.rect, ground: 'sand' as const }))];
  return out.length ? out : undefined;
}

export function ExplorerPage() {
  const route = useRoute();
  useEffect(() => {
    if (!resolveTarget(route.parts)) {
      const w = getWorld();
      const last = w.player.visitedSettlementIds[w.player.visitedSettlementIds.length - 1];
      const civ = Object.values(w.civs)[0];
      const id = last && w.settlements[last] ? last : civ?.settlementIds[0];
      if (id) navigate(`explorer/${id}`, true);
    }
  }, [route.parts]);
  const target = resolveTarget(route.parts);
  if (!target) return <div className="loading-veil"><div className="spinner" /></div>;
  return <Explorer target={target} key={target.key} />;
}

function Explorer({ target }: { target: Target }) {
  const w = getWorld();
  const { planet, settlement, regionIndex } = target;
  const cloudCity = useMemo(() => (target.cloud ? generateCloudCity(planet) : null), [target.cloud, planet]);
  const region = planet.regions[regionIndex] ?? { index: 0, name: 'Upper cloud deck', biome: 'tundra' as const, explored: true, ownerCivId: undefined };
  const system = w.systems[planet.systemId];
  const civ = settlement ? w.civs[settlement.civId] : region.ownerCivId ? w.civs[region.ownerCivId] : undefined;
  const civColor = civ?.color ?? '#6fd6ff';
  // the city's layout comes first: its island (if any) raises the terrain under it
  const cityLayout = useMemo(() => (settlement && !cloudCity ? generateLayout(settlement) : null), [settlement, cloudCity]);
  const terrain = useMemo(
    () =>
      cloudCity?.terrain ??
      generateTerrain(planet, regionIndex, region.biome, settlement ? settlementRadius(settlement) + 20 : 0, settlement ? coastLine(settlement) : undefined, flatsFor(settlement, region.biome, cityLayout?.features?.modelEstates), cityLayout?.features?.palm?.land),
    [cloudCity, planet, regionIndex, region.biome, settlement, cityLayout],
  );
  const layout = useMemo(() => {
    if (cloudCity) return cloudCity.layout;
    if (cityLayout) return cityLayout;
    // never arrive standing in a lake or on a cliff, and keep landmarks out of the water
    return groundWildLayout(wildLayout(planet.id, regionIndex, terrain.seed, region.name), terrain);
  }, [cloudCity, cityLayout, planet.id, regionIndex, terrain, region.name]);
  const quality = useApp((s) => s.settings.quality);
  const vegetation = useMemo(() => generateVegetation(terrain, layout, quality), [terrain, layout, quality]);
  sceneDebug.footprints = vegetation.structures.footprints;
  sceneDebug.buildings = layout.buildings.map((b) => ({ x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, kind: b.kind, district: b.district, tone: b.tone }));
  (sceneDebug as { roundabouts?: [number, number][] }).roundabouts = layout.features?.roundabouts ?? [];
  (sceneDebug as { airport?: unknown }).airport = layout.features?.airport;
  (sceneDebug as { features?: unknown }).features = layout.features;
  sceneDebug.poi = vegetation.poi;
  sceneDebug.shore = useMemo(() => {
    if (terrain.waterLevel === null) return null;
    for (let r = 10; r < 340; r += 6)
      for (let k = 0; k < 24; k++) {
        const x = layout.spawn.x + Math.cos(k * 0.2618) * r;
        const z = layout.spawn.z + Math.sin(k * 0.2618) * r;
        if (Math.abs(terrain.height(x, z) - terrain.waterLevel - 0.3) < 0.25) return [x, z];
      }
    return null;
  }, [terrain, layout]);
  // buildings, landmarks, tree trunks and large rocks all block movement
  const highways = useMemo(() => generateHighways(layout, terrain), [layout, terrain]);
  sceneDebug.roads = highways ? highways.roads.map((r) => ({ kind: r.kind, pts: r.pts.filter((_, i) => i % 4 === 0).map((p) => [p.x, p.y, p.z]) })) : [];
  // the model estates beside a futuristic city (from the scale-model demo)
  const estates = useMemo(() => (cityLayout?.features?.modelEstates.length ? buildEstates(cityLayout.features.modelEstates, terrain.flatHeight) : null), [cityLayout, terrain]);
  const places = useMemo(() => (cityLayout?.features?.modelEstates ? estatePlaces(cityLayout.features.modelEstates) : []), [cityLayout]);
  const colliders = useMemo(() => buildColliderGrid([...layout.colliders, ...vegetation.colliders, ...(highways?.colliders ?? []), ...(estates?.colliders ?? [])]), [layout, vegetation, highways, estates]);
  const [ready, setReady] = useState(false);
  const [picker, setPicker] = useState(false);
  const toast = useApp((s) => s.toast);
  const nearbyId = useExplorer((s) => s.nearbyId);
  const talkingId = useExplorer((s) => s.talkingId);
  const setTalking = useExplorer((s) => s.setTalking);
  const locked = useExplorer((s) => s.locked);
  const touch = useApp((s) => s.settings.inputMode === 'touch');
  // what F does right now (polled: the player's state lives outside React)
  const [vehicle, setVehicle] = useState<'foot' | 'car' | 'metro'>('foot');
  useEffect(() => {
    const iv = window.setInterval(() => setVehicle(playerState.vehicle), 300);
    return () => window.clearInterval(iv);
  }, []);
  const [discovered, setDiscovered] = useState<string[]>(() => [...w.player.discoveredLandmarkIds]);

  useEffect(() => {
    // fallback in case the renderer is slow to report its first frames
    const id = window.setTimeout(() => setReady(true), 4000);
    return () => window.clearTimeout(id);
  }, []);

  // Arrival: record visit; charting an unexplored wilderness is a real event.
  useEffect(() => {
    if (settlement) void sim.exec({ type: 'player', action: { type: 'visit', settlementId: settlement.id } });
    if (!settlement && !region.explored)
      void sim.exec({ type: 'player', action: { type: 'chart', planetId: planet.id, regionIndex } }).then((r) => {
        if ('toast' in r && r.toast) toast({ kind: 'success', ...r.toast });
      });
    sim.subscribeFeed(settlement?.id ?? null);
    return () => {
      sim.subscribeFeed(null);
      setTalking(null);
      useExplorer.getState().setNearby(null);
    };
  }, [settlement, region, regionIndex, planet, toast, setTalking]);

  // Landmark discovery by proximity.
  const requested = useRef(new Set<string>());
  useEffect(() => {
    const iv = window.setInterval(() => {
      const world = getWorld();
      for (const l of layout.landmarks) {
        if (world.player.discoveredLandmarkIds.includes(l.id) || requested.current.has(l.id)) continue;
        if (Math.hypot(playerState.x - l.x, playerState.z - l.z) < l.radius + 20) {
          requested.current.add(l.id);
          setDiscovered((d) => [...d, l.id]);
          void sim
            .exec({
              type: 'player',
              action: { type: 'discover', landmarkId: l.id, name: l.name, description: l.description, planetId: planet.id, settlementId: settlement?.id, civId: civ?.id, place: settlement ? settlement.name : `${region.name}, ${planet.name}` },
            })
            .then((r) => {
              if ('toast' in r && r.toast) toast({ kind: 'success', ...r.toast });
            });
        }
      }
    }, 500);
    return () => window.clearInterval(iv);
  }, [layout, settlement, region, planet, civ, toast]);

  const interact = useCallback(() => {
    const st = useExplorer.getState();
    if (st.talkingId) {
      st.setTalking(null);
      return;
    }
    if (st.nearbyId) {
      if (document.pointerLockElement) document.exitPointerLock();
      st.setTalking(st.nearbyId);
    }
  }, []);
  const pick = useCallback((id: string) => {
    if (!getWorld().characters[id]) return;
    if (document.pointerLockElement) document.exitPointerLock();
    useExplorer.getState().setTalking(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && useExplorer.getState().talkingId) setTalking(null);
      if (e.code === 'KeyM' && !useExplorer.getState().talkingId) setPicker((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setTalking]);

  return (
    <div className="canvas-wrap" data-testid="explorer-page">
      <ExplorerScene planet={planet} system={system} settlement={settlement} terrain={terrain} layout={layout} vegetation={vegetation} colliders={colliders} civColor={civColor} highways={highways} estates={estates} cloud={cloudCity ?? undefined} locationKey={target.key} onInteract={interact} onPick={pick} onReady={() => setReady(true)} />
      {touch && <TouchControls onInteract={interact} vehicle={vehicle} />}
      <div className="loading-veil" style={{ opacity: ready ? 0 : 1, pointerEvents: 'none' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="eyebrow">Descending to</div>
          <div style={{ fontSize: 22, marginTop: 6 }}>{settlement?.name ?? region.name}</div>
        </div>
      </div>
      <LocationCard planet={planet} settlement={settlement} regionName={region.name} civName={civ?.name} civColor={civColor} />
      <div className="hud-tr">
        <Minimap t={terrain} layout={layout} discovered={discovered} civColor={civColor} places={places} />
        <div className="hud-tr-btns" style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <button className="btn sm" onClick={() => setPicker((v) => !v)} data-testid="locations-btn">
            Locations <span className="muted mono kbd-hint">M</span>
          </button>
          <button className="btn sm" onClick={() => navigate(settlement ? `universe/planet/${planet.id}/${settlement.id}` : `universe/planet/${planet.id}`)}>
            <Icon.Universe style={{ width: 14, height: 14 }} /> Observe
          </button>
        </div>
      </div>
      {picker && <LocationPicker current={target.key} onClose={() => setPicker(false)} planetId={planet.id} places={places} cityName={settlement?.name} />}
      {!talkingId && nearbyId && <InteractPrompt id={nearbyId} touch={touch} />}
      {talkingId && <DialoguePanel id={talkingId} onClose={() => setTalking(null)} />}
      <div className="hud-help" style={touch ? { display: 'none' } : undefined}>
        <span>
          <kbd>WASD</kbd> move
        </span>
        <span>
          <kbd>Shift</kbd> run
        </span>
        <span>
          <kbd>Space</kbd> jump
        </span>
        <span>
          <kbd>drag</kbd> look{locked ? ' (captured — Esc to release)' : ' · double-click to capture'}
        </span>
        <span>
          <kbd>E</kbd> talk
        </span>
        <span>
          <kbd>V</kbd> camera
        </span>
        <span>
          <kbd>F</kbd> {vehicle === 'car' ? 'get out' : vehicle === 'metro' ? 'get off at the next stop' : 'drive · ride the metro at a station'}
        </span>
      </div>
    </div>
  );
}

function LocationCard({ planet, settlement, regionName, civName, civColor }: { planet: Planet; settlement?: Settlement; regionName: string; civName?: string; civColor: string }) {
  useWorldVersion();
  const w = getWorld();
  const h = localHour(w.time, planet.dayLengthHours);
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  const env = w.planets[planet.id].environment;
  const period = h < 5 ? 'Night' : h < 7 ? 'Dawn' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 20 ? 'Evening' : 'Night';
  return (
    <div className="hud-tl panel">
      <div className="eyebrow" style={{ color: civColor }}>
        {settlement ? `${settlement.kind} · ${civName}` : !planet.regions.length ? `Floating outpost · ${planet.type === 'ice_giant' ? 'ice giant' : 'gas giant'}` : civName ? `Territory of the ${civName}` : 'Unclaimed wilderness'}
      </div>
      <div className="hud-title">{settlement?.name ?? regionName}</div>
      <div className="muted" style={{ fontSize: 12 }}>
        {settlement ? `${regionName} · ` : ''}
        {planet.name} · {settlement ? `${fmtPop(settlement.population)} inhabitants` : planet.climate}
      </div>
      <div className="hud-meta mono">
        <span title={`Local time on ${planet.name} (a ${planet.dayLengthHours}-hour day)`}>
          {String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')} {period} · {planet.dayLengthHours}h day
        </span>
        <span style={{ textTransform: 'capitalize' }}>{env.weather}</span>
        <span>{planet.baseTemperature + env.temperatureOffset}°C</span>
        <span>{formatDate(w.time, w.epochYear)}</span>
      </div>
    </div>
  );
}

function InteractPrompt({ id, touch }: { id: string; touch?: boolean }) {
  const c = getWorld().characters[id];
  if (!c) return null;
  return (
    <div className="hud-prompt panel" data-testid="interact-prompt">
      <kbd>{touch ? 'Talk' : 'E'}</kbd>
      <span>
        Talk to <b>{c.givenName}</b> <span className="muted">· {OCCUPATIONS[c.occupation].label}</span>
      </span>
    </div>
  );
}

function DialoguePanel({ id, onClose }: { id: string; onClose: () => void }) {
  useWorldVersion();
  const w = getWorld();
  const c = w.characters[id];
  const [lines, setLines] = useState<{ who: 'you' | 'them'; text: string }[]>([]);
  const seed = useRef(0);
  const linesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // keep the newest reply in view
    const el = linesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);
  useEffect(() => {
    const world = getWorld();
    const ch = world.characters[id];
    if (!ch) return;
    void sim.exec({ type: 'player', action: { type: 'talk', characterId: ch.id } });
    setLines([{ who: 'them', text: respond(world, ch, 'greet', world.time) }]);
  }, [id]);
  if (!c) return null;
  const ask = (t: Topic, label: string) => {
    seed.current += 1;
    const text = respond(getWorld(), c, t, getWorld().time + seed.current);
    setLines((l) => [...l.slice(-8), { who: 'you', text: label }, { who: 'them', text }]);
    if (t === 'bye') setTimeout(onClose, 900);
  };
  const mood = moodLabel(c.mood);
  return (
    <div className="dialogue panel" data-testid="dialogue">
      <div className="dialogue-head">
        <span className="dot" style={{ background: OCC_COLORS[c.occupation], width: 10, height: 10 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{fullName(c)}</div>
          <div className="muted" style={{ fontSize: 12 }}>
            {ageOf(c, w.time)} · {OCCUPATIONS[c.occupation].label} · <span className={mood.cls}>{mood.text}</span> · {c.activity.description}
          </div>
        </div>
        <button className="btn sm" onClick={() => navigate(`characters/${c.id}`)}>
          <Icon.Eye style={{ width: 14, height: 14 }} /> Inspect
        </button>
        <button className="btn sm ghost" onClick={onClose} aria-label="Close">
          <Icon.Close style={{ width: 14, height: 14 }} />
        </button>
      </div>
      <div className="dialogue-lines" ref={linesRef}>
        {lines.map((l, i) => (
          <div key={i} className={`dl ${l.who}`}>
            {l.text}
          </div>
        ))}
      </div>
      <div className="dialogue-options">
        {TOPICS.map((t) => (
          <button key={t.id} className="btn sm" onClick={() => ask(t.id, t.label)}>
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function LocationPicker({ current, onClose, planetId, places = [], cityName }: { current: string; onClose: () => void; planetId: string; places?: EstatePlace[]; cityName?: string }) {
  const w = getWorld();
  const [pid, setPid] = useState(planetId);
  const planets = Object.values(w.planets).filter((p) => hasSurface(p.type) || p.type === 'gas_giant' || p.type === 'ice_giant');
  const p = w.planets[pid];
  const settlements = Object.values(w.settlements).filter((s) => s.planetId === pid);
  return (
    <div className="picker panel" data-testid="location-picker">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div className="eyebrow">Travel to</div>
        <button className="btn sm ghost" onClick={onClose}>
          <Icon.Close style={{ width: 14, height: 14 }} />
        </button>
      </div>
      <select className="input" value={pid} onChange={(e) => setPid(e.target.value)} style={{ width: '100%', marginBottom: 10 }}>
        {planets.map((pl) => (
          <option key={pl.id} value={pl.id}>
            {pl.name} — {w.systems[pl.systemId].name}
            {pl.civIds.length ? ' (inhabited)' : ''}
            {hasSurface(pl.type) ? '' : ' (cloud platforms)'}
          </option>
        ))}
      </select>
      <div className="list" style={{ maxHeight: 380, overflowY: 'auto', margin: '0 -12px' }}>
        {pid === planetId && places.length > 0 && (
          <>
            <div className="eyebrow" style={{ padding: '4px 12px' }}>
              Near {cityName}
            </div>
            {places.map((pl) => (
              <div
                key={pl.id}
                className="row"
                data-testid={`place-${pl.id}`}
                onClick={() => {
                  playerCommands.teleport = { ...pl.spawn };
                  onClose();
                }}
              >
                <span className="dot" style={{ background: '#e8d9b8' }} />
                <div className="grow">
                  <div className="title">{pl.name}</div>
                  <div className="sub">{pl.sub}</div>
                </div>
              </div>
            ))}
            <div className="eyebrow" style={{ padding: '8px 12px 4px' }}>
              Settlements
            </div>
          </>
        )}
        {settlements.map((s) => (
          <div key={s.id} className={`row ${current === s.id ? 'active' : ''}`} onClick={() => navigate(`explorer/${s.id}`)}>
            <span className="dot" style={{ background: w.civs[s.civId]?.color }} />
            <div className="grow">
              <div className="title">{s.name}</div>
              <div className="sub">
                {s.kind} · {s.style} · {fmtPop(s.population)}
              </div>
            </div>
          </div>
        ))}
        {!hasSurface(p.type) && (
          <div className={`row ${current === `${p.id}:cloud` ? 'active' : ''}`} onClick={() => navigate(`explorer/${p.id}`)} data-testid="cloud-platform-row">
            <span className="dot" style={{ background: p.palette.atmosphere }} />
            <div className="grow">
              <div className="title">Cloud platforms</div>
              <div className="sub">Floating outpost in the upper atmosphere</div>
            </div>
          </div>
        )}
        {p.regions
          .filter((r) => r.biome !== 'ocean' && !settlements.some((s) => s.regionIndex === r.index))
          .map((r) => (
            <div key={r.index} className={`row ${current === `${p.id}:${r.index}` ? 'active' : ''}`} onClick={() => navigate(`explorer/${p.id}/${r.index}`)}>
              <span className="dot" style={{ background: 'transparent', border: '1px solid var(--muted)' }} />
              <div className="grow">
                <div className="title">{r.name}</div>
                <div className="sub" style={{ textTransform: 'capitalize' }}>
                  {r.biome} wilderness{r.explored ? '' : ' · uncharted'}
                </div>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
