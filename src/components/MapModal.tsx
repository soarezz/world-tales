import { useMemo } from 'react';
import { Lock, Unlock, KeyRound, Compass, X } from 'lucide-react';
import type { HudSnapshot, IslandDefinition } from '../game/types';

interface MapModalProps {
  island: IslandDefinition;
  snapshot: HudSnapshot;
  onClose: () => void;
}

const MAP_SIZE = 320;
const WORLD_SPAN = 114; // -57 .. +57

function worldToSvg(x: number, z: number): { sx: number; sy: number } {
  const sx = MAP_SIZE / 2 + (x / WORLD_SPAN) * MAP_SIZE;
  const sy = MAP_SIZE / 2 + (z / WORLD_SPAN) * MAP_SIZE;
  return { sx, sy };
}

/**
 * Mapa top-down em estilo pergaminho gerado a partir da geometria real da ilha.
 */
export function MapModal({ island, snapshot, onClose }: MapModalProps) {
  // Gera silhueta costeira e áreas em SVG usando groundHeightAt real
  const coastPath = useMemo(() => {
    const pts: string[] = [];
    const steps = 64;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      let r = island.radius + 4;
      while (r > 12) {
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (island.groundHeightAt(x, z) >= 0.05) break;
        r -= 1.2;
      }
      const { sx, sy } = worldToSvg(Math.cos(a) * r, Math.sin(a) * r);
      pts.push(`${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    pts.push('Z');
    return pts.join(' ');
  }, [island]);

  const beachPath = useMemo(() => {
    const pTop = worldToSvg(-38, -2);
    const pTopCurve = worldToSvg(-14, 1);
    const pMidCtrl = worldToSvg(-9, 14);
    const pBotCurve = worldToSvg(-17, 29);
    const pBot = worldToSvg(-42, 30);
    return `M${pTop.sx.toFixed(1)},${pTop.sy.toFixed(1)} Q${worldToSvg(-24, -4).sx.toFixed(1)},${worldToSvg(-24, -4).sy.toFixed(1)} ${pTopCurve.sx.toFixed(1)},${pTopCurve.sy.toFixed(1)} Q${pMidCtrl.sx.toFixed(1)},${pMidCtrl.sy.toFixed(1)} ${pBotCurve.sx.toFixed(1)},${pBotCurve.sy.toFixed(1)} Q${worldToSvg(-28, 34).sx.toFixed(1)},${worldToSvg(-28, 34).sy.toFixed(1)} ${pBot.sx.toFixed(1)},${pBot.sy.toFixed(1)} Z`;
  }, []);

  const regionLabelOffsets: Record<string, { x: number; z: number; lines?: string[]; size?: number }> = {
    bosque: { x: 18, z: 18, size: 9.2 },
    praia: { x: -23, z: 4.5, lines: ['Praia das', 'Conchas'], size: 8.6 },
    ruinas: { x: 0, z: -12, size: 9.2 },
    pico: { x: 0, z: -34.5, size: 9.2 },
  };

  const playerPos = worldToSvg(snapshot.playerCoords.x, snapshot.playerCoords.z);
  const playerDeg = (snapshot.playerYaw * 180) / Math.PI;
  const unlockedSet = new Set(snapshot.unlockedGates);
  const hasSolarKey = snapshot.inventory.keys.includes('chave_solar');

  const unlockedRegionCount = island.regions.filter(
    (r) => !r.initiallyLocked || (r.unlockedByGateId && unlockedSet.has(r.unlockedByGateId)),
  ).length;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(22, 34, 42, 0.52)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Mapa da ilha"
      onClick={onClose}
    >
      <div
        className="hud-card max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f3e5c7]">
              <Compass className="h-5 w-5 text-[#7a5236]" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-black leading-none text-[#3b312b]">
                {island.name}
              </h2>
              <p className="mt-0.5 text-xs font-bold text-[#6e5a4b]">
                Áreas abertas: <span className="tabular-nums text-[#3b312b]">{unlockedRegionCount}/{island.regions.length}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar mapa"
            className="hud-button-secondary flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cartão SVG do mapa */}
        <div className="relative overflow-hidden rounded-2xl border-2 border-[#8e6d4e] bg-[#45a8b8]">
          <svg
            viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
            className="mx-auto block h-auto w-full max-w-[340px]"
            role="img"
            aria-label="Mapa ilustrado da Ilha Bruma"
          >
            <defs>
              <clipPath id="islandClip">
                <path d={coastPath} />
              </clipPath>
            </defs>

            {/* Anéis d'água suaves */}
            <path d={coastPath} fill="none" stroke="#8ad9e2" strokeWidth="10" opacity="0.55" />

            {/* Corpo da ilha */}
            <path d={coastPath} fill="#5fb356" stroke="#c8ad79" strokeWidth="6" />

            {/* Áreas coloridas recortadas pela costa */}
            <g clipPath="url(#islandClip)">
              {/* Praia oeste */}
              <path d={beachPath} fill="#e6c681" opacity="0.82" />
              {/* Ruínas do Sol */}
              <ellipse
                cx={worldToSvg(0, -12.5).sx}
                cy={worldToSvg(0, -12.5).sy}
                rx={(19 / WORLD_SPAN) * MAP_SIZE}
                ry={(11.5 / WORLD_SPAN) * MAP_SIZE}
                fill={unlockedSet.has('gate_ruinas') ? '#a9ba74' : '#9c9580'}
                opacity="0.74"
              />
              {/* Pico da Bruma */}
              <ellipse
                cx={worldToSvg(0, -34).sx}
                cy={worldToSvg(0, -34).sy}
                rx={(16 / WORLD_SPAN) * MAP_SIZE}
                ry={(13 / WORLD_SPAN) * MAP_SIZE}
                fill={unlockedSet.has('gate_pico') ? '#8798cc' : '#7682a6'}
                opacity="0.78"
              />
            </g>

            {/* Trilhas conectando as áreas */}
            <path
              d={`M${worldToSvg(0, 14).sx},${worldToSvg(0, 14).sy} L${worldToSvg(0, -34).sx},${worldToSvg(0, -34).sy}`}
              stroke="#c79e65"
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d={`M${worldToSvg(0, 10.5).sx},${worldToSvg(0, 10.5).sy} L${worldToSvg(-27, 13.5).sx},${worldToSvg(-27, 13.5).sy}`}
              stroke="#d9b578"
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* Rosa dos ventos compacta */}
            <g transform="translate(288 30)">
              <circle r="15" fill="#fbf4e4" stroke="#8e6d4e" strokeWidth="1.5" />
              <text
                y="4"
                textAnchor="middle"
                fontSize="12"
                fontWeight="900"
                fill="#c85b35"
              >
                N
              </text>
            </g>

            {/* Portões */}
            {island.gates.map((g) => {
              const p = worldToSvg(g.x, g.z);
              const isOpen = unlockedSet.has(g.id);
              return (
                <g key={g.id} transform={`translate(${p.sx} ${p.sy})`}>
                  <rect
                    x="-11"
                    y="-5"
                    width="22"
                    height="10"
                    rx="3"
                    fill={isOpen ? '#58b358' : g.accentColor}
                    stroke="#3b312b"
                    strokeWidth="2"
                  />
                  {!isOpen && (
                    <circle r="2.2" fill="#3b312b" />
                  )}
                </g>
              );
            })}

            {/* Chave Solar (visível como marcador dourado até ser coletada) */}
            {!hasSolarKey && (
              <g
                transform={`translate(${worldToSvg(-27, 13.5).sx} ${worldToSvg(-27, 13.5).sy})`}
              >
                <polygon
                  points="0,-9 8,0 0,9 -8,0"
                  fill="#ffd24c"
                  stroke="#5b3e1b"
                  strokeWidth="2"
                />
                <text y="3.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#3b2814">
                  ?
                </text>
              </g>
            )}

            {/* Rótulos das regiões */}
            {island.regions.map((r) => {
              const cfg = regionLabelOffsets[r.id];
              const pos = worldToSvg(cfg?.x ?? r.center.x, cfg?.z ?? r.center.z);
              const fontSize = cfg?.size ?? 9.2;
              if (cfg?.lines) {
                return (
                  <text
                    key={r.id}
                    x={pos.sx}
                    y={pos.sy}
                    textAnchor="middle"
                    fontSize={fontSize}
                    fontWeight="900"
                    fill="#fbf4e4"
                    stroke="#3b2b1f"
                    strokeWidth="3.2"
                    paintOrder="stroke fill"
                  >
                    {cfg.lines.map((line, i) => (
                      <tspan key={line} x={pos.sx} dy={i === 0 ? 0 : fontSize + 1.5}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                );
              }
              return (
                <text
                  key={r.id}
                  x={pos.sx}
                  y={pos.sy}
                  textAnchor="middle"
                  fontSize={fontSize}
                  fontWeight="900"
                  fill="#fbf4e4"
                  stroke="#3b2b1f"
                  strokeWidth="3.2"
                  paintOrder="stroke fill"
                >
                  {r.label}
                </text>
              );
            })}

            {/* Jogador */}
            <g transform={`translate(${playerPos.sx} ${playerPos.sy}) rotate(${-playerDeg + 180})`}>
              <polygon
                points="0,-10 7,8 0,4 -7,8"
                fill="#ff5c42"
                stroke="#fffaf0"
                strokeWidth="2"
              />
            </g>
          </svg>
        </div>

        {/* Lista de áreas e objetivos */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {island.regions.map((r) => {
            const gate = r.unlockedByGateId
              ? island.gates.find((g) => g.id === r.unlockedByGateId)
              : undefined;
            const isOpen = !r.initiallyLocked || (gate ? unlockedSet.has(gate.id) : true);
            return (
              <div
                key={r.id}
                className="flex items-start gap-2.5 rounded-2xl border-2 px-3 py-2"
                style={{
                  backgroundColor: isOpen ? '#fffaf0' : '#eee3c9',
                  borderColor: isOpen ? '#c9ad82' : '#c7b290',
                }}
              >
                <span
                  className="mt-1 h-3 w-3 shrink-0 rounded-full border border-[#3b312b]"
                  style={{ backgroundColor: r.accent }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display text-xs font-black text-[#3b312b]">
                      {r.label}
                    </span>
                    {isOpen ? (
                      <Unlock className="h-3.5 w-3.5 shrink-0 text-[#439643]" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#9c5a2c]" />
                    )}
                  </div>
                  <p className="text-[11px] leading-snug text-[#6e5a4b]">
                    {isOpen ? r.description : `Objetivo: ${gate?.requirementHint ?? 'Bloqueada'}`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Legenda compacta */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold text-[#6e5a4b]">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#ff5c42] ring-1 ring-[#3b312b]" /> Você
          </span>
          <span className="flex items-center gap-1">
            {hasSolarKey ? (
              <KeyRound className="h-3.5 w-3.5 text-[#d4961a]" />
            ) : (
              <span
                className="inline-flex h-3.5 w-3.5 rotate-45 items-center justify-center rounded-[2px] border border-[#5b3e1b] bg-[#ffd24c] text-[8px] font-black text-[#3b2814]"
                aria-hidden="true"
              >
                <span className="-rotate-45 leading-none">?</span>
              </span>
            )}
            {hasSolarKey ? 'Chave Solar obtida' : 'Chave escondida (?)'}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-4 rounded-sm bg-[#e2a944] ring-1 ring-[#3b312b]" /> Portão fechado
          </span>
        </div>
      </div>
    </div>
  );
}
