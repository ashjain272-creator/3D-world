import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AIRCRAFT, PALACE, airportRect, estateSites, palaceGalleryDoors, palaceHallZ, coastLine, desertFlats, generateLayout, mallGeometry, groundWildLayout, lineOfSight, settlementRadius, wildLayout, type Building, type Layout } from '../src/explorer/layout';
import { generateTerrain, type TerrainData } from '../src/explorer/terrain';
import { generateVegetation } from '../src/explorer/vegetation';
import { deckSampler, generateHighways, sampleRoad } from '../src/explorer/roadNetwork';
import { flightPose } from '../src/explorer/airport';
import { VILLA_STYLES, generateDistricts, villaStyle } from '../src/explorer/districts';
import type { Biome, World } from '../src/sim/types';
import { freshWorld } from './helpers';

const DESERT_KINDS = new Set(['village', 'temple', 'oasis', 'skeleton', 'obelisks', 'hoodoos', 'ruins', 'mesa', 'arch', 'well']);
const FROZEN_KINDS = new Set(['outpost', 'igloo-village', 'ice-cave', 'ice-arch', 'spires', 'igloo', 'ruins', 'tower']);

/** The wild (unsettled) explorer scene for the first region of each requested biome. */
function wildScenes(w: World, biomes: Biome[]): { biome: Biome; t: TerrainData; layout: Layout }[] {
  const out: { biome: Biome; t: TerrainData; layout: Layout }[] = [];
  for (const biome of biomes) {
    for (const p of Object.values(w.planets)) {
      const r = p.regions.find((x) => x.biome === biome && !Object.values(w.settlements).some((s) => s.planetId === p.id && s.regionIndex === x.index));
      if (!r) continue;
      const t = generateTerrain(p, r.index, r.biome, 0);
      out.push({ biome, t, layout: groundWildLayout(wildLayout(p.id, r.index, t.seed, r.name), t) });
      break;
    }
  }
  return out;
}

describe('explorer wilds: vegetation and structures', () => {
  const w = freshWorld();
  const scenes = wildScenes(w, ['forest', 'grassland', 'jungle', 'desert', 'tundra', 'mountain']);

  it('finds wild scenes for most biomes in a fresh universe', () => {
    expect(scenes.length).toBeGreaterThanOrEqual(4);
  });

  it('is deterministic', () => {
    for (const s of scenes) {
      const a = generateVegetation(s.t, s.layout, 'medium');
      const b = generateVegetation(s.t, s.layout, 'medium');
      expect(Object.keys(a.parts).sort()).toEqual(Object.keys(b.parts).sort());
      for (const k of Object.keys(a.parts) as (keyof typeof a.parts)[]) {
        expect(a.parts[k]!.length).toBe(b.parts[k]!.length);
        if (a.parts[k]!.length) expect(a.parts[k]![0].m.elements).toEqual(b.parts[k]![0].m.elements);
      }
      expect(a.structures.footprints).toEqual(b.structures.footprints);
    }
  });

  it('builds structures that suit the biome', () => {
    for (const s of scenes) {
      const v = generateVegetation(s.t, s.layout, 'medium');
      const kinds = v.structures.footprints.map((f) => f.kind ?? '');
      for (const k of kinds) expect(k.length).toBeGreaterThan(0);
      if (s.t.look.vegetation === 'cactus') for (const k of kinds) expect(DESERT_KINDS.has(k)).toBe(true);
      if ((s.t.look.snow ?? 0) >= 0.45) {
        for (const k of kinds) expect(FROZEN_KINDS.has(k)).toBe(true);
        // a campfire in the igloo village smokes
        if (kinds.includes('igloo-village')) expect(v.structures.smoke.length).toBeGreaterThan(0);
      }
      // every collider of a structure sits inside one of the footprints (nothing stray in the open)
      for (const c of v.structures.colliders) expect(v.structures.footprints.some((f) => Math.hypot(f.x - c.x, f.z - c.z) <= f.r + 16)).toBe(true);
    }
  });

  it('puts the spawn point and landmarks on dry ground', () => {
    for (const s of scenes) {
      if (s.t.waterLevel === null) continue;
      expect(s.t.height(s.layout.spawn.x, s.layout.spawn.z)).toBeGreaterThan(s.t.waterLevel + 1);
      for (const l of s.layout.landmarks) expect(s.t.height(l.x, l.z)).toBeGreaterThan(s.t.waterLevel + 1);
      const mono = s.layout.landmarks.find((l) => l.kind === 'monolith')!;
      expect(s.layout.colliders.some((c) => c.x === mono.x && c.z === mono.z)).toBe(true);
    }
  });

  it('keeps the spawn point clear of structures and trees', () => {
    for (const s of scenes) {
      const v = generateVegetation(s.t, s.layout, 'medium');
      for (const f of v.structures.footprints) expect(Math.hypot(f.x - s.layout.spawn.x, f.z - s.layout.spawn.z)).toBeGreaterThan(f.r + 20);
      // no tree or rock collider overlaps the player at spawn
      for (const c of v.colliders) {
        const d = c.type === 'circle' ? Math.hypot(c.x - s.layout.spawn.x, c.z - s.layout.spawn.z) - c.hw : Math.max(Math.abs(c.x - s.layout.spawn.x) - c.hw, Math.abs(c.z - s.layout.spawn.z) - c.hd);
        expect(d).toBeGreaterThan(0.6);
      }
    }
  });
});

describe('explorer road network', () => {
  const w = freshWorld();
  const city = Object.values(w.settlements).find((s) => generateLayout(s).style === 'futuristic')!;
  const layout = generateLayout(city);
  const p = w.planets[city.planetId];
  const t = generateTerrain(p, city.regionIndex, p.regions[city.regionIndex].biome, settlementRadius(city) + 20, coastLine(city));
  const hw = generateHighways(layout, t)!;

  it('only futuristic cities get highways', () => {
    const other = Object.values(w.settlements).find((s) => generateLayout(s).style !== 'futuristic')!;
    const op = w.planets[other.planetId];
    const ot = generateTerrain(op, other.regionIndex, op.regions[other.regionIndex].biome, settlementRadius(other) + 20);
    expect(generateHighways(generateLayout(other), ot)).toBeNull();
    expect(hw).not.toBeNull();
  });

  it('runs expressways along the coastal corridor on several levels, with ramps and pillars', () => {
    const count = (k: string) => hw.roads.filter((r) => r.kind === k).length;
    const f = layout.features!;
    // the spine and the inland expressway run along the coast, the connectors cross them
    const express = hw.roads.filter((r) => r.kind === 'express');
    expect(express.length).toBeGreaterThanOrEqual(3);
    const alongCoast = express.filter((r) => Math.abs(r.pts[0].z - r.pts[r.pts.length - 1].z) < 1);
    expect(alongCoast.some((r) => Math.abs(r.pts[0].z - f.spineZ) < 1)).toBe(true);
    expect(count('ramp')).toBe(4);
    expect(hw.pillars.length).toBeGreaterThan(10);
    // where a connector crosses the spine it is a level above it
    const spine = alongCoast.find((r) => Math.abs(r.pts[0].z - f.spineZ) < 1)!;
    const connector = express.find((r) => Math.abs(r.pts[0].x - r.pts[r.pts.length - 1].x) < 1)!;
    const cross = connector.pts.reduce((p, q) => (Math.abs(q.z - f.spineZ) < Math.abs(p.z - f.spineZ) ? q : p));
    const under = spine.pts.reduce((p, q) => (Math.abs(q.x - cross.x) < Math.abs(p.x - cross.x) ? q : p));
    expect(cross.y - under.y).toBeGreaterThan(4);
    for (const c of hw.colliders) expect(c.top!).toBeGreaterThan(t.height(c.x, c.z) + 2);
  });

  it('samples positions along a road and wraps closed loops', () => {
    const ramp = hw.roads.find((r) => r.kind === 'ramp')!;
    const a = new THREE.Vector3();
    sampleRoad(ramp, -50, a);
    expect(a.distanceTo(ramp.pts[0])).toBeLessThan(1e-6);
    const loop = { ...ramp, closed: true };
    const total = loop.dist[loop.dist.length - 1];
    const b = new THREE.Vector3();
    sampleRoad(loop, 5, a);
    sampleRoad(loop, total + 5, b);
    expect(a.distanceTo(b)).toBeLessThan(1e-6);
  });

  it('gives walkers a deck surface and a median barrier', () => {
    const decks = deckSampler(hw.roads);
    const e = hw.roads.find((r) => r.kind === 'express')!;
    const i = Math.floor(e.pts.length / 2);
    const a = e.pts[i];
    const b = e.pts[i + 1];
    const cx = (a.x + b.x) / 2;
    const cz = (a.z + b.z) / 2;
    const h = (a.y + b.y) / 2;
    // standing on the deck: the surface is under the feet
    expect(decks.surface(cx + 0.01, cz + 0.01, h)).toBeCloseTo(h, 0);
    // walking at street level underneath: the deck overhead is not a floor
    expect(decks.surface(cx, cz, t.flatHeight)).toBeNull();
    // the central barrier blocks on a two-way deck, the lanes beside it do not
    expect(decks.blocked(cx, cz, h)).toBe(true);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const sx = cx + (-dz / len) * 3;
    const sz = cz + (dx / len) * 3;
    expect(decks.blocked(sx, sz, h)).toBe(false);
    expect(decks.surface(sx, sz, h)).not.toBeNull();
    // beyond the barriers there is no deck
    const ox = cx + (-dz / len) * (e.width / 2 + 2);
    const oz = cz + (dx / len) * (e.width / 2 + 2);
    expect(decks.surface(ox, oz, h)).toBeNull();
  });
});

