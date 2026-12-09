import * as THREE from 'three';
import { humanoidGeometry, humanoidMaterial, type HumanoidPose, type Outfit } from '../explorer/humanoid';
import { faceTexture } from './faces';
import { type PoseAngles, poseAt } from './poses';
import type { Face, Pose } from './schema';

/**
 * A named story character: the low-poly figure posed directly (arms, legs, head), a face decal
 * on the head that turns with it, and a right-hand slot that props hang from. Poses and faces
 * are set from time, so a frame can be rendered in any order.
 */
export class ActorRig {
  readonly group = new THREE.Group();
  readonly hand = new THREE.Group();
  private pose: HumanoidPose;
  private walk: THREE.Vector2;
  private headPivot = new THREE.Group();
  private face: THREE.Mesh;
  private body: THREE.Mesh;

  constructor(outfit: Outfit, readonly name: string) {
    const { material, walk, pose } = humanoidMaterial(outfit);
    this.pose = pose;
    this.walk = walk;
    this.body = new THREE.Mesh(humanoidGeometry(false), material);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.group.add(this.body);
    // the face rides on a pivot at the neck, turned exactly as the shader turns the head
    this.headPivot.position.set(0, 1.62, 0);
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshStandardMaterial({ map: faceTexture('neutral'), transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.face.position.set(0, 0.145, 0.124);
    this.face.renderOrder = 2;
    this.headPivot.add(this.face);
    this.group.add(this.headPivot);
    this.group.add(this.hand);
    this.pose.on.value = 1;
  }

  setFace(face: Face) {
    (this.face.material as THREE.MeshStandardMaterial).map = faceTexture(face);
  }

  /** Pose the figure for time t (seconds). */
  setPose(pose: Pose, t: number, phase = 0) {
    const a = poseAt(pose, t, phase);
    this.apply(a);
  }

  apply(a: PoseAngles) {
    this.pose.on.value = a.walk > 0 ? 0 : 1;
    this.walk.set(0, a.walk);
    this.pose.limbs.set(a.shoulderL, a.shoulderR, a.hipL, a.hipR);
    this.pose.joints.set(a.elbowL, a.elbowR, a.kneeL, a.kneeR);
    this.pose.head.set(a.headPitch, a.headYaw);
    this.headPivot.rotation.set(a.headPitch, a.headYaw, 0, 'XYZ');
    if (a.walk > 0) this.headPivot.rotation.set(0, 0, 0);
    this.body.position.y = a.bob;
    // the right hand: the arm turns at the elbow, then at the shoulder
    const hand = handPosition(a.shoulderR, a.elbowR);
    this.hand.position.set(hand[0], hand[1] + a.bob, hand[2]);
    this.hand.rotation.set(a.shoulderR + a.elbowR, 0, 0);
  }
}

/** Where the right hand is for shoulder and elbow angles (the figure's own frame). */
export function handPosition(shoulder: number, elbow: number): [number, number, number] {
  const rot = (y: number, z: number, py: number, ang: number): [number, number] => {
    const qy = y - py;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return [c * qy - s * z + py, s * qy + c * z];
  };
  let [y, z] = rot(0.88, 0.015, 1.17, elbow);
  [y, z] = rot(y, z, 1.46, shoulder);
  return [0.255, y, z];
}
