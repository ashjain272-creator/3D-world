import * as THREE from 'three';
import { GARB, HAIR_COLORS, SKIN_TONES, type Outfit } from './humanoid';

/**
 * What people wear, by role. Each role draws from a short palette, so suits vary (a handful of
 * cloths, shirts and ties, each a shade off) without everyone wearing something different.
 *
 * - business: a suit (jacket, trousers, shirt and tie); some women in a skirt suit.
 * - smart: a blazer over an open-collared shirt, or a polo; chinos.
 * - casual: T-shirts and jeans; now and then a cap.
 * - worker: a hi-vis vest and a cap over work clothes.
 * - waiter / waiterFine: bistro black (shirt, apron) or fine-dining whites (white shirt, black
 *   waistcoat, bow tie, long white apron).
 * - chef: whites and a toque.
 * - doorman: a hotel livery with gold trim and a cap.
 * - sales: a dealership's sharp dark suit with a company tie.
 * - maitre: the head waiter's dinner jacket and bow tie; sommelier: a black waistcoat over a
 *   white shirt with a long black apron; bartender: a waistcoat and bow tie; host: a black suit.
 * - diner: the roadside diner's pastel dress or shirt, a short white apron and a little cap.
 *
 * Fine-dining waiters wear the ivory mess jacket (white jacket, black bow tie, black trousers)
 * or the black waistcoat with a long white apron. `tray` adds a carried tray with cloches.
 */
export type Role = 'business' | 'smart' | 'casual' | 'worker' | 'waiter' | 'waiterFine' | 'chef' | 'doorman' | 'sales' | 'maitre' | 'sommelier' | 'bartender' | 'diner' | 'host';

const SUITS = ['#2a2d33', '#1f2a44', '#16171a', '#55585e', '#3a3028', '#8a8c90', '#26324e'];
const SUIT_SHIRTS = ['#f6f6f4', '#f6f6f4', '#dce8f6', '#f4e8ec', '#f6f6f4'];
const TIES = ['#7a1420', '#1e3c6e', '#2f4f3f', '#5a2a6a', '#c8a040', '#16171a', '#a03a2a', '#3a5a8a', '#8a8c90', '#b0202a'];
const BLAZERS = ['#3a4a6a', '#5a4a3a', '#2a2d33', '#6a6a60', '#7a5a3a', '#26324e'];
const CHINOS = ['#c8b898', '#8a7a60', '#3a4a6a', '#5a5a52', '#2a2d33'];
const POLOS = ['#f4f4f2', '#1e2a44', '#8a1a22', '#2f6f4f', '#d8c8a8', '#4a90c8'];
const JEANS = ['#2e3e5e', '#3a4a6a', '#24304a', '#4a5a7a', '#2a2a2e', '#5a5040'];
const WORK = ['#4a4a40', '#3a3a3e', '#5a4a3a', '#2e3a4a'];
const HIVIS = ['#ff7a1a', '#d8ff2a', '#ffb81a'];
const LIVERY = ['#6a1424', '#1a2a4a', '#2a3a2a'];

export function wear(role: Role, r: () => number, tray = false): Outfit {
  const o = dressFor(role, r);
  if (tray) o.garb = (o.garb ?? 0) | GARB.tray;
  return o;
}

