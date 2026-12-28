import type { MountEnv, MountSaveState, MountVariantDef, MountVariantId } from './types';

export const MOUNT_VARIANTS: Record<MountVariantId, MountVariantDef> = {
  cervo_comum: {
    id: 'cervo_comum',
    env: 'terra',
    rarity: 'comum',
    name: 'Cervo de Cristal',
    description: 'Ágil e gentil pelas trilhas da ilha, com chifres de cristal turquesa.',
    speed: 13.5,
    priceCoins: 0,
    primaryColor: '#f2ddc0',
    secondaryColor: '#2d9c96',
    accentColor: '#56e6de',
    emissiveColor: '#25b5ad',
    emissiveIntensity: 0.55,
  },
  cervo_raro: {
    id: 'cervo_raro',
    env: 'terra',
    rarity: 'rara',
    name: 'Cervo Aurora',
    description: 'Variante rara de pelagem perolada e chifres brilhantes cor de aurora.',
    speed: 14.8,
    priceCoins: 120,
    primaryColor: '#ebe0ff',
    secondaryColor: '#8d5fd6',
    accentColor: '#ff9ee5',
    emissiveColor: '#e85fc6',
    emissiveIntensity: 0.95,
  },
  tartaruga_comum: {
    id: 'tartaruga_comum',
    env: 'agua',
    rarity: 'comum',
    name: 'Tartaruga Marinha',
    description: 'Desliza suavemente pelas ondas e permite explorar todo o oceano.',
    speed: 11.5,
    priceCoins: 0,
    primaryColor: '#2f8c8a',
    secondaryColor: '#8cd4b7',
    accentColor: '#c9f2e0',
    emissiveColor: '#2a9cb0',
    emissiveIntensity: 0.2,
  },
  tartaruga_raro: {
    id: 'tartaruga_raro',
    env: 'agua',
    rarity: 'rara',
    name: 'Tartaruga Coral',
    description: 'Variante rara com casco safira e reflexos dourados do fundo do mar.',
    speed: 12.8,
    priceCoins: 140,
    primaryColor: '#4563d4',
    secondaryColor: '#ffbe6b',
    accentColor: '#ffe7ad',
    emissiveColor: '#ffaa3d',
    emissiveIntensity: 0.68,
  },
  ave_comum: {
    id: 'ave_comum',
    env: 'ceu',
    rarity: 'comum',
    name: 'Ave do Vento',
    description: 'Asas amplas e calmas para voar livremente até as ilhas flutuantes.',
    speed: 15.0,
    priceCoins: 0,
    primaryColor: '#5cb7eb',
    secondaryColor: '#fff5de',
    accentColor: '#f2c144',
    emissiveColor: '#69c9ff',
    emissiveIntensity: 0.25,
  },
  ave_raro: {
    id: 'ave_raro',
    env: 'ceu',
    rarity: 'rara',
    name: 'Ave Solar',
    description: 'Variante rara com plumagem dourada luminosa como o entardecer.',
    speed: 16.5,
    priceCoins: 160,
    primaryColor: '#ffad42',
    secondaryColor: '#fff4c4',
    accentColor: '#ff6f61',
    emissiveColor: '#ffb830',
    emissiveIntensity: 0.8,
  },
};

export const MOUNT_ENV_META: Record<MountEnv, { label: string; color: string }> = {
  terra: { label: 'Terra', color: '#58b358' },
  agua: { label: 'Água', color: '#3cc1c6' },
  ceu: { label: 'Céu', color: '#7e8ec9' },
};

export const MOUNT_LIST_BY_ENV: Record<MountEnv, MountVariantId[]> = {
  terra: ['cervo_comum', 'cervo_raro'],
  agua: ['tartaruga_comum', 'tartaruga_raro'],
  ceu: ['ave_comum', 'ave_raro'],
};

export interface SkyIslandSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  hasTree: boolean;
}

/**
 * Ilhas flutuantes ao redor da Ilha Bruma para exploração livre com a Ave do Vento.
 */
export const SKY_ISLANDS: SkyIslandSpec[] = [
  { id: 'sky_east', x: 38, y: 18.0, z: -26, radius: 7.0, hasTree: true },
  { id: 'sky_west', x: -38, y: 19.5, z: -30, radius: 6.4, hasTree: true },
  { id: 'sky_north', x: 18, y: 21.5, z: -58, radius: 8.2, hasTree: true },
];

export const MAX_FLIGHT_ALTITUDE = 28;
export const FLIGHT_CLIMB_SPEED = 8.5;
export const OCEAN_SWIM_RADIUS = 112;

const ALL_MOUNT_IDS = new Set<MountVariantId>(Object.keys(MOUNT_VARIANTS) as MountVariantId[]);

export function createInitialMountState(): MountSaveState {
  return {
    unlocked: ['cervo_comum', 'tartaruga_comum', 'ave_comum'],
    selected: {
      terra: 'cervo_comum',
      agua: 'tartaruga_comum',
      ceu: 'ave_comum',
    },
  };
}

export function sanitizeMountState(raw: Partial<MountSaveState> | undefined): MountSaveState {
  const base = createInitialMountState();
  if (!raw) return base;
  const unlockedSet = new Set<MountVariantId>(base.unlocked);
  if (Array.isArray(raw.unlocked)) {
    for (const id of raw.unlocked) {
      if (ALL_MOUNT_IDS.has(id as MountVariantId)) {
        unlockedSet.add(id as MountVariantId);
      }
    }
  }
  const pickSelected = (env: MountEnv): MountVariantId => {
    const candidate = raw.selected?.[env];
    if (
      candidate &&
      ALL_MOUNT_IDS.has(candidate) &&
      MOUNT_VARIANTS[candidate].env === env &&
      unlockedSet.has(candidate)
    ) {
      return candidate;
    }
    return base.selected[env];
  };
  return {
    unlocked: Array.from(unlockedSet),
    selected: {
      terra: pickSelected('terra'),
      agua: pickSelected('agua'),
      ceu: pickSelected('ceu'),
    },
  };
}

/**
 * Resolve automaticamente qual ambiente de montaria usar com base na altura do terreno e altitude de voo.
 */
export function resolveMountEnvForPosition(
  groundHeight: number,
  playerY: number,
  waterLevel = 0,
  wasFlying = false,
): MountEnv {
  const aboveGround = playerY - Math.max(groundHeight, waterLevel);
  if (wasFlying && aboveGround > 0.75) return 'ceu';
  if (aboveGround > 2.2) return 'ceu';
  if (groundHeight < waterLevel - 0.12) return 'agua';
  return 'terra';
}

export function unlockMountVariant(
  state: MountSaveState,
  variantId: MountVariantId,
  currentCoins: number,
): { ok: boolean; remainingCoins: number } {
  const def = MOUNT_VARIANTS[variantId];
  if (state.unlocked.includes(variantId)) {
    state.selected[def.env] = variantId;
    return { ok: true, remainingCoins: currentCoins };
  }
  if (currentCoins < def.priceCoins) {
    return { ok: false, remainingCoins: currentCoins };
  }
  state.unlocked.push(variantId);
  state.selected[def.env] = variantId;
  return { ok: true, remainingCoins: currentCoins - def.priceCoins };
}

export function getSkyIslandSupportY(x: number, y: number, z: number): number | null {
  for (let i = 0; i < SKY_ISLANDS.length; i++) {
    const si = SKY_ISLANDS[i];
    const dist = Math.hypot(x - si.x, z - si.z);
    if (dist <= si.radius - 0.4 && y >= si.y - 1.2 && y <= si.y + 4.0) {
      return si.y;
    }
  }
  return null;
}
