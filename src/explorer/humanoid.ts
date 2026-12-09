import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { env } from './env';

/**
 * Low-poly human figure, about 1.8 m tall, feet at y = 0, facing +z.
 * Every vertex carries a part id (shirt, trousers, skin, hair, shoes) so one
 * geometry can be dressed per person, and a limb id so the vertex shader can
 * swing arms and legs in a walk cycle.
 */
export const PART = { shirt: 0, pants: 1, skin: 2, hair: 3, shoes: 4, jacket: 5, shirtV: 6, tie: 7, bowtie: 8, vest: 9, apron: 10, chefHat: 11, cap: 12, skirt: 13, trim: 14, forearm: 15, tray: 16 } as const;

/**
 * Garments worn over the body, each shown or hidden per person by a bit in the outfit's mask (bit
 * = part - 5): a tailored jacket, the shirt's V between the lapels, a tie, a bow tie, a waistcoat
 * or work vest, an apron, a chef's toque, a cap, a skirt, and gold trim (buttons and epaulettes);
 * and a waiter's tray (with cloches), carried on the right forearm (bit 2048: part 16 has no
 * garment of its own between, so its bit skips one).
 */
export const GARB = { jacket: 1, shirtV: 2, tie: 4, bowtie: 8, vest: 16, apron: 32, chefHat: 64, cap: 128, skirt: 256, trim: 512, tray: 2048 } as const;
export const LIMB = { none: 0, legL: 1, legR: 2, armL: 3, armR: 4, longHair: 5 } as const;

function tag(g: THREE.BufferGeometry, part: number, limb: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  const n = geo.attributes.position.count;
  geo.deleteAttribute('uv');
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1));
  geo.setAttribute('aLimb', new THREE.Float32BufferAttribute(new Array(n).fill(limb), 1));
  return geo;
}

/** The right arm's carrying pose: the upper arm a little forward, the forearm level. */
const TRAY_POSE = { shoulder: -0.2, elbow: -1.35 };

/** Undo the arm's pose (shoulder pivot 1.46 m, elbow 1.17 m, turns about x) for a point placed in it. */
function unposeArm(shoulder: number, elbow: number): THREE.Matrix4 {
  const about = (y: number, a: number) => new THREE.Matrix4().makeTranslation(0, y, 0).multiply(new THREE.Matrix4().makeRotationX(a)).multiply(new THREE.Matrix4().makeTranslation(0, -y, 0));
  // posed = S(shoulder) · E(elbow) · rest, so rest = E⁻¹ · S⁻¹ · posed
  return about(1.17, -elbow).multiply(about(1.46, -shoulder));
}

let cached: THREE.BufferGeometry | null = null;
let cachedLow: THREE.BufferGeometry | null = null;

