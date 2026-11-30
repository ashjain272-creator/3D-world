import type { CarSpec } from './carModels';

/**
 * The makers sold on Dubai's showroom strips and their current line-ups, each model built from
 * the car builder's parts with its own proportions and signatures: BMW's kidneys, the Pantheon
 * grille and Spirit of Ecstasy, Bugatti's horseshoe and C-line, Lamborghini's Y lamps, Ferrari's
 * round tail lamps, Pagani's quad centre exhaust and roof scoop, the G-Class's spare wheel.
 * These are low-poly interpretations of each car's proportions, not exact replicas.
 *
 * Sizes are close to the real cars' (length, width, height, wheelbase in metres).
 */

export interface Brand {
  id: string;
  name: string;
  /** The showroom's look: facade, floor, accent light, the back wall. */
  look: { facade: string; floor: string; accent: string; wall: string; trim: string };
  models: string[];
}

type M = Partial<CarSpec> & { base: string; brand: string; model: string };

/** Overhangs from a wheelbase: the rest of the length split front:rear. */
const oh = (L: number, wb: number, front = 0.47): { fo: number; ro: number } => ({ fo: (L - wb) * front, ro: (L - wb) * (1 - front) });

const LAMBO: [string, number][] = [['#5ac81a', 2], ['#ff6a00', 2], ['#f0c000', 2], ['#5a5e62', 1.5], ['#0c0c0e', 1.5], ['#f4f4f2', 1], ['#1a4ab0', 1], ['#7a1a8a', 0.5]];
const FERRARI: [string, number][] = [['#c8101a', 5], ['#f0c000', 1.5], ['#0c0c0e', 1.5], ['#f4f4f2', 1], ['#5a5e62', 1], ['#1a3a7a', 1]];
const BUGATTI: [string, number][] = [['#1a4ab0', 2], ['#c8c8cc', 1.5], ['#0c0c10', 1.5], ['#ff6a00', 0.6], ['#6a1018', 0.6], ['#f4f4f2', 0.8]];
const KOENIG: [string, number][] = [['#f4f4f2', 2], ['#1c1d20', 2], ['#c8c8cc', 1.2], ['#ff6a00', 0.8], ['#1a4ab0', 0.6]];
const PAGANI: [string, number][] = [['#1a2a4a', 2], ['#2a2a2e', 2], ['#c8101a', 1], ['#c8c8cc', 1], ['#f4f4f2', 0.6]];
const MCLAREN: [string, number][] = [['#ff7a1a', 3], ['#f4f4f2', 1.5], ['#0c0c0e', 1.5], ['#5a5e62', 1], ['#1a4ab0', 1], ['#6ac81a', 0.5]];
const ROLLS: [string, number][] = [['#08090b', 3], ['#f6f4ee', 2], ['#b4b6ba', 1.5], ['#141c34', 1.5], ['#4a1018', 1], ['#2a3a4a', 0.8]];
const BENTLEY: [string, number][] = [['#1a3a2a', 2], ['#08090b', 2], ['#f6f4ee', 1.5], ['#b4b6ba', 1.5], ['#141c34', 1.2], ['#6a1018', 0.6]];
const PORSCHE: [string, number][] = [['#c8ccd0', 2], ['#c81a1a', 1.5], ['#f4f4f2', 1.5], ['#0c0c0e', 1.5], ['#d8d6d0', 1], ['#7ab82a', 0.6], ['#2a9ad8', 0.8]];
const MERC: [string, number][] = [['#08090b', 3], ['#f4f4f2', 2], ['#5a5e62', 1.5], ['#b4b6ba', 1.5], ['#3a3c40', 1]];
const BMW: [string, number][] = [['#08090b', 2], ['#f4f4f2', 2], ['#1a6a4a', 1], ['#5a5e62', 1.5], ['#1a4ab0', 1.2], ['#b4b6ba', 1]];
const ASTON: [string, number][] = [['#1a3a2a', 2.5], ['#c8ccd0', 1.5], ['#f4f4f2', 1], ['#08090b', 1.2], ['#c8e81a', 0.5], ['#1a2a4a', 0.8]];