function dressFor(role: Role, r: () => number): Outfit {
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const shade = (hex: string, l = 0.04) => new THREE.Color(hex).offsetHSL((r() - 0.5) * 0.01, (r() - 0.5) * 0.05, (r() - 0.5) * l);
  const longHair = r() < 0.42;
  const base = { skin: new THREE.Color(pick(SKIN_TONES)), hair: new THREE.Color(pick(HAIR_COLORS)), longHair };
  switch (role) {
    case 'business':
    case 'sales': {
      const cloth = shade(role === 'sales' ? pick(['#16171a', '#1f2a44', '#2a2d33']) : pick(SUITS));
      const skirt = longHair && r() < 0.45;
      // (a skirt is cut from the jacket's cloth, over sheer tights)
      const tights = base.skin.clone().multiplyScalar(0.82);
      return { ...base, shirt: shade(pick(SUIT_SHIRTS), 0.02), pants: skirt ? tights : cloth.clone(), jacket: cloth, accent: shade(role === 'sales' ? '#b0202a' : pick(TIES)), garb: GARB.jacket | GARB.shirtV | (skirt ? GARB.skirt : GARB.tie) };
    }
    case 'smart': {
      if (r() < 0.55) return { ...base, shirt: shade(pick(SUIT_SHIRTS), 0.03), pants: shade(pick(CHINOS)), jacket: shade(pick(BLAZERS)), accent: new THREE.Color('#000'), garb: GARB.jacket | GARB.shirtV };
      if (longHair && r() < 0.3) return { ...base, shirt: shade(pick(POLOS)), pants: base.skin.clone().multiplyScalar(0.85), jacket: shade(pick(CHINOS)), garb: GARB.skirt };
      return { ...base, shirt: shade(pick(POLOS)), pants: shade(pick(CHINOS)), garb: 0 };
    }
    case 'casual': {
      const accent = r() < 0.2;
      const shirt = new THREE.Color().setHSL(r(), accent ? 0.5 + r() * 0.25 : 0.08 + r() * 0.25, accent ? 0.42 + r() * 0.16 : 0.22 + r() * 0.4);
      return { ...base, shirt, pants: shade(pick(JEANS)), accent: shade(pick(['#1a1a1a', '#b0202a', '#1e3c6e', '#d8d0c0'])), garb: r() < 0.15 ? GARB.cap : 0 };
    }
    case 'worker':
      return { ...base, shirt: shade(pick(WORK)), pants: shade(pick(WORK)), jacket: shade(pick(HIVIS), 0.02), accent: shade(pick(['#f4f4f2', '#ff7a1a', '#1e3c6e'])), garb: GARB.vest | (r() < 0.7 ? GARB.cap : 0) };
    case 'waiter': {
      // the bistro: a white shirt, a black waistcoat, a long white apron (or all black)
      const black = r() < 0.4;
      return { ...base, shirt: new THREE.Color(black ? '#141416' : '#f6f6f2'), pants: new THREE.Color('#121214'), jacket: new THREE.Color('#141416'), accent: new THREE.Color(black ? '#1a1a1c' : '#f4f2ec'), garb: GARB.apron | (black ? 0 : GARB.vest | GARB.bowtie | GARB.shirtV) };
    }
    case 'waiterFine':
      // the ivory mess jacket with a black bow tie, or the waistcoat with a long white apron
      if (r() < 0.6) return { ...base, shirt: new THREE.Color('#f8f8f6'), pants: new THREE.Color('#0e0e10'), jacket: new THREE.Color('#efeadf'), accent: new THREE.Color('#121214'), garb: GARB.jacket | GARB.shirtV | GARB.bowtie };
      return { ...base, shirt: new THREE.Color('#f8f8f6'), pants: new THREE.Color('#111113'), jacket: new THREE.Color('#121214'), accent: new THREE.Color('#f4f2ec'), garb: GARB.vest | GARB.shirtV | GARB.bowtie | GARB.apron };
    case 'maitre':
      return { ...base, shirt: new THREE.Color('#fafaf8'), pants: new THREE.Color('#0c0c0e'), jacket: new THREE.Color('#0e0e10'), accent: new THREE.Color('#0a0a0c'), garb: GARB.jacket | GARB.shirtV | GARB.bowtie };
    case 'host':
      return { ...base, shirt: new THREE.Color('#141416'), pants: new THREE.Color('#121214'), jacket: new THREE.Color('#16171a'), accent: new THREE.Color('#16171a'), garb: GARB.jacket | GARB.shirtV | (base.longHair && r() < 0.6 ? GARB.skirt : 0) };
    case 'sommelier':
      return { ...base, shirt: new THREE.Color('#f8f8f6'), pants: new THREE.Color('#111113'), jacket: new THREE.Color('#121214'), accent: new THREE.Color('#121214'), garb: GARB.vest | GARB.shirtV | GARB.tie | GARB.apron };
    case 'bartender':
      return { ...base, shirt: new THREE.Color(r() < 0.5 ? '#f8f8f6' : '#16171a'), pants: new THREE.Color('#111113'), jacket: new THREE.Color('#2a1a14'), accent: new THREE.Color('#121214'), garb: GARB.vest | GARB.shirtV | GARB.bowtie };
    case 'diner': {
      // the roadside diner: a pastel uniform, a short white apron, a little cap
      const c = pick(['#f4b8c8', '#a8d8e8', '#f8e4a0', '#c8e8c0']);
      const dress = base.longHair && r() < 0.8;
      return { ...base, shirt: new THREE.Color(c), pants: dress ? base.skin.clone().multiplyScalar(0.85) : new THREE.Color('#2a2a2e'), jacket: new THREE.Color(c), accent: new THREE.Color('#f8f8f4'), garb: GARB.apron | GARB.cap | (dress ? GARB.skirt : 0) };
    }
    case 'chef':
      return { ...base, shirt: new THREE.Color('#f4f4f2'), pants: new THREE.Color('#2a2a2e'), jacket: new THREE.Color('#f6f6f4'), accent: new THREE.Color('#f4f4f2'), garb: GARB.jacket | GARB.chefHat, longHair: false };
    case 'doorman': {
      const c = shade(pick(LIVERY), 0.02);
      return { ...base, shirt: new THREE.Color('#f6f6f4'), pants: c.clone(), jacket: c, accent: c.clone().offsetHSL(0, 0, -0.04), garb: GARB.jacket | GARB.shirtV | GARB.tie | GARB.trim | GARB.cap };
    }
  }
}

