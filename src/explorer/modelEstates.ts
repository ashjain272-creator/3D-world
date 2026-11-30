import { Kit } from '../model/kit';
import { buildSite } from '../model/site';
import { buildDowntown } from '../model/downtown';
import { type MMover, downtownMotion, residencesMotion, stroll } from '../model/motion';
import type { Collider, EstateSite } from './layout';
import { STRIP } from '../model/showrooms';
import { BRANDS } from './carBrands';

/**
 * The model estates beside a futuristic city: the Residences block and the Downtown ensemble from
 * the scale-model demo, built exactly as in the demo and set down on their levelled ground.
 * Their buildings block movement like the city's own.
 */
export interface Estate {
  site: EstateSite;
  kit: Kit;
  /** Traffic, the metro, the fountain and walkers (estate coordinates). */
  movers: MMover[];
}

/** A lift between two floors (world coordinates, absolute heights). */
export interface EstateLift {
  a: { x: number; y: number; z: number };
  b: { x: number; y: number; z: number; yaw: number };
  back: { x: number; z: number; yaw: number };
}

export interface Estates {
  estates: Estate[];
  colliders: Collider[];
  /** Raised floors you can stand on (the Needle's deck), like a highway deck: see roadNetwork. */
  surface: (x: number, z: number, y: number) => number | null;
  lifts: EstateLift[];
}

/** `y0`: the ground the estates stand on (their raised floors and collider tops are above it). */
export function buildEstates(sites: EstateSite[], y0 = 0): Estates | null {
  if (!sites.length) return null;
  const estates: Estate[] = [];
  const colliders: Collider[] = [];
  const decks: { x: number; z: number; r0: number; r1: number; y: number }[] = [];
  const floors: { x: number; z: number; w: number; d: number; y: number }[] = [];
  const lifts: EstateLift[] = [];
  for (const site of sites) {
    const kit = new Kit();
    // the game animates its own traffic, train, jets and walkers (motion.ts): the builders' still
    // copies go into a kit that is thrown away
    kit.moving = new Kit();
    kit.humans = [];
    kit.cars = [];
    kit.walkers = [];
    if (site.kind === 'residences') buildSite(kit, undefined, { compact: site.compact });
    else buildDowntown(kit, { interiors: true });
    const movers = site.kind === 'residences' ? residencesMotion() : downtownMotion();
    // people walking set paths in the venues (waiters, browsers)
    for (const w of kit.walkers) movers.push({ pieces: [], human: { mix: w.mix, seed: w.seed, role: w.role, tray: w.tray }, pose: stroll(w.path, w.y, w.speed, (w.seed % 1000) / 1000) });
    estates.push({ site, kit, movers });
    for (const c of kit.solids) colliders.push({ ...c, x: c.x + site.x, z: c.z + site.z, top: c.top === undefined ? undefined : y0 + c.top });
    for (const d of kit.decks) decks.push({ ...d, x: d.x + site.x, z: d.z + site.z, y: y0 + d.y });
    for (const f of kit.floors) floors.push({ ...f, x: f.x + site.x, z: f.z + site.z, y: y0 + f.y });
    for (const l of kit.lifts)
      lifts.push({
        a: { x: l.a.x + site.x, y: y0 + l.a.y, z: l.a.z + site.z },
        b: { x: l.b.x + site.x, y: y0 + l.b.y, z: l.b.z + site.z, yaw: l.b.yaw },
        back: { x: l.back.x + site.x, z: l.back.z + site.z, yaw: l.back.yaw },
      });
  }
  const surface = (x: number, z: number, y: number) => {
    let best: number | null = null;
    for (const d of decks) {
      const r = Math.hypot(x - d.x, z - d.z);
      if (r < d.r0 || r > d.r1 || d.y > y + 1.1) continue;
      if (best === null || d.y > best) best = d.y;
    }
    for (const f of floors) {
      if (Math.abs(x - f.x) > f.w / 2 || Math.abs(z - f.z) > f.d / 2 || f.y > y + 1.1) continue;
      if (best === null || f.y > best) best = f.y;
    }
    return best;
  };
  return { estates, colliders, surface, lifts };
}

/** A named place in the model estates: listed in Locations, labelled, and marked on the minimap. */
export interface EstatePlace {
  id: string;
  name: string;
  sub: string;
  x: number;
  z: number;
  /** Height of the label above the ground. */
  labelY: number;
  /** Shown only within this distance (small places), else always. */
  labelReach?: number;
  /** Where Locations sets you down, and which way you face. */
  spawn: { x: number; z: number; yaw: number };
}

