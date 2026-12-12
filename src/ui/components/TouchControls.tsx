import { useEffect, useRef, useState } from 'react';
import { touchInput, useExplorer } from '../../explorer/explorerStore';

/**
 * On-screen controls for touch mode. The left half of the screen is the movement stick (it
 * appears where the thumb lands), the rest is a look pad (drag to turn, pinch to zoom). Buttons
 * on the right: jump, run, the vehicle (drive / get out / metro), talk when someone is near, and
 * the camera view. Every finger is tracked by its own pointer id, so moving and looking at the same
 * time never swap or stick; all inputs are released when a finger lifts, leaves or the page hides.
 */
const STICK_R = 56;

export function TouchControls({ onInteract, vehicle }: { onInteract: () => void; vehicle: 'foot' | 'car' | 'metro' }) {
  const layer = useRef<HTMLDivElement>(null);
  const stick = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const looks = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);
  const [run, setRun] = useState(false);
  const nearbyId = useExplorer((s) => s.nearbyId);
  const talkingId = useExplorer((s) => s.talkingId);

  useEffect(() => {
    touchInput.run = run;
  }, [run]);

  // release everything when the controls go away or the page is hidden
  useEffect(() => {
    const reset = () => {
      stick.current = null;
      looks.current.clear();
      pinch.current = null;
      touchInput.moveX = touchInput.moveY = touchInput.lookDX = touchInput.lookDY = 0;
      setKnob(null);
    };
    const vis = () => document.hidden && reset();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('blur', reset);
    return () => {
      reset();
      touchInput.run = false;
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('blur', reset);
    };
  }, []);

  const down = (e: React.PointerEvent) => {
    const el = layer.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (!stick.current && x < r.width * 0.45 && y > r.height * 0.35) {
      stick.current = { id: e.pointerId, ox: x, oy: y };
      setKnob({ ox: x, oy: y, dx: 0, dy: 0 });
    } else {
      looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (looks.current.size === 2) {
        const [a, b] = [...looks.current.values()];
        pinch.current = Math.hypot(a.x - b.x, a.y - b.y);
      }
    }
    e.preventDefault();
  };

  const move = (e: React.PointerEvent) => {
    const s = stick.current;
    if (s && s.id === e.pointerId) {
      const r = layer.current!.getBoundingClientRect();
      let dx = e.clientX - r.left - s.ox;
      let dy = e.clientY - r.top - s.oy;
      const l = Math.hypot(dx, dy);
      if (l > STICK_R) {
        dx = (dx / l) * STICK_R;
        dy = (dy / l) * STICK_R;
      }
      touchInput.moveX = dx / STICK_R;
      touchInput.moveY = -dy / STICK_R;
      setKnob({ ox: s.ox, oy: s.oy, dx, dy });
      return;
    }
    const p = looks.current.get(e.pointerId);
    if (!p) return;
    if (looks.current.size >= 2 && pinch.current !== null) {
      looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...looks.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      touchInput.zoom += (pinch.current - d) * 0.05;
      pinch.current = d;
      return;
    }
    touchInput.lookDX += e.clientX - p.x;
    touchInput.lookDY += e.clientY - p.y;
    looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  const up = (e: React.PointerEvent) => {
    if (stick.current?.id === e.pointerId) {
      stick.current = null;
      touchInput.moveX = touchInput.moveY = 0;
      setKnob(null);
    }
    looks.current.delete(e.pointerId);
    if (looks.current.size < 2) pinch.current = null;
  };

  // a button: acts on press, never passes the touch on to the look pad
  const btn = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();
      fn();
    },
  });

  const carLabel = vehicle === 'car' ? 'Exit' : vehicle === 'metro' ? 'Off' : 'Car';
  return (
    <>
      <div ref={layer} className="touch-layer" data-testid="touch-layer" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}>
        {knob && (
          <div className="touch-stick" style={{ left: knob.ox - STICK_R, top: knob.oy - STICK_R, width: STICK_R * 2, height: STICK_R * 2 }}>
            <div className="touch-knob" style={{ transform: `translate(${knob.dx}px, ${knob.dy}px)` }} />
          </div>
        )}
        {!knob && <div className="touch-hint">move</div>}
      </div>
      <div className="touch-buttons">
        {(nearbyId || talkingId) && (
          <button className="touch-btn talk" {...btn(onInteract)} data-testid="touch-talk">
            {talkingId ? 'Close' : 'Talk'}
          </button>
        )}
        <button className="touch-btn" {...btn(() => useExplorer.getState().toggleView())}>
          View
        </button>
        <button className="touch-btn" {...btn(() => (touchInput.vehicle = true))} data-testid="touch-car">
          {carLabel}
        </button>
        <button className={`touch-btn${run ? ' on' : ''}`} {...btn(() => setRun((v) => !v))} data-testid="touch-run">
          Run
        </button>
        <button className="touch-btn jump" {...btn(() => (touchInput.jump = true))} data-testid="touch-jump">
          Jump
        </button>
      </div>
    </>
  );
}