describe('line of sight', () => {
  const b: Building = { x: 0, z: 0, w: 10, d: 10, h: 20, rot: 0, kind: 'block', role: 'work', tone: 0.5, door: [0, 5] };
  const flat = () => 0;
  it('is blocked by a building in between', () => {
    expect(lineOfSight([b], flat, -20, 2, 0, 20, 2, 0)).toBe(false);
  });
  it('is clear beside or above the building', () => {
    expect(lineOfSight([b], flat, -20, 2, 12, 20, 2, 12)).toBe(true);
    expect(lineOfSight([b], flat, -20, 40, 0, 20, 40, 0)).toBe(true);
    expect(lineOfSight([], flat, -20, 2, 0, 20, 2, 0)).toBe(true);
  });
});

describe('futuristic districts', () => {
  const w = freshWorld();
  const cities = Object.values(w.settlements).filter((s) => generateLayout(s).style === 'futuristic');

  it('never overlaps two buildings in a futuristic city, and puts roundabouts on collector crossings', () => {
    for (const s of cities) {
      const l = generateLayout(s);
      const solid = l.buildings.filter((b) => !b.plot && b.kind !== 'park' && b.kind !== 'stadium' && b.kind !== 'arena');
      for (let i = 0; i < solid.length; i++)
        for (let j = i + 1; j < solid.length; j++) {
          const a = solid[i];
          const b = solid[j];
          const ox = (a.w + b.w) / 2 - Math.abs(a.x - b.x);
          const oz = (a.d + b.d) / 2 - Math.abs(a.z - b.z);
          if (ox > 0.5 && oz > 0.5) throw new Error(`${s.kind}: ${a.kind}@${a.x.toFixed(0)},${a.z.toFixed(0)} overlaps ${b.kind}@${b.x.toFixed(0)},${b.z.toFixed(0)}`);
        }
      if (s.kind === 'capital') {
        expect(l.radius).toBeGreaterThanOrEqual(500);
        expect(l.features!.roundabouts.length).toBeGreaterThan(2);
        // every roundabout sits on a street crossing
        for (const [x, z] of l.features!.roundabouts) expect(l.streets.filter((st) => (st.a[0] === x && st.a[1] === z) || (st.b[0] === x && st.b[1] === z)).length).toBe(4);
      }
    }
  });

  it('sets the model estates beside the city on level ground, clear of everything else', async () => {
    const { buildEstates } = await import('../src/explorer/modelEstates');
    const towns = Object.values(w.settlements).filter((c) => c.style === 'futuristic' && c.kind === 'town');
    expect(towns.length).toBeGreaterThan(0);
    for (const s of [...cities.filter((c) => c.kind === 'capital' || c.kind === 'city'), ...towns.slice(0, 2)]) {
      const town = s.kind === 'town';
      const l = generateLayout(s);
      const sites = l.features!.modelEstates;
      expect(sites.map((e) => e.kind)).toEqual(town ? ['residences'] : ['residences', 'downtown']);
      expect(estateSites(s).length).toBe(sites.length);
      expect(!!sites[0].compact).toBe(town);
      const ap = airportRect(s);
      const overlaps = (a: { x0: number; x1: number; z0: number; z1: number }, b: { x0: number; x1: number; z0: number; z1: number }) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
      for (const e of sites) {
        // nothing of the city stands on an estate, and estates stay off the airport
        for (const b of l.buildings) expect(b.x > e.rect.x0 - 10 && b.x < e.rect.x1 + 10 && b.z > e.rect.z0 - 10 && b.z < e.rect.z1 + 10, `${b.kind} on ${e.kind}`).toBe(false);
        for (const st of l.streets) for (const p of [st.a, st.b]) expect(p[0] > e.rect.x0 && p[0] < e.rect.x1 && p[1] > e.rect.z0 && p[1] < e.rect.z1).toBe(false);
        if (ap) expect(overlaps(e.rect, ap)).toBe(false);
        expect(e.rect.z0).toBeGreaterThan(l.features!.shoreZ + 50);
      }
      if (!town) expect(overlaps(sites[0].rect, sites[1].rect)).toBe(false);
      // the ground is level under both, inside the walkable map
      const pl = w.planets[s.planetId];
      const flats = [...(ap ? [ap] : []), ...sites.map((e) => e.rect)];
      const t = generateTerrain(pl, s.regionIndex, pl.regions[s.regionIndex].biome, l.radius + 20, coastLine(s), flats, l.features?.palm?.land);
      for (const e of sites) {
        for (const [fx, fz] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.9], [0.1, 0.9], [0.9, 0.1]]) {
          const x = e.rect.x0 + (e.rect.x1 - e.rect.x0) * fx;
          const z = e.rect.z0 + (e.rect.z1 - e.rect.z0) * fz;
          expect(Math.abs(t.height(x, z) - t.flatHeight)).toBeLessThan(0.1);
        }
        expect(Math.max(Math.abs(e.rect.x0), Math.abs(e.rect.x1), Math.abs(e.rect.z1))).toBeLessThan(t.size * 0.47);
      }
      // the terrain grid keeps its triangle budget however far the map grows, and the inner area
      // (city, airfield, estates) keeps the capital map's detail: heights every 7.5 m, a mesh
      // vertex every 11 m
      expect(t.res).toBeLessThanOrEqual(352);
      if (t.size > 2640) {
        const { meshAxis, MESH_INNER, MESH_OUTER } = await import('../src/explorer/terrain');
        expect(t.inner).toBeDefined();
        for (const e of sites) expect(e.rect.x0 >= t.inner!.x0 && e.rect.x1 <= t.inner!.x1 && e.rect.z0 >= t.inner!.z0 && e.rect.z1 <= t.inner!.z1).toBe(true);
        const nx = meshAxis(t.size / 2, t.inner!.x0, t.inner!.x1, MESH_INNER, MESH_OUTER).length;
        const nz = meshAxis(t.size / 2, t.inner!.z0, t.inner!.z1, MESH_INNER, MESH_OUTER).length;
        expect((nx - 1) * (nz - 1) * 2).toBeLessThan(352 * 352 * 2 * 1.25);
        // hills between the sites follow the noise to within a few centimetres of a fine grid
        let worst = 0;
        for (let x = t.inner!.x0 + 50; x < t.inner!.x1 - 50; x += 97)
          for (let z = t.inner!.z0 + 50; z < t.inner!.z1 - 50; z += 89) {
            const a = t.height(x, z);
            const b = (t.height(x - 3.75, z) + t.height(x + 3.75, z)) / 2;
            worst = Math.max(worst, Math.abs(a - b));
          }
        expect(worst).toBeLessThan(3);
      }
      // roads reach both: the inland expressway runs on into the Residences boulevard, and a road
      // past the airport leads onto the Downtown highway; none crosses the airfield or the grounds
      const hw = generateHighways(l, t)!;
      const [res, dt] = sites;
      const ends = hw.roads.flatMap((r) => [r.pts[0], r.pts[r.pts.length - 1]]);
      expect(ends.some((p) => Math.hypot(p.x - (res.x + 173), p.z - (res.z + 122)) < 3)).toBe(true);
      if (dt) expect(ends.some((p) => Math.hypot(p.x - (dt.x + 680), p.z - (dt.z - 500)) < 3)).toBe(true);
      for (const r of hw.roads)
        for (const p of r.pts) {
          expect(Math.abs(p.x - res.x) < 133 && Math.abs(p.z - res.z) < 103, `road on the Residences grounds at ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBe(false);
          if (ap && r.pts.some((q) => q.x > ap.x1)) expect(p.x > ap.x0 && p.x < ap.x1 && p.z > ap.z0 && p.z < ap.z1, 'road over the airfield').toBe(false);
        }
      // the estates are built as in the demo, and their buildings are solid
      const est = buildEstates(sites)!;
      expect(est.estates[0].kit.count).toBeGreaterThan(town ? 12000 : 20000);
      if (!town) expect(est.estates[1].kit.count).toBeGreaterThan(50000);
      expect(est.colliders.length).toBeGreaterThan(town ? 15 : 40);
      const hit = (x: number, z: number) => est.colliders.some((c) => (c.type === 'circle' ? Math.hypot(c.x - x, c.z - z) < c.hw : Math.abs(c.x - x) < c.hw && Math.abs(c.z - z) < c.hd));
      if (!town) expect(hit(sites[1].x, sites[1].z - 60)).toBe(true); // the supertall
      expect(hit(sites[0].x - 2, sites[0].z - 64)).toBe(true); // a tower
      expect(hit(sites[0].x + 4, sites[0].z - 6)).toBe(false); // the pool deck
      // Downtown's buildings you can walk into: the mall through each door to the court, the souk
      // through a doorway and along its street, and the Needle's lobby to the lift; the lift's top
      // stands on the viewing deck, and the deck holds you
      if (!town) {
        const dt2 = sites[1];
        const free = (x: number, z: number) => !est.colliders.some((c) => (c.type === 'circle' ? Math.hypot(c.x - x, c.z - z) < c.hw + 0.7 : Math.abs(c.x - x) < c.hw + 0.7 && Math.abs(c.z - z) < c.hd + 0.7));
        const walk = (pts: [number, number][], what: string) => {
          for (let i = 0; i < pts.length - 1; i++) {
            const [ax, az] = pts[i];
            const [bx, bz] = pts[i + 1];
            const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
            for (let k = 0; k <= n; k++) {
              const x = dt2.x + ax + ((bx - ax) * k) / n;
              const z = dt2.z + az + ((bz - az) * k) / n;
              expect(free(x, z), `${what} blocked at ${(x - dt2.x).toFixed(1)},${(z - dt2.z).toFixed(1)}`).toBe(true);
            }
          }
        };
        const mx = 320;
        const mz = 10;
        walk([[mx - 130 - 22, mz], [mx - 60, mz], [mx - 60, mz + 20]], 'mall west door');
        walk([[mx, mz + 90 + 22], [mx, mz + 60], [mx - 15, mz + 40]], 'mall south door');
        walk([[mx + 130 + 22, mz - 40], [mx + 100, mz - 40], [mx + 60, mz + 10]], 'mall east door');
        expect(free(dt2.x + mx, dt2.z + mz - 90 + 1)).toBe(false);
        const sx = 40;
        const sz = 215;
        walk([[sx - 115 + 4 + 5, sz - 17 - 6], [sx - 115 + 4 + 5, sz - 4], [sx + 80, sz - 4]], 'souk');
        expect(free(dt2.x + sx - 115 + 4, sz + dt2.z - 17)).toBe(false);
        walk([[0, -60 + 32], [0, -60 + 14.2]], 'Needle lobby');
        // in through the doors of the showrooms, the restaurants and the hotel
        walk([[569, 132], [569, 121], [569, 116], [571.5, 116]], 'fine dining');
        walk([[631, 7], [631, -9], [631, -19]], 'hotel lobby');
        walk([[321, -312], [321, -323], [321, -325]], 'bistro');
        walk([[259, -374], [259, -387], [259, -393]], 'diner');
        // and in through the door of each maker's showroom, round the car out front
        const { STRIP } = await import('../src/model/showrooms');
        for (const st of STRIP)
          for (const i of [0, 1]) {
            const sx = st.lot[0] + (i ? 10.25 : -10.25);
            const lz = st.lot[1];
            walk([[sx + 4.5, lz + 21], [sx + 4.5, lz + 10.5], [sx, lz + 9.5], [sx, lz + 6.5]], `${st.brands[i]} showroom`);
            expect(est.surface(dt2.x + sx, dt2.z + lz - 8, 5)).toBeCloseTo(0.35, 2);
          }
        // and each has its floor to stand on
        for (const [vx, vz] of [[569, 107], [321, -330], [259, -395]]) expect(est.surface(dt2.x + vx, dt2.z + vz, 5)).toBeCloseTo(0.35, 2);
        expect(est.lifts.length).toBe(1);
        const lift = est.lifts[0];
        expect(lift.b.y - lift.a.y).toBeGreaterThan(300);
        expect(est.surface(lift.b.x, lift.b.z, 1e6)).toBeCloseTo(lift.b.y, 3);
        expect(est.surface(dt2.x, dt2.z - 60 + 30, 1e6)).toBeNull();
        expect(est.surface(lift.b.x, lift.b.z, 0)).toBeNull();
        // the deck arrival point is clear, and the wings stand across the deck
        expect(free(lift.b.x, lift.b.z)).toBe(true);
        expect(free(dt2.x + Math.cos(Math.PI / 2) * 18, dt2.z - 60 - Math.sin(Math.PI / 2) * 18)).toBe(false);
      }
      // the estates' places set you down on open ground inside them, clear of the buildings
      const { estatePlaces } = await import('../src/explorer/modelEstates');
      const places = estatePlaces(sites);
      expect(places.map((p) => p.name).slice(0, 3)).toEqual(town ? ['The Residences'] : ['The Residences', 'Downtown Lake', 'The Needle']);
      if (!town) expect(places.map((p) => p.name)).toEqual(expect.arrayContaining(['Aurum', 'Café Lune', 'Route 9 Diner', 'The Grand Meridian', 'Lamborghini', 'Bugatti', 'Koenigsegg', 'Ferrari', 'McLaren', 'Pagani', 'Rolls-Royce', 'Bentley', 'Mercedes-Benz', 'BMW', 'Porsche', 'Aston Martin']));
      const solid = (x: number, z: number) => [...est.colliders, ...l.colliders].some((c) => (c.type === 'circle' ? Math.hypot(c.x - x, c.z - z) < c.hw + 1 : Math.abs(c.x - x) < c.hw + 1 && Math.abs(c.z - z) < c.hd + 1));
      for (const p of places) {
        expect(solid(p.spawn.x, p.spawn.z), p.name).toBe(false);
        expect(sites.some((e) => p.spawn.x > e.rect.x0 && p.spawn.x < e.rect.x1 && p.spawn.z > e.rect.z0 && p.spawn.z < e.rect.z1)).toBe(true);
      }
      // residents' spots in the estates are open ground (inside the mall and souk: inside their
      // walls), and the estates' walkers don't walk through buildings
      const { estateSpots } = await import('../src/explorer/modelEstates');
      const spots = estateSpots(sites);
      expect(spots.length).toBeGreaterThan(town ? 3 : 8);
      const blockedAt = (x: number, z: number, pad: number) => est.colliders.some((c) => (c.type === 'circle' ? Math.hypot(c.x - x, c.z - z) < c.hw + pad : Math.abs(c.x - x) < c.hw + pad && Math.abs(c.z - z) < c.hd + pad));
      for (const sp of spots) {
        expect(blockedAt(sp.x, sp.z, sp.r * 0.5), `spot ${sp.use} at ${sp.x.toFixed(0)},${sp.z.toFixed(0)}`).toBe(false);
        expect(sites.some((e) => sp.x > e.rect.x0 && sp.x < e.rect.x1 && sp.z > e.rect.z0 && sp.z < e.rect.z1)).toBe(true);
      }
      for (const e of est.estates)
        for (const mv of e.movers) {
          if (!mv.human) continue;
          for (let t = 0; t < 120; t += 3) {
            const p = mv.pose(t);
            expect(blockedAt(e.site.x + p.x, e.site.z + p.z, 0.2), `${e.site.kind} walker at ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBe(false);
          }
        }
      // traffic, the train, the fountain and the walkers move, and stay inside their estates
      for (const e of est.estates) {
        expect(e.movers.length).toBeGreaterThan(e.site.kind === 'residences' ? 20 : 300);
        for (const mv of e.movers)
          for (let t = 0; t < 300; t += 7) {
            const p = mv.pose(t);
            const x = e.site.x + p.x;
            const z = e.site.z + p.z;
            expect(x > e.site.rect.x0 - 1 && x < e.site.rect.x1 + 1 && z > e.site.rect.z0 - 1 && z < e.site.rect.z1 + 1, `${e.site.kind} mover at ${x.toFixed(0)},${z.toFixed(0)}`).toBe(true);
          }
        const a = e.movers[0].pose(0);
        const b = e.movers[0].pose(5);
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(20);
      }
    }
  });

  it('makes the palm island one royal estate round a walk-in palace', () => {
    const s = cities.find((c) => c.kind === 'capital')!;
    const l = generateLayout(s);
    const f = l.features!;
    const p = f.palm!;
    expect(p).toBeDefined();
    const dist = (x: number, z: number, [ax, az, bx, bz]: number[]) => {
      const dx = bx - ax;
      const dz = bz - az;
      const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - ax - dx * u, z - az - dz * u);
    };
    // out in the sea, clear of the creek and marina mouths; fronds inside the crescent and apart
    expect(p.zBase).toBeLessThan(f.shoreZ);
    for (const w of f.waters) {
      if (w.kind === 'canal') continue;
      const mouth = w.pts.reduce((a, b) => (b[1] < a[1] ? b : a));
      expect(Math.abs(mouth[0] - p.xp)).toBeGreaterThan(p.crescent.r + p.crescent.w / 2);
    }
    expect(p.fronds.length).toBe(12);
    for (const fr of p.fronds) expect(Math.hypot(fr.bx - p.crescent.cx, fr.bz - p.crescent.cz) + fr.w / 2).toBeLessThan(p.crescent.r - p.crescent.w / 2);
    // one estate: no houses, flats or hotels on the island; the palace stands on its terrace
    expect(l.buildings.filter((b) => (b.plot?.z ?? b.z) < f.shoreZ)).toEqual([]);
    const pal = p.palace;
    expect(pal.w).toBeGreaterThanOrEqual(90);
    expect(pal.d).toBeGreaterThanOrEqual(110);
    const onLand = (x: number, z: number) => p.land.some((c) => dist(x, z, c) < c[4] - 2);
    for (const [dx, dz] of [[0, 0], [pal.w / 2 + 20, pal.d / 2], [-pal.w / 2 - 20, -pal.d / 2], [0, pal.d / 2 + 25 + 26 + 17]]) expect(onLand(pal.x + dx, pal.z + dz)).toBe(true);
    // level ground under the terrace and the forecourt
    const pl = w.planets[s.planetId];
    const t = generateTerrain(pl, s.regionIndex, pl.regions[s.regionIndex].biome, l.radius + 20, coastLine(s), airportRect(s) ? [airportRect(s)!] : undefined, p.land);
    for (const [dx, dz] of [[0, 0], [40, 50], [-40, -50], [0, 110]]) expect(Math.abs(t.height(pal.x + dx, pal.z + dz) - t.flatHeight)).toBeLessThan(0.1);
    // you climb the grand staircase onto the terrace and stand on it, and on the tiers of the dais;
    // from the ground beside it the terrace is a wall, and from the terrace its edge holds you
    const hw = generateHighways(l, t)!;
    const hz = pal.z + palaceHallZ(pal.d);
    const B = PALACE.hallB;
    const y0 = t.flatHeight;
    let y = y0;
    for (let z = pal.z + pal.d / 2 + 25 + 8; z > pal.z; z -= 0.25) {
      const g = Math.max(hw.surface(pal.x, z, y) ?? -Infinity, t.height(pal.x, z));
      expect(g - y, `step too high at ${z.toFixed(2)}`).toBeLessThan(0.6);
      expect(y - g, `fell off the stairs at ${z.toFixed(2)}`).toBeLessThan(0.05);
      y = g;
    }
    expect(y).toBeCloseTo(y0 + PALACE.T, 3);
    expect(hw.surface(pal.x, hz - B / 2 + PALACE.wall + 2.6, y0 + 5)).toBeCloseTo(y0 + PALACE.T + 3 * PALACE.daisStep, 3);
    expect(hw.surface(pal.x + pal.w / 2 + 10, pal.z, y0)).toBeNull();
    expect(hw.surface(pal.x + pal.w / 2 + 25, pal.z, y0 + 3)).toBeNull();
    const wallAt = (x: number, z: number, fy: number) => hw.colliders.some((c) => c.type === 'box' && (c.top === undefined || fy < c.top - 0.3) && Math.abs(c.x - x) < c.hw + 0.3 && Math.abs(c.z - z) < c.hd + 0.3);
    expect(wallAt(pal.x + pal.w / 2 + 19.5, pal.z, y0)).toBe(true);
    expect(wallAt(pal.x + pal.w / 2 + 19.5, pal.z, y0 + PALACE.T)).toBe(false);
    expect(wallAt(pal.x, pal.z + pal.d / 2 + 25, y0)).toBe(false);
    // the road runs from the coast to the forecourt, and you can walk from there through the portal
    // into the courtyard; the wings and towers are solid
    const hit = (x: number, z: number) => l.colliders.some((c) => (c.type === 'circle' ? Math.hypot(c.x - x, c.z - z) < c.hw + 0.3 : Math.abs(c.x - x) < c.hw + 0.3 && Math.abs(c.z - z) < c.hd + 0.3));
    for (let z = pal.z + pal.d / 2 + 25; z > pal.z; z -= 0.5) expect(hit(pal.x, z), `blocked at ${z.toFixed(1)}`).toBe(false);
    expect(hit(pal.x + 30, pal.z + pal.d / 2 - 5)).toBe(true);
    expect(hit(pal.x - pal.w / 2 + 5, pal.z)).toBe(true);
    expect(hit(pal.x, pal.z - pal.d / 2 + 5)).toBe(true);
    // walk in: from the courtyard through the tall door into the throne room, up to the dais
    for (let z = pal.z - 4; z > hz - B / 2 + PALACE.wall + PALACE.daisD + 0.8; z -= 0.5) expect(hit(pal.x, z), `hall blocked at ${z.toFixed(1)}`).toBe(false);
    expect(hit(pal.x + PALACE.hallDoor + 2, hz + B / 2)).toBe(true);
    expect(hit(pal.x + B / 2, hz)).toBe(true);
    // ... and from the courtyard through an arcade door into each side gallery and along it
    for (const s of [-1, 1]) {
      const gx = pal.x + s * (pal.w / 2 - PALACE.wing / 2);
      const dz = pal.z + palaceGalleryDoors(pal.d, s)[2];
      for (let x = pal.x + s * 20; s * (gx - x) > 0; x += s * 0.5) expect(hit(x, dz), `gallery door blocked at ${x.toFixed(1)}`).toBe(false);
      for (let z = pal.z - pal.d / 2 + PALACE.wing + 1.5; z < pal.z + pal.d / 2 - PALACE.wing - 1.5; z += 0.5) expect(hit(gx, z), `gallery blocked at ${z.toFixed(1)}`).toBe(false);
      // between the doors the courtyard wall holds, and the outer wall holds everywhere
      expect(hit(pal.x + s * (pal.w / 2 - PALACE.wing + 0.7), dz + 4)).toBe(true);
      expect(hit(pal.x + s * (pal.w / 2 - 0.7), dz)).toBe(true);
    }
    // the palace is drawn with real detail: thousands of pieces round its centre, golden domes
    const d = generateDistricts(l, 0, true);
    const near = d.pieces.filter((q) => Math.abs(q.x - pal.x) < pal.w / 2 + 25 && Math.abs(q.z - pal.z) < pal.d / 2 + 30);
    expect(near.length).toBeGreaterThan(3000);
    expect(near.filter((q) => q.shape === 'hemi' && q.mat === 'gold').length).toBeGreaterThanOrEqual(10);
  });

  it('builds a walk-in theme park whose rides move inside its walls', () => {
    for (const s of cities.filter((c) => c.kind === 'capital' || c.kind === 'city')) {
      const l = generateLayout(s);
      const park = l.buildings.find((b) => b.kind === 'themepark')!;
      expect(park).toBeDefined();
      const d = generateDistricts(l, 0, true);
      const inside = (x: number, z: number) => Math.abs(x - park.x) < park.w / 2 + 0.5 && Math.abs(z - park.z) < park.d / 2 + 0.5;
      // every mover that starts inside the park stays inside it: coaster cars, wheel, tower, rings
      const rides = (d.movers ?? []).filter((m) => {
        const p = m.pose(0);
        return p && inside(p.x, p.z);
      });
      expect(rides.length).toBeGreaterThanOrEqual(4 + 3 + 7);
      let looped = false;
      for (const m of rides)
        for (let t = 0; t < 200; t += 0.5) {
          const p = m.pose(t)!;
          expect(inside(p.x, p.z), `ride at ${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBe(true);
          if ((p.pitch ?? 0) > 2.5) looped = true;
        }
      // a coaster car goes over the top of the loop
      expect(looped).toBe(true);
      // the gate is open and the walls hold
      const hit = (x: number, z: number) => l.colliders.some((c) => (c.type === 'circle' ? Math.hypot(c.x - x, c.z - z) < c.hw + 0.3 : Math.abs(c.x - x) < c.hw + 0.3 && Math.abs(c.z - z) < c.hd + 0.3));
      const [gx, gz] = park.door;
      const ux = Math.sign(park.x - gx) * (Math.abs(park.x - gx) > 1 ? 1 : 0);
      const uz = Math.sign(park.z - gz) * (Math.abs(park.z - gz) > 1 ? 1 : 0);
      for (let k = -3; k <= 8; k++) expect(hit(gx + ux * k, gz + uz * k)).toBe(false);
      // (the wall stands 5 m in from the street, where the gate is)
      expect(hit(gx + ux * 5 + uz * 20, gz + uz * 5 + ux * 20)).toBe(true);
    }
  });

  it('puts a safari camp, a camel track and a dune-buggy course in the desert round a city on a dry world', () => {
    const dw = freshWorld('desert-14');
    const s = Object.values(dw.settlements).find((c) => c.name === 'Isearis')!;
    const pl = dw.planets[s.planetId];
    expect(pl.regions[s.regionIndex].biome).toBe('desert');
    const l = generateLayout(s);
    const t = generateTerrain(pl, s.regionIndex, 'desert', l.radius + 20, coastLine(s), [...(airportRect(s) ? [airportRect(s)!] : []), ...desertFlats(s)], l.features?.palm?.land);
    const y0 = t.flatHeight;
    const d = generateDistricts(l, y0, true, t);
    // the camp and the camel track stand on graded ground
    for (const p of [d.desert!.camp!, d.desert!.track!]) for (const [dx, dz] of [[0, 0], [20, 10], [-25, -12]]) expect(Math.abs(t.height(p[0] + dx, p[1] + dz) - y0)).toBeLessThan(0.05);
    expect(d.desert).toBeDefined();
    const sites = [d.desert!.camp, d.desert!.track, d.desert!.dunes];
    for (const p of sites) {
      expect(p).not.toBeNull();
      const [x, z] = p!;
      // out in the desert: beyond the city, on dry land, inside the map
      expect(Math.hypot(x, z)).toBeGreaterThan(l.radius + 40);
      expect(z).toBeGreaterThan(l.features!.shoreZ + 60);
      expect(Math.abs(x)).toBeLessThan(t.size * 0.47);
      expect(Math.abs(z)).toBeLessThan(t.size * 0.47);
    }
    // no road crosses the camp or the track
    const roads = generateHighways(l, t)!.roads;
    for (const p of [d.desert!.camp!, d.desert!.track!])
      for (const rd of roads) for (const q of rd.pts) expect(Math.abs(q.x - p[0]) < 70 && Math.abs(q.z - p[1]) < 48, `road at ${q.x.toFixed(0)},${q.z.toFixed(0)}`).toBe(false);
    // camels and buggies run on the ground, near their own site
    const runners = (d.movers ?? []).filter((m) => {
      const p = m.pose(0)!;
      return sites.some((q) => Math.hypot(p.x - q![0], p.z - q![1]) < 90);
    });
    expect(runners.length).toBe(6 + 5);
    for (const m of runners)
      for (let tt = 0; tt < 120; tt += 1) {
        const p = m.pose(tt)!;
        expect(Math.abs(p.y - (t.height(p.x, p.z) - y0))).toBeLessThan(0.3);
      }
    // and none of it appears on a world that is not dry
    expect(generateDistricts(l, y0, true).desert).toBeUndefined();
  });

  it('breaks the grid with a diagonal avenue and a curved boulevard that nothing stands in', () => {
    for (const s of cities.filter((c) => c.kind === 'capital' || c.kind === 'city')) {
      const l = generateLayout(s);
      const av = l.features!.avenues;
      expect(av.length).toBeGreaterThanOrEqual(1);
      const near = (pts: [number, number][], x: number, z: number) => {
        let best = Infinity;
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, az] = pts[i];
          const [bx, bz] = pts[i + 1];
          const dx = bx - ax;
          const dz = bz - az;
          const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u));
        }
        return best;
      };
      for (const a of av) {
        let len = 0;
        for (let k = 1; k < a.pts.length; k++) len += Math.hypot(a.pts[k][0] - a.pts[k - 1][0], a.pts[k][1] - a.pts[k - 1][1]);
        expect(len).toBeGreaterThan(120);
        // no building's centre lies within the carriageway, and no lake-tower podium sits on it
        for (const b of l.buildings) expect(near(a.pts, b.plot?.x ?? b.x, b.plot?.z ?? b.z), `${b.kind} on the avenue`).toBeGreaterThan(a.w / 2);
        for (const c of l.features!.jlt) expect(near(a.pts, c.x, c.z)).toBeGreaterThan(a.w / 2 + c.s / 2);
      }
      // at least one avenue is not a straight grid line
      expect(av.some((a) => a.pts.some((p, k) => k > 0 && Math.abs(p[0] - a.pts[k - 1][0]) > 1 && Math.abs(p[1] - a.pts[k - 1][1]) > 1))).toBe(true);
    }
  });

  it('runs trains along the metro and boats on the water', () => {
    const s = cities.find((c) => c.kind === 'capital')!;
    const l = generateLayout(s);
    const f = l.features!;
    const d = generateDistricts(l, 0, true);
    const movers = d.movers ?? [];
    expect(movers.length).toBeGreaterThanOrEqual(2 + 3 + 3);
    const near = (pts: [number, number][], x: number, z: number) => {
      let best = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u));
      }
      return best;
    };
    let trains = 0;
    let boats = 0;
    const tp = l.buildings.find((b) => b.kind === 'themepark');
    for (const m of movers) {
      const p0 = m.pose(0)!;
      // theme park rides are tested on their own
      if (tp && Math.abs(p0.x - tp.x) < tp.w / 2 + 1 && Math.abs(p0.z - tp.z) < tp.d / 2 + 1) continue;
      if (p0.y > 3) {
        trains++;
        // on the viaduct, between its ends; and it stands at each station at some moment
        const seen = new Set<number>();
        for (let t = 0; t < 600; t += 0.5) {
          const p = m.pose(t)!;
          expect(Math.abs(p.z - f.metro.z)).toBeLessThan(1.3);
          expect(p.x).toBeGreaterThanOrEqual(f.metro.x0);
          expect(p.x).toBeLessThanOrEqual(f.metro.x1);
          f.metro.stations.forEach((sx, i) => {
            if (Math.abs(p.x - sx) < 0.5) seen.add(i);
          });
        }
        expect(seen.size).toBe(f.metro.stations.length);
      } else {
        boats++;
        // always on water: inside a channel, or out at sea beyond the shore
        for (let t = 0; t < 400; t += 1) {
          const p = m.pose(t)!;
          const inside = f.waters.some((w) => near(w.pts, p.x, p.z) < w.w / 2 - 0.5) || p.z < f.shoreZ - 2;
          expect(inside, `boat at ${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBe(true);
        }
      }
    }
    expect(trains).toBe(2);
    expect(boats).toBeGreaterThanOrEqual(6);
  });

  it('gives the capital an airport on flattened ground behind the city, reached by an expressway', () => {
    const s = cities.find((c) => c.kind === 'capital')!;
    const l = generateLayout(s);
    const a = l.features!.airport!;
    expect(a).toBeDefined();
    const rect = airportRect(s)!;
    // the airport lies beyond the city, inland, and inside its flattened rectangle
    expect(a.term.z0).toBeGreaterThan(l.radius);
    for (const r of [a.term, a.conc, a.cargo, a.fire, a.fuel, ...a.hangars, ...a.parks]) {
      expect(r.x0).toBeGreaterThanOrEqual(rect.x0);
      expect(r.x1).toBeLessThanOrEqual(rect.x1);
      expect(r.z1).toBeLessThanOrEqual(rect.z1);
    }
    expect(a.runZ + a.runW / 2).toBeLessThan(rect.z1);
    expect(a.runX1 - a.runX0).toBeGreaterThan(1200);
    // the order from the city outwards: kerb, terminal, concourse, apron, taxiway, runway
    expect(a.curbZ).toBeLessThan(a.term.z0);
    expect(a.term.z1).toBeLessThan(a.conc.z0);
    expect(a.conc.z1).toBeLessThan(a.apronZ1);
    expect(a.apronZ1).toBeLessThan(a.taxiZ);
    expect(a.taxiZ).toBeLessThan(a.runZ - a.runW / 2);
    // parked aircraft never touch wingtips, and all stand at the concourse
    expect(a.gates.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < a.gates.length; i++) {
      const p = a.gates[i - 1];
      const q = a.gates[i];
      expect(q.x - p.x).toBeGreaterThan((AIRCRAFT[p.kind].span + AIRCRAFT[q.kind].span) / 2 + 4);
    }
    for (const g of a.gates) expect(Math.abs(g.x - (a.conc.x0 + a.conc.x1) / 2)).toBeLessThan((a.conc.x1 - a.conc.x0) / 2);
    // the terrain is flat under the runway, the apron and the terminal
    const pl = w.planets[s.planetId];
    const t = generateTerrain(pl, s.regionIndex, pl.regions[s.regionIndex].biome, l.radius + 20, coastLine(s), [rect]);
    for (let x = a.runX0 - 100; x <= a.runX1 + 100; x += 50) for (const z of [a.runZ, a.taxiZ, a.conc.z1 + 40, a.term.z0]) expect(Math.abs(t.height(x, z) - t.flatHeight)).toBeLessThan(0.05);
    // the expressway reaches the kerb road at ground level, and nothing tall stands under its deck
    const roads = generateHighways(l, t)!.roads;
    const access = roads.find((r) => r.kind === 'express' && Math.abs(r.pts[0].x - a.xa) < 0.5 && Math.abs(r.pts[r.pts.length - 1].z - a.curbZ) < 4)!;
    expect(access).toBeDefined();
    const end = access.pts[access.pts.length - 1];
    expect(end.y - t.height(end.x, end.z)).toBeLessThan(0.5);
    for (const p of access.pts) {
      for (const b of l.buildings) {
        const hw = (b.plot?.w ?? b.w) / 2;
        const hd = (b.plot?.d ?? b.d) / 2;
        if (Math.abs((b.plot?.x ?? b.x) - p.x) < hw + 6 && Math.abs((b.plot?.z ?? b.z) - p.z) < hd) expect(t.flatHeight + b.h).toBeLessThan(p.y - 1);
      }
    }
    // no city building stands on the airfield, and no trees grow on it
    for (const b of l.buildings) expect(b.z + b.d / 2).toBeLessThan(rect.z0 + 10);
    const veg = generateVegetation(t, l, 'medium');
    for (const c of veg.colliders) expect(c.x > rect.x0 && c.x < rect.x1 && c.z > rect.z0 && c.z < rect.z1).toBe(false);
    // you can walk from the kerb through a door, across the hall, down a link and along the concourse
    const hit = (x: number, z: number) =>
      l.colliders.some((c) => (c.type === 'circle' ? Math.hypot(c.x - x, c.z - z) < c.hw + 0.3 : Math.abs(c.x - x) < c.hw + 0.3 && Math.abs(c.z - z) < c.hd + 0.3));
    const door = a.doors.reduce((p, q) => (Math.abs(q - a.links[0]) < Math.abs(p - a.links[0]) ? q : p));
    const route: [number, number][] = [];
    for (let z = a.curbZ + 9; z < a.term.z0 + 3; z += 0.5) route.push([door, z]);
    for (let x = door; Math.abs(x - a.links[0]) > 0.5; x += Math.sign(a.links[0] - door) * 0.5) route.push([x, a.term.z0 + 3]);
    for (let z = a.term.z0 + 3; z < (a.conc.z0 + a.conc.z1) / 2; z += 0.5) route.push([a.links[0], z]);
    for (let x = a.conc.x0 + 2; x < a.conc.x1 - 2; x += 0.5) route.push([x, (a.conc.z0 + a.conc.z1) / 2]);
    for (const [x, z] of route) expect(hit(x, z), `blocked at ${x.toFixed(1)},${z.toFixed(1)}`).toBe(false);
    // while the halls' walls stand between doors
    expect(hit((a.doors[0] + a.doors[1]) / 2, a.term.z0)).toBe(true);
    expect(hit((a.conc.x0 + a.conc.x1) / 2, a.conc.z1)).toBe(true);
    // no lake opens beside the airfield
    if (t.waterLevel !== null)
      for (let x = rect.x0 - 450; x <= rect.x1 + 450; x += 40)
        for (const z of [rect.z0 - 60, rect.z1 + 60, rect.z1 + 150]) if (Math.abs(x) < t.size * 0.47 && Math.abs(z) < t.size * 0.47) expect(t.height(x, z)).toBeGreaterThan(t.waterLevel);
    // the departing aircraft stows its gear once it is climbing away, the arriving one has it down
    let stowed = false;
    for (let tt = 0; tt < 110; tt += 0.25) {
      const dep = flightPose('takeoff', a.runX0, a.runX1, tt);
      if (dep && dep.y > 40) {
        expect(dep.gear).toBe(false);
        stowed = true;
      }
      if (dep && dep.y < 0.5) expect(dep.gear).toBe(true);
      const arr = flightPose('land', a.runX0, a.runX1, tt);
      if (arr) expect(arr.gear).toBe(true);
    }
    expect(stowed).toBe(true);
    // the flights stay on the runway centreline while on the ground
    for (let tt = 0; tt < 110; tt += 0.5)
      for (const mode of ['land', 'takeoff'] as const) {
        const pose = flightPose(mode, a.runX0, a.runX1, tt);
        if (pose && pose.y < 0.5) {
          expect(pose.x).toBeGreaterThan(a.runX0 - 1);
          expect(pose.x).toBeLessThan(a.runX1 + 1);
        }
      }
  });

  it('lets you walk into a mall through its rotunda doorway', () => {
    const s = cities.find((c) => c.kind === 'capital')!;
    const l = generateLayout(s);
    const malls = l.buildings.filter((b) => b.kind === 'mall');
    expect(malls.length).toBeGreaterThan(0);
    const hit = (x: number, z: number) =>
      l.colliders.some((c) => (c.type === 'circle' ? Math.hypot(c.x - x, c.z - z) < c.hw + 0.3 : Math.abs(c.x - x) < c.hw + 0.3 && Math.abs(c.z - z) < c.hd + 0.3));
    for (const m of malls) {
      const g = mallGeometry(m);
      // the rotunda's centre and the doorway are open; the shopping wings are solid
      expect(hit(...g.toWorld(0, g.rz))).toBe(false);
      expect(hit(...g.toWorld(0, g.rz + g.rd / 2))).toBe(false);
      expect(hit(...g.toWorld(0, -g.D / 2 + 2))).toBe(true);
      expect(hit(...g.toWorld(g.rd / 2 + 3, g.D / 2 - 2))).toBe(true);
      expect(hit(...g.toWorld(0, -g.vd / 2 - 1))).toBe(true);
      // the glass wall either side of the door blocks
      expect(hit(...g.toWorld(g.rd / 2, g.rz))).toBe(true);
      // a walk from the rotunda through the passage and down the concourse is clear
      for (let z = g.rz; z > 0; z -= 0.5) expect(hit(...g.toWorld(0, z))).toBe(false);
      for (let x = -g.coreW / 2 + 1; x < g.coreW / 2 - 1; x += 0.5) expect(hit(...g.toWorld(x, 0))).toBe(false);
      // and the concourse ends at walls
      expect(hit(...g.toWorld(g.coreW / 2 + 0.3, 0))).toBe(true);
    }
  });

  it('lays large futuristic cities out as a coastal corridor of districts', () => {
    const big = cities.filter((s) => s.kind === 'capital' || s.kind === 'city');
    expect(big.length).toBeGreaterThan(0);
    for (const s of big) {
      const l = generateLayout(s);
      const f = l.features!;
      expect(f).toBeDefined();
      const kinds = new Set(l.buildings.map((b) => b.kind));
      for (const k of ['villa', 'shop', 'mosque', 'mosqueSmall', 'oldhouse', 'mall']) expect(kinds.has(k as never)).toBe(true);
      // bands parallel to the coast: sea, coastal road, spine, arterial, in that order inland
      expect(f.shoreZ).toBeLessThan(f.coastRoadZ);
      expect(f.coastRoadZ).toBeLessThan(f.spineZ);
      expect(f.spineZ).toBeLessThan(f.arterialZ);
      // nothing is built in the sea, nothing tall stands in the villa belt
      // (the palm island's buildings stand on its own land out in the sea)
      const onIsland = (x: number, z: number) =>
        !!f.palm?.land.some(([ax, az, bx, bz, r]) => {
          const dx = bx - ax;
          const dz = bz - az;
          const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          return Math.hypot(x - ax - dx * u, z - az - dz * u) < r;
        });
      for (const b of l.buildings) {
        expect(b.district).toBeDefined();
        if (!onIsland(b.plot?.x ?? b.x, b.plot?.z ?? b.z)) expect(b.z).toBeGreaterThan(f.coastRoadZ - 1);
        if (b.kind === 'villa') expect(b.district).toBe('villas');
        if (b.kind === 'shop' || b.kind === 'oldhouse') expect(b.district).toBe('souk');
        if (b.kind === 'supertall') expect(['downtown', 'marina']).toContain(b.district);
      }
      // tower nodes, not a wall: the old town sits at one end, the marina's towers at the other
      const old = l.buildings.filter((b) => b.kind === 'oldhouse');
      const marina = l.buildings.filter((b) => b.district === 'marina' && (b.kind === 'tower' || b.kind === 'supertall'));
      expect(Math.max(...old.map((b) => b.x))).toBeLessThan(Math.min(...marina.map((b) => b.x)));
      // the creek runs from the sea into the canal, which returns to the sea
      const creek = f.waters.find((w) => w.kind === 'creek')!;
      const canal = f.waters.find((w) => w.kind === 'canal')!;
      expect(creek.pts[0][1]).toBeLessThan(f.shoreZ);
      expect(canal.pts[canal.pts.length - 1][1]).toBeLessThan(f.shoreZ);
      // Downtown: a lake inside a ring with the signature supertall and a mall beside it
      if (s.kind === 'capital') {
        expect(f.downtown).not.toBeNull();
        const sig = l.buildings.filter((b) => b.kind === 'supertall').sort((a, b) => b.h - a.h)[0];
        expect(sig.h).toBeGreaterThan(200);
        expect(Math.hypot(sig.x - f.downtown!.x, sig.z - f.downtown!.z)).toBeLessThan(f.downtown!.a);
      }
      // malls sit on the spine or in Downtown
      for (const m of l.buildings.filter((b) => b.kind === 'mall')) expect(Math.abs(m.z - m.d / 2 - f.spineZ) < 40 || (f.downtown && Math.abs(m.z - f.downtown.z) < f.downtown.b)).toBeTruthy();
      // daily mosques cover every home within walking distance
      const mosques = l.buildings.filter((b) => b.kind === 'mosque' || b.kind === 'mosqueSmall');
      for (const h of l.buildings.filter((b) => b.kind === 'villa' || b.kind === 'oldhouse')) {
        const near = Math.min(...mosques.map((m) => Math.hypot(m.x - h.x, m.z - h.z)));
        expect(near).toBeLessThan(h.kind === 'oldhouse' ? 80 : 115);
      }
      // churches and temples stand in walled compounds, two of them far apart
      expect(f.compounds.length).toBe(2);
      expect(Math.hypot(f.compounds[0].x - f.compounds[1].x, f.compounds[0].z - f.compounds[1].z)).toBeGreaterThan(l.radius * 0.6);
      for (const b of l.buildings.filter((x) => x.kind === 'church' || x.kind === 'temple')) expect(f.compounds.some((c) => Math.abs(c.x - b.x) < c.w / 2 && Math.abs(c.z - b.z) < c.d / 2)).toBe(true);
      // gated estates with a core
      expect(f.estates.length).toBeGreaterThanOrEqual(1);
      expect(l.buildings.some((b) => b.kind === 'villa' && b.plot?.rot !== undefined)).toBe(true);
      // parks in more than one size, including a city park
      const parkSizes = new Set(l.buildings.filter((b) => b.kind === 'park').map((b) => Math.round(b.w * b.d)));
      expect(parkSizes.size).toBeGreaterThanOrEqual(2);
    }
  });

  it('builds every villa style, a souk, worship sites and pools deterministically', () => {
    const s = cities.find((c) => c.kind === 'capital') ?? cities[0];
    const l = generateLayout(s);
    const a = generateDistricts(l, 0, true);
    const b = generateDistricts(l, 0, true);
    expect(a.pieces.length).toBe(b.pieces.length);
    expect(a.pieces[10].m.elements).toEqual(b.pieces[10].m.elements);
    expect(a.pieces.length).toBeGreaterThan(500);
    // pools and fountains are lit at night
    expect(a.lights.length).toBeGreaterThanOrEqual(l.buildings.filter((x) => x.kind === 'villa').length);
    // palms only on warm worlds
    expect(a.pieces.some((p) => p.shape === 'fronds')).toBe(true);
    expect(generateDistricts(l, 0, false).pieces.some((p) => p.shape === 'fronds')).toBe(false);
    // every villa piece stays inside its plot, and nothing of the city stands on a closed estate street
    for (const v of l.buildings.filter((x) => x.kind === 'villa' && x.plot?.rot === undefined)) {
      const pl = v.plot!;
      const own = a.pieces.filter((p) => Math.abs(p.x - pl.x) < pl.w / 2 + 2 && Math.abs(p.z - pl.z) < pl.d / 2 + 2);
      expect(own.length).toBeGreaterThan(80);
      for (const p of own) {
        expect(Math.abs(p.x - pl.x)).toBeLessThan(pl.w / 2 + 0.8);
        expect(Math.abs(p.z - pl.z)).toBeLessThan(pl.d / 2 + 0.8);
      }
    }
    // churches and parks are built too
    expect(l.buildings.some((x) => x.kind === 'church')).toBe(true);
    expect(l.buildings.some((x) => x.kind === 'park')).toBe(true);
  });

  it('spreads mansions over all six styles across the universe', () => {
    const styles = new Set<string>();
    for (const s of cities) for (const b of generateLayout(s).buildings) if (b.kind === 'villa') styles.add(villaStyle(b));
    expect(styles).toEqual(new Set(VILLA_STYLES));
  });

  it('builds a Premier League stadium and an NBA arena at real sizes', () => {
    for (const s of cities.filter((c) => c.kind === 'capital' || c.kind === 'city')) {
      const l = generateLayout(s);
      const stadium = l.buildings.find((b) => b.kind === 'stadium');
      const arena = l.buildings.find((b) => b.kind === 'arena');
      expect(arena).toBeDefined();
      if (s.kind === 'capital') expect(stadium).toBeDefined();
      // room for a 105 x 68 m pitch plus stands, and a 28.65 x 15.24 m court plus a bowl
      if (stadium) expect(Math.min(stadium.w, stadium.d)).toBeGreaterThan(130);
      expect(Math.min(arena!.w, arena!.d)).toBeGreaterThan(120);
      // no street runs through a venue and no expressway pillar stands in one
      for (const v of [stadium, arena]) {
        if (!v) continue;
        for (const st of l.streets) {
          const mx = (st.a[0] + st.b[0]) / 2;
          const mz = (st.a[1] + st.b[1]) / 2;
          expect(Math.abs(mx - v.x) < v.w / 2 - 2 && Math.abs(mz - v.z) < v.d / 2 - 2).toBe(false);
        }
        const p = w.planets[s.planetId];
        const t = generateTerrain(p, s.regionIndex, p.regions[s.regionIndex].biome, settlementRadius(s) + 20);
        const hw = generateHighways(l, t);
        for (const pl of hw?.pillars ?? []) expect(Math.abs(pl.x - v.x) < v.w / 2 && Math.abs(pl.z - v.z) < v.d / 2).toBe(false);
      }
      const d = generateDistricts(l, 0, true);
      const inV = (b: { x: number; z: number; w: number; d: number }) => d.pieces.filter((p) => Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2);
      // seats filled with the crowd, pitch and court markings, goals and hoops
      if (stadium) {
        const ps = inV(stadium);
        expect(ps.filter((p) => p.mat === 'crowd').length).toBeGreaterThan(100);
        // markings: painted lines and arcs, raised above the mowing stripes
        const paint = ps.filter((p) => p.mat === 'paint');
        expect(paint.length).toBeGreaterThan(150);
        for (const p of paint) expect(p.m.elements[13]).toBeGreaterThan(0.16);
        expect(ps.filter((p) => p.mat === 'net').length).toBe(2);
      }
      const pa = inV(arena!);
      expect(pa.filter((p) => p.mat === 'crowd').length).toBeGreaterThan(100);
      // court lines lie above the painted keys (tops at 0.23); sponsor panels on the apron above
      // the apron (top at 0.18)
      const courtPaint = pa.filter((p) => p.mat === 'paint');
      expect(courtPaint.length).toBeGreaterThan(80);
      for (const p of courtPaint) expect(p.m.elements[13]).toBeGreaterThan(0.18);
      expect(courtPaint.filter((p) => p.m.elements[13] > 0.23).length).toBeGreaterThan(80);
      expect(pa.filter((p) => p.mat === 'court').length).toBeGreaterThan(4);
    }
  });

  it('leaves other styles alone', () => {
    const other = Object.values(w.settlements).find((s) => generateLayout(s).style !== 'futuristic')!;
    expect(generateDistricts(generateLayout(other), 0, true).pieces.length).toBe(0);
  });
});

