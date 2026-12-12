import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useApp } from '../state/store';
import { playerCommands, playerState, sceneDebug, touchInput, useExplorer } from './explorerStore';
import { carMaterial, sharedCarGeometry } from './carModels';
import { CAR, type CarState, type MetroRide, boardAt, stationExit, stationNear, stepCar, trainAt } from './vehicle';
import { resolveCollisionsGrid, type ColliderGrid, type Layout } from './layout';
import { humanoidGeometry, humanoidMaterial } from './humanoid';
import type { TerrainData } from './terrain';

const WALK = 7;
const RUN = 18;
const GRAVITY = 30;
const JUMP = 11;

/**
 * Third/first-person controller. WASD relative to camera yaw, Shift to run,
 * Space to jump. Mouse: pointer-lock look (click the view) or drag to orbit.
 * Ground following samples the heightfield; buildings push the player out.
 */
// the traveller: a pale explorer suit, darker trousers and boots
const suitFigure = humanoidMaterial({ shirt: new THREE.Color('#e4ecf6'), pants: new THREE.Color('#5a6a82'), skin: new THREE.Color('#d8a67e'), hair: new THREE.Color('#2a1c14'), longHair: false });

export function Player({ t, layout, colliders, onInteract, spawnKey, surface, blocked }: { t: TerrainData; layout: Layout; colliders: ColliderGrid; onInteract: () => void; spawnKey: string; surface?: (x: number, z: number, y: number) => number | null; blocked?: (x: number, z: number, y: number) => boolean }) {
  // getting about: on foot, in a car (F), or on the metro (F at a station)
  const veh = useRef<{ mode: 'foot' | 'car' | 'metro'; car: CarState; ride: MetroRide | null; press: boolean }>({ mode: 'foot', car: { x: 0, z: 0, yaw: 0, speed: 0 }, ride: null, press: false });
  const carRef = useRef<THREE.Group>(null);
  const { camera, gl } = useThree();
  const body = useRef<THREE.Group>(null);
  const keys = useRef<Record<string, boolean>>({});
  const st = useRef({ x: layout.spawn.x, z: layout.spawn.z, y: 0, vy: 0, yaw: Math.PI, pitch: 0.32, dist: 13, grounded: true });
  const sens = useApp((s) => s.settings.mouseSensitivity);
  const invert = useApp((s) => s.settings.invertY);
  const touch = useApp((s) => s.settings.inputMode === 'touch');
  const touchSens = useApp((s) => s.settings.touchSensitivity);
  const firstPerson = useExplorer((s) => s.firstPerson);
  const talking = useExplorer((s) => s.talkingId);
  const dragging = useRef(false);

  useEffect(() => {
    const s = st.current;
    s.x = layout.spawn.x;
    s.z = layout.spawn.z;
    s.y = t.height(s.x, s.z);
    s.vy = 0;
    s.yaw = Math.PI;
  }, [spawnKey, layout, t]);

  useEffect(() => {
    const el = gl.domElement;
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      keys.current[e.code] = true;
      if (e.code === 'KeyE') onInteract();
      if (e.code === 'KeyV') useExplorer.getState().toggleView();
      if (e.code === 'KeyF' && !e.repeat) veh.current.press = true;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => (keys.current[e.code] = false);
    const blur = () => (keys.current = {});
    const look = (dx: number, dy: number) => {
      const s = st.current;
      s.yaw -= dx * 0.0025 * sens;
      s.pitch = THREE.MathUtils.clamp(s.pitch + dy * 0.0022 * sens * (invert ? -1 : 1), -0.6, 1.25);
    };
    const move = (e: MouseEvent) => {
      if (document.pointerLockElement === el) look(e.movementX, e.movementY);
      else if (dragging.current) look(e.movementX, e.movementY);
    };
    const mdown = (e: MouseEvent) => {
      if (e.button === 2 || e.button === 0) dragging.current = true;
    };
    const mup = () => (dragging.current = false);
    const click = () => {
      if (useExplorer.getState().talkingId) return;
      if (document.pointerLockElement !== el) el.requestPointerLock?.()?.catch?.(() => undefined);
    };
    const wheel = (e: WheelEvent) => {
      st.current.dist = THREE.MathUtils.clamp(st.current.dist + e.deltaY * 0.01, 4, 60);
    };
    const lockChange = () => useExplorer.getState().setLocked(document.pointerLockElement === el);
    const ctx = (e: MouseEvent) => e.preventDefault();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    el.addEventListener('contextmenu', ctx);
    // touch mode: the on-screen controls drive everything; no pointer lock, and the mouse events a
    // browser makes up from taps never turn the camera
    if (touch)
      return () => {
        window.removeEventListener('keydown', down);
        window.removeEventListener('keyup', up);
        window.removeEventListener('blur', blur);
        el.removeEventListener('contextmenu', ctx);
      };
    window.addEventListener('mousemove', move);
    el.addEventListener('mousedown', mdown);
    window.addEventListener('mouseup', mup);
    el.addEventListener('dblclick', click);
    el.addEventListener('wheel', wheel, { passive: true });
    document.addEventListener('pointerlockchange', lockChange);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      window.removeEventListener('mousemove', move);
      el.removeEventListener('mousedown', mdown);
      window.removeEventListener('mouseup', mup);
      el.removeEventListener('dblclick', click);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('contextmenu', ctx);
      document.removeEventListener('pointerlockchange', lockChange);
      if (document.pointerLockElement === el) document.exitPointerLock();
    };
  }, [gl, onInteract, sens, invert, touch]);

  const tmp = useRef(new THREE.Vector3());
  const clockRef = useRef(0);
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.12);
    clockRef.current = clock.elapsedTime;
    const s = st.current;
    const k = keys.current;
    const frozen = !!talking;
    // touch: look drag, zoom and the vehicle button
    const ti = touchInput;
    if (touch) {
      if (ti.lookDX || ti.lookDY) {
        s.yaw -= ti.lookDX * 0.005 * touchSens;
        s.pitch = THREE.MathUtils.clamp(s.pitch + ti.lookDY * 0.004 * touchSens * (invert ? -1 : 1), -0.6, 1.25);
        ti.lookDX = 0;
        ti.lookDY = 0;
      }
      if (ti.zoom) {
        s.dist = THREE.MathUtils.clamp(s.dist + ti.zoom, 4, 60);
        ti.zoom = 0;
      }
      if (ti.vehicle) {
        veh.current.press = true;
        ti.vehicle = false;
      }
    }
    const tx = touch ? ti.moveX : 0;
    const ty = touch ? ti.moveY : 0;
    if (playerCommands.teleport) {
      s.x = playerCommands.teleport.x;
      s.z = playerCommands.teleport.z;
      if (playerCommands.teleport.yaw !== undefined) s.yaw = playerCommands.teleport.yaw;
      const top = playerCommands.teleport.top && surface ? surface(s.x, s.z, 1e6) : null;
      s.y = top ?? t.height(s.x, s.z);
      s.vy = 0;
      playerCommands.teleport = null;
    }
    if (playerCommands.view) {
      if (playerCommands.view.pitch !== undefined) s.pitch = playerCommands.view.pitch;
      if (playerCommands.view.dist !== undefined) s.dist = playerCommands.view.dist;
      playerCommands.view = null;
    }
    // ── vehicles: F gets into a car (or, at a metro station, onto the platform for the next
    // train) and F again gets out (off the train at its next stop)
    const v = veh.current;
    const clockT = (sceneDebug as { flightTime?: number }).flightTime ?? clockRef.current;
    if (v.press && !frozen) {
      v.press = false;
      if (v.mode === 'foot') {
        const st = layout.features ? stationNear(layout.features, s.x, s.z) : null;
        if (st !== null && layout.features) {
          v.mode = 'metro';
          v.ride = boardAt(layout.features, st, clockT);
        } else {
          v.mode = 'car';
          v.car = { x: s.x, z: s.z, yaw: s.yaw, speed: 0 };
        }
      } else if (v.mode === 'car') {
        v.mode = 'foot';
        // step out beside the car
        const [ex, ez] = resolveCollisionsGrid(colliders, v.car.x + Math.cos(v.car.yaw) * 2.4, v.car.z - Math.sin(v.car.yaw) * 2.4, 0.7, s.y);
        s.x = ex;
        s.z = ez;
      } else if (v.ride) {
        if (v.ride.waiting) {
          v.mode = 'foot';
          v.ride = null;
        } else v.ride.alight = true;
      }
    }
    playerState.vehicle = v.mode;
    if (v.mode === 'car') {
      const thr = frozen ? 0 : THREE.MathUtils.clamp((k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + ty, -1, 1);
      const steer = frozen ? 0 : THREE.MathUtils.clamp((k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0) - tx, -1, 1);
      v.car = stepCar(v.car, { throttle: thr, steer, boost: !!(k.ShiftLeft || k.ShiftRight) || (touch && ti.run) }, dt, (x, z) => {
        const lim = t.size * 0.48;
        const [rx, rz] = resolveCollisionsGrid(colliders, THREE.MathUtils.clamp(x, -lim, lim), THREE.MathUtils.clamp(z, -lim, lim), CAR.radius, s.y);
        return [rx, rz];
      });
      s.x = v.car.x;
      s.z = v.car.z;
      s.yaw += (v.car.yaw - s.yaw) * Math.min(1, dt * 4);
      const deck = surface ? surface(s.x, s.z, s.y + 0.6) : null;
      s.y = Math.max(t.height(s.x, s.z), deck ?? -Infinity);
      s.vy = 0;
      s.grounded = true;
    } else if (v.mode === 'metro' && v.ride && layout.features) {
      const f = layout.features;
      const at = trainAt(f, v.ride, clockT, t.flatHeight);
      if (v.ride.waiting) {
        // on the platform: the train pulls in, you step aboard
        const sx = f.metro.stations[v.ride.station];
        if (at.station === v.ride.station) v.ride.waiting = false;
        s.x = sx + 3;
        s.z = f.metro.z + (v.ride.train === 0 ? -3.6 : 3.6);
        s.y = t.flatHeight + 6.05;
      } else {
        if (v.ride.alight && at.station !== null) {
          const ex = stationExit(f, at.station);
          v.mode = 'foot';
          v.ride = null;
          s.x = ex.x;
          s.z = ex.z;
          s.y = t.height(ex.x, ex.z);
        } else {
          // aboard, in the second car
          s.x = at.pose.x + Math.sin(at.pose.yaw) * -14;
          s.z = at.pose.z;
          s.y = at.pose.y + 0.3;
          s.yaw += (at.pose.yaw - s.yaw) * Math.min(1, dt * 2);
        }
      }
      s.vy = 0;
      s.grounded = true;
    }
    if (carRef.current) {
      carRef.current.visible = v.mode === 'car';
      carRef.current.position.set(v.car.x, s.y, v.car.z);
      carRef.current.rotation.y = v.car.yaw;
    }
    let fx = 0,
      fz = 0;
    if (!frozen && v.mode === 'foot') {
      if (k.KeyW || k.ArrowUp) fz += 1;
      if (k.KeyS || k.ArrowDown) fz -= 1;
      if (k.KeyA || k.ArrowLeft) fx += 1;
      if (k.KeyD || k.ArrowRight) fx -= 1;
      if (k.KeyQ) s.yaw += dt * 1.8;
      // the joystick: direction, and how far it is pushed sets the pace
      fx -= tx;
      fz += ty;
    }
    const push = Math.min(1, Math.hypot(fx, fz));
    const len = push > 0.12 ? Math.hypot(fx, fz) : 0;
    const speed = (k.ShiftLeft || k.ShiftRight || (touch && ti.run) ? RUN : WALK) * (touch && !(k.KeyW || k.KeyA || k.KeyS || k.KeyD || k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight) ? Math.max(0.35, push) : 1);
    if (len > 0) {
      const sin = Math.sin(s.yaw);
      const cos = Math.cos(s.yaw);
      // forward is the camera's facing direction (+yaw)
      const vx = ((fz * sin + fx * cos) / len) * speed;
      const vz = ((fz * cos - fx * sin) / len) * speed;
      let nx = s.x + vx * dt;
      let nz = s.z + vz * dt;
      // steep slopes and deep water slow the player
      const slope = t.slope(nx, nz);
      if (slope > 1.2) {
        nx = s.x + vx * dt * 0.2;
        nz = s.z + vz * dt * 0.2;
      }
      [nx, nz] = resolveCollisionsGrid(colliders, nx, nz, 0.7, s.y);
      // highway decks: the barriers keep you from stepping off an elevated road
      if (surface) {
        const here = surface(s.x, s.z, s.y + 0.05);
        if (here !== null && s.y - here < 0.6) {
          const offDeck = (x: number, z: number) => (surface(x, z, s.y + 0.05) === null && s.y - t.height(x, z) > 1.2) || !!blocked?.(x, z, s.y);
          if (offDeck(nx, nz)) {
            if (!offDeck(nx, s.z)) nz = s.z;
            else if (!offDeck(s.x, nz)) nx = s.x;
            else {
              nx = s.x;
              nz = s.z;
            }
          }
        }
      }
      // floating platforms: refuse steps over the edge, sliding along it instead
      if (t.walkable && !t.walkable(nx, nz)) {
        if (t.walkable(nx, s.z)) nz = s.z;
        else if (t.walkable(s.x, nz)) nx = s.x;
        else {
          nx = s.x;
          nz = s.z;
        }
      }
      const lim = t.size * 0.48;
      s.x = THREE.MathUtils.clamp(nx, -lim, lim);
      s.z = THREE.MathUtils.clamp(nz, -lim, lim);
    }
    const deck = surface && v.mode === 'foot' ? surface(s.x, s.z, s.y + 0.05) : null;
    const ground = v.mode !== 'foot' ? s.y : Math.max(t.height(s.x, s.z), deck ?? -Infinity, t.waterLevel !== null ? (t.look.frozen ? t.waterLevel + 0.05 : t.waterLevel - 1.2) : -Infinity);
    const jump = k.Space || (touch && ti.jump);
    if (touch) ti.jump = false;
    if (s.grounded && jump && !frozen) {
      s.vy = JUMP;
      s.grounded = false;
    }
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= ground) {
      s.y = ground;
      s.vy = 0;
      s.grounded = true;
    }
    playerState.x = s.x;
    playerState.y = s.y;
    playerState.z = s.z;
    playerState.yaw = s.yaw;
    playerState.speed = len > 0 ? speed : 0;
    suitFigure.walk.y = len > 0 && s.grounded ? (speed > 10 ? 15 : 10) : 0;
    if (body.current) {
      body.current.position.set(s.x, s.y, s.z);
      body.current.rotation.y = s.yaw;
      body.current.visible = !firstPerson && v.mode === 'foot';
    }
    // camera
    const head = tmp.current.set(s.x, s.y + 1.8, s.z);
    const photo = playerCommands.photo;
    if (photo) {
      camera.position.set(...photo.pos);
      camera.lookAt(...photo.target);
      const pc = camera as THREE.PerspectiveCamera;
      const fov = photo.fov ?? 50;
      if (pc.fov !== fov) {
        pc.fov = fov;
        pc.updateProjectionMatrix();
      }
    } else if (v.mode !== 'foot') {
      // driving or riding: a chase camera behind and above, looking ahead
      // (the metro runs under the spine expressway's deck: its camera stays low, beside the train)
      const back = v.mode === 'car' ? 11 + Math.abs(v.car.speed) * 0.12 : 16;
      const up = v.mode === 'car' ? 4 : 2.2;
      const cx = s.x - Math.sin(s.yaw) * back;
      const cz = s.z - Math.cos(s.yaw) * back;
      const cy = Math.max(s.y + up, t.height(cx, cz) + 1.5);
      camera.position.x += (cx - camera.position.x) * Math.min(1, dt * 6);
      camera.position.y += (cy - camera.position.y) * Math.min(1, dt * 6);
      camera.position.z += (cz - camera.position.z) * Math.min(1, dt * 6);
      camera.lookAt(s.x + Math.sin(s.yaw) * 8, s.y + 1.5, s.z + Math.cos(s.yaw) * 8);
    } else if (firstPerson) {
      camera.position.copy(head);
      const tx = s.x + Math.sin(s.yaw) * Math.cos(s.pitch - 0.25);
      const tz = s.z + Math.cos(s.yaw) * Math.cos(s.pitch - 0.25);
      camera.lookAt(tx, s.y + 1.8 - Math.sin(s.pitch - 0.25), tz);
    } else {
      const d = s.dist;
      const cx = s.x - Math.sin(s.yaw) * Math.cos(s.pitch) * d;
      const cz = s.z - Math.cos(s.yaw) * Math.cos(s.pitch) * d;
      let cy = s.y + 1.8 + Math.sin(s.pitch) * d;
      const minY = Math.max(t.height(cx, cz), surface ? surface(cx, cz, s.y + 2) ?? -Infinity : -Infinity) + 1.2;
      if (cy < minY) cy = minY;
      // gentle smoothing
      camera.position.x += (cx - camera.position.x) * Math.min(1, dt * 12);
      camera.position.y += (cy - camera.position.y) * Math.min(1, dt * 12);
      camera.position.z += (cz - camera.position.z) * Math.min(1, dt * 12);
      camera.lookAt(head.x + Math.sin(s.yaw) * 3, head.y + 1.2, head.z + Math.cos(s.yaw) * 3);
    }
  });

  return (
    <>
    <group ref={carRef} visible={false}>
      <PlayerCar />
    </group>
    <group ref={body}>
      <mesh geometry={humanoidGeometry()} material={suitFigure.material} castShadow scale={1.08} />
      {/* glowing visor across the eyes and a small pack on the back */}
      <mesh position={[0, 1.905, 0.105]}>
        <boxGeometry args={[0.2, 0.045, 0.04]} />
        <meshStandardMaterial color="#000" emissive="#6fd6ff" emissiveIntensity={2.2} />
      </mesh>
      <mesh position={[0, 1.36, -0.16]} castShadow>
        <boxGeometry args={[0.3, 0.38, 0.14]} />
        <meshStandardMaterial color="#8a96a8" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0, 1.36, -0.235]}>
        <boxGeometry args={[0.18, 0.04, 0.01]} />
        <meshBasicMaterial color="#6fd6ff" toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[0.8, 0.95, 32]} />
        <meshBasicMaterial color="#6fd6ff" transparent opacity={0.55} />
      </mesh>
    </group>
    </>
  );
}

/** The player's car: a silver grand tourer (the full model, see carModels), front along +z. */
function PlayerCar() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(sharedCarGeometry('gt', 1).body, carMaterial(), 1);
    m.setMatrixAt(0, new THREE.Matrix4());
    m.setColorAt(0, new THREE.Color('#c4c8ce'));
    m.castShadow = true;
    m.frustumCulled = false;
    return m;
  }, []);
  useEffect(() => () => {
    mesh.dispose();
    (mesh.material as THREE.Material).dispose();
  }, [mesh]);
  return <primitive object={mesh} />;
}
