import { useState } from 'react';
import { BookOpen, Coins, Lock, ScrollText, Sparkles, UserRound, X } from 'lucide-react';
import { STORY_FRAGMENTS, type StoryFragmentDef } from '../game/story';
import type { HudSnapshot } from '../game/types';

interface StoryModalProps {
  snapshot: HudSnapshot;
  activeFragmentId: string | null;
  onSelectFragment: (id: string | null) => void;
  onClose: () => void;
}

function FragmentIcon({ kind, className = 'h-4 w-4' }: { kind: StoryFragmentDef['kind']; className?: string }) {
  if (kind === 'npc') return <UserRound className={className} />;
  if (kind === 'bilhete') return <ScrollText className={className} />;
  return <Sparkles className={className} />;
}

export function StoryModal({
  snapshot,
  activeFragmentId,
  onSelectFragment,
  onClose,
}: StoryModalProps) {
  const discoveredSet = new Set(snapshot.story.discoveredIds);
  const [viewId, setViewId] = useState<string | null>(activeFragmentId);
  const currentId = activeFragmentId !== null ? activeFragmentId : viewId;
  const currentFrag = currentId
    ? STORY_FRAGMENTS.find((f) => f.id === currentId) ?? null
    : null;

  const discoveredCount = snapshot.story.discoveredIds.length;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(22, 34, 42, 0.52)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Diário de Mistério da Ilha"
      onClick={onClose}
    >
      <div
        className="hud-card flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-[#c9b08a] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f3e5c7]">
              <BookOpen className="h-5 w-5 text-[#2f8c89]" />
            </div>
            <div>
              <h2 className="font-display text-xl font-black leading-tight text-[#3b312b] sm:text-2xl">
                {currentFrag ? currentFrag.title : 'Diário da Ilha'}
              </h2>
              <p className="text-xs font-bold text-[#6e5a4b]">
                Mistério de Ilha Bruma · {discoveredCount}/{STORY_FRAGMENTS.length} registros
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar diário"
            className="hud-button-secondary flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Leitura de um fragmento específico */}
        {currentFrag ? (
          <div className="flex flex-col gap-4 p-5">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: currentFrag.accentColor }}
              >
                <FragmentIcon kind={currentFrag.kind} className="h-5 w-5" />
              </span>
              <div className="leading-tight">
                <div className="font-display text-sm font-black text-[#3b312b]">
                  {currentFrag.speaker}
                </div>
                <div className="text-xs font-semibold text-[#6e5a4b]">
                  {currentFrag.locationLabel}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#c9b08a] bg-[#fffaf0] p-4 text-sm font-medium leading-relaxed text-[#3b312b] sm:text-base">
              {currentFrag.text}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-black text-[#9e6916]">
                <span className="flex items-center gap-1 rounded-xl bg-[#f3e5c7] px-2.5 py-1">
                  <Coins className="h-3.5 w-3.5" />+{currentFrag.rewardCoins} moedas
                </span>
                <span className="rounded-xl bg-[#e2f5df] px-2.5 py-1 text-[#285e2a]">
                  +{currentFrag.rewardXp} XP
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setViewId(null);
                    onSelectFragment(null);
                  }}
                  className="hud-button-secondary cursor-pointer rounded-xl px-3.5 py-2 font-display text-xs font-black"
                >
                  Ver todos
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="hud-button-primary cursor-pointer rounded-xl px-4 py-2 font-display text-xs font-black"
                >
                  Continuar
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Lista de todos os capítulos/fragmentos */
          <div className="flex flex-col gap-2.5 overflow-y-auto p-4 sm:p-5">
            {STORY_FRAGMENTS.map((frag) => {
              const found = discoveredSet.has(frag.id);
              return (
                <div
                  key={frag.id}
                  onClick={() => {
                    if (found) setViewId(frag.id);
                  }}
                  className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 transition-colors ${
                    found ? 'cursor-pointer hover:bg-[#fffdf6]' : ''
                  }`}
                  style={{
                    backgroundColor: found ? '#fffaf0' : '#efe3cb',
                    borderColor: found ? frag.accentColor : '#c9b08a',
                  }}
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: found ? frag.accentColor : '#a9977d' }}
                  >
                    {found ? (
                      <FragmentIcon kind={frag.kind} className="h-5 w-5" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-black text-[#3b312b]">
                        {frag.order}. {frag.title}
                      </span>
                      <span className="shrink-0 text-[10px] font-black uppercase text-[#6e5a4b]">
                        {frag.locationLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-snug text-[#5e4d41]">
                      {found ? frag.text : frag.hint}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
