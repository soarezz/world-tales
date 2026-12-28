import { DEFAULT_ISLAND_ID } from './islands';
import { createInitialMountState, sanitizeMountState } from './mounts';
import { DAY_NIGHT_KEYFRAMES, KEY_DEFS, RESOURCE_DEFS, type LightingKeyframe } from './palette';
import { createInitialProgression, sanitizeProgression } from './progression';
import {
  createInitialDailyRewardState,
  createInitialStoryState,
  createInitialTutorialState,
  sanitizeDailyRewardState,
  sanitizeStoryState,
  sanitizeTutorialState,
} from './story';
import type {
  DayPhase,
  GateDefinition,
  InteractTarget,
  InventoryState,
  KeyItemId,
  KeyPickupDefinition,
  RegionId,
  ResourceId,
  ResourceNodeState,
  SaveData,
} from './types';

export const SAVE_STORAGE_KEY = 'world_tales_save_v2';
export const LEGACY_SAVE_STORAGE_KEY = 'ilha_bruma_save_v1';
export const DAY_CYCLE_DURATION_SECONDS = 180;
export const INTERACT_RADIUS = 3.25;
export const GATE_INTERACT_RADIUS = 4.2;

export function createEmptyInventory(): InventoryState {
  return {
    counts: {
      madeira: 0,
      pedra: 0,
      fruta_brilha: 0,
      cristal_bruma: 0,
      flor_solar: 0,
    },
    keys: [],
    totalCollected: 0,
  };
}

export function addResourceToInventory(
  inv: InventoryState,
  resourceId: ResourceId,
  amount = 1,
): InventoryState {
  const safeAmount = Math.max(0, Math.floor(amount));
  if (safeAmount === 0) return inv;
  return {
    ...inv,
    counts: {
      ...inv.counts,
      [resourceId]: (inv.counts[resourceId] ?? 0) + safeAmount,
    },
    totalCollected: inv.totalCollected + safeAmount,
  };
}

export function addKeyToInventory(inv: InventoryState, keyId: KeyItemId): InventoryState {
  if (inv.keys.includes(keyId)) return inv;
  return {
    ...inv,
    keys: [...inv.keys, keyId],
  };
}

export function canUnlockGate(gate: GateDefinition, inv: InventoryState): boolean {
  if (gate.requirement.resources) {
    for (const [resId, needed] of Object.entries(gate.requirement.resources) as Array<
      [ResourceId, number]
    >) {
      if ((inv.counts[resId] ?? 0) < needed) return false;
    }
  }
  if (gate.requirement.keys) {
    for (const keyId of gate.requirement.keys) {
      if (!inv.keys.includes(keyId)) return false;
    }
  }
  return true;
}

export function formatGateRequirementProgress(gate: GateDefinition, inv: InventoryState): string {
  const parts: string[] = [];
  if (gate.requirement.resources) {
    for (const [resId, needed] of Object.entries(gate.requirement.resources) as Array<
      [ResourceId, number]
    >) {
      const have = inv.counts[resId] ?? 0;
      parts.push(`${have}/${needed} ${RESOURCE_DEFS[resId].shortName}`);
    }
  }
  if (gate.requirement.keys) {
    for (const keyId of gate.requirement.keys) {
      const has = inv.keys.includes(keyId);
      parts.push(has ? `${KEY_DEFS[keyId].name} (OK)` : KEY_DEFS[keyId].name);
    }
  }
  return parts.join(' · ');
}

export function consumeGateResources(
  gate: GateDefinition,
  inv: InventoryState,
): InventoryState {
  if (!gate.requirement.resources) return inv;
  const nextCounts = { ...inv.counts };
  for (const [resId, needed] of Object.entries(gate.requirement.resources) as Array<
    [ResourceId, number]
  >) {
    nextCounts[resId] = Math.max(0, (nextCounts[resId] ?? 0) - needed);
  }
  return {
    ...inv,
    counts: nextCounts,
  };
}

export function advanceTimeOfDay(current: number, dtSeconds: number): number {
  const next = (current + dtSeconds / DAY_CYCLE_DURATION_SECONDS) % 1;
  return next < 0 ? next + 1 : next;
}

export function getDayPhase(timeOfDay: number): { phase: DayPhase; label: string } {
  const t = ((timeOfDay % 1) + 1) % 1;
  if (t >= 0.22 && t < 0.42) return { phase: 'manha', label: 'Manhã' };
  if (t >= 0.42 && t < 0.68) return { phase: 'dia', label: 'Dia' };
  if (t >= 0.68 && t < 0.84) return { phase: 'entardecer', label: 'Entardecer' };
  return { phase: 'noite', label: 'Noite' };
}

