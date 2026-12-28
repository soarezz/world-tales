import { Check, Coins, Flame, Gift, X } from 'lucide-react';
import { computeDailyRewardStatus, DAILY_REWARD_DAYS } from '../game/story';
import type { HudSnapshot } from '../game/types';
import { ResourceIcon } from './ResourceIcons';

interface DailyRewardModalProps {
  snapshot: HudSnapshot;
  onClaim: () => void;
  onClose: () => void;
}

export function DailyRewardModal({ snapshot, onClaim, onClose }: DailyRewardModalProps) {
  const status = computeDailyRewardStatus(snapshot.dailyReward);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(22, 34, 42, 0.52)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Recompensa Diária"
      onClick={onClose}
    >
      <div
        className="hud-card flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#c9b08a] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fbe6b5]">
              <Gift className="h-5 w-5 text-[#c77416]" />
            </div>
            <div>
              <h2 className="font-display text-xl font-black leading-tight text-[#3b312b] sm:text-2xl">
                Recompensa Diária
              </h2>
              <p className="flex items-center gap-1 text-xs font-bold text-[#6e5a4b]">
                <Flame className="h-3.5 w-3.5 text-[#e06a2c]" />
                <span>
                  Sequência: {status.currentStreak} {status.currentStreak === 1 ? 'dia' : 'dias'} seguido(s)
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar recompensa diária"
            className="hud-button-secondary flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {DAILY_REWARD_DAYS.map((day) => {
              const isClaimed = status.canClaim
                ? day.day < status.nextStreakDay
                : day.day <= status.currentStreak;
              const isToday = status.canClaim && day.day === status.nextStreakDay;
              const isGrand = day.day === 7;

              return (
                <div
                  key={day.day}
                  className={`flex flex-col items-center justify-between gap-2 rounded-2xl border-2 p-3 text-center ${
                    isGrand ? 'col-span-2' : ''
                  }`}
                  style={{
                    backgroundColor: isToday
                      ? '#fff6dc'
                      : isClaimed
                        ? '#e6f2e1'
                        : isGrand
                          ? '#f7e6c4'
                          : '#f2e6cf',
                    borderColor: isToday
                      ? '#e8a838'
                      : isClaimed
                        ? '#4c9e4c'
                        : isGrand
                          ? '#d4961a'
                          : '#c9b08a',
                  }}
                >
                  <div className="flex w-full items-center justify-between text-[10px] font-black uppercase">
                    <span className={isToday ? 'text-[#a35c0b]' : 'text-[#6e5a4b]'}>
                      {day.label}
                    </span>
                    {isClaimed && (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#3f9142] text-white">
                        <Check className="h-2.5 w-2.5" strokeWidth={3.5} />
                      </span>
                    )}
                    {isToday && (
                      <span className="rounded bg-[#e8a838] px-1.5 py-0.5 text-[9px] text-[#3b2209]">
                        Hoje
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 py-0.5">
                    {day.resource && <ResourceIcon id={day.resource.id} className="h-7 w-7" />}
                    <div className="text-left leading-tight">
                      <div className="flex items-center gap-0.5 text-xs font-black text-[#9e6916]">
                        <Coins className="h-3 w-3" />+{day.coins}
                      </div>
                      <div className="text-[10px] font-extrabold text-[#1f6d73]">
                        +{day.xp} XP
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-end gap-2">
            {status.canClaim ? (
              <button
                type="button"
                onClick={onClaim}
                className="hud-button-primary flex cursor-pointer items-center gap-2 rounded-2xl px-6 py-3 font-display text-sm font-black active:scale-95"
              >
                <Gift className="h-4 w-4" />
                Resgatar Dia {status.nextStreakDay}
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-2xl border-2 border-[#4c9e4c] bg-[#e6f2e1] px-4 py-2.5 font-display text-xs font-black text-[#285e2a]">
                <Check className="h-4 w-4" />
                Resgatado hoje · Volte amanhã!
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
