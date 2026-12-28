import { KeyRound, X } from 'lucide-react';
import { KEY_DEFS, RESOURCE_DEFS, RESOURCE_ORDER } from '../game/palette';
import type { InventoryState } from '../game/types';
import { ResourceIcon } from './ResourceIcons';

interface InventoryModalProps {
  inventory: InventoryState;
  onClose: () => void;
}

export function InventoryModal({ inventory, onClose }: InventoryModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(22, 34, 42, 0.48)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Mochila de recursos"
      onClick={onClose}
    >
      <div
        className="hud-card max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-black tracking-tight text-[#3b312b]">
              Mochila
            </h2>
            <p className="text-xs font-semibold tracking-wide text-[#6e5a4b] uppercase">
              Total coletado:{' '}
              <span className="tabular-nums text-[#3b312b]">{inventory.totalCollected}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar mochila"
            className="hud-button-secondary flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Relíquias e Chaves */}
        {inventory.keys.length > 0 && (
          <div className="mb-3 space-y-2">
            {inventory.keys.map((keyId) => {
              const kd = KEY_DEFS[keyId];
              return (
                <div
                  key={keyId}
                  className="flex items-center gap-3 rounded-2xl border-2 border-[#d4961a] bg-[#fff5d6] px-3.5 py-2.5"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#d4961a] bg-[#ffe7a3]">
                    <KeyRound className="h-6 w-6 text-[#7d4e1f]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-sm font-black text-[#5c3912]">
                      {kd.name}
                    </div>
                    <p className="text-xs leading-snug text-[#6e522d]">{kd.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5">
          {RESOURCE_ORDER.map((id) => {
            const def = RESOURCE_DEFS[id];
            const qty = inventory.counts[id] ?? 0;
            const hasAny = qty > 0;
            return (
              <div
                key={id}
                className="flex items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5"
                style={{
                  backgroundColor: hasAny ? '#fffaf0' : '#f1e7d0',
                  borderColor: hasAny ? '#c9ad82' : '#d6c3a1',
                  opacity: hasAny ? 1 : 0.78,
                }}
              >
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#c9ad82]"
                  style={{ backgroundColor: hasAny ? '#f7ecd6' : '#e6d8bd' }}
                >
                  <ResourceIcon id={id} className="h-8 w-8" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-extrabold text-[#3b312b]">
                      {def.name}
                    </span>
                    <span className="text-[11px] font-bold text-[#7c6552]">{def.category}</span>
                  </div>
                  <p className="text-xs leading-snug text-[#6e5a4b]">{def.description}</p>
                </div>

                <div
                  className="tabular-nums flex min-w-[44px] items-center justify-center rounded-xl px-2.5 py-1 text-lg font-black"
                  style={{
                    backgroundColor: hasAny ? '#e8a838' : '#dfd0b3',
                    color: hasAny ? '#362516' : '#6e5a4b',
                  }}
                >
                  {qty}
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-center text-xs font-medium text-[#6e5a4b]">
          Seu progresso é salvo automaticamente neste dispositivo.
        </p>
      </div>
    </div>
  );
}