describe('getting about', () => {
  const w = freshWorld();
  const cities = Object.values(w.settlements).filter((s) => s.style === 'futuristic');
  it('drives a car: speeds up, turns with speed, brakes, reverses and stops at walls', async () => {
    const { stepCar, CAR } = await import('../src/explorer/vehicle');
    const free = (x: number, z: number): [number, number] => [x, z];
    let c = { x: 0, z: 0, yaw: 0, speed: 0 };
    // a parked car does not turn on the spot
    c = stepCar(c, { throttle: 0, steer: 1, boost: false }, 0.1, free);
    expect(c.yaw).toBe(0);
    for (let i = 0; i < 60; i++) c = stepCar(c, { throttle: 1, steer: 0, boost: false }, 0.1, free);
    expect(c.speed).toBeCloseTo(CAR.top, 1);
    expect(c.z).toBeGreaterThan(80);
    for (let i = 0; i < 20; i++) c = stepCar(c, { throttle: 1, steer: 1, boost: false }, 0.1, free);
    expect(c.yaw).toBeGreaterThan(1);
    for (let i = 0; i < 30; i++) c = stepCar(c, { throttle: 1, steer: 0, boost: true }, 0.1, free);
    expect(c.speed).toBeGreaterThan(CAR.top + 5);
    for (let i = 0; i < 40; i++) c = stepCar(c, { throttle: -1, steer: 0, boost: false }, 0.1, free);
    expect(c.speed).toBeLessThan(0);
    expect(c.speed).toBeGreaterThanOrEqual(-CAR.reverse);
    // a wall at z = 10 stops the car and takes its speed
    const wall = (x: number, z: number): [number, number] => [x, Math.min(z, 10)];
    let w = { x: 0, z: 0, yaw: 0, speed: 0 };
    for (let i = 0; i < 40; i++) w = stepCar(w, { throttle: 1, steer: 0, boost: false }, 0.1, wall);
    expect(w.z).toBe(10);
    expect(w.speed).toBeLessThan(CAR.top * 0.5);
  });

  it('rides the metro: boards at a station, the train comes, gets off at a later stop on open ground', async () => {
    const { boardAt, stationExit, stationNear, trainAt } = await import('../src/explorer/vehicle');
    const s = cities.find((c) => c.kind === 'capital')!;
    const l = generateLayout(s);
    const f = l.features!;
    const st = 1;
    const sx = f.metro.stations[st];
    expect(stationNear(f, sx + 8, f.metro.z + 10)).toBe(st);
    expect(stationNear(f, sx + 8, f.metro.z + 120)).toBeNull();
    const ride = boardAt(f, st, 0);
    // the train reaches the station and stops there within a few minutes
    let t = 0;
    while (t < 400 && trainAt(f, ride, t, 0).station !== st) t += 0.25;
    expect(t).toBeLessThan(400);
    ride.waiting = false;
    // ride on until it stands at another station
    let t2 = t + 12;
    while (t2 < t + 600 && (trainAt(f, ride, t2, 0).station ?? st) === st) t2 += 0.25;
    const other = trainAt(f, ride, t2, 0).station;
    expect(other).not.toBeNull();
    expect(other).not.toBe(st);
    // the train stays on its viaduct the whole way
    for (let u = t; u < t2; u += 2) expect(Math.abs(trainAt(f, ride, u, 0).pose.z - f.metro.z)).toBeLessThan(2);
    // stepping off sets you on open ground by the station
    const ex = stationExit(f, other!);
    const solid = l.colliders.some((c) => (c.type === 'circle' ? Math.hypot(c.x - ex.x, c.z - ex.z) < c.hw + 0.8 : Math.abs(c.x - ex.x) < c.hw + 0.8 && Math.abs(c.z - ex.z) < c.hd + 0.8));
    expect(solid).toBe(false);
  });
});