/** Full-detail figure (named people, the player, crowd up close). `low` drops segments for distant crowds. */
export function humanoidGeometry(low = false): THREE.BufferGeometry {
  if (low && cachedLow) return cachedLow;
  if (!low && cached) return cached;
  const seg = low ? 5 : 8;
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const leg = side < 0 ? LIMB.legL : LIMB.legR;
    const arm = side < 0 ? LIMB.armL : LIMB.armR;
    // leg: thigh to ankle, slightly tapered, plus a shoe
    // (thigh and shin apart, so the knee can bend when sitting)
    parts.push(tag(new THREE.CylinderGeometry(0.095, 0.105, 0.45, seg).translate(side * 0.105, 0.725, 0), PART.pants, leg));
    parts.push(tag(new THREE.CylinderGeometry(0.085, 0.095, 0.4, seg).translate(side * 0.105, 0.29, 0), PART.pants, leg));
    parts.push(tag(new THREE.BoxGeometry(0.12, 0.09, 0.26).translate(side * 0.105, 0.045, 0.04), PART.shoes, leg));
    // arm: sleeve from the shoulder, forearm, and a hand
    parts.push(tag(new THREE.CylinderGeometry(0.058, 0.05, 0.3, seg).translate(side * 0.245, 1.32, 0), PART.shirt, arm));
    parts.push(tag(new THREE.CylinderGeometry(0.046, 0.04, 0.27, seg).translate(side * 0.252, 1.04, 0.01), PART.forearm, arm));
    parts.push(tag(new THREE.SphereGeometry(0.048, seg, 4).scale(0.8, 1.1, 0.6).translate(side * 0.255, 0.88, 0.015), PART.skin, arm));
  }
  // hips and torso (tapered, slightly flattened front to back), shoulders, neck
  parts.push(tag(new THREE.BoxGeometry(0.34, 0.16, 0.21).translate(0, 0.98, 0), PART.pants, LIMB.none));
  parts.push(tag(new THREE.CylinderGeometry(0.2, 0.165, 0.5, seg).scale(1, 1, 0.62).translate(0, 1.27, 0), PART.shirt, LIMB.none));
  parts.push(tag(new THREE.SphereGeometry(0.2, seg, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.35, 0.62).translate(0, 1.51, 0), PART.shirt, LIMB.none));
  parts.push(tag(new THREE.CylinderGeometry(0.052, 0.06, 0.12, seg).translate(0, 1.6, 0), PART.skin, LIMB.none));
  // head with a nose, hair cap and an optional long-hair fall at the back
  parts.push(tag(new THREE.SphereGeometry(0.115, seg + 2, seg).scale(0.92, 1.1, 1).translate(0, 1.76, 0.005), PART.skin, LIMB.none));
  parts.push(tag(new THREE.ConeGeometry(0.018, 0.045, 4).rotateX(Math.PI / 2).translate(0, 1.75, 0.12), PART.skin, LIMB.none));
  parts.push(tag(new THREE.SphereGeometry(0.122, seg + 2, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.05, 1.05).translate(0, 1.775, -0.012), PART.hair, LIMB.none));
  parts.push(tag(new THREE.BoxGeometry(0.2, 0.26, 0.05).translate(0, 1.64, -0.1), PART.hair, LIMB.longHair));
  // ── garments (hidden unless the outfit's mask shows them)
  // tailored jacket: a shell over the torso and shoulders, with a skirt of cloth over the hips
  parts.push(tag(new THREE.CylinderGeometry(0.214, 0.18, 0.54, seg).scale(1, 1, 0.66).translate(0, 1.26, 0), PART.jacket, LIMB.none));
  parts.push(tag(new THREE.SphereGeometry(0.212, seg, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.07, 0.36, 0.67).translate(0, 1.52, 0), PART.jacket, LIMB.none));
  parts.push(tag(new THREE.CylinderGeometry(0.212, 0.222, 0.27, seg).scale(1, 1, 0.74).translate(0, 0.97, 0), PART.jacket, LIMB.none));
  // the jacket's sleeves: roomy shells over the arms, to the wrist
  for (const side of [-1, 1]) {
    const arm = side < 0 ? LIMB.armL : LIMB.armR;
    parts.push(tag(new THREE.CylinderGeometry(0.07, 0.062, 0.31, seg).translate(side * 0.246, 1.32, 0), PART.jacket, arm));
    parts.push(tag(new THREE.CylinderGeometry(0.06, 0.055, 0.27, seg).translate(side * 0.253, 1.04, 0.01), PART.jacket, arm));
    // lapels, rolled back either side of the V
    parts.push(tag(new THREE.BoxGeometry(0.06, 0.25, 0.014).rotateZ(side * 0.32).translate(side * 0.066, 1.405, 0.15), PART.jacket, LIMB.none));
  }
  // the shirt showing in the V between the lapels
  parts.push(tag(new THREE.ConeGeometry(0.078, 0.25, 3).rotateX(Math.PI).scale(1, 1, 0.12).translate(0, 1.415, 0.142), PART.shirtV, LIMB.none));
  // a tie, knot and blade
  parts.push(tag(new THREE.BoxGeometry(0.042, 0.2, 0.012).translate(0, 1.4, 0.151), PART.tie, LIMB.none));
  parts.push(tag(new THREE.BoxGeometry(0.05, 0.04, 0.02).translate(0, 1.515, 0.149), PART.tie, LIMB.none));
  // a bow tie at the collar
  parts.push(tag(new THREE.BoxGeometry(0.11, 0.036, 0.02).translate(0, 1.535, 0.134), PART.bowtie, LIMB.none));
  // a waistcoat (waiters) or work vest: a close shell over the torso, sleeves left bare
  parts.push(tag(new THREE.CylinderGeometry(0.207, 0.172, 0.46, seg).scale(1, 1, 0.645).translate(0, 1.25, 0), PART.vest, LIMB.none));
  // a long apron from the waist
  parts.push(tag(new THREE.BoxGeometry(0.36, 0.72, 0.016).translate(0, 0.61, 0.13), PART.apron, LIMB.none));
  parts.push(tag(new THREE.BoxGeometry(0.36, 0.035, 0.22).translate(0, 0.985, 0), PART.apron, LIMB.none));
  // a chef's toque
  parts.push(tag(new THREE.CylinderGeometry(0.108, 0.1, 0.2, seg).translate(0, 1.95, 0), PART.chefHat, LIMB.none));
  parts.push(tag(new THREE.SphereGeometry(0.125, seg, 4).scale(1, 0.6, 1).translate(0, 2.06, 0), PART.chefHat, LIMB.none));
  // a cap with a brim
  parts.push(tag(new THREE.SphereGeometry(0.128, seg, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1.02).translate(0, 1.82, -0.005), PART.cap, LIMB.none));
  parts.push(tag(new THREE.BoxGeometry(0.18, 0.016, 0.12).translate(0, 1.825, 0.12), PART.cap, LIMB.none));
  // a skirt to the knee
  parts.push(tag(new THREE.CylinderGeometry(0.19, 0.25, 0.44, seg).scale(1, 1, 0.74).translate(0, 0.74, 0), PART.skirt, LIMB.none));
  // gold trim: epaulettes and a row of buttons
  for (const sd of [-1, 1]) parts.push(tag(new THREE.BoxGeometry(0.1, 0.022, 0.085).translate(sd * 0.2, 1.555, 0), PART.trim, LIMB.none));
  for (let k = 0; k < 4; k++) for (const sd of [-1, 1]) parts.push(tag(new THREE.BoxGeometry(0.022, 0.022, 0.01).translate(sd * 0.045, 1.18 + k * 0.08, 0.147), PART.trim, LIMB.none));
  // a waiter's tray with two cloches, laid out where the carrying pose puts the right hand and
  // stored in the resting pose (the shader bends the arm back up)
  {
    const tray = [
      new THREE.CylinderGeometry(0.2, 0.2, 0.012, seg + 4).translate(0, 0.006, 0),
      new THREE.SphereGeometry(0.075, seg, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(-0.07, 0.012, 0.02),
      new THREE.SphereGeometry(0.075, seg, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.07, 0.012, -0.03),
    ].map((t) => {
      // posed: on the palm, in front of the shoulder at elbow height
      t.translate(0.255, 1.09, 0.33);
      return t.applyMatrix4(unposeArm(TRAY_POSE.shoulder, TRAY_POSE.elbow));
    });
    for (const t of tray) parts.push(tag(t, PART.tray, LIMB.armR));
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  if (low) cachedLow = g;
  else cached = g;
  return g;
}

const VERT_HEAD = /* glsl */ `
attribute float aPart;
attribute float aLimb;
uniform float uTime;
#ifdef USE_INSTANCING
  attribute vec3 iShirt;
  attribute vec3 iPants;
  attribute vec3 iSkin;
  attribute vec4 iHair;
  attribute vec2 iWalk;
  attribute vec3 iJacket;
  attribute vec3 iAccent;
  // (the garment mask rides in iHair.w with the long-hair flag: w = longHair + 2 * mask, so the
  // figure stays within the 16 vertex attributes WebGL guarantees)
#else
  uniform vec3 uJacket;
  uniform vec3 uAccent;
  uniform float uGarb;
  uniform vec3 uShirt;
  uniform vec3 uPants;
  uniform vec3 uSkin;
  uniform vec4 uHair;
  uniform vec2 uWalk;
  // a directed pose (story characters): shoulders L/R and hips L/R, elbows L/R and knees L/R,
  // head pitch and yaw; off unless uPoseOn is set
  uniform float uPoseOn;
  uniform vec4 uPose;
  uniform vec4 uJoint;
  uniform vec2 uHead;
#endif
varying vec3 vPartCol;
varying float vPart;
varying float vGarbShown;
`;

const VERT_POSE = /* glsl */ `
#include <beginnormal_vertex>
#ifdef USE_INSTANCING
  vec3 shirtC = iShirt; vec3 pantsC = iPants; vec3 skinC = iSkin; vec4 hairC = iHair; vec2 walk = iWalk;
  vec3 jacketC = iJacket; vec3 accentC = iAccent; float garb = floor(hairC.w / 2.0); hairC.w = mod(hairC.w, 2.0);
#else
  vec3 shirtC = uShirt; vec3 pantsC = uPants; vec3 skinC = uSkin; vec4 hairC = uHair; vec2 walk = uWalk;
  vec3 jacketC = uJacket; vec3 accentC = uAccent; float garb = uGarb;
#endif
// whether a garment (part 5 and up) is worn: its bit in the mask
float hasJacket = mod(floor(garb), 2.0);
// walk.x: phase offset, walk.y: stride cadence (0 standing)
float hPh = uTime * walk.y + walk.x;
float hAmp = clamp(walk.y / 7.0, 0.0, 1.0);
float hSw = sin(hPh) * 0.62 * hAmp;
float hAng = 0.0;
float hPivot = 0.0;
if (aLimb > 0.5 && aLimb < 1.5) { hAng = hSw; hPivot = 0.95; }
else if (aLimb > 1.5 && aLimb < 2.5) { hAng = -hSw; hPivot = 0.95; }
else if (aLimb > 2.5 && aLimb < 3.5) { hAng = -hSw * 0.85; hPivot = 1.46; }
else if (aLimb > 3.5 && aLimb < 4.5) { hAng = hSw * 0.85; hPivot = 1.46; }
// idle people breathe and sway a little
hAng += (1.0 - hAmp) * sin(uTime * 1.3 + walk.x) * 0.03 * step(2.5, aLimb) * step(aLimb, 4.5);
// the knee and elbow: below the joint a limb turns again about it (shins and forearms)
float hJoint = 0.0;
float hJointY = aLimb < 2.5 ? 0.5 : 1.17;
bool hBelow = aLimb > 0.5 && aLimb < 4.5 && position.y < (aLimb < 2.5 ? 0.495 : 1.18);
// walking, the elbows soften a little
if (aLimb > 2.5 && aLimb < 4.5) hJoint = -0.18 * hAmp;
// carrying a tray: the right arm holds it level and does not swing
bool hTray = mod(floor(garb / 2048.0), 2.0) > 0.5;
if (hTray && aLimb > 3.5 && aLimb < 4.5) { hAng = ${TRAY_POSE.shoulder.toFixed(3)}; hJoint = ${TRAY_POSE.elbow.toFixed(3)}; }
// seated (cadence below zero): thighs forward and shins down, the hips on a 0.45 m seat; upper
// arms a little forward, forearms on the table; now and then a bite or a sip with the right hand
float hSeat = step(walk.y, -0.5);
if (hSeat > 0.5) {
  if (aLimb > 0.5 && aLimb < 2.5) { hAng = -1.5708; hJoint = 1.5708; }
  else if (aLimb > 2.5 && aLimb < 3.5) { hAng = -0.5; hJoint = -1.2; }
  else if (aLimb > 3.5 && aLimb < 4.5) { hAng = -0.5; hJoint = -1.2 - max(0.0, sin(uTime * 0.9 + walk.x * 3.0)) * 0.8; }
}
#ifndef USE_INSTANCING
if (uPoseOn > 0.5) {
  if (aLimb > 0.5 && aLimb < 1.5) { hAng = uPose.z; hJoint = uJoint.z; }
  else if (aLimb > 1.5 && aLimb < 2.5) { hAng = uPose.w; hJoint = uJoint.w; }
  else if (aLimb > 2.5 && aLimb < 3.5) { hAng = uPose.x; hJoint = uJoint.x; }
  else if (aLimb > 3.5 && aLimb < 4.5) { hAng = uPose.y; hJoint = uJoint.y; }
}
#endif
// the head turns about the neck (yaw, then pitch): everything above the collar
bool hHead = false;
vec2 hHeadA = vec2(0.0);
#ifndef USE_INSTANCING
hHead = uPoseOn > 0.5 && position.y > 1.62 && (aLimb < 0.5 || aLimb > 4.5);
hHeadA = uHead;
#endif
if (hHead) {
  float cy = cos(hHeadA.y), sy = sin(hHeadA.y);
  objectNormal = vec3(cy * objectNormal.x + sy * objectNormal.z, objectNormal.y, -sy * objectNormal.x + cy * objectNormal.z);
  float cp = cos(hHeadA.x), sp = sin(hHeadA.x);
  objectNormal = vec3(objectNormal.x, cp * objectNormal.y - sp * objectNormal.z, sp * objectNormal.y + cp * objectNormal.z);
}
if (hBelow) {
  float c = cos(hJoint), s = sin(hJoint);
  objectNormal = vec3(objectNormal.x, c * objectNormal.y - s * objectNormal.z, s * objectNormal.y + c * objectNormal.z);
}
{
  float c = cos(hAng), s = sin(hAng);
  objectNormal = vec3(objectNormal.x, c * objectNormal.y - s * objectNormal.z, s * objectNormal.y + c * objectNormal.z);
}
vPart = aPart;
// sleeves take the jacket's colour when a jacket is worn
vec3 sleeveC = (aLimb > 2.5 && aLimb < 4.5 && hasJacket > 0.5) ? jacketC : shirtC;
// a jacket's sleeves run to the wrist: the forearm (its own part, 15) takes the jacket's colour
bool jacketArm = hasJacket > 0.5 && aPart > 14.5 && aPart < 15.5;
vPartCol = jacketArm ? jacketC : aPart < 0.5 ? sleeveC : aPart < 1.5 ? pantsC : aPart < 2.5 ? skinC : aPart < 3.5 ? hairC.rgb : aPart < 4.5 ? vec3(0.12, 0.1, 0.09)
  : aPart < 5.5 ? jacketC : aPart < 6.5 ? shirtC : aPart < 7.5 ? accentC : aPart < 8.5 ? vec3(0.04, 0.04, 0.05)
  : aPart < 9.5 ? jacketC : aPart < 10.5 ? accentC : aPart < 11.5 ? vec3(0.95, 0.95, 0.93) : aPart < 12.5 ? accentC
  : aPart < 13.5 ? jacketC : aPart < 14.5 ? vec3(0.85, 0.65, 0.25) : aPart < 15.5 ? skinC : vec3(0.78, 0.79, 0.81);
vGarbShown = aPart > 15.5 ? (hTray ? 1.0 : 0.0) : (aPart < 4.5 || aPart > 14.5) ? 1.0 : mod(floor(garb / exp2(aPart - 5.0)), 2.0);
`;

const VERT_MOVE = /* glsl */ `
#include <begin_vertex>
if (hHead) {
  vec3 q = transformed - vec3(0.0, 1.62, 0.0);
  float cy = cos(hHeadA.y), sy = sin(hHeadA.y);
  q = vec3(cy * q.x + sy * q.z, q.y, -sy * q.x + cy * q.z);
  float cp = cos(hHeadA.x), sp = sin(hHeadA.x);
  q = vec3(q.x, cp * q.y - sp * q.z, sp * q.y + cp * q.z);
  transformed = q + vec3(0.0, 1.62, 0.0);
}
if (hBelow) {
  float c = cos(hJoint), s = sin(hJoint);
  vec3 q = transformed - vec3(0.0, hJointY, 0.0);
  transformed = vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z) + vec3(0.0, hJointY, 0.0);
}
{
  float c = cos(hAng), s = sin(hAng);
  vec3 q = transformed - vec3(0.0, hPivot, 0.0);
  transformed = vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z) + vec3(0.0, hPivot, 0.0);
  transformed.y -= hSeat * 0.5;
  // short hair: the long fall at the back folds away inside the head
  if (aLimb > 4.5 && hairC.w < 0.5) transformed = vec3(0.0, 1.72, -0.02);
  // garments not worn fold away inside the body; hats and caps hide the hair's crown
  if (vGarbShown < 0.5) transformed = vec3(0.0, 1.2, 0.0);
  // a soft bob with each step
  transformed.y += abs(sin(hPh)) * 0.035 * hAmp;
}
`;

function dress(m: THREE.MeshStandardMaterial, uniforms?: Record<string, THREE.IUniform>) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = env.uTime;
    if (uniforms) Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <beginnormal_vertex>', VERT_POSE)
      .replace('#include <begin_vertex>', VERT_MOVE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPartCol;\nvarying float vPart;\nvarying float vGarbShown;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= vPartCol;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // cloth reads matte, skin and hair a touch glossier
        roughnessFactor = vPart > 15.5 ? 0.25 : (vPart > 1.5 && vPart < 3.5) || vPart > 14.5 ? 0.55 : vPart > 13.5 ? 0.3 : vPart > 6.5 && vPart < 8.5 ? 0.45 : 0.85;`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        // gold trim shines
        metalnessFactor = (vPart > 13.5 && vPart < 14.5) || vPart > 15.5 ? 0.85 : metalnessFactor;`,
      );
  };
}

