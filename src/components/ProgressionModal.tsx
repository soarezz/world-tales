import { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Footprints,
  Heart,
  ScrollText,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import {
  evaluateQuestProgress,
  getUpgradeCoinCost,
  QUEST_DEFS,
  UPGRADE_DEFS,
  UPGRADE_ORDER,
} from '../game/progression';
import { RESOURCE_DEFS } from '../game/palette';
import type { HudSnapshot, UpgradeId } from '../game/types';

interface ProgressionModalProps {
  snapshot: HudSnapshot;
  onClaimQuest: (questId: string) => void;
  onBuyUpgrade: (upgradeId: UpgradeId, method: 'point' | 'coins') => void;
  onClose: () => void;
}

function UpgradeIcon({ id }: { id: UpgradeId }) {
  if (id === 'vitalidade') return <Heart className="h-5 w-5 fill-[#e05b5b] text-[#a33838]" />;
  if (id === 'energia') return <Zap className="h-5 w-5 fill-[#e8a838] text-[#9e6916]" />;
  if (id === 'forca') return <Swords className="h-5 w-5 text-[#c75525]" />;
  return <Footprints className="h-5 w-5 text-[#2c8a96]" />;
}

/**
 * Painel de Progressão (Etapa 5): Nível, Melhorias do personagem e Missões simples.
 */
export function ProgressionModal({
  snapshot,
  onClaimQuest,
  onBuyUpgrade,
  onClose,
}: ProgressionModalProps) {
  const prog = snapshot.progression;
  const questStatuses = QUEST_DEFS.map((q) =>
    evaluateQuestProgress(q, prog, snapshot.inventory, snapshot.discoveredRegions, snapshot.defeatedCreatures),
  );
  const readyQuestsCount = questStatuses.filter((q) => q.ready).length;
  const [tab, setTab] = useState<'melhorias' | 'missoes'>(() =>
    readyQuestsCount > 0 && prog.skillPoints === 0 ? 'missoes' : 'melhorias',
  );

  const xpPct = Math.max(0, Math.min(100, (prog.xp / Math.max(1, snapshot.xpToNextLevel)) * 100));

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(22, 34, 42, 0.52)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Progresso e Missões"
      onClick={onClose}
    >
      <div
        className="hud-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f3e5c7]">
              <Award className="h-5 w-5 text-[#b57314]" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-black leading-none text-[#3b312b]">
                Nível {prog.level}
              </h2>
              <p className="mt-0.5 tabular-nums text-xs font-bold text-[#6e5a4b]">
                XP: {prog.xp}/{snapshot.xpToNextLevel} · {prog.coins} moedas
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar progresso"
            className="hud-button-secondary flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Barra de XP + pontos */}
        <div className="mb-4 rounded-2xl border border-[#d6c29f] bg-[#fffaf0] px-3 py-2.5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
            <span className="flex items-center gap-1 text-[#3b312b]">
              <Sparkles className="h-3.5 w-3.5 text-[#2c8a96]" />
              Experiência
            </span>
            <span className="flex items-center gap-3">
              <span className="flex items-center gap-1 text-[#b57314]">
                <Coins className="h-3.5 w-3.5" />
                <span className="tabular-nums">{prog.coins}</span>
              </span>
              <span className="rounded-full bg-[#e8f5f5] px-2 py-0.5 text-[11px] font-black text-[#1f6d73]">
                {prog.skillPoints} {prog.skillPoints === 1 ? 'ponto' : 'pontos'}
              </span>
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#8e6d4e]/50 bg-[#e6dac0]">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{ width: `${xpPct}%`, backgroundColor: '#2f9e9b' }}
            />
          </div>
        </div>

        {/* Abas */}
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('melhorias')}
            className="font-display flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-2 px-3 py-2 text-sm font-black transition-colors"
            style={{
              backgroundColor: tab === 'melhorias' ? '#e8a838' : '#efe2c6',
              borderColor: tab === 'melhorias' ? '#7d4e1f' : '#c9ad82',
              color: '#3b312b',
            }}
          >
            <Award className="h-4 w-4" />
            Melhorias
            {prog.skillPoints > 0 && (
              <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#c85b35] px-1 text-[10px] font-black text-[#fffaf0]">
                {prog.skillPoints}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('missoes')}
            className="font-display flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-2 px-3 py-2 text-sm font-black transition-colors"
            style={{
              backgroundColor: tab === 'missoes' ? '#e8a838' : '#efe2c6',
              borderColor: tab === 'missoes' ? '#7d4e1f' : '#c9ad82',
              color: '#3b312b',
            }}
          >
            <ScrollText className="h-4 w-4" />
            Missões
            {readyQuestsCount > 0 && (
              <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#3f9142] px-1 text-[10px] font-black text-[#fffaf0]">
                {readyQuestsCount}
              </span>
            )}
          </button>
        </div>

        {/* Conteúdo: Melhorias */}
        {tab === 'melhorias' && (
          <div className="flex flex-col gap-2.5">
            {UPGRADE_ORDER.map((id) => {
              const def = UPGRADE_DEFS[id];
              const rank = prog.upgrades[id];
              const isMax = rank >= def.maxRank;
              const coinCost = getUpgradeCoinCost(id, rank);
              const canPoint = !isMax && prog.skillPoints > 0;
              const canCoins = !isMax && prog.coins >= coinCost;

              return (
                <div
                  key={id}
                  className="flex flex-col gap-2 rounded-2xl border-2 border-[#d6c29f] bg-[#fffaf0] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f3e5c7]">
                      <UpgradeIcon id={id} />
                    </div>
                    <div>
                      <div className="font-display text-sm font-black text-[#3b312b]">
                        {def.label}
                      </div>
                      <div className="text-xs font-semibold text-[#6e5a4b]">{def.shortEffect}</div>
                      <div className="mt-1 flex items-center gap-1" aria-label={`Nível ${rank} de ${def.maxRank}`}>
                        {Array.from({ length: def.maxRank }).map((_, idx) => (
                          <span
                            key={idx}
                            className="h-2 w-4 rounded-full border border-[#8e6d4e]/50"
                            style={{
                              backgroundColor: idx < rank ? def.accentColor : '#e6dac0',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {isMax ? (
                    <span className="self-start rounded-xl bg-[#e4f5e4] px-3 py-1.5 text-xs font-black text-[#377c3a] sm:self-center">
                      Máximo
                    </span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canPoint}
                        onClick={() => onBuyUpgrade(id, 'point')}
                        className="cursor-pointer rounded-xl border-2 px-2.5 py-1.5 text-xs font-black disabled:cursor-not-allowed disabled:opacity-45"
                        style={{
                          backgroundColor: canPoint ? '#2f9e9b' : '#e6dac0',
                          borderColor: canPoint ? '#1f6d73' : '#c7b290',
                          color: canPoint ? '#fbf4e4' : '#6e5a4b',
                        }}
                      >
                        1 Ponto
                      </button>
                      <button
                        type="button"
                        disabled={!canCoins}
                        onClick={() => onBuyUpgrade(id, 'coins')}
                        className="flex cursor-pointer items-center gap-1 rounded-xl border-2 px-2.5 py-1.5 text-xs font-black disabled:cursor-not-allowed disabled:opacity-45"
                        style={{
                          backgroundColor: canCoins ? '#e8a838' : '#e6dac0',
                          borderColor: canCoins ? '#7d4e1f' : '#c7b290',
                          color: '#3b312b',
                        }}
                      >
                        <Coins className="h-3.5 w-3.5" />
                        <span className="tabular-nums">{coinCost}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Conteúdo: Missões */}
        {tab === 'missoes' && (
          <div className="flex flex-col gap-2.5">
            {questStatuses.map(({ quest, claimed, ready, progressText, progressRatio }) => (
              <div
                key={quest.id}
                className="rounded-2xl border-2 p-3"
                style={{
                  backgroundColor: claimed ? '#efe6d2' : ready ? '#fff6de' : '#fffaf0',
                  borderColor: claimed ? '#cbb896' : ready ? '#e8a838' : '#d6c29f',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-display flex items-center gap-1.5 text-sm font-black text-[#3b312b]">
                      {claimed && <Check className="h-4 w-4 shrink-0 text-[#3f9142]" />}
                      <span>{quest.title}</span>
                    </div>
                    <p className="mt-0.5 text-xs leading-snug text-[#6e5a4b]">
                      {quest.description}
                    </p>
                  </div>
                  <span className="tabular-nums shrink-0 rounded-lg bg-[#efe2c6] px-2 py-0.5 text-[11px] font-black text-[#3b312b]">
                    {progressText}
                  </span>
                </div>

                {!claimed && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e6dac0]">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.round(progressRatio * 100)}%`,
                        backgroundColor: ready ? '#48a84a' : '#e8a838',
                      }}
                    />
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#6e5a4b]">
                    <span className="text-[#26787e]">+{quest.rewardXp} XP</span>
                    <span className="text-[#a86d10]">+{quest.rewardCoins} moedas</span>
                    {quest.rewardResource && (
                      <span className="text-[#3b312b]">
                        +{quest.rewardResource.amount} {RESOURCE_DEFS[quest.rewardResource.id].shortName}
                      </span>
                    )}
                  </div>

                  {!claimed && ready && (
                    <button
                      type="button"
                      onClick={() => onClaimQuest(quest.id)}
                      className="hud-button-primary cursor-pointer rounded-xl px-3 py-1.5 font-display text-xs font-black"
                    >
                      {quest.kind === 'deliver' ? 'Entregar' : 'Resgatar'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