describe('what people wear', () => {
  it('dresses by role and place: suits downtown, everyday clothes in the souk, uniforms at work', async () => {
    const { wear, roleFrom, MIXES, roleForWork } = await import('../src/explorer/wardrobe');
    const { GARB } = await import('../src/explorer/humanoid');
    let seed = 1;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const share = (mix: Record<string, number>, test: (g: number) => boolean) => {
      let n = 0;
      for (let i = 0; i < 2000; i++) if (test(wear(roleFrom(mix, r), r).garb ?? 0)) n++;
      return n / 2000;
    };
    const suited = (g: number) => (g & GARB.jacket) > 0 && (g & GARB.shirtV) > 0;
    expect(share(MIXES.downtown, suited)).toBeGreaterThan(0.55);
    expect(share(MIXES.souk, suited)).toBeLessThan(0.12);
    // suits vary, but within a handful of cloths: their colours cluster
    const cloths = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const o = wear('business', r);
      expect((o.garb! & GARB.jacket) > 0).toBe(true);
      cloths.add([o.jacket!.r, o.jacket!.g, o.jacket!.b].map((v) => Math.round(v * 8)).join());
    }
    expect(cloths.size).toBeGreaterThan(3);
    expect(cloths.size).toBeLessThan(14);
    // uniforms
    // fine-dining waiters: a bow tie, and either the mess jacket or the waistcoat with an apron
    for (let i = 0; i < 20; i++) {
      const fine = wear('waiterFine', r).garb!;
      expect(fine & GARB.bowtie).toBeTruthy();
      expect((fine & GARB.jacket) > 0 || ((fine & GARB.vest) > 0 && (fine & GARB.apron) > 0)).toBe(true);
    }
    expect(wear('maitre', r).garb! & GARB.jacket).toBeTruthy();
    expect(wear('sommelier', r).garb! & GARB.apron).toBeTruthy();
    expect(wear('diner', r).garb! & GARB.cap).toBeTruthy();
    expect(wear('waiter', r, true).garb! & GARB.tray).toBeTruthy();
    expect(wear('chef', r).garb! & GARB.chefHat).toBeTruthy();
    expect(wear('doorman', r).garb! & GARB.trim).toBeTruthy();
    expect(wear('worker', r).garb! & GARB.vest).toBeTruthy();
    // work clothes by occupation and place
    expect(roleForWork('official', 'downtown')).toBe('business');
    expect(roleForWork('miner', 'downtown')).toBe('worker');
    expect(roleForWork('artist', 'souk')).toBe('casual');
  });
});

