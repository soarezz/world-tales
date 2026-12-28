/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { DailyRewardModal } from './components/DailyRewardModal';
import { HudOverlay } from './components/HudOverlay';
import { InventoryModal } from './components/InventoryModal';
import { MapModal } from './components/MapModal';
import { MountsModal } from './components/MountsModal';
import { PauseModal } from './components/PauseModal';
import { ProgressionModal } from './components/ProgressionModal';
import { IlhaBrumaLogo } from './components/ResourceIcons';
import { StoryModal } from './components/StoryModal';
import { createIslandEngine, type IslandEngineHandle } from './game/engine';
import { DEFAULT_ISLAND_ID } from './game/islands';
import { sanitizeMountState } from './game/mounts';
import { sanitizeProgression, xpRequiredForLevel } from './game/progression';
import {
  computeDailyRewardStatus,
  sanitizeDailyRewardState,
  sanitizeStoryState,
  sanitizeTutorialState,
} from './game/story';
import {
  createDefaultSave,
  deserializeSaveData,
  getDayPhase,
  LEGACY_SAVE_STORAGE_KEY,
  SAVE_STORAGE_KEY,
  serializeSaveData,
} from './game/rules';
import type { GameScreen, HudSnapshot, IslandDefinition } from './game/types';

function loadInitialSave() {
  try {
    const rawV2 = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (rawV2) return deserializeSaveData(rawV2);
    const rawV1 = window.localStorage.getItem(LEGACY_SAVE_STORAGE_KEY);
    return deserializeSaveData(rawV1);
  } catch {
    return createDefaultSave();
  }
}

