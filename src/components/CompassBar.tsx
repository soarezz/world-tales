import { computeCompassAngle } from '../game/rules';
import type { CompassMarker } from '../game/types';

interface CompassBarProps {
  playerX: number;
  playerZ: number;
  cameraYaw: number;
  markers: CompassMarker[];
}

const CARDINALS: Array<{ label: string; worldYaw: number }> = [
  { label: 'N', worldYaw: 0 },
  { label: 'O', worldYaw: Math.PI / 2 },
  { label: 'S', worldYaw: Math.PI },
  { label: 'L', worldYaw: -Math.PI / 2 },
];

const FOV_HALF_RAD = Math.PI * 0.56;

export function CompassBar({ playerX, playerZ, cameraYaw, markers }: CompassBarProps) {
  const angleToPercent = (angle: number): number | null => {
    let diff = angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > FOV_HALF_RAD) return null;
    return 50 - (diff / FOV_HALF_RAD) * 46;
  };

  return (
    <div
      aria-label="Bússola"
      className="pointer-events-none relative mx-auto hidden h-10 w-56 items-center overflow-hidden rounded-full border-2 border-[#8e6d4e] sm:flex md:w-72"
      style={{
        backgroundColor: 'rgba(251, 244, 228, 0.92)',
        boxShadow: '0 3px 0 rgba(78, 56, 38, 0.3), 0 6px 14px rgba(24, 34, 42, 0.16)',
      }}
    >
      {/* Ponteiro central */}
      <div
        className="absolute top-0 left-1/2 h-1.5 w-0.5 -translate-x-1/2 bg-[#8e6d4e]"
        aria-hidden="true"
      />

      {/* Linha guia sutil separando pontos cardeais e marcadores */}
      <div
        className="pointer-events-none absolute right-3 left-3 top-[55%] h-px bg-[#8e6d4e]/25"
        aria-hidden="true"
      />

      {/* Pontos cardeais (faixa superior) */}
      {CARDINALS.map((c) => {
        const pct = angleToPercent(c.worldYaw - cameraYaw);
        if (pct === null) return null;
        return (
          <span
            key={c.label}
            className="font-display absolute top-[30%] z-10 -translate-x-1/2 -translate-y-1/2 text-[11px] font-black leading-none"
            style={{
              left: `${pct}%`,
              color: c.label === 'N' ? '#c85b35' : '#6e5a4b',
            }}
          >
            {c.label}
          </span>
        );
      })}

      {/* Marcadores de portões, chave e farol (faixa inferior) */}
      {markers.map((m) => {
        const ang = computeCompassAngle(playerX, playerZ, m.x, m.z, cameraYaw);
        const pct = angleToPercent(ang);
        if (pct === null) return null;
        const dist = Math.hypot(m.x - playerX, m.z - playerZ);
        if (dist < 4 && m.kind !== 'landmark') return null;

        return (
          <span
            key={m.id}
            title={m.label}
            className="absolute top-[74%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-[#3b312b]"
            style={{
              left: `${pct}%`,
              backgroundColor: m.color,
            }}
          />
        );
      })}
    </div>
  );
}
