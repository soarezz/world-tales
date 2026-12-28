import { Check, Coins, Feather, Sparkles, Trees, Waves, X } from 'lucide-react';
import { MOUNT_ENV_META, MOUNT_LIST_BY_ENV, MOUNT_VARIANTS } from '../game/mounts';
import type { HudSnapshot, MountEnv, MountVariantId } from '../game/types';

interface MountsModalProps {
  snapshot: HudSnapshot;
  onSelectMount: (variantId: MountVariantId) => void;
  onClose: () => void;
}

function EnvIcon({ env, className = 'h-4 w-4' }: { env: MountEnv; className?: string }) {
  if (env === 'terra') return <Trees className={className} />;
  if (env === 'agua') return <Waves className={className} />;
  return <Feather className={className} />;
}

export function MountsModal({ snapshot, onSelectMount, onClose }: MountsModalProps) {
  const envs: MountEnv[] = ['terra', 'agua', 'ceu'];
  const { mounts, progression, activeMountVariant, isMounted } = snapshot;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(22, 34, 42, 0.52)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Galeria de Montarias"
      onClick={onClose}
    >
      <div
        className="hud-card flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-[#c9b08a] px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-black text-[#3b312b] sm:text-2xl">
              Montarias
            </h2>
            <p className="text-xs font-semibold text-[#6e5a4b]">
              Transição suave entre terra, mar e céu · Atalho: V para montar, R / C para voar
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[#c9b08a] bg-[#f3e5c7] px-2.5 py-1 text-xs font-black text-[#9e6916]">
              <Coins className="h-3.5 w-3.5" />
              <span className="tabular-nums">{progression.coins}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar montarias"
              className="hud-button-secondary flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Lista de ambientes e variantes Comum / Rara */}
        <div className="flex flex-col gap-4 overflow-y-auto p-4 sm:p-5">
          {envs.map((env) => {
            const meta = MOUNT_ENV_META[env];
            const variants = MOUNT_LIST_BY_ENV[env];

            return (
              <section key={env} className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: meta.color }}
                  >
                    <EnvIcon env={env} className="h-3.5 w-3.5" />
                  </span>
                  <h3 className="font-display text-sm font-black uppercase tracking-wide text-[#3b312b]">
                    {meta.label}
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {variants.map((variantId) => {
                    const def = MOUNT_VARIANTS[variantId];
                    const unlocked = mounts.unlocked.includes(variantId);
                    const selected = mounts.selected[env] === variantId;
                    const currentlyRiding = isMounted && activeMountVariant === variantId;
                    const canAfford = progression.coins >= def.priceCoins;
                    const isRare = def.rarity === 'rara';

                    return (
                      <div
                        key={variantId}
                        className="flex flex-col justify-between gap-3 rounded-2xl border-2 p-3.5"
                        style={{
                          backgroundColor: selected ? '#fffaf0' : '#f4e8cf',
                          borderColor: currentlyRiding
                            ? meta.color
                            : isRare
                              ? '#b57edc'
                              : '#c9b08a',
                          boxShadow: selected
                            ? '0 3px 0 rgba(78, 56, 38, 0.16)'
                            : 'none',
                        }}
                      >
                        <div className="flex items-start gap-3">
                          {/* Prévia estilizada de cores e brilho */}
                          <div
                            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[#3b312b]/20"
                            style={{
                              background: `linear-gradient(135deg, ${def.primaryColor} 0%, ${def.secondaryColor} 72%, ${def.accentColor} 100%)`,
                            }}
                          >
                            {isRare && (
                              <Sparkles className="h-5 w-5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]" />
                            )}
                            {!isRare && (
                              <EnvIcon env={env} className="h-5 w-5 text-[#3b312b]/75" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-display truncate text-sm font-black text-[#3b312b]">
                                {def.name}
                              </span>
                              <span
                                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black uppercase"
                                style={{
                                  backgroundColor: isRare ? '#f0defc' : '#e4d6b7',
                                  color: isRare ? '#6d399c' : '#5e4b3c',
                                }}
                              >
                                {def.rarity}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-snug text-[#5e4d41]">
                              {def.description}
                            </p>
                            <div className="mt-1.5 text-[11px] font-extrabold text-[#2f8c89]">
                              Velocidade: {def.speed.toFixed(1)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          {unlocked ? (
                            <button
                              type="button"
                              onClick={() => onSelectMount(variantId)}
                              className={`flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 font-display text-xs font-black transition-transform active:scale-95 ${
                                currentlyRiding
                                  ? 'border-2 border-[#3f9142] bg-[#e2f5df] text-[#285e2a]'
                                  : 'hud-button-primary'
                              }`}
                            >
                              {currentlyRiding ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  Em uso
                                </>
                              ) : selected ? (
                                'Montar agora'
                              ) : (
                                'Usar e montar'
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectMount(variantId)}
                              className={`flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 font-display text-xs font-black transition-transform active:scale-95 ${
                                canAfford
                                  ? 'hud-button-primary'
                                  : 'cursor-not-allowed border border-[#b8a384] bg-[#e4d6b7] text-[#7a6858]'
                              }`}
                            >
                              <Coins className="h-3.5 w-3.5" />
                              Desbloquear · {def.priceCoins}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