describe('cars', () => {
  it('builds every kind to its size, with a lighter far model and an interior for show', async () => {
    const { CAR_KINDS, CAR_SPECS, carGeometry, PART } = await import('../src/explorer/carModels');
    expect(CAR_KINDS.length).toBeGreaterThanOrEqual(12);
    for (const kind of CAR_KINDS) {
      const s = CAR_SPECS[kind];
      const g = carGeometry(kind, 1).body;
      g.computeBoundingBox();
      const b = g.boundingBox!;
      // length and height as specified; width the body's plus the mirrors
      expect(b.max.z - b.min.z).toBeGreaterThan(s.L - 0.1);
      expect(b.max.z - b.min.z).toBeLessThan(s.L + 0.35);
      expect(b.max.x - b.min.x).toBeGreaterThan(s.W - 0.05);
      expect(b.max.x - b.min.x).toBeLessThan(s.W + 0.6);
      expect(b.min.y).toBeGreaterThan(-0.02);
      expect(b.min.y).toBeLessThan(0.02); // the tyres touch the ground
      // every part a real car has
      const parts = new Set(Array.from((g.getAttribute('aPart') as THREE.BufferAttribute).array as Float32Array));
      for (const p of [PART.paint, PART.glass, PART.head, PART.tail, PART.tyre, PART.trim]) expect(parts.has(p)).toBe(true);
      if (kind !== 'bus') expect(parts.has(PART.plate)).toBe(true);
      const far = carGeometry(kind, 0).body;
      expect(far.getAttribute('position').count).toBeLessThan(g.getAttribute('position').count * 0.6);
    }
    const show = carGeometry('luxSedan', 1, true);
    expect(show.glass).not.toBeNull();
    const seats = Array.from((show.body.getAttribute('aPart') as THREE.BufferAttribute).array as Float32Array).filter((p) => p === PART.seat).length;
    expect(seats).toBeGreaterThan(0);
  });

  it('puts the expensive cars where the money is, and supercars are rare', async () => {
    const { CAR_SPECS, pickCar } = await import('../src/explorer/carModels');
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tally = (area: string) => {
      const t: Record<string, number> = {};
      for (let i = 0; i < 4000; i++) {
        const tier = CAR_SPECS[pickCar(area, r)].tier;
        t[tier] = (t[tier] ?? 0) + 1 / 4000;
      }
      return t;
    };
    const down = tally('downtown');
    const villas = tally('villas');
    const souk = tally('souk');
    const mixed = tally('mixed');
    const top = (t: Record<string, number>) => (t.luxury ?? 0) + (t.super ?? 0);
    expect(top(down)).toBeGreaterThan(0.2);
    expect(top(villas)).toBeGreaterThan(0.25);
    expect(top(mixed)).toBeLessThan(0.05);
    expect(top(souk)).toBe(0);
    // a few top-tier cars only: supercars are a couple in a hundred even downtown
    expect(down.super).toBeGreaterThan(0.005);
    expect(down.super).toBeLessThan(0.04);
    expect(souk.economy).toBeGreaterThan(down.economy * 3);
    expect((souk.service ?? 0)).toBeGreaterThan(down.service ?? 0);
  });

  it('knows the kind of area at a point', () => {
    const w = freshWorld();
    const city = Object.values(w.settlements).find((s) => generateLayout(s).style === 'futuristic')!;
    const L = generateLayout(city);
    return import('../src/explorer/layout').then(({ districtLookup }) => {
      const at = districtLookup(L);
      const kinds = new Set(L.buildings.filter((b) => b.district).slice(0, 400).map((b) => at(b.x, b.z)));
      expect(kinds.size).toBeGreaterThan(1);
      const dt = L.features?.modelEstates?.find((e) => e.kind === 'downtown');
      if (dt) expect(at(dt.x, dt.z + 100)).toBe('downtown');
      const other = Object.values(w.settlements).find((s) => generateLayout(s).style !== 'futuristic')!;
      expect(districtLookup(generateLayout(other))(0, 0)).toBe('plain');
    });
  });
});

