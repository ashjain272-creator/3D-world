import { Kit } from '../model/kit';
import { buildSite } from '../model/site';
import { buildDowntown } from '../model/downtown';
import { type MMover, downtownMotion, residencesMotion } from '../model/motion';
import type { Collider, EstateSite } from './layout';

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

export interface Estates {
  estates: Estate[];
  colliders: Collider[];
}

export function buildEstates(sites: EstateSite[]): Estates | null {
  if (!sites.length) return null;
  const estates: Estate[] = [];
  const colliders: Collider[] = [];
  for (const site of sites) {
    const kit = new Kit();
    // the game animates its own traffic, train, jets and walkers (motion.ts): the builders' still
    // copies go into a kit that is thrown away
    kit.moving = new Kit();
    if (site.kind === 'residences') buildSite(kit, undefined, { compact: site.compact });
    else buildDowntown(kit);
    estates.push({ site, kit, movers: site.kind === 'residences' ? residencesMotion() : downtownMotion() });
    for (const c of kit.solids) colliders.push({ ...c, x: c.x + site.x, z: c.z + site.z });
  }
  return { estates, colliders };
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
  /** Where Locations sets you down, and which way you face. */
  spawn: { x: number; z: number; yaw: number };
}

export function estatePlaces(sites: EstateSite[]): EstatePlace[] {
  const out: EstatePlace[] = [];
  for (const e of sites) {
    if (e.kind === 'residences') {
      // set down at the entrance plaza on the boulevard, facing into the grounds
      out.push({ id: 'estate-residences', name: 'The Residences', sub: 'Four towers round a pool garden', x: e.x, z: e.z, labelY: e.compact ? 78 : 132, spawn: { x: e.x - 108, z: e.z + 72, yaw: Math.PI * 0.75 } });
    } else {
      out.push({ id: 'estate-downtown', name: 'Downtown Lake', sub: 'Lake, fountain, mall and souk', x: e.x + 40, z: e.z + 110, labelY: 60, spawn: { x: e.x + 40, z: e.z + 189, yaw: Math.PI } });
      out.push({ id: 'estate-needle', name: 'The Needle', sub: 'Supertall in its park', x: e.x, z: e.z - 60, labelY: 700, spawn: { x: e.x, z: e.z - 165, yaw: 0 } });
    }
  }
  return out;
}