export const BRAND_MODELS: Record<string, M> = {
  // ── Lamborghini
  'lambo-revuelto': { base: 'super', brand: 'Lamborghini', model: 'Revuelto', L: 4.95, W: 2.03, ...oh(4.95, 2.78, 0.5), wr: 0.36, tw: 0.32, clr: 0.11, nose: 0.46, belt: 0.72, tail: 0.88, roof: 1.16, hood: 1.28, deck: 0.42, ws: 1.05, rg: 1.4, inset: 0.72, grille: 'none', lamps: 'Y', tails: 'Y', wing: 'small', vents: true, exhaust: 2, exhaustStyle: 'center', rim: '#1e1f22', caliper: '#c8a020', badge: '#c8a020', paints: LAMBO, tier: 'super' },
  'lambo-temerario': { base: 'super', brand: 'Lamborghini', model: 'Temerario', L: 4.71, W: 2.0, ...oh(4.71, 2.66, 0.5), wr: 0.35, tw: 0.31, clr: 0.11, nose: 0.48, belt: 0.73, tail: 0.88, roof: 1.2, hood: 1.18, deck: 0.38, ws: 0.98, rg: 1.35, inset: 0.74, grille: 'none', lamps: 'Y', tails: 'Y', wing: 'small', exhaust: 1, exhaustStyle: 'center', rim: '#2a2a2e', caliper: '#1a6ab0', badge: '#c8a020', paints: LAMBO, tier: 'super' },
  'lambo-urus': { base: 'luxSuv', brand: 'Lamborghini', model: 'Urus SE', L: 5.12, W: 2.02, ...oh(5.12, 3.0), wr: 0.42, tw: 0.3, clr: 0.24, nose: 0.94, belt: 1.08, tail: 1.08, roof: 1.64, hood: 1.42, deck: 0.12, ws: 0.62, rg: 0.82, inset: 0.84, grille: 'mesh', lamps: 'Y', tails: 'Y', rails: false, chromeTrim: false, exhaust: 4, intakes: true, rim: '#1e1f22', caliper: '#f0c000', badge: '#c8a020', paints: LAMBO, tier: 'super' },
  // ── Ferrari
  'ferrari-12cilindri': { base: 'gt', brand: 'Ferrari', model: '12Cilindri', L: 4.73, W: 2.0, ...oh(4.73, 2.7, 0.42), wr: 0.36, tw: 0.3, clr: 0.12, nose: 0.6, belt: 0.84, tail: 0.92, roof: 1.29, hood: 1.95, deck: 0.5, ws: 0.88, rg: 1.05, inset: 0.78, grille: 'band', lamps: 'slim', tails: 'slimBar', chromeTrim: false, exhaust: 4, rim: '#c8ccd0', caliper: '#f0c000', badge: '#f0c000', paints: FERRARI, tier: 'super' },
  'ferrari-sf90': { base: 'super', brand: 'Ferrari', model: 'SF90 Stradale', L: 4.71, W: 1.97, ...oh(4.71, 2.65, 0.5), wr: 0.35, clr: 0.11, nose: 0.5, belt: 0.73, tail: 0.86, roof: 1.19, hood: 1.16, deck: 0.4, ws: 0.96, rg: 1.32, inset: 0.74, grille: 'mesh', lamps: 'slim', tails: 'quad', wing: 'small', exhaust: 2, exhaustStyle: 'center', caliper: '#f0c000', badge: '#f0c000', paints: FERRARI, tier: 'super' },
  'ferrari-296': { base: 'super', brand: 'Ferrari', model: '296 GTB', L: 4.57, W: 1.96, ...oh(4.57, 2.6, 0.5), wr: 0.35, clr: 0.11, nose: 0.5, belt: 0.74, tail: 0.86, roof: 1.19, hood: 1.12, deck: 0.38, ws: 0.95, rg: 1.3, inset: 0.75, grille: 'mesh', lamps: 'slim', tails: 'ring2', wing: false, exhaust: 1, exhaustStyle: 'center', caliper: '#c8101a', badge: '#f0c000', paints: FERRARI, tier: 'super' },
  'ferrari-purosangue': { base: 'luxSuv', brand: 'Ferrari', model: 'Purosangue', L: 4.97, W: 2.03, ...oh(4.97, 3.02, 0.42), wr: 0.41, tw: 0.3, clr: 0.2, nose: 0.82, belt: 1.0, tail: 1.02, roof: 1.59, hood: 1.6, deck: 0.22, ws: 0.72, rg: 0.6, inset: 0.82, grille: 'mesh', lamps: 'slim', tails: 'ring2', rails: false, chromeTrim: false, exhaust: 4, caliper: '#f0c000', badge: '#f0c000', paints: FERRARI, tier: 'super' },
  'ferrari-f80': { base: 'super', brand: 'Ferrari', model: 'F80', L: 4.84, W: 2.06, ...oh(4.84, 2.66, 0.5), wr: 0.36, tw: 0.33, clr: 0.1, nose: 0.44, belt: 0.7, tail: 0.88, roof: 1.14, hood: 1.24, deck: 0.45, ws: 1.02, rg: 1.4, inset: 0.68, grille: 'mesh', lamps: 'slim', tails: 'slimBar', wing: 'small', vents: true, exhaust: 2, exhaustStyle: 'center', rim: '#1e1f22', caliper: '#f0c000', badge: '#f0c000', paints: FERRARI, tier: 'hyper' },
  // ── Bugatti
  'bugatti-tourbillon': { base: 'super', brand: 'Bugatti', model: 'Tourbillon', L: 4.67, W: 2.0, ...oh(4.67, 2.7, 0.5), wr: 0.37, tw: 0.33, clr: 0.11, nose: 0.55, belt: 0.76, tail: 0.92, roof: 1.19, hood: 1.15, deck: 0.38, ws: 0.95, rg: 1.4, inset: 0.72, grille: 'horseshoe', lamps: 'quad', tails: 'slimBar', cline: '#c8ccd0', tone: '#0e1420', wing: 'small', exhaust: 2, exhaustStyle: 'center', rim: '#c8ccd0', caliper: '#1a4ab0', badge: '#c8101a', paints: BUGATTI, tier: 'hyper' },
  'bugatti-chiron': { base: 'super', brand: 'Bugatti', model: 'Chiron Super Sport', L: 4.54, W: 2.04, ...oh(4.54, 2.71, 0.5), wr: 0.37, tw: 0.33, clr: 0.11, nose: 0.56, belt: 0.78, tail: 0.94, roof: 1.21, hood: 1.12, deck: 0.4, ws: 0.92, rg: 1.3, inset: 0.72, grille: 'horseshoe', lamps: 'quad', tails: 'slimBar', cline: '#c8ccd0', tone: '#0c0c10', wing: 'small', exhaust: 4, exhaustStyle: 'center', rim: '#2a2a2e', caliper: '#1a4ab0', badge: '#c8101a', paints: BUGATTI, tier: 'hyper' },
  'bugatti-mistral': { base: 'super', brand: 'Bugatti', model: 'W16 Mistral', L: 4.56, W: 2.03, ...oh(4.56, 2.71, 0.5), wr: 0.37, tw: 0.33, clr: 0.11, nose: 0.56, belt: 0.78, tail: 0.94, roof: 1.18, hood: 1.15, deck: 0.45, ws: 0.9, rg: 1.2, inset: 0.74, open: true, grille: 'horseshoe', lamps: 'quad', tails: 'slimBar', cline: '#c8ccd0', wing: false, exhaust: 4, exhaustStyle: 'center', rim: '#c8ccd0', caliper: '#c8101a', badge: '#c8101a', paints: BUGATTI, tier: 'hyper' },
  'bugatti-bolide': { base: 'super', brand: 'Bugatti', model: 'Bolide', L: 4.76, W: 2.0, ...oh(4.76, 2.75, 0.5), wr: 0.37, tw: 0.34, clr: 0.08, nose: 0.42, belt: 0.66, tail: 0.86, roof: 1.0, hood: 1.25, deck: 0.5, ws: 0.9, rg: 1.25, inset: 0.6, grille: 'horseshoe', lamps: 'quad', tails: 'slimBar', scoop: true, wing: 'swan', exhaust: 4, exhaustStyle: 'center', rim: '#1e1f22', caliper: '#c8101a', badge: '#c8101a', tone: '#1c1d20', paints: BUGATTI, tier: 'hyper' },
  // ── Koenigsegg
  'koenigsegg-jesko': { base: 'super', brand: 'Koenigsegg', model: 'Jesko Absolut', L: 4.61, W: 2.03, ...oh(4.61, 2.7, 0.5), wr: 0.36, tw: 0.33, clr: 0.1, nose: 0.48, belt: 0.73, tail: 0.92, roof: 1.21, hood: 1.18, deck: 0.45, ws: 0.95, rg: 1.3, inset: 0.7, grille: 'mesh', lamps: 'slim', tails: 'quad', wing: false, exhaust: 1, exhaustStyle: 'center', rim: '#1e1f22', caliper: '#c8a020', paints: KOENIG, tier: 'hyper' },
  'koenigsegg-attack': { base: 'super', brand: 'Koenigsegg', model: 'Jesko Attack', L: 4.61, W: 2.03, ...oh(4.61, 2.7, 0.5), wr: 0.36, tw: 0.33, clr: 0.09, nose: 0.47, belt: 0.73, tail: 0.92, roof: 1.21, hood: 1.18, deck: 0.45, ws: 0.95, rg: 1.3, inset: 0.7, grille: 'mesh', lamps: 'slim', tails: 'quad', wing: 'swan', vents: true, exhaust: 1, exhaustStyle: 'center', rim: '#1e1f22', caliper: '#c8a020', tone: '#1c1d20', paints: KOENIG, tier: 'hyper' },
  'koenigsegg-gemera': { base: 'super', brand: 'Koenigsegg', model: 'Gemera', L: 4.98, W: 2.0, ...oh(4.98, 3.0, 0.5), wr: 0.37, tw: 0.32, clr: 0.12, nose: 0.52, belt: 0.78, tail: 0.92, roof: 1.29, hood: 1.1, deck: 0.35, ws: 0.9, rg: 1.25, inset: 0.78, grille: 'mesh', lamps: 'slim', tails: 'quad', wing: false, exhaust: 2, exhaustStyle: 'center', rim: '#c8ccd0', paints: KOENIG, tier: 'hyper' },
  'koenigsegg-cc850': { base: 'super', brand: 'Koenigsegg', model: 'CC850', L: 4.36, W: 1.99, ...oh(4.36, 2.66, 0.5), wr: 0.35, clr: 0.11, nose: 0.5, belt: 0.74, tail: 0.88, roof: 1.13, hood: 1.15, deck: 0.38, ws: 0.92, rg: 1.15, inset: 0.72, grille: 'small', lamps: 'roundBig', tails: 'ring2', wing: false, exhaust: 1, exhaustStyle: 'center', rim: '#c8ccd0', paints: KOENIG, tier: 'hyper' },
  // ── Pagani
  'pagani-utopia': { base: 'super', brand: 'Pagani', model: 'Utopia', L: 4.6, W: 2.04, ...oh(4.6, 2.8, 0.5), wr: 0.36, tw: 0.32, clr: 0.11, nose: 0.5, belt: 0.74, tail: 0.92, roof: 1.17, hood: 1.15, deck: 0.45, ws: 0.92, rg: 1.25, inset: 0.68, grille: 'small', lamps: 'roundBig', tails: 'ring2', scoop: true, wing: false, exhaust: 4, exhaustStyle: 'center', rim: '#c8ccd0', caliper: '#1c1d20', paints: PAGANI, tier: 'hyper' },
  'pagani-huayra': { base: 'super', brand: 'Pagani', model: 'Huayra R', L: 4.65, W: 2.06, ...oh(4.65, 2.8, 0.5), wr: 0.36, tw: 0.33, clr: 0.09, nose: 0.48, belt: 0.72, tail: 0.92, roof: 1.12, hood: 1.18, deck: 0.45, ws: 0.92, rg: 1.25, inset: 0.66, grille: 'mesh', lamps: 'quad', tails: 'quad', scoop: true, wing: 'swan', exhaust: 4, exhaustStyle: 'center', rim: '#1e1f22', caliper: '#c8a020', tone: '#1c1d20', paints: PAGANI, tier: 'hyper' },
  // ── McLaren
  'mclaren-w1': { base: 'super', brand: 'McLaren', model: 'W1', L: 4.64, W: 2.0, ...oh(4.64, 2.68, 0.5), wr: 0.36, tw: 0.33, clr: 0.1, nose: 0.45, belt: 0.7, tail: 0.88, roof: 1.18, hood: 1.2, deck: 0.42, ws: 1.0, rg: 1.4, inset: 0.68, grille: 'mesh', lamps: 'slim', tails: 'slimBar', wing: 'small', vents: true, exhaust: 2, exhaustStyle: 'center', rim: '#1e1f22', caliper: '#ff7a1a', paints: MCLAREN, tier: 'hyper' },
  'mclaren-750s': { base: 'super', brand: 'McLaren', model: '750S', L: 4.57, W: 1.93, ...oh(4.57, 2.67, 0.5), wr: 0.35, clr: 0.11, nose: 0.47, belt: 0.72, tail: 0.86, roof: 1.2, hood: 1.15, deck: 0.38, ws: 0.98, rg: 1.35, inset: 0.72, grille: 'mesh', lamps: 'slim', tails: 'slimBar', wing: 'small', exhaust: 1, exhaustStyle: 'center', caliper: '#ff7a1a', paints: MCLAREN, tier: 'super' },
  'mclaren-artura': { base: 'super', brand: 'McLaren', model: 'Artura', L: 4.54, W: 1.98, ...oh(4.54, 2.64, 0.5), wr: 0.35, clr: 0.11, nose: 0.48, belt: 0.73, tail: 0.86, roof: 1.19, hood: 1.14, deck: 0.36, ws: 0.96, rg: 1.32, inset: 0.73, grille: 'mesh', lamps: 'slim', tails: 'slimBar', wing: false, exhaust: 1, exhaustStyle: 'center', paints: MCLAREN, tier: 'super' },
  'mclaren-gts': { base: 'gt', brand: 'McLaren', model: 'GTS', L: 4.68, W: 2.05, ...oh(4.68, 2.68, 0.5), wr: 0.35, clr: 0.12, nose: 0.5, belt: 0.76, tail: 0.9, roof: 1.21, hood: 1.15, deck: 0.7, ws: 0.95, rg: 1.0, inset: 0.74, grille: 'mesh', lamps: 'slim', tails: 'slimBar', chromeTrim: false, exhaust: 2, paints: MCLAREN, tier: 'super' },
  // ── Rolls-Royce
  'rolls-phantom': { base: 'luxSedan', brand: 'Rolls-Royce', model: 'Phantom', L: 5.76, W: 2.02, ...oh(5.76, 3.55, 0.4), wr: 0.43, tw: 0.28, clr: 0.18, nose: 0.98, belt: 1.12, tail: 1.12, roof: 1.65, hood: 2.0, deck: 1.0, ws: 0.62, rg: 0.5, inset: 0.86, grille: 'pantheon', lamps: 'slim', tails: 'slimBar', ornament: true, chromeTrim: true, spokes: 7, tone: '#1a1a1e', exhaust: 0, paints: ROLLS, tier: 'luxury' },
  'rolls-ghost': { base: 'luxSedan', brand: 'Rolls-Royce', model: 'Ghost', L: 5.55, W: 1.98, ...oh(5.55, 3.3, 0.4), wr: 0.42, tw: 0.27, clr: 0.17, nose: 0.94, belt: 1.08, tail: 1.08, roof: 1.57, hood: 1.9, deck: 0.95, ws: 0.65, rg: 0.55, inset: 0.86, grille: 'pantheon', lamps: 'slim', tails: 'slimBar', ornament: true, chromeTrim: true, spokes: 7, exhaust: 0, paints: ROLLS, tier: 'luxury' },
  'rolls-cullinan': { base: 'luxSuv', brand: 'Rolls-Royce', model: 'Cullinan', L: 5.34, W: 2.0, ...oh(5.34, 3.3, 0.42), wr: 0.44, tw: 0.28, clr: 0.24, nose: 1.1, belt: 1.25, tail: 1.25, roof: 1.84, hood: 1.6, deck: 0, ws: 0.55, rg: 0.12, inset: 0.88, grille: 'pantheon', lamps: 'slim', tails: 'slimBar', ornament: true, rails: false, spokes: 7, tone: '#1a1a1e', exhaust: 0, paints: ROLLS, tier: 'luxury' },
  'rolls-spectre': { base: 'gt', brand: 'Rolls-Royce', model: 'Spectre', L: 5.48, W: 2.08, ...oh(5.48, 3.21, 0.4), wr: 0.43, tw: 0.28, clr: 0.16, nose: 0.92, belt: 1.04, tail: 1.02, roof: 1.56, hood: 2.0, deck: 0.45, ws: 0.92, rg: 1.25, inset: 0.84, grille: 'pantheon', lamps: 'slim', tails: 'slimBar', ornament: true, chromeTrim: true, spokes: 7, exhaust: 0, paints: ROLLS, tier: 'luxury' },
  // ── Bentley
  'bentley-continental': { base: 'gt', brand: 'Bentley', model: 'Continental GT Speed', L: 4.9, W: 1.97, ...oh(4.9, 2.85, 0.42), wr: 0.38, tw: 0.28, clr: 0.13, nose: 0.68, belt: 0.9, tail: 0.95, roof: 1.4, hood: 1.75, deck: 0.6, ws: 0.82, rg: 1.0, inset: 0.82, grille: 'matrix', lamps: 'roundBig', tails: 'oval', chromeTrim: true, exhaust: 2, paints: BENTLEY, tier: 'luxury' },
  'bentley-flyingspur': { base: 'luxSedan', brand: 'Bentley', model: 'Flying Spur', L: 5.32, W: 1.98, ...oh(5.32, 3.19, 0.4), wr: 0.39, clr: 0.15, nose: 0.78, belt: 0.98, tail: 1.02, roof: 1.48, hood: 1.65, deck: 0.9, ws: 0.7, rg: 0.65, grille: 'matrix', lamps: 'roundBig', tails: 'oval', ornament: true, exhaust: 2, paints: BENTLEY, tier: 'luxury' },
  'bentley-bentayga': { base: 'luxSuv', brand: 'Bentley', model: 'Bentayga EWB', L: 5.32, W: 2.0, ...oh(5.32, 3.18, 0.42), wr: 0.42, clr: 0.24, nose: 1.02, belt: 1.17, tail: 1.18, roof: 1.74, hood: 1.45, deck: 0, ws: 0.6, rg: 0.18, grille: 'matrix', lamps: 'roundBig', tails: 'oval', exhaust: 2, paints: BENTLEY, tier: 'luxury' },
  // ── Porsche
  'porsche-911turbo': { base: 'coupe', brand: 'Porsche', model: '911 Turbo S', L: 4.54, W: 1.9, ...oh(4.54, 2.45, 0.38), wr: 0.36, tw: 0.3, clr: 0.12, nose: 0.6, belt: 0.86, tail: 0.98, roof: 1.3, hood: 1.18, deck: 0.28, ws: 0.92, rg: 1.55, inset: 0.82, grille: 'none', intakes: true, lamps: 'roundBig', tails: 'slimBar', wing: 'duck', exhaust: 2, caliper: '#f0c000', badge: '#c8a020', paints: PORSCHE, tier: 'super' },
  'porsche-gt3rs': { base: 'coupe', brand: 'Porsche', model: '911 GT3 RS', L: 4.57, W: 1.9, ...oh(4.57, 2.45, 0.38), wr: 0.36, tw: 0.31, clr: 0.1, nose: 0.58, belt: 0.86, tail: 0.98, roof: 1.27, hood: 1.18, deck: 0.28, ws: 0.92, rg: 1.55, inset: 0.82, grille: 'none', intakes: true, lamps: 'roundBig', tails: 'slimBar', wing: 'swan', vents: true, exhaust: 2, rim: '#1e1f22', caliper: '#c8101a', badge: '#c8a020', paints: PORSCHE, tier: 'super' },
  'porsche-taycan': { base: 'electric', brand: 'Porsche', model: 'Taycan Turbo GT', L: 4.96, W: 1.97, ...oh(4.96, 2.9, 0.4), wr: 0.36, clr: 0.12, nose: 0.6, belt: 0.86, tail: 0.94, roof: 1.38, hood: 1.15, deck: 0.4, ws: 0.95, rg: 1.15, grille: 'none', lamps: 'quad', tails: 'slimBar', sunroof: false, exhaust: 0, caliper: '#c8a020', badge: '#c8a020', paints: PORSCHE, tier: 'super' },
  'porsche-cayenne': { base: 'suv', brand: 'Porsche', model: 'Cayenne Coupé', L: 4.93, W: 1.98, ...oh(4.93, 2.9, 0.42), wr: 0.41, clr: 0.21, nose: 0.86, belt: 1.04, tail: 1.06, roof: 1.68, hood: 1.35, deck: 0.15, ws: 0.65, rg: 0.75, grille: 'mesh', lamps: 'quad', tails: 'slimBar', rails: false, exhaust: 4, badge: '#c8a020', paints: PORSCHE, tier: 'premium' },
  'porsche-panamera': { base: 'electric', brand: 'Porsche', model: 'Panamera', L: 5.05, W: 1.94, ...oh(5.05, 2.95, 0.4), wr: 0.37, clr: 0.13, nose: 0.64, belt: 0.88, tail: 0.96, roof: 1.42, hood: 1.25, deck: 0.35, ws: 0.9, rg: 1.2, grille: 'mesh', lamps: 'quad', tails: 'slimBar', exhaust: 4, badge: '#c8a020', paints: PORSCHE, tier: 'premium' },
  // ── Mercedes-Benz
  'merc-g63': { base: 'luxSuv', brand: 'Mercedes-Benz', model: 'G 63', L: 4.87, W: 1.98, ...oh(4.87, 2.89, 0.45), wr: 0.44, tw: 0.3, clr: 0.3, nose: 1.18, belt: 1.32, tail: 1.32, roof: 1.97, hood: 1.2, deck: 0, ws: 0.18, rg: 0.04, inset: 0.92, boxy: true, grille: 'pana', lamps: 'roundBig', spare: true, rails: false, exhaust: 2, exhaustStyle: 'side', chromeTrim: false, paints: MERC, tier: 'luxury' },
  'merc-sclass': { base: 'luxSedan', brand: 'Mercedes-Benz', model: 'S 580', L: 5.29, W: 1.95, ...oh(5.29, 3.22, 0.4), wr: 0.38, clr: 0.15, nose: 0.76, belt: 0.98, tail: 1.02, roof: 1.5, hood: 1.5, deck: 0.92, ws: 0.75, rg: 0.65, grille: 'star', lamps: 'slim', tails: 'slimBar', exhaust: 2, paints: MERC, tier: 'luxury' },
  'merc-maybach': { base: 'luxSedan', brand: 'Mercedes-Benz', model: 'Maybach S 680', L: 5.47, W: 1.95, ...oh(5.47, 3.4, 0.4), wr: 0.4, clr: 0.15, nose: 0.82, belt: 1.0, tail: 1.02, roof: 1.51, hood: 1.55, deck: 0.95, ws: 0.72, rg: 0.62, grille: 'pinstripe', lamps: 'slim', tails: 'slimBar', ornament: true, tone: '#b4b6ba', spokes: 10, exhaust: 2, paints: MERC, tier: 'luxury' },
  'merc-amggt': { base: 'gt', brand: 'Mercedes-Benz', model: 'AMG GT 63', L: 4.73, W: 1.98, ...oh(4.73, 2.7, 0.42), wr: 0.37, tw: 0.3, clr: 0.12, nose: 0.62, belt: 0.86, tail: 0.92, roof: 1.35, hood: 1.75, deck: 0.45, ws: 0.88, rg: 1.15, inset: 0.8, grille: 'pana', lamps: 'slim', tails: 'slimBar', wing: 'small', chromeTrim: false, exhaust: 4, paints: MERC, tier: 'super' },
  'merc-maybachgls': { base: 'luxSuv', brand: 'Mercedes-Benz', model: 'Maybach GLS 600', L: 5.2, W: 2.03, ...oh(5.2, 3.14, 0.42), wr: 0.43, clr: 0.24, nose: 1.04, belt: 1.18, tail: 1.18, roof: 1.84, hood: 1.4, deck: 0, ws: 0.6, rg: 0.14, grille: 'pinstripe', lamps: 'slim', tails: 'slimBar', tone: '#b4b6ba', exhaust: 2, paints: MERC, tier: 'luxury' },
  // ── BMW
  'bmw-m5': { base: 'sedan', brand: 'BMW', model: 'M5', L: 5.1, W: 1.97, ...oh(5.1, 3.0, 0.42), wr: 0.38, tw: 0.28, clr: 0.13, nose: 0.72, belt: 0.95, tail: 1.0, roof: 1.51, hood: 1.4, deck: 0.85, ws: 0.78, rg: 0.68, inset: 0.84, grille: 'kidney', lamps: 'slim', tails: 'slimBar', exhaust: 4, caliper: '#1a4ab0', badge: '#1a4ab0', paints: BMW, tier: 'premium' },
  'bmw-i7': { base: 'luxSedan', brand: 'BMW', model: 'i7', L: 5.39, W: 1.95, ...oh(5.39, 3.22, 0.42), wr: 0.4, clr: 0.15, nose: 0.86, belt: 1.02, tail: 1.04, roof: 1.54, hood: 1.5, deck: 0.92, ws: 0.72, rg: 0.62, grille: 'kidneyTall', lamps: 'slim', tails: 'slimBar', tone: '#2a2c30', exhaust: 0, badge: '#1a4ab0', paints: BMW, tier: 'luxury' },
  'bmw-x7': { base: 'luxSuv', brand: 'BMW', model: 'X7', L: 5.18, W: 2.0, ...oh(5.18, 3.1, 0.42), wr: 0.42, clr: 0.24, nose: 1.04, belt: 1.18, tail: 1.18, roof: 1.83, hood: 1.4, deck: 0, ws: 0.6, rg: 0.14, grille: 'kidneyTall', lamps: 'slim', tails: 'slimBar', exhaust: 2, badge: '#1a4ab0', paints: BMW, tier: 'luxury' },
  'bmw-m4': { base: 'coupe', brand: 'BMW', model: 'M4 Competition', L: 4.8, W: 1.89, ...oh(4.8, 2.86, 0.42), wr: 0.37, tw: 0.28, clr: 0.12, nose: 0.66, belt: 0.88, tail: 0.94, roof: 1.39, hood: 1.42, deck: 0.62, ws: 0.82, rg: 0.92, grille: 'kidneyTall', lamps: 'slim', tails: 'slimBar', exhaust: 4, rim: '#1e1f22', caliper: '#c8101a', badge: '#1a4ab0', paints: BMW, tier: 'premium' },
  'bmw-xm': { base: 'luxSuv', brand: 'BMW', model: 'XM', L: 5.11, W: 2.0, ...oh(5.11, 3.1, 0.42), wr: 0.44, clr: 0.24, nose: 1.0, belt: 1.15, tail: 1.15, roof: 1.76, hood: 1.4, deck: 0, ws: 0.62, rg: 0.3, grille: 'kidneyTall', lamps: 'slim', tails: 'slimBar', rails: false, exhaust: 4, rim: '#c8a050', caliper: '#c8a050', badge: '#1a4ab0', paints: BMW, tier: 'luxury' },
  'bmw-m8': { base: 'gt', brand: 'BMW', model: 'M8 Gran Coupé', L: 5.1, W: 1.94, ...oh(5.1, 3.02, 0.42), wr: 0.37, clr: 0.12, nose: 0.64, belt: 0.88, tail: 0.94, roof: 1.41, hood: 1.6, deck: 0.5, ws: 0.88, rg: 1.15, doors: 4, grille: 'kidney', lamps: 'slim', tails: 'slimBar', chromeTrim: false, exhaust: 4, badge: '#1a4ab0', paints: BMW, tier: 'premium' },
  // ── Aston Martin
  'aston-db12': { base: 'gt', brand: 'Aston Martin', model: 'DB12', L: 4.73, W: 1.98, ...oh(4.73, 2.8, 0.42), wr: 0.37, clr: 0.12, nose: 0.62, belt: 0.86, tail: 0.92, roof: 1.3, hood: 1.8, deck: 0.55, ws: 0.88, rg: 1.0, grille: 'shield', lamps: 'slim', tails: 'slimBar', chromeTrim: false, exhaust: 4, paints: ASTON, tier: 'luxury' },
  'aston-vanquish': { base: 'gt', brand: 'Aston Martin', model: 'Vanquish', L: 4.85, W: 2.04, ...oh(4.85, 2.88, 0.42), wr: 0.38, clr: 0.12, nose: 0.62, belt: 0.86, tail: 0.92, roof: 1.29, hood: 1.95, deck: 0.5, ws: 0.88, rg: 1.05, grille: 'shield', lamps: 'slim', tails: 'slimBar', chromeTrim: false, exhaust: 4, paints: ASTON, tier: 'super' },
  'aston-dbx707': { base: 'luxSuv', brand: 'Aston Martin', model: 'DBX707', L: 5.04, W: 2.0, ...oh(5.04, 3.06, 0.42), wr: 0.42, clr: 0.22, nose: 0.94, belt: 1.08, tail: 1.08, roof: 1.68, hood: 1.4, deck: 0.1, ws: 0.65, rg: 0.6, grille: 'shield', lamps: 'slim', tails: 'slimBar', rails: false, chromeTrim: false, exhaust: 4, paints: ASTON, tier: 'luxury' },
  'aston-valkyrie': { base: 'super', brand: 'Aston Martin', model: 'Valkyrie', L: 4.51, W: 1.92, ...oh(4.51, 2.79, 0.5), wr: 0.36, tw: 0.33, clr: 0.08, nose: 0.42, belt: 0.66, tail: 0.86, roof: 1.06, hood: 1.25, deck: 0.45, ws: 0.95, rg: 1.25, inset: 0.56, grille: 'shield', lamps: 'slim', tails: 'slimBar', wing: 'small', scoop: false, exhaust: 2, exhaustStyle: 'center', rim: '#1e1f22', paints: ASTON, tier: 'hyper' },
};