/** A share of each role, summing to 1. */
export type Mix = Partial<Record<Role, number>>;

/** Who is about, by kind of place. */
export const MIXES: Record<string, Mix> = {
  // business districts: mostly suits
  downtown: { business: 0.5, smart: 0.28, casual: 0.2, worker: 0.02 },
  marina: { business: 0.3, smart: 0.42, casual: 0.28 },
  // well-off homes and the mall: smart
  villas: { smart: 0.5, casual: 0.32, business: 0.18 },
  residences: { smart: 0.5, casual: 0.35, business: 0.15 },
  mall: { smart: 0.4, casual: 0.42, business: 0.18 },
  // the old quarter and the mixed band: everyday clothes, people at work
  souk: { casual: 0.72, worker: 0.14, smart: 0.14 },
  mixed: { casual: 0.6, worker: 0.2, smart: 0.16, business: 0.04 },
  // other cities (frontier, organic): everyday clothes
  plain: { casual: 0.8, worker: 0.15, smart: 0.05 },
};

export function roleFrom(mix: Mix, r: () => number): Role {
  let u = r();
  for (const [k, v] of Object.entries(mix)) {
    u -= v ?? 0;
    if (u <= 0) return k as Role;
  }
  return 'casual';
}

/** A named resident's clothes from their occupation and the kind of place they work. */
export function roleForWork(occupation: string, place: string | undefined): Role {
  if (occupation === 'official' || occupation === 'merchant') return place === 'souk' ? 'smart' : 'business';
  if (occupation === 'scientist' || occupation === 'medic' || occupation === 'teacher' || occupation === 'pilot') return place === 'downtown' ? 'business' : 'smart';
  if (occupation === 'engineer') return place === 'downtown' ? 'smart' : 'worker';
  if (occupation === 'miner' || occupation === 'farmer' || occupation === 'guard') return 'worker';
  return 'casual';
}
