import type { InputMode } from '../../state/settings';
import { useApp } from '../../state/store';

/**
 * Asked once, before anything else: how the explorer will be played. The choice is never guessed
 * from the device (laptops with touch screens, tablets with keyboards), and it can be changed in
 * Settings at any time. Touch play also starts on low graphics, which phones can keep smooth.
 */
export function ControlChooser({ onDone }: { onDone?: () => void }) {
  const update = useApp((s) => s.updateSettings);
  const pick = (mode: InputMode) => {
    update(mode === 'touch' ? { inputMode: mode, quality: 'low' } : { inputMode: mode });
    onDone?.();
  };
  return (
    <div className="control-chooser" data-testid="control-chooser">
      <div className="control-card panel">
        <div className="eyebrow">Before you start</div>
        <h2>How are you playing?</h2>
        <div className="control-options">
          <button className="btn control-option" onClick={() => pick('desktop')} data-testid="choose-desktop">
            <span className="control-icon">⌨️🖱️</span>
            <b>Keyboard & mouse</b>
            <span className="muted">WASD to move, mouse to look, keys for actions</span>
          </button>
          <button className="btn control-option" onClick={() => pick('touch')} data-testid="choose-touch">
            <span className="control-icon">👆📱</span>
            <b>Touch screen</b>
            <span className="muted">On-screen stick and buttons, drag to look, pinch to zoom</span>
          </button>
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          You can switch at any time in Settings.
        </div>
      </div>
    </div>
  );
}
