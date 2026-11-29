import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { sceneDebug } from './explorerStore';

/**
 * Keeps the frame rate up on big, sharp screens. Measured on an Apple M4: the game's cost is set
 * mostly by how many pixels it draws (4K takes about three times as long per frame as 1080p).
 * So the canvas draws at most `budget` pixels, however large the window and however sharp the
 * screen; and every second the render scale steps down when frames run slower than `low` fps,
 * and back up (to the cap) when they run faster than `high`.
 */
export function AdaptiveResolution({ maxDpr, budget = 1920 * 1080 * 1.5, low = 50, high = 75 }: { maxDpr: number; budget?: number; low?: number; high?: number }) {
  const { size, setDpr } = useThree();
  const cap = Math.max(0.5, Math.min(maxDpr, Math.sqrt(budget / Math.max(1, size.width * size.height))));
  const st = useRef({ dpr: cap, frames: 0, time: 0 });
  useEffect(() => {
    st.current.dpr = cap;
    setDpr(cap);
  }, [cap, setDpr]);
  useFrame((_, dt) => {
    const s = st.current;
    s.frames++;
    s.time += Math.min(dt, 0.25);
    if (s.time < 1) return;
    const fps = s.frames / s.time;
    s.frames = 0;
    s.time = 0;
    let next = s.dpr;
    if (fps < low) next = Math.max(cap * 0.5, s.dpr * 0.85);
    else if (fps > high) next = Math.min(cap, s.dpr * 1.08);
    (sceneDebug as { dpr?: number; fps?: number }).dpr = next;
    (sceneDebug as { dpr?: number; fps?: number }).fps = fps;
    if (Math.abs(next - s.dpr) > 0.02) {
      s.dpr = next;
      setDpr(next);
    }
  });
  return null;
}