describe('restaurants, showrooms and the hotel', () => {
  it('staffs and furnishes each by its tier', async () => {
    const { Kit } = await import('../src/model/kit');
    const { buildDowntown } = await import('../src/model/downtown');
    const k = new Kit();
    k.moving = new Kit();
    k.humans = [];
    k.cars = [];
    k.walkers = [];
    buildDowntown(k, { interiors: true });
    const near = (x: number, z: number, vx: number, vz: number) => Math.abs(x - vx) < 26 && Math.abs(z - vz) < 26;
    const people = (vx: number, vz: number) => [...k.humans!.filter((h) => near(h.x, h.z, vx, vz)), ...k.walkers!.filter((w) => near(w.path[0][0], w.path[0][1], vx, vz)).map((w) => ({ ...w, sit: false }))];
    const roles = (vx: number, vz: number) => people(vx, vz).map((p) => p.role);
    // fine dining: waiters in waistcoats and bow ties, chefs in the open kitchen, a doorman,
    // seated diners in suits and smart clothes
    const aurum = roles(569, 107);
    expect(aurum.filter((r) => r === 'waiterFine').length).toBeGreaterThanOrEqual(6);
    expect(aurum.filter((r) => r === 'chef').length).toBeGreaterThanOrEqual(4);
    expect(aurum).toContain('doorman');
    const seated = people(569, 107).filter((p) => p.sit);
    expect(seated.length).toBeGreaterThan(25);
    expect(seated.filter((p) => p.role !== 'business' && p.role !== 'smart').length).toBeLessThanOrEqual(1); // (the pianist)
    expect(seated.length).toBeGreaterThan(70);
    expect(aurum).toContain('maitre');
    expect(aurum).toContain('sommelier');
    expect(k.walkers!.filter((w) => w.tray && near(w.path[0][0], w.path[0][1], 569, 107)).length).toBeGreaterThanOrEqual(3);
    expect(k.walkers!.filter((w) => w.role === 'waiterFine' && near(w.path[0][0], w.path[0][1], 569, 107)).length).toBeGreaterThanOrEqual(5);
    // the bistro and the diner: black-aproned waiters, everyday clothes at the tables
    for (const [vx, vz, staff] of [[321, -327, 'waiter'], [259, -389, 'diner']] as const) {
      const rs = roles(vx, vz);
      expect(rs.filter((r) => r === staff).length).toBeGreaterThanOrEqual(3);
      expect(rs).not.toContain('waiterFine');
      expect(people(vx, vz).filter((p) => p.sit).length).toBeGreaterThan(10);
    }
    // the hotel: doormen at the door, staff at reception
    expect(roles(631, -17).filter((r) => r === 'doorman').length).toBeGreaterThanOrEqual(3);
    // (the showrooms: see 'brand showrooms')
    // the demo builds none of it
    const demo = new Kit();
    buildDowntown(demo);
    expect(demo.count).toBeLessThan(k.count);
  });
});

