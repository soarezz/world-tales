import { useRef, useState } from 'react';

interface VirtualJoystickProps {
  onVectorChange: (x: number, y: number) => void;
}

/**
 * Joystick virtual analógico pensado para toque com uma mão (e também mouse).
 */
export function VirtualJoystick({ onVectorChange }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const MAX_RADIUS = 38;

  const updateFromClientPos = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, MAX_RADIUS);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const ox = Math.cos(angle) * clampedDist;
    const oy = Math.sin(angle) * clampedDist;

    setKnob({ x: ox, y: oy, active: true });
    onVectorChange(ox / MAX_RADIUS, oy / MAX_RADIUS);
  };

  const reset = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onVectorChange(0, 0);
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Joystick de movimento"
      onPointerDown={(e) => {
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        updateFromClientPos(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromClientPos(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        reset();
      }}
      onPointerCancel={() => reset()}
      className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border-2 border-[#8e6d4e] select-none sm:h-32 sm:w-32"
      style={{
        backgroundColor: knob.active ? 'rgba(251, 244, 228, 0.56)' : 'rgba(251, 244, 228, 0.36)',
        boxShadow: 'inset 0 2px 8px rgba(59, 49, 43, 0.22), 0 6px 18px rgba(24, 34, 42, 0.2)',
      }}
    >
      {/* Guias sutis cardeais */}
      <div className="pointer-events-none h-2 w-2 rounded-full bg-[#6e5a4b]/35" />
      <div
        className="pointer-events-none absolute h-12 w-12 rounded-full border-2 border-[#6e4a2d] transition-transform duration-75 sm:h-14 sm:w-14"
        style={{
          backgroundColor: knob.active ? '#f2b74a' : '#fbf4e4',
          boxShadow: '0 3px 0 rgba(78, 56, 38, 0.42), 0 6px 12px rgba(24, 34, 42, 0.24)',
          transform: `translate(${knob.x}px, ${knob.y}px)`,
        }}
      >
        <div className="mx-auto mt-2.5 h-2 w-6 rounded-full bg-white/55 sm:mt-3" />
      </div>
    </div>
  );
}