/** Material for an InstancedMesh of figures dressed through instanced attributes (see `dressCrowd`). */
export function humanoidInstancedMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
  dress(m);
  return m;
}

export interface Outfit {
  shirt: THREE.Color;
  pants: THREE.Color;
  skin: THREE.Color;
  hair: THREE.Color;
  longHair: boolean;
  /** Garments worn (GARB bits), the jacket/vest colour and the accent (tie, apron, cap). */
  garb?: number;
  jacket?: THREE.Color;
  accent?: THREE.Color;
}

/** Material for one figure; returns setters for its walk cadence. */
export interface HumanoidPose {
  /** 1 to use the directed pose below, 0 for the walk cycle. */
  on: { value: number };
  /** Shoulders (x left, y right) and hips (z left, w right), radians about x (negative swings forward). */
  limbs: THREE.Vector4;
  /** Elbows (x, y) and knees (z, w). */
  joints: THREE.Vector4;
  /** Head pitch (negative looks up) and yaw. */
  head: THREE.Vector2;
}

export function humanoidMaterial(o: Outfit): { material: THREE.MeshStandardMaterial; walk: THREE.Vector2; pose: HumanoidPose } {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
  const walk = new THREE.Vector2(0, 0);
  const pose: HumanoidPose = { on: { value: 0 }, limbs: new THREE.Vector4(), joints: new THREE.Vector4(), head: new THREE.Vector2() };
  dress(m, {
    uShirt: { value: o.shirt },
    uPants: { value: o.pants },
    uSkin: { value: o.skin },
    uHair: { value: new THREE.Vector4(o.hair.r, o.hair.g, o.hair.b, o.longHair ? 1 : 0) },
    uWalk: { value: walk },
    uJacket: { value: o.jacket ?? new THREE.Color('#222') },
    uAccent: { value: o.accent ?? new THREE.Color('#800') },
    uGarb: { value: o.garb ?? 0 },
    uPoseOn: pose.on,
    uPose: { value: pose.limbs },
    uJoint: { value: pose.joints },
    uHead: { value: pose.head },
  });
  return { material: m, walk, pose };
}