export const BRANDS: Brand[] = [
  { id: 'lamborghini', name: 'Lamborghini', look: { facade: '#121214', floor: '#1a1a1c', accent: '#c8a020', wall: '#0c0c0e', trim: '#c8a020' }, models: ['lambo-revuelto', 'lambo-temerario', 'lambo-urus'] },
  { id: 'ferrari', name: 'Ferrari', look: { facade: '#f4f4f2', floor: '#e8e6e2', accent: '#c8101a', wall: '#c8101a', trim: '#f0c000' }, models: ['ferrari-f80', 'ferrari-sf90', 'ferrari-296', 'ferrari-12cilindri', 'ferrari-purosangue'] },
  { id: 'bugatti', name: 'Bugatti', look: { facade: '#0e1420', floor: '#2a2c30', accent: '#2a6ad8', wall: '#0e1420', trim: '#c8ccd0' }, models: ['bugatti-tourbillon', 'bugatti-chiron', 'bugatti-mistral', 'bugatti-bolide'] },
  { id: 'koenigsegg', name: 'Koenigsegg', look: { facade: '#f4f4f2', floor: '#e4e4e2', accent: '#c8a020', wall: '#1c1d20', trim: '#c8a020' }, models: ['koenigsegg-attack', 'koenigsegg-jesko', 'koenigsegg-gemera', 'koenigsegg-cc850'] },
  { id: 'mclaren', name: 'McLaren', look: { facade: '#f4f4f2', floor: '#ececea', accent: '#ff7a1a', wall: '#2a2a2e', trim: '#ff7a1a' }, models: ['mclaren-w1', 'mclaren-750s', 'mclaren-artura', 'mclaren-gts'] },
  { id: 'pagani', name: 'Pagani', look: { facade: '#1a1410', floor: '#2a2420', accent: '#c8a050', wall: '#3a2a20', trim: '#c8a050' }, models: ['pagani-utopia', 'pagani-huayra'] },
  { id: 'rolls', name: 'Rolls-Royce', look: { facade: '#16141c', floor: '#1e1c22', accent: '#e8e0ff', wall: '#0e0c14', trim: '#c8c8d0' }, models: ['rolls-phantom', 'rolls-ghost', 'rolls-cullinan', 'rolls-spectre'] },
  { id: 'bentley', name: 'Bentley', look: { facade: '#1a2a20', floor: '#4a3426', accent: '#e8d8b0', wall: '#2a1e16', trim: '#c8a050' }, models: ['bentley-continental', 'bentley-flyingspur', 'bentley-bentayga'] },
  { id: 'mercedes', name: 'Mercedes-Benz', look: { facade: '#d8dadc', floor: '#e8e8e8', accent: '#9ab8e8', wall: '#1a1a1c', trim: '#c8ccd0' }, models: ['merc-g63', 'merc-sclass', 'merc-maybach', 'merc-amggt', 'merc-maybachgls'] },
  { id: 'bmw', name: 'BMW', look: { facade: '#e8eaec', floor: '#ececee', accent: '#1a6ad8', wall: '#1a2a4a', trim: '#1a6ad8' }, models: ['bmw-m5', 'bmw-i7', 'bmw-x7', 'bmw-m4', 'bmw-xm', 'bmw-m8'] },
  { id: 'porsche', name: 'Porsche', look: { facade: '#2a2c30', floor: '#d8d8d8', accent: '#e8e8e8', wall: '#2a2c30', trim: '#c8a020' }, models: ['porsche-911turbo', 'porsche-gt3rs', 'porsche-taycan', 'porsche-cayenne', 'porsche-panamera'] },
  { id: 'aston', name: 'Aston Martin', look: { facade: '#1a2a24', floor: '#d8d6d0', accent: '#c8e8d0', wall: '#1a3a2a', trim: '#c8ccd0' }, models: ['aston-valkyrie', 'aston-vanquish', 'aston-db12', 'aston-dbx707'] },
];