function getAutostartFlag(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<IslandEngineHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastSeqRef = useRef<number>(0);

  const [initialSave] = useState(loadInitialSave);
  const [initialScreen] = useState<GameScreen>(() => (getAutostartFlag() ? 'playing' : 'title'));
  const [activeModal, setActiveModal] = useState<'none' | 'inventory' | 'map' | 'progression' | 'mounts' | 'story' | 'daily'>('none');
  const [activeStoryFragmentId, setActiveStoryFragmentId] = useState<string | null>(null);
  const [islandDef, setIslandDef] = useState<IslandDefinition | null>(null);
  const [toast, setToast] = useState<HudSnapshot['lastEvent']>(null);

  const [snapshot, setSnapshot] = useState<HudSnapshot>(() => {
    const dp = getDayPhase(initialSave.timeOfDay);
    const prog = sanitizeProgression(initialSave.progression);
    return {
      screen: initialScreen,
      islandId: initialSave.currentIslandId || DEFAULT_ISLAND_ID,
      islandName: 'Ilha Bruma',
      inventory: initialSave.inventory,
      timeOfDay: initialSave.timeOfDay,
      dayPhase: dp.phase,
      dayPhaseLabel: dp.label,
      clockText: '08:35',
      weatherLabel: 'Sol',
      region: 'bosque',
      regionLabel: 'Bosque Brisa',
      unlockedGates: initialSave.unlockedGates,
      discoveredRegions: initialSave.discoveredRegions,
      totalRegions: 4,
      nearbyTarget: null,
      elapsedPlaySeconds: initialSave.elapsedPlaySeconds,
      muted: false,
      playerCoords: { x: 0, z: 12 },
      playerYaw: Math.PI,
      cameraYaw: 0,
      hp: 100 + prog.upgrades.vitalidade * 20,
      maxHp: 100 + prog.upgrades.vitalidade * 20,
      stamina: 100 + prog.upgrades.energia * 15,
      maxStamina: 100 + prog.upgrades.energia * 15,
      canAttack: true,
      canDodge: true,
      defeatedCreatures: initialSave.defeatedCreatures ?? 0,
      progression: prog,
      xpToNextLevel: xpRequiredForLevel(prog.level),
      pendingNotifications: prog.skillPoints,
      isMounted: false,
      activeMountEnv: null,
      activeMountVariant: null,
      mountAltitude: 0,
      mounts: sanitizeMountState(initialSave.mounts),
      tutorial: sanitizeTutorialState(initialSave.tutorial),
      story: sanitizeStoryState(initialSave.story),
      dailyReward: sanitizeDailyRewardState(initialSave.dailyReward),
      dailyRewardCanClaim: computeDailyRewardStatus(sanitizeDailyRewardState(initialSave.dailyReward)).canClaim,
      lastEvent: null,
      compassMarkers: [],
    };
  });

  useEffect(() => {
    document.body.dataset.state = snapshot.screen;
  }, [snapshot.screen]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const handle = createIslandEngine(el, initialSave, initialScreen, {
      onSnapshot: (nextSnap) => {
        setSnapshot(nextSnap);
        if (nextSnap.lastEvent && nextSnap.lastEvent.seq !== lastSeqRef.current) {
          lastSeqRef.current = nextSnap.lastEvent.seq;
          setToast(nextSnap.lastEvent);
          if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
        }
      },
      onSave: (save) => {
        try {
          window.localStorage.setItem(SAVE_STORAGE_KEY, serializeSaveData(save));
        } catch {
          // Armazenamento indisponível
        }
      },
      onStoryOpen: (fragmentId) => {
        setActiveStoryFragmentId(fragmentId);
        setActiveModal('story');
      },
    });
    engineRef.current = handle;
    setIslandDef(handle.getIslandDefinition());

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      handle.dispose();
      engineRef.current = null;
    };
  }, [initialSave, initialScreen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (snapshot.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.setScreen('playing');
        return;
      }
      if (snapshot.screen === 'playing' && e.code === 'KeyI') {
        e.preventDefault();
        setActiveModal((m) => (m === 'inventory' ? 'none' : 'inventory'));
        return;
      }
      if (snapshot.screen === 'playing' && (e.code === 'KeyM' || e.code === 'Tab')) {
        e.preventDefault();
        setActiveModal((m) => (m === 'map' ? 'none' : 'map'));
        return;
      }
      if (snapshot.screen === 'playing' && (e.code === 'KeyQ' || e.code === 'KeyU')) {
        e.preventDefault();
        setActiveModal((m) => (m === 'progression' ? 'none' : 'progression'));
        return;
      }
      if (snapshot.screen === 'playing' && e.code === 'KeyB') {
        e.preventDefault();
        setActiveModal((m) => (m === 'mounts' ? 'none' : 'mounts'));
        return;
      }
      if (snapshot.screen === 'playing' && e.code === 'KeyH') {
        e.preventDefault();
        setActiveStoryFragmentId(null);
        setActiveModal((m) => (m === 'story' ? 'none' : 'story'));
        return;
      }
      if (snapshot.screen === 'playing' && e.code === 'KeyL') {
        e.preventDefault();
        setActiveModal((m) => (m === 'daily' ? 'none' : 'daily'));
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (activeModal !== 'none') {
          setActiveModal('none');
        } else if (snapshot.screen === 'playing') {
          engineRef.current?.setScreen('paused');
        } else if (snapshot.screen === 'paused') {
          engineRef.current?.setScreen('playing');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snapshot.screen, activeModal]);

  const handleStart = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setActiveModal('none');
    engineRef.current?.setScreen('playing');
  };

  return (
    <main className="relative h-full w-full overflow-hidden">
      <div
        ref={mountRef}
        data-testid="game-canvas-mount"
        className="absolute inset-0 h-full w-full"
      />

      {snapshot.screen === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-8 sm:py-11">
          <div className="mt-1 flex flex-col items-center">
            <IlhaBrumaLogo className="w-[330px] sm:w-[480px]" />
          </div>

          <div className="flex flex-col items-center gap-5 pb-2">
            <button
              type="button"
              data-start="true"
              onClick={handleStart}
              className="hud-button-primary pointer-events-auto cursor-pointer rounded-3xl px-12 py-4 font-display text-2xl font-black tracking-wide"
            >
              Jogar
            </button>

            <p className="hud-text-shadow text-center text-xs font-bold tracking-wide text-[#fbf4e4] sm:text-sm">
              WASD: Mover · E: Coletar · J: Atacar · Shift: Esquiva · V: Montar · R/C: Voar · B: Montarias
            </p>
          </div>
        </div>
      )}

      {snapshot.screen === 'playing' && (
        <HudOverlay
          snapshot={snapshot}
          modalOpen={activeModal !== 'none'}
          onJoystickChange={(x, y) => engineRef.current?.setJoystickVector(x, y)}
          onAction={() => {
            engineRef.current?.triggerAction();
          }}
          onAttack={() => {
            engineRef.current?.triggerAttack();
          }}
          onDodge={() => {
            engineRef.current?.triggerDodge();
          }}
          onOpenInventory={() => setActiveModal('inventory')}
          onOpenMap={() => setActiveModal('map')}
          onOpenProgression={() => setActiveModal('progression')}
          onToggleMount={() => {
            engineRef.current?.toggleMount();
          }}
          onOpenMounts={() => setActiveModal('mounts')}
          onSetFlightVertical={(dir) => {
            engineRef.current?.setVerticalInput(dir);
          }}
          onOpenStory={() => {
            setActiveStoryFragmentId(null);
            setActiveModal('story');
          }}
          onOpenDaily={() => setActiveModal('daily')}
          onDismissTutorial={() => {
            engineRef.current?.dismissTutorial();
          }}
          onToggleMute={() => {
            engineRef.current?.toggleMute();
          }}
          onPause={() => {
            setActiveModal('none');
            engineRef.current?.setScreen('paused');
          }}
          onAdvanceTime={() => {
            engineRef.current?.advanceToNextPhase();
          }}
          toast={toast}
        />
      )}

      {snapshot.screen === 'playing' && activeModal === 'inventory' && (
        <InventoryModal
          inventory={snapshot.inventory}
          onClose={() => setActiveModal('none')}
        />
      )}

      {snapshot.screen === 'playing' && activeModal === 'map' && islandDef && (
        <MapModal
          island={islandDef}
          snapshot={snapshot}
          onClose={() => setActiveModal('none')}
        />
      )}

      {snapshot.screen === 'playing' && activeModal === 'progression' && (
        <ProgressionModal
          snapshot={snapshot}
          onClaimQuest={(id) => {
            engineRef.current?.claimQuest(id);
          }}
          onBuyUpgrade={(id, method) => {
            engineRef.current?.buyUpgrade(id, method);
          }}
          onClose={() => setActiveModal('none')}
        />
      )}

      {snapshot.screen === 'playing' && activeModal === 'mounts' && (
        <MountsModal
          snapshot={snapshot}
          onSelectMount={(variantId) => {
            engineRef.current?.selectOrUnlockMount(variantId);
          }}
          onClose={() => setActiveModal('none')}
        />
      )}

      {snapshot.screen === 'playing' && activeModal === 'story' && (
        <StoryModal
          snapshot={snapshot}
          activeFragmentId={activeStoryFragmentId}
          onSelectFragment={(id) => setActiveStoryFragmentId(id)}
          onClose={() => {
            setActiveStoryFragmentId(null);
            setActiveModal('none');
          }}
        />
      )}

      {snapshot.screen === 'playing' && activeModal === 'daily' && (
        <DailyRewardModal
          snapshot={snapshot}
          onClaim={() => {
            engineRef.current?.claimDailyRewardNow();
          }}
          onClose={() => setActiveModal('none')}
        />
      )}

      {snapshot.screen === 'paused' && (
        <PauseModal
          snapshot={snapshot}
          onResume={() => engineRef.current?.setScreen('playing')}
          onAdvanceTime={() => engineRef.current?.advanceToNextPhase()}
          onToggleMute={() => {
            engineRef.current?.toggleMute();
          }}
          onReset={() => {
            engineRef.current?.resetProgress();
            engineRef.current?.setScreen('playing');
          }}
          onReturnTitle={() => {
            setActiveModal('none');
            engineRef.current?.setScreen('title');
          }}
        />
      )}
    </main>
  );
}
