import { Play, RotateCcw, Sun, Home, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface PauseModalProps {
  snapshot: HudSnapshot;
  onResume: () => void;
  onAdvanceTime: () => void;
  onToggleMute: () => void;
  onReset: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  snapshot,
  onResume,
  onAdvanceTime,
  onToggleMute,
  onReset,
  onReturnTitle,
}: PauseModalProps) {
  const minutes = Math.floor(snapshot.elapsedPlaySeconds / 60);
  const seconds = Math.floor(snapshot.elapsedPlaySeconds % 60);
  const formattedPlayTime = `${minutes}:${String(seconds).padStart(2, '0')}`;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(22, 34, 42, 0.5)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Jogo pausado"
    >
      <div className="hud-card w-full max-w-sm rounded-3xl p-6 text-center">
        <h2 className="font-display text-3xl font-black tracking-tight text-[#3b312b]">
          Pausa
        </h2>
        <p className="mt-1 text-sm font-medium text-[#6e5a4b]">
          Nível {snapshot.progression.level} · {snapshot.regionLabel} · {snapshot.defeatedCreatures} espíritos acalmados
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-[#d6c29f] bg-[#fffaf0] px-2 py-2.5">
            <div className="tabular-nums font-display text-xl font-black text-[#3b312b]">
              {snapshot.inventory.totalCollected}
            </div>
            <div className="text-[10px] font-bold tracking-wide text-[#6e5a4b] uppercase">
              Itens
            </div>
          </div>
          <div className="rounded-2xl border border-[#d6c29f] bg-[#fffaf0] px-2 py-2.5">
            <div className="tabular-nums font-display text-xl font-black text-[#3b312b]">
              {snapshot.discoveredRegions.length}/{snapshot.totalRegions}
            </div>
            <div className="text-[10px] font-bold tracking-wide text-[#6e5a4b] uppercase">
              Áreas
            </div>
          </div>
          <div className="rounded-2xl border border-[#d6c29f] bg-[#fffaf0] px-2 py-2.5">
            <div className="tabular-nums font-display text-xl font-black text-[#3b312b]">
              {formattedPlayTime}
            </div>
            <div className="text-[10px] font-bold tracking-wide text-[#6e5a4b] uppercase">
              Tempo
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="hud-button-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-3 text-base font-extrabold"
          >
            <Play className="h-5 w-5 fill-current" />
            Continuar
          </button>

          <button
            type="button"
            onClick={onAdvanceTime}
            className="hud-button-secondary flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold"
          >
            <Sun className="h-4 w-4 text-[#d68c22]" />
            Avançar horário ({snapshot.dayPhaseLabel})
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="hud-button-secondary flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold"
          >
            {snapshot.muted ? (
              <VolumeX className="h-4 w-4 text-[#8a4d42]" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#2f8c89]" />
            )}
            Som: {snapshot.muted ? 'Desativado' : 'Ativado'}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onReset}
              className="hud-button-secondary flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-sm font-bold"
            >
              <RotateCcw className="h-4 w-4" />
              Reiniciar
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="hud-button-secondary flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-sm font-bold"
            >
              <Home className="h-4 w-4" />
              Início
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