export function formatClock(timeOfDay: number): string {
  const t = ((timeOfDay % 1) + 1) % 1;
  const totalMinutes = Math.floor(t * 24 * 60);
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = Math.floor((totalMinutes % 60) / 5) * 5;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpHex(a: string, b: string, k: number): string {
  const [ar, ag, ab] = parseHexRgb(a);
  const [br, bg, bb] = parseHexRgb(b);
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

export function sampleLightingKeyframe(timeOfDay: number): LightingKeyframe {
  const t = ((timeOfDay % 1) + 1) % 1;
  const frames = DAY_NIGHT_KEYFRAMES;
  let prev = frames[0];
  let next = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) {
    if (t >= frames[i].t && t <= frames[i + 1].t) {
      prev = frames[i];
      next = frames[i + 1];
      break;
    }
  }
  const span = next.t - prev.t || 1;
  const k = Math.max(0, Math.min(1, (t - prev.t) / span));
  return {
    t,
    skyTop: lerpHex(prev.skyTop, next.skyTop, k),
    skyHorizon: lerpHex(prev.skyHorizon, next.skyHorizon, k),
    fogColor: lerpHex(prev.fogColor, next.fogColor, k),
    sunColor: lerpHex(prev.sunColor, next.sunColor, k),
    sunIntensity: prev.sunIntensity + (next.sunIntensity - prev.sunIntensity) * k,
    hemiSky: lerpHex(prev.hemiSky, next.hemiSky, k),
    hemiGround: lerpHex(prev.hemiGround, next.hemiGround, k),
    hemiIntensity: prev.hemiIntensity + (next.hemiIntensity - prev.hemiIntensity) * k,
    exposure: prev.exposure + (next.exposure - prev.exposure) * k,
    ambientStars: prev.ambientStars + (next.ambientStars - prev.ambientStars) * k,
  };
}

/**
 * Calcula o ângulo relativo (-PI..PI) de um ponto no mundo em relação à direção da câmera na bússola.
 * Retorna 0 quando o marcador está diretamente à frente do jogador.
 */
export function computeCompassAngle(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  cameraYaw: number,
): number {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  // Direção frontal da câmera quando cameraYaw = 0 é (0, -1)
  const targetYaw = Math.atan2(-dx, -dz);
  let diff = targetYaw - cameraYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Encontra o alvo interativo mais próximo: Chave, Portão trancado ou Recurso.
 */
export function findNearestInteractTarget(
  playerX: number,
  playerZ: number,
  nodes: readonly ResourceNodeState[],
  keyPickups: readonly KeyPickupDefinition[],
  gates: readonly GateDefinition[],
  unlockedGates: ReadonlySet<string>,
  inv: InventoryState,
): InteractTarget | null {
  let best: InteractTarget | null = null;
  let bestDist = Infinity;

  // Chaves têm prioridade quando próximas
  for (let i = 0; i < keyPickups.length; i++) {
    const kp = keyPickups[i];
    if (inv.keys.includes(kp.keyId)) continue;
    const dist = Math.hypot(kp.x - playerX, kp.z - playerZ);
    if (dist <= INTERACT_RADIUS + 0.4 && dist < bestDist) {
      bestDist = dist;
      best = {
        kind: 'key',
        pickupId: kp.id,
        keyId: kp.keyId,
        label: KEY_DEFS[kp.keyId].name,
        distance: dist,
      };
    }
  }

  // Portões trancados
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    if (unlockedGates.has(g.id)) continue;
    const dist = Math.hypot(g.x - playerX, g.z - playerZ);
    if (dist <= GATE_INTERACT_RADIUS && dist < bestDist) {
      bestDist = dist;
      best = {
        kind: 'gate',
        gateId: g.id,
        label: g.name,
        canUnlock: canUnlockGate(g, inv),
        requirementText: formatGateRequirementProgress(g, inv),
        distance: dist,
      };
    }
  }

  // Recursos coletáveis
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node.available) continue;
    const dist = Math.hypot(node.x - playerX, node.z - playerZ);
    if (dist <= INTERACT_RADIUS && dist < bestDist) {
      bestDist = dist;
      best = {
        kind: 'resource',
        nodeId: node.id,
        resourceId: node.type,
        label: RESOURCE_DEFS[node.type].name,
        distance: dist,
      };
    }
  }

  return best;
}

export function tickNodeRespawns(
  nodes: ResourceNodeState[],
  dtSeconds: number,
): string[] {
  const respawnedIds: string[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node.available) {
      node.respawnRemaining -= dtSeconds;
      if (node.respawnRemaining <= 0) {
        node.available = true;
        node.respawnRemaining = 0;
        respawnedIds.push(node.id);
      }
    }
  }
  return respawnedIds;
}

