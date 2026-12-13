import { useRef, useState } from 'react';
import { Car, Hand, ArrowUp, Zap } from 'lucide-react';
import type { PlayerInputState } from '../3d/PlayerAndCamera';

interface MobileControlsProps {
  inputRef: React.MutableRefObject<PlayerInputState>;
  inVehicle: boolean;
  canInteract: boolean;
  onJump: () => void;
  onToggleVehicle: () => void;
  onInteract: () => void;
}

export function MobileControls({
  inputRef,
  inVehicle,
  canInteract,
  onJump,
  onToggleVehicle,
  onInteract,
}: MobileControlsProps) {
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const [sprintOn, setSprintOn] = useState(false);
  const joyRef = useRef<HTMLDivElement>(null);
  const camTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const joyTouchId = useRef<number | null>(null);

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnobPos({ x: kx, y: ky });
    inputRef.current.moveX = kx / maxR;
    inputRef.current.moveY = -ky / maxR;
  };

  const resetJoystick = () => {
    joyTouchId.current = null;
    setKnobPos({ x: 0, y: 0 });
    inputRef.current.moveX = 0;
    inputRef.current.moveY = 0;
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Left Virtual Joystick */}
      <div
        ref={joyRef}
        className="pointer-events-auto fixed bottom-24 left-5 w-28 h-28 rounded-full bg-slate-950/65 border border-cyan-400/35 flex items-center justify-center touch-none"
        onTouchStart={(e) => {
          const t = e.changedTouches[0];
          joyTouchId.current = t.identifier;
          updateJoystick(t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === joyTouchId.current) {
              updateJoystick(t.clientX, t.clientY);
            }
          }
        }}
        onTouchEnd={resetJoystick}
        onTouchCancel={resetJoystick}
      >
        <div
          className="w-11 h-11 rounded-full bg-cyan-400/80 border border-white/50 shadow-lg"
          style={{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)` }}
        />
      </div>

      {/* Right Camera Swipe Pad */}
      <div
        className="pointer-events-auto fixed right-0 top-20 bottom-36 w-1/2 touch-none"
        onTouchStart={(e) => {
          const t = e.changedTouches[0];
          camTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
        }}
        onTouchMove={(e) => {
          if (!camTouchRef.current) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === camTouchRef.current.id) {
              const dx = t.clientX - camTouchRef.current.x;
              const dy = t.clientY - camTouchRef.current.y;
              camTouchRef.current.x = t.clientX;
              camTouchRef.current.y = t.clientY;
              inputRef.current.cameraYaw -= dx * 0.008;
              inputRef.current.cameraPitch = Math.max(
                0.15,
                Math.min(1.15, inputRef.current.cameraPitch + dy * 0.006),
              );
            }
          }
        }}
        onTouchEnd={() => {
          camTouchRef.current = null;
        }}
      />

      {/* Right Action Buttons */}
      <div className="pointer-events-auto fixed bottom-24 right-5 flex flex-col gap-3 items-end">
        {canInteract && (
          <button
            onClick={onInteract}
            className="w-14 h-14 rounded-full bg-fuchsia-500 text-slate-950 font-semibold flex items-center justify-center shadow-lg border border-white/30"
            aria-label="Interact"
          >
            <Hand className="w-6 h-6" />
          </button>
        )}

        <div className="flex items-center gap-3">
          <button
            onClick={onToggleVehicle}
            className="w-12 h-12 rounded-full bg-slate-950/85 border border-cyan-400/40 text-cyan-300 flex items-center justify-center"
            aria-label={inVehicle ? 'Exit Vehicle' : 'Enter Vehicle'}
          >
            <Car className="w-5 h-5" />
          </button>

          {!inVehicle && (
            <>
              <button
                onClick={() => {
                  const next = !sprintOn;
                  setSprintOn(next);
                  inputRef.current.sprint = next;
                }}
                className={`w-12 h-12 rounded-full border flex items-center justify-center ${
                  sprintOn
                    ? 'bg-cyan-400 text-slate-950 border-white'
                    : 'bg-slate-950/85 text-slate-200 border-white/20'
                }`}
                aria-label="Sprint"
              >
                <Zap className="w-5 h-5" />
              </button>
              <button
                onClick={onJump}
                className="w-14 h-14 rounded-full bg-cyan-400/90 text-slate-950 flex items-center justify-center shadow-lg border border-white/30"
                aria-label="Jump"
              >
                <ArrowUp className="w-6 h-6" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
