import { Check, Compass, X } from 'lucide-react';
import { getNextTutorialStep, TUTORIAL_STEPS } from '../game/story';
import type { TutorialSaveState } from '../game/types';

interface TutorialCardProps {
  tutorial: TutorialSaveState;
  onDismiss: () => void;
}

/**
 * Cartão compacto e não-intrusivo do tutorial interativo (4 passos curtos).
 */
export function TutorialCard({ tutorial, onDismiss }: TutorialCardProps) {
  const current = getNextTutorialStep(tutorial);
  if (!current) return null;

  const doneCount = tutorial.completedSteps.length;

  return (
    <div
      className="hud-card pointer-events-auto flex w-[186px] flex-col gap-1.5 rounded-2xl p-2.5 sm:w-[214px]"
      aria-label={`Tutorial: ${current.title}`}
    >
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wide text-[#1f6d73]">
          <Compass className="h-3 w-3 shrink-0" />
          <span>Guia · {doneCount}/{TUTORIAL_STEPS.length}</span>
        </div>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onDismiss();
          }}
          aria-label="Pular tutorial"
          className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-lg text-[#7d6857] hover:bg-[#e8d9be] hover:text-[#3b312b]"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="leading-tight">
        <div className="font-display text-xs font-black text-[#3b312b]">
          {current.title}
        </div>
        <div className="mt-0.5 text-[10px] font-semibold text-[#6e5a4b]">
          {current.hint} · <span className="font-black text-[#9e6916]">{current.keyBadge}</span>
        </div>
      </div>

      <div className="flex items-center gap-1 pt-0.5">
        {TUTORIAL_STEPS.map((step) => {
          const isDone = tutorial.completedSteps.includes(step.id);
          const isCurrent = step.id === current.id;
          return (
            <div
              key={step.id}
              className="flex h-2 flex-1 items-center justify-center rounded-full transition-colors"
              style={{
                backgroundColor: isDone ? '#3f9142' : isCurrent ? '#e8a838' : '#dfd0b3',
              }}
              title={step.title}
            >
              {isDone && <Check className="h-2 w-2 text-white" strokeWidth={4} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