export function collectNode(
  node: ResourceNodeState,
): { collected: ResourceId } | null {
  if (!node.available) return null;
  node.available = false;
  node.respawnRemaining = RESOURCE_DEFS[node.type].respawnSeconds;
  return { collected: node.type };
}

export function createDefaultSave(): SaveData {
  return {
    version: 2,
    currentIslandId: DEFAULT_ISLAND_ID,
    inventory: createEmptyInventory(),
    unlockedGates: [],
    discoveredRegions: ['bosque'],
    timeOfDay: 0.36,
    elapsedPlaySeconds: 0,
    defeatedCreatures: 0,
    progression: createInitialProgression(),
    mounts: createInitialMountState(),
    tutorial: createInitialTutorialState(),
    story: createInitialStoryState(),
    dailyReward: createInitialDailyRewardState(),
  };
}

export function serializeSaveData(data: SaveData): string {
  return JSON.stringify(data);
}

export function deserializeSaveData(raw: string | null): SaveData {
  if (!raw) return createDefaultSave();
  try {
    const parsed = JSON.parse(raw) as Omit<Partial<SaveData>, 'version'> & { version?: number };
    if (!parsed || (parsed.version !== 1 && parsed.version !== 2) || !parsed.inventory?.counts) {
      return createDefaultSave();
    }
    const base = createEmptyInventory();
    const c = parsed.inventory.counts;
    const counts: Record<ResourceId, number> = {
      madeira: Math.max(0, Number(c.madeira) || 0),
      pedra: Math.max(0, Number(c.pedra) || 0),
      fruta_brilha: Math.max(0, Number(c.fruta_brilha) || 0),
      cristal_bruma: Math.max(0, Number(c.cristal_bruma) || 0),
      flor_solar: Math.max(0, Number(c.flor_solar) || 0),
    };
    const total =
      counts.madeira +
      counts.pedra +
      counts.fruta_brilha +
      counts.cristal_bruma +
      counts.flor_solar;

    const validKeys: KeyItemId[] = Array.isArray(parsed.inventory.keys)
      ? parsed.inventory.keys.filter((k): k is KeyItemId => k === 'chave_solar')
      : [];

    const validGates = Array.isArray(parsed.unlockedGates)
      ? parsed.unlockedGates.filter((g): g is string => typeof g === 'string')
      : [];

    const validRegionSet = new Set<RegionId>(['bosque', 'praia', 'ruinas', 'pico']);
    const discovered = Array.isArray(parsed.discoveredRegions)
      ? parsed.discoveredRegions.filter((r): r is RegionId => validRegionSet.has(r))
      : ['bosque' as RegionId];
    if (!discovered.includes('bosque')) discovered.unshift('bosque');

    const timeOfDay =
      typeof parsed.timeOfDay === 'number' && Number.isFinite(parsed.timeOfDay)
        ? parsed.timeOfDay >= 0 && parsed.timeOfDay < 1
          ? parsed.timeOfDay
          : ((parsed.timeOfDay % 1) + 1) % 1
        : 0.36;
    const elapsedPlaySeconds =
      typeof parsed.elapsedPlaySeconds === 'number' && parsed.elapsedPlaySeconds >= 0
        ? parsed.elapsedPlaySeconds
        : 0;

    return {
      version: 2,
      currentIslandId:
        typeof parsed.currentIslandId === 'string' && parsed.currentIslandId
          ? parsed.currentIslandId
          : DEFAULT_ISLAND_ID,
      inventory: {
        counts: { ...base.counts, ...counts },
        keys: Array.from(new Set(validKeys)),
        totalCollected: Math.max(total, Number(parsed.inventory.totalCollected) || 0),
      },
      unlockedGates: Array.from(new Set(validGates)),
      discoveredRegions: Array.from(new Set(discovered)),
      timeOfDay,
      elapsedPlaySeconds,
      defeatedCreatures:
        typeof parsed.defeatedCreatures === 'number' && parsed.defeatedCreatures >= 0
          ? Math.floor(parsed.defeatedCreatures)
          : 0,
      progression: sanitizeProgression(parsed.progression),
      mounts: sanitizeMountState(parsed.mounts),
      tutorial: sanitizeTutorialState(parsed.tutorial),
      story: sanitizeStoryState(parsed.story),
      dailyReward: sanitizeDailyRewardState(parsed.dailyReward),
    };
  } catch {
    return createDefaultSave();
  }
}