/**
 * On the road: which makers' cars stand in for a generic top-tier pick. Hypercars are a fraction
 * as common as supercars.
 */
export const BRAND_POOLS: Record<string, [string, number][]> = {
  super: [
    ['lambo-revuelto', 1], ['lambo-temerario', 1.4], ['ferrari-sf90', 1], ['ferrari-296', 1.4], ['ferrari-12cilindri', 0.8], ['mclaren-750s', 1], ['mclaren-artura', 1],
    ['porsche-911turbo', 1.6], ['porsche-gt3rs', 1], ['merc-amggt', 1], ['aston-vanquish', 0.6],
    ['bugatti-chiron', 0.12], ['bugatti-tourbillon', 0.08], ['koenigsegg-jesko', 0.08], ['koenigsegg-gemera', 0.06], ['pagani-utopia', 0.06], ['mclaren-w1', 0.08], ['ferrari-f80', 0.06], ['aston-valkyrie', 0.05],
  ],
  luxSedan: [['rolls-phantom', 0.7], ['rolls-ghost', 1], ['bentley-flyingspur', 1], ['merc-sclass', 2], ['merc-maybach', 1.2], ['bmw-i7', 1.4]],
  luxSuv: [['rolls-cullinan', 0.8], ['bentley-bentayga', 0.9], ['lambo-urus', 1.2], ['merc-g63', 2.4], ['merc-maybachgls', 0.8], ['bmw-x7', 1.4], ['bmw-xm', 0.7], ['aston-dbx707', 0.5], ['ferrari-purosangue', 0.5], ['porsche-cayenne', 1.2]],
  gt: [['bentley-continental', 1.2], ['aston-db12', 0.9], ['rolls-spectre', 0.6], ['bmw-m8', 1], ['mclaren-gts', 0.6], ['merc-amggt', 0.8]],
  coupe: [['bmw-m4', 1.5], ['porsche-911turbo', 0.6]],
  electric: [['porsche-taycan', 1], ['porsche-panamera', 0.8]],
  sedan: [['bmw-m5', 1]],
};

/** The share of each generic pick that becomes a maker's car. */
export const BRAND_SHARE: Record<string, number> = { super: 0.9, luxSedan: 0.75, luxSuv: 0.75, gt: 0.75, coupe: 0.3, electric: 0.25, sedan: 0.05 };