describe('brand showrooms', () => {
  it('shows every model of every maker, staffed, in its own showroom', async () => {
    const { Kit } = await import('../src/model/kit');
    const { buildDowntown } = await import('../src/model/downtown');
    const { BRANDS, BRAND_MODELS } = await import('../src/explorer/carBrands');
    const { CAR_SPECS } = await import('../src/explorer/carModels');
    const { STRIP } = await import('../src/model/showrooms');
    const k = new Kit();
    k.moving = new Kit();
    k.humans = [];
    k.cars = [];
    k.walkers = [];
    buildDowntown(k, { interiors: true });
    expect(BRANDS.length).toBe(12);
    expect(Object.keys(BRAND_MODELS).length).toBeGreaterThanOrEqual(45);
    for (const b of BRANDS) {
      const st = STRIP.find((q) => q.brands.includes(b.id as never))!;
      expect(st, b.name).toBeTruthy();
      const sx = st.lot[0] + (st.brands.indexOf(b.id as never) ? 10.25 : -10.25);
      const sz = st.lot[1] - 8;
      const inRoom = (x: number, z: number) => Math.abs(x - sx) < 10 && z > sz - 16 && z < sz + 28;
      const shown = k.cars!.filter((c) => c.show && inRoom(c.x, c.z)).map((c) => c.kind!);
      // every model of the line-up is on show, and nothing from another maker
      for (const m of b.models) {
        expect(shown, `${b.name} ${m}`).toContain(m);
        expect(CAR_SPECS[m].brand).toBe(b.name);
      }
      expect(shown.every((m) => b.models.includes(m))).toBe(true);
      const staff = k.humans!.filter((h) => inRoom(h.x, h.z)).map((h) => h.role);
      expect(staff.filter((r) => r === 'sales').length).toBeGreaterThanOrEqual(2);
      expect(staff).toContain('host');
    }
    // the makers' cars on the road: supercars and limousines draw on the line-ups, hypercars rarely
    const { brandFor } = await import('../src/explorer/carModels');
    let seed = 3;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const picks = Array.from({ length: 4000 }, () => brandFor('super', r));
    const hyper = picks.filter((p) => CAR_SPECS[p].tier === 'hyper').length / picks.length;
    expect(picks.filter((p) => CAR_SPECS[p].brand).length / picks.length).toBeGreaterThan(0.8);
    expect(hyper).toBeGreaterThan(0.01);
    expect(hyper).toBeLessThan(0.12);
    expect(brandFor('hatch', r)).toBe('hatch');
  });

  it('builds the showroom detail with interiors, the road detail lighter', async () => {
    const { carGeometry, BRAND_MODELS: _ } = await import('../src/explorer/carModels').then(async (m) => ({ ...m, BRAND_MODELS: (await import('../src/explorer/carBrands')).BRAND_MODELS }));
    void _;
    for (const kind of ['lambo-revuelto', 'rolls-phantom', 'merc-g63', 'bugatti-mistral']) {
      const show = carGeometry(kind, 2, true);
      const road = carGeometry(kind, 1);
      const far = carGeometry(kind, 0);
      const n = (g: THREE.BufferGeometry) => g.getAttribute('position').count;
      expect(show.glass).not.toBeNull();
      expect(n(show.body)).toBeGreaterThan(n(road.body));
      expect(n(road.body)).toBeGreaterThan(n(far.body) * 1.8);
    }
  });
});