/** The Downtown estate's restaurants, showrooms and hotel (estate coordinates; see venues.ts). */
const VENUES: { id: string; name: string; sub: string; x: number; z: number; labelY: number; front: number; dx?: number }[] = [
  { id: 'aurum', name: 'Aurum', sub: 'Fine dining', x: 569, z: 107, labelY: 9, front: 25, dx: 0 },
  { id: 'hotel', name: 'The Grand Meridian', sub: 'Hotel lobby', x: 631, z: -17, labelY: 66, front: 24 },
  { id: 'bistro', name: 'Café Lune', sub: 'Neighbourhood bistro', x: 321, z: -327, labelY: 7, front: 15 },
  { id: 'diner', name: 'Route 9 Diner', sub: 'Roadside diner', x: 259, z: -389, labelY: 8, front: 15 },
  // the makers' showrooms on the strip (two to a lot, see showrooms.ts)
  ...STRIP.flatMap((st) =>
    st.brands.map((id, i) => {
      const b = BRANDS.find((q) => q.id === id)!;
      return { id: `showroom-${id}`, name: b.name, sub: `Showroom: ${b.models.length} models`, x: st.lot[0] + (i ? 10.25 : -10.25), z: st.lot[1] - 8, labelY: 9, front: 30 };
    }),
  ),
];

export function estatePlaces(sites: EstateSite[]): EstatePlace[] {
  const out: EstatePlace[] = [];
  for (const e of sites) {
    if (e.kind === 'residences') {
      // set down at the entrance plaza on the boulevard, facing into the grounds
      out.push({ id: 'estate-residences', name: 'The Residences', sub: 'Four towers round a pool garden', x: e.x, z: e.z, labelY: e.compact ? 78 : 132, spawn: { x: e.x - 108, z: e.z + 72, yaw: Math.PI * 0.75 } });
    } else {
      out.push({ id: 'estate-downtown', name: 'Downtown Lake', sub: 'Lake, fountain, mall and souk', x: e.x + 40, z: e.z + 110, labelY: 60, spawn: { x: e.x + 40, z: e.z + 189, yaw: Math.PI } });
      out.push({ id: 'estate-needle', name: 'The Needle', sub: 'Supertall in its park', x: e.x, z: e.z - 60, labelY: 700, spawn: { x: e.x, z: e.z - 165, yaw: 0 } });
      // the places to eat and to buy a car (see venues.ts): set down on the pavement in front,
      // facing the door (+z is the street side; yaw π faces -z)
      for (const v of VENUES) out.push({ id: `estate-${v.id}`, name: v.name, sub: v.sub, x: e.x + v.x, z: e.z + v.z, labelY: v.labelY, labelReach: 90, spawn: { x: e.x + v.x + (v.dx ?? 0), z: e.z + v.z + v.front, yaw: Math.PI } });
    }
  }
  return out;
}

/**
 * Where the city's residents go in the estates: the Residences' pool deck and gardens for leisure,
 * the mall's court and the souk's street to eat and shop, the lake promenade to meet. `r` is how
 * far they wander round the spot.
 */
export interface EstateSpot {
  use: 'leisure' | 'eat' | 'social';
  x: number;
  z: number;
  r: number;
}

export function estateSpots(sites: EstateSite[]): EstateSpot[] {
  const out: EstateSpot[] = [];
  for (const e of sites) {
    if (e.kind === 'residences') {
      out.push({ use: 'leisure', x: e.x - 10, z: e.z - 18, r: 6 }, { use: 'leisure', x: e.x + 20, z: e.z + 7, r: 6 }, { use: 'leisure', x: e.x - 22, z: e.z + 30, r: 5 }, { use: 'social', x: e.x + 25, z: e.z + 72, r: 6 });
    } else {
      out.push(
        { use: 'eat', x: e.x + 300, z: e.z + 30, r: 6 },
        { use: 'eat', x: e.x + 345, z: e.z - 10, r: 6 },
        { use: 'eat', x: e.x - 20, z: e.z + 211, r: 6 },
        { use: 'eat', x: e.x + 90, z: e.z + 211, r: 6 },
        { use: 'social', x: e.x - 60, z: e.z + 185, r: 6 },
        { use: 'social', x: e.x + 160, z: e.z + 185, r: 6 },
        { use: 'leisure', x: e.x + 70, z: e.z - 60, r: 5 },
      );
    }
  }
  return out;
}