export const SKIN_TONES = ['#f3d2b8', '#eac0a0', '#dba67f', '#c68863', '#a86d48', '#8d5a36', '#6b4027', '#4e2e1c'];
export const HAIR_COLORS = ['#1c1410', '#2e1e14', '#4a3020', '#6b4428', '#8a5a30', '#b88a4a', '#d8c08a', '#8a8a88', '#d0d0cc', '#3a1c14'];
export const PANTS_COLORS = ['#1e2a44', '#2a2a2e', '#3a4a6a', '#5a5040', '#4a4a50', '#6a5a44', '#2e3a2a', '#c8b898'];

/** Deterministic outfit from a seed, with an optional shirt colour (e.g. by occupation). */
export function outfitFor(seed: number, shirt?: string): Outfit {
  const r = (k: number) => {
    const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  const shirtC = shirt ? new THREE.Color(shirt).offsetHSL((r(1) - 0.5) * 0.04, (r(2) - 0.5) * 0.15, (r(3) - 0.5) * 0.12) : new THREE.Color().setHSL(r(1), 0.15 + r(2) * 0.45, 0.25 + r(3) * 0.4);
  return {
    shirt: shirtC,
    pants: new THREE.Color(PANTS_COLORS[Math.floor(r(4) * PANTS_COLORS.length)]),
    skin: new THREE.Color(SKIN_TONES[Math.floor(r(5) * SKIN_TONES.length)]),
    hair: new THREE.Color(HAIR_COLORS[Math.floor(r(6) * HAIR_COLORS.length)]),
    longHair: r(7) < 0.42,
  };
}
