import {
  ArrowDown,
  ArrowUp,
  Award,
  Backpack,
  BookOpen,
  Coins,
  Feather,
  Gift,
  Hand,
  Heart,
  KeyRound,
  Lock,
  Map as MapIcon,
  Moon,
  Pause,
  ScrollText,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Swords,
  Trees,
  Unlock,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import { MOUNT_ENV_META, MOUNT_VARIANTS } from '../game/mounts';
import { STORY_FRAGMENTS } from '../game/story';
import type { HudSnapshot, MountEnv } from '../game/types';
import { CompassBar } from './CompassBar';
import { ResourceIcon } from './ResourceIcons';
import { TutorialCard } from './TutorialCard';
import { VirtualJoystick } from './VirtualJoystick';

interface HudOverlayProps {
  snapshot: HudSnapshot;
  modalOpen: boolean;
  onJoystickChange: (x: number, y: number) => void;
  onAction: () => void;
  onAttack: () => void;
  onDodge: () => void;
  onOpenInventory: () => void;
  onOpenMap: () => void;
  onOpenProgression: () => void;
  onToggleMount: () => void;
  onOpenMounts: () => void;
  onSetFlightVertical: (dir: -1 | 0 | 1) => void;
  onOpenStory: () => void;
  onOpenDaily: () => void;
  onDismissTutorial: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onAdvanceTime: () => void;
  toast: HudSnapshot['lastEvent'];
}

function MountEnvBadgeIcon({ env, className = 'h-4 w-4' }: { env: MountEnv; className?: string }) {
  if (env === 'agua') return <Waves className={className} />;
  if (env === 'ceu') return <Feather className={className} />;
  return <Trees className={className} />;
}

function DayPhaseIcon({ phase }: { phase: HudSnapshot['dayPhase'] }) {
  if (phase === 'manha') return <Sunrise className="h-4 w-4 text-[#e08b28]" />;
  if (phase === 'dia') return <Sun className="h-4 w-4 text-[#d99416]" />;
  if (phase === 'entardecer') return <Sunset className="h-4 w-4 text-[#d96d38]" />;
  return <Moon className="h-4 w-4 text-[#5872b8]" />;
}

export function HudOverlay({
  snapshot,
  modalOpen,
  onJoystickChange,
  onAction,
  onAttack,
  onDodge,
  onOpenInventory,
  onOpenMap,
  onOpenProgression,
  onToggleMount,
  onOpenMounts,
  onSetFlightVertical,
  onOpenStory,
  onOpenDaily,
  onDismissTutorial,
  onToggleMute,
  onPause,
  onAdvanceTime,
  toast,
}: HudOverlayProps) {
  const target = snapshot.nearbyTarget;
  const isActiveAction = target !== null;
  const hpPct = Math.max(0, Math.min(100, (snapshot.hp / Math.max(1, snapshot.maxHp)) * 100));
  const staminaPct = Math.max(
    0,
    Math.min(100, (snapshot.stamina / Math.max(1, snapshot.maxStamina)) * 100),
  );
  const xpPct = Math.max(
    0,
    Math.min(100, (snapshot.progression.xp / Math.max(1, snapshot.xpToNextLevel)) * 100),
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Faixa superior compacta: Região/Relógio + Barras Vida/Energia/Nível | Bússola | Utilitários */}
      <div className="flex items-start justify-between gap-2">
        {/* Esquerda: Região, horário e barras de Vida / Energia / XP */}
        <div className="flex min-w-0 flex-col gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onAdvanceTime();
            }}
            aria-label={`Horário ${snapshot.clockText}, ${snapshot.dayPhaseLabel}. Clique para avançar horário.`}
            className="hud-button-secondary pointer-events-auto flex min-w-0 cursor-pointer items-center gap-2 rounded-2xl px-2.5 py-1.5 text-left sm:gap-2.5 sm:px-3 sm:py-2"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#f3e5c7] sm:h-8 sm:w-8">
              <DayPhaseIcon phase={snapshot.dayPhase} />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="font-display truncate text-xs font-black text-[#3b312b] sm:text-sm">
                {snapshot.regionLabel}
              </div>
              <div className="tabular-nums truncate text-[10px] font-bold text-[#6e5a4b] sm:text-[11px]">
                {snapshot.dayPhaseLabel} · {snapshot.clockText} · {snapshot.weatherLabel}
              </div>
            </div>
          </button>

          {/* Barras compactas de Vida, Energia e Nível/XP */}
          <div
            className="pointer-events-none flex w-40 flex-col gap-1 rounded-2xl border-2 border-[#8e6d4e] px-2.5 py-1.5 sm:w-44"
            style={{
              backgroundColor: 'rgba(251, 244, 228, 0.9)',
              boxShadow: '0 2px 0 rgba(78, 56, 38, 0.25)',
            }}
          >
            <div className="flex items-center gap-1.5" aria-label={`Vida ${snapshot.hp} de ${snapshot.maxHp}`}>
              <Heart className="h-3.5 w-3.5 shrink-0 fill-[#df5757] text-[#a33838]" />
              <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-[#8e6d4e]/60 bg-[#dfd0b3]">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{ width: `${hpPct}%`, backgroundColor: '#e05b5b' }}
                />
              </div>
              <span className="tabular-nums w-6 text-right text-[10px] font-black text-[#3b312b]">
                {snapshot.hp}
              </span>
            </div>
            <div
              className="flex items-center gap-1.5"
              aria-label={`Energia ${snapshot.stamina} de ${snapshot.maxStamina}`}
            >
              <Zap className="h-3.5 w-3.5 shrink-0 fill-[#e8a838] text-[#9e6916]" />
              <div className="h-2 flex-1 overflow-hidden rounded-full border border-[#8e6d4e]/60 bg-[#dfd0b3]">
                <div
                  className="h-full rounded-full transition-all duration-100"
                  style={{ width: `${staminaPct}%`, backgroundColor: '#e8a838' }}
                />
              </div>
              <span className="tabular-nums w-6 text-right text-[10px] font-black text-[#3b312b]">
                {snapshot.stamina}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="font-display text-[10px] font-black text-[#1f6d73]">
                Nv.{snapshot.progression.level}
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#dfd0b3]">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{ width: `${xpPct}%`, backgroundColor: '#2f9e9b' }}
                />
              </div>
              <span className="flex items-center gap-0.5 text-[10px] font-black text-[#9e6916]">
                <Coins className="h-2.5 w-2.5" />
                <span className="tabular-nums">{snapshot.progression.coins}</span>
              </span>
            </div>
          </div>

          {/* Atalhos compactos: Diário da Ilha + Prêmio Diário */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenStory();
              }}
              aria-label={`Abrir diário da ilha (${snapshot.story.discoveredIds.length} de ${STORY_FRAGMENTS.length})`}
              className="hud-button-secondary flex h-7 cursor-pointer items-center gap-1 rounded-xl px-2 text-[10px] font-black text-[#2f7d7a] active:scale-95"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="tabular-nums">
                {snapshot.story.discoveredIds.length}/{STORY_FRAGMENTS.length}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenDaily();
              }}
              aria-label="Abrir recompensa diária"
              className="hud-button-secondary relative flex h-7 cursor-pointer items-center gap-1 rounded-xl px-2 text-[10px] font-black text-[#b56614] active:scale-95"
            >
              <Gift className="h-3.5 w-3.5" />
              <span>Prêmio</span>
              {snapshot.dailyRewardCanClaim && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#fbf4e4] bg-[#e05b38]" />
              )}
            </button>
          </div>

          {/* Tutorial curto e interativo */}
          {!modalOpen && (
            <TutorialCard tutorial={snapshot.tutorial} onDismiss={onDismissTutorial} />
          )}
        </div>

        {/* Centro: Bússola (desktop e tablet) */}
        <div className="hidden pt-0.5 sm:block">
          <CompassBar
            playerX={snapshot.playerCoords.x}
            playerZ={snapshot.playerCoords.z}
            cameraYaw={snapshot.cameraYaw}
            markers={snapshot.compassMarkers}
          />
        </div>

        {/* Direita: Progresso/Missões, Mapa, Mochila, Som (desktop), Pausa */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenProgression();
            }}
            aria-label="Abrir progresso e missões"
            className="hud-button-secondary relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl sm:h-11 sm:w-11"
          >
            <Award className="h-5 w-5 text-[#b57314]" />
            {snapshot.pendingNotifications > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#fbf4e4] bg-[#c85b35] px-1 text-[10px] font-black leading-none text-[#fffaf0]">
                {snapshot.pendingNotifications}
              </span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenMap();
            }}
            aria-label="Abrir mapa da ilha"
            className="hud-button-secondary flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl sm:h-11 sm:w-11"
          >
            <MapIcon className="h-5 w-5 text-[#2f8c89]" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenInventory();
            }}
            aria-label={`Abrir mochila (${snapshot.inventory.totalCollected} itens)`}
            className="hud-button-secondary flex h-10 cursor-pointer items-center gap-1.5 rounded-2xl px-2.5 sm:h-11 sm:gap-2 sm:px-3"
          >
            <Backpack className="h-5 w-5 text-[#7a5236]" />
            <span className="tabular-nums font-display text-base font-black text-[#3b312b]">
              {snapshot.inventory.totalCollected}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={snapshot.muted ? 'Ativar som' : 'Silenciar som'}
            className="hud-button-secondary hidden h-10 w-10 cursor-pointer items-center justify-center rounded-2xl sm:flex sm:h-11 sm:w-11"
          >
            {snapshot.muted ? (
              <VolumeX className="h-5 w-5 text-[#8a4d42]" />
            ) : (
              <Volume2 className="h-5 w-5 text-[#2f8c89]" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pausar jogo"
            className="hud-button-secondary flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl sm:h-11 sm:w-11"
          >
            <Pause className="h-5 w-5 text-[#3b312b]" />
          </button>
        </div>
      </div>

      {/* Toast contextual (coleta, chave, desbloqueio, nova região) */}
      {toast && !modalOpen && (
        <div
          key={toast.seq}
          className="hud-card pointer-events-none fixed top-20 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-2xl px-4 py-2"
        >
          {toast.kind === 'resource' && toast.resourceId && (
            <ResourceIcon id={toast.resourceId} className="h-6 w-6" />
          )}
          {toast.kind === 'key' && <KeyRound className="h-5 w-5 text-[#c78610]" />}
          {toast.kind === 'gate' && <Unlock className="h-5 w-5 text-[#3f9142]" />}
          {toast.kind === 'locked' && <Lock className="h-5 w-5 text-[#9c5a2c]" />}
          {toast.kind === 'region' && <MapIcon className="h-5 w-5 text-[#2f8c89]" />}
          {toast.kind === 'defeat' && <Sparkles className="h-5 w-5 text-[#d4961a]" />}
          {toast.kind === 'heal' && <Heart className="h-5 w-5 fill-[#e05b5b] text-[#a33838]" />}
          {toast.kind === 'rest' && <Sun className="h-5 w-5 text-[#e08b28]" />}
          {toast.kind === 'levelup' && <Award className="h-5 w-5 text-[#c78610]" />}
          {toast.kind === 'quest' && <ScrollText className="h-5 w-5 text-[#3f9142]" />}
          {toast.kind === 'upgrade' && <Sparkles className="h-5 w-5 text-[#2f9e9b]" />}
          {toast.kind === 'mount' && <Feather className="h-5 w-5 text-[#7e8ec9]" />}
          {toast.kind === 'story' && <BookOpen className="h-5 w-5 text-[#2f8c89]" />}
          {toast.kind === 'daily' && <Gift className="h-5 w-5 text-[#d9841c]" />}
          {toast.kind === 'tutorial' && <Award className="h-5 w-5 text-[#3f9142]" />}
          <span className="font-display whitespace-nowrap text-sm font-black text-[#3b312b]">
            {toast.text}
          </span>
        </div>
      )}

      {/* Controles inferiores ergonômicos para uso com uma mão */}
      {!modalOpen && (
        <div className="flex items-end justify-between gap-4 pb-1 sm:pb-2">
          <VirtualJoystick onVectorChange={onJoystickChange} />

          <div className="flex flex-col items-end gap-2">
            {target && (
              <div className="hud-card flex items-center gap-2 rounded-2xl px-3 py-1.5">
                {target.kind === 'resource' && (
                  <ResourceIcon id={target.resourceId} className="h-5 w-5" />
                )}
                {target.kind === 'key' && <KeyRound className="h-4 w-4 text-[#c78610]" />}
                {target.kind === 'gate' &&
                  (target.canUnlock ? (
                    <Unlock className="h-4 w-4 text-[#3f9142]" />
                  ) : (
                    <Lock className="h-4 w-4 text-[#9c5a2c]" />
                  ))}
                {target.kind === 'story' && (
                  <BookOpen className="h-4 w-4 text-[#2f8c89]" />
                )}
                <span className="font-display text-xs font-extrabold text-[#3b312b]">
                  {target.kind === 'gate' ? `${target.label} · ${target.requirementText}` : target.label}
                </span>
              </div>
            )}

            {/* Barra compacta de montarias e voo acima dos botões de ação */}
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
              {snapshot.isMounted && (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                      onSetFlightVertical(1);
                    }}
                    onPointerUp={() => onSetFlightVertical(0)}
                    onPointerCancel={() => onSetFlightVertical(0)}
                    onPointerLeave={() => onSetFlightVertical(0)}
                    aria-label="Subir / Voar (R)"
                    className="hud-button-secondary flex h-9 cursor-pointer items-center gap-1 rounded-xl px-2.5 text-[11px] font-black text-[#32467c] active:scale-95 sm:h-10"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                    <span className="font-display hidden sm:inline">Subir</span>
                  </button>

                  {snapshot.activeMountEnv === 'ceu' && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        onSetFlightVertical(-1);
                      }}
                      onPointerUp={() => onSetFlightVertical(0)}
                      onPointerCancel={() => onSetFlightVertical(0)}
                      onPointerLeave={() => onSetFlightVertical(0)}
                      aria-label="Descer altitude (C)"
                      className="hud-button-secondary flex h-9 cursor-pointer items-center gap-1 rounded-xl px-2.5 text-[11px] font-black text-[#5c4836] active:scale-95 sm:h-10"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                      <span className="font-display hidden sm:inline">Descer</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenMounts();
                }}
                aria-label="Abrir galeria de montarias (B)"
                className="hud-button-secondary flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[#3b312b] active:scale-95 sm:h-10"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#8a57c2]" />
                <span className="font-display hidden text-[11px] font-black sm:inline">
                  Montarias
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMount();
                }}
                aria-label={snapshot.isMounted ? 'Desmontar (V)' : 'Montar (V)'}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-2 px-3 font-display text-[11px] font-black transition-transform active:scale-95 sm:h-10"
                style={{
                  backgroundColor:
                    snapshot.isMounted && snapshot.activeMountEnv
                      ? MOUNT_ENV_META[snapshot.activeMountEnv].color
                      : 'rgba(251, 244, 228, 0.92)',
                  borderColor:
                    snapshot.isMounted && snapshot.activeMountEnv ? '#2b323b' : '#8e6d4e',
                  color: snapshot.isMounted ? '#fffdf8' : '#3b312b',
                  boxShadow: '0 2px 0 rgba(58, 42, 28, 0.28)',
                }}
              >
                <MountEnvBadgeIcon
                  env={snapshot.activeMountEnv ?? 'terra'}
                  className="h-3.5 w-3.5"
                />
                <span>
                  {snapshot.isMounted && snapshot.activeMountVariant
                    ? MOUNT_VARIANTS[snapshot.activeMountVariant].name.split(' ')[0]
                    : 'Montar'}
                </span>
                {snapshot.isMounted && snapshot.activeMountEnv === 'ceu' && (
                  <span className="tabular-nums rounded bg-black/20 px-1 text-[9px] font-black">
                    {Math.round(snapshot.mountAltitude)}m
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-end gap-2.5 sm:gap-3">
              {/* Botão Esquivar */}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDodge();
                }}
                aria-label="Esquivar (Shift ou K)"
                className="pointer-events-auto flex h-14 w-14 cursor-pointer flex-col items-center justify-center rounded-full border-[3px] transition-transform duration-100 active:scale-95 sm:h-16 sm:w-16"
                style={{
                  backgroundColor: snapshot.canDodge ? '#54bfd0' : 'rgba(220, 232, 235, 0.7)',
                  borderColor: snapshot.canDodge ? '#1f6473' : '#7b8c91',
                  color: snapshot.canDodge ? '#123a44' : '#65757a',
                  boxShadow: snapshot.canDodge
                    ? '0 4px 0 #267887, 0 8px 16px rgba(24, 46, 54, 0.28)'
                    : '0 3px 0 rgba(70, 88, 92, 0.3)',
                }}
              >
                <Wind className="h-5 w-5 sm:h-6 sm:w-6" />
                <span className="font-display mt-0.5 text-[9px] font-black uppercase leading-none">
                  Esquiva
                </span>
              </button>

              {/* Botão Atacar */}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onAttack();
                }}
                aria-label="Atacar (J ou F)"
                className="pointer-events-auto flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-full border-[3px] transition-transform duration-100 active:scale-95 sm:h-[74px] sm:w-[74px]"
                style={{
                  backgroundColor: snapshot.canAttack ? '#ee834b' : 'rgba(235, 215, 200, 0.72)',
                  borderColor: snapshot.canAttack ? '#873a1b' : '#8f7b6e',
                  color: snapshot.canAttack ? '#3b180b' : '#6f5f54',
                  boxShadow: snapshot.canAttack
                    ? '0 4px 0 #a34d22, 0 9px 18px rgba(48, 22, 12, 0.32)'
                    : '0 3px 0 rgba(90, 72, 62, 0.3)',
                }}
              >
                <Swords className="h-6 w-6 sm:h-7 sm:w-7" />
                <span className="font-display mt-0.5 text-[9px] font-black uppercase leading-none">
                  Atacar
                </span>
              </button>

              {/* Botão Principal de Ação / Coleta */}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onAction();
                }}
                aria-label={
                  target
                    ? target.kind === 'gate'
                      ? target.canUnlock
                        ? `Abrir ${target.label}`
                        : `Ver requisito de ${target.label}`
                      : target.kind === 'key'
                        ? `Pegar ${target.label}`
                        : `Coletar ${target.label}`
                    : 'Botão de ação'
                }
                className="pointer-events-auto flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-full border-[3px] transition-transform duration-100 active:scale-95 sm:h-22 sm:w-22"
                style={{
                  backgroundColor: isActiveAction
                    ? target.kind === 'gate' && !target.canUnlock
                      ? '#efe2c6'
                      : '#e8a838'
                    : 'rgba(251, 244, 228, 0.72)',
                  borderColor: isActiveAction ? '#7d4e1f' : '#8e6d4e',
                  color: isActiveAction ? '#362516' : '#6e5a4b',
                  boxShadow: isActiveAction
                    ? '0 5px 0 #9f6722, 0 10px 22px rgba(45, 30, 14, 0.35)'
                    : '0 4px 0 rgba(94, 68, 45, 0.35), 0 8px 16px rgba(26, 36, 40, 0.16)',
                }}
              >
                {target?.kind === 'resource' ? (
                  <>
                    <ResourceIcon id={target.resourceId} className="h-7 w-7" />
                    <span className="font-display mt-0.5 text-[11px] font-black uppercase">
                      Coletar
                    </span>
                  </>
                ) : target?.kind === 'key' ? (
                  <>
                    <KeyRound className="h-7 w-7" />
                    <span className="font-display mt-0.5 text-[10px] font-black uppercase">
                      Pegar
                    </span>
                  </>
                ) : target?.kind === 'gate' ? (
                  <>
                    {target.canUnlock ? (
                      <Unlock className="h-7 w-7" />
                    ) : (
                      <Lock className="h-6 w-6" />
                    )}
                    <span className="font-display mt-0.5 text-[10px] font-black uppercase">
                      {target.canUnlock ? 'Abrir' : 'Selado'}
                    </span>
                  </>
                ) : target?.kind === 'story' ? (
                  <>
                    <BookOpen className="h-7 w-7" />
                    <span className="font-display mt-0.5 text-[10px] font-black uppercase">
                      {target.storyKind === 'npc' ? 'Falar' : 'Ler'}
                    </span>
                  </>
                ) : (
                  <>
                    <Hand className="h-6 w-6 opacity-75" />
                    <span className="font-display mt-0.5 text-[10px] font-extrabold uppercase">
                      Ação
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
