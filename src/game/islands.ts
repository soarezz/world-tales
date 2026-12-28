import {
  getRegionAt,
  groundHeightAt,
  groundNormalAt,
  ISLAND_RADIUS,
  isOnTrail,
  populateStarterIsland,
  WATER_LEVEL,
} from './terrain';
import type { GateDefinition, IslandDefinition, KeyPickupDefinition, RegionDefinition } from './types';

/**
 * Registro modular de ilhas do World Tales.
 * Para adicionar novas ilhas nas próximas etapas, basta criar um novo IslandDefinition
 * e registrá-lo em ISLAND_REGISTRY sem reescrever o motor 3D ou o HUD.
 */
export const DEFAULT_ISLAND_ID = 'ilha_bruma';

export function buildIlhaBruma(): IslandDefinition {
  const regions: RegionDefinition[] = [
    {
      id: 'bosque',
      label: 'Bosque Brisa',
      accent: '#58b358',
      description: 'Clareira ensolarada onde sua jornada começa.',
      center: { x: 8, z: 12 },
      initiallyLocked: false,
    },
    {
      id: 'praia',
      label: 'Praia das Conchas',
      accent: '#3cc1c6',
      description: 'Enseada tranquila a oeste. Dizem que há uma chave dourada por aqui.',
      center: { x: -24, z: 12 },
      initiallyLocked: false,
    },
    {
      id: 'ruinas',
      label: 'Ruínas do Sol',
      accent: '#e2a944',
      description: 'Santuário antigo cercado por cristais luminosos.',
      center: { x: 0, z: -12 },
      initiallyLocked: true,
      unlockedByGateId: 'gate_ruinas',
    },
    {
      id: 'pico',
      label: 'Pico da Bruma',
      accent: '#7e8ec9',
      description: 'Mirante alto com o Farol da Bruma vigiando o oceano.',
      center: { x: 0, z: -34 },
      initiallyLocked: true,
      unlockedByGateId: 'gate_pico',
    },
  ];

  const gates: GateDefinition[] = [
    {
      id: 'gate_ruinas',
      name: 'Portão das Ruínas',
      targetRegion: 'ruinas',
      x: 0,
      z: -1.5,
      width: 6.4,
      rotationY: 0,
      accentColor: '#e2a944',
      requirement: {
        resources: {
          madeira: 3,
          pedra: 3,
        },
      },
      requirementHint: '3 Madeiras + 3 Pedras',
    },
    {
      id: 'gate_pico',
      name: 'Portão do Pico',
      targetRegion: 'pico',
      x: 0,
      z: -22.5,
      width: 6.2,
      rotationY: 0,
      accentColor: '#7e8ec9',
      requirement: {
        keys: ['chave_solar'],
      },
      requirementHint: 'Chave Solar (na Praia)',
    },
  ];

  const keyPickups: KeyPickupDefinition[] = [
    {
      id: 'pickup_chave_solar',
      keyId: 'chave_solar',
      x: -27,
      z: 13.5,
      region: 'praia',
    },
  ];

  const { obstacles, nodes } = populateStarterIsland(gates);

  return {
    id: DEFAULT_ISLAND_ID,
    name: 'Ilha Bruma',
    radius: ISLAND_RADIUS,
    waterLevel: WATER_LEVEL,
    spawn: { x: 0, z: 12.5, yaw: Math.PI },
    regions,
    gates,
    keyPickups,
    obstacles,
    nodes,
    groundHeightAt,
    groundNormalAt,
    getRegionAt,
    isOnTrail,
  };
}

export const ISLAND_REGISTRY: Record<string, () => IslandDefinition> = {
  [DEFAULT_ISLAND_ID]: buildIlhaBruma,
};

export function createIslandById(id: string): IslandDefinition {
  const builder = ISLAND_REGISTRY[id] ?? ISLAND_REGISTRY[DEFAULT_ISLAND_ID];
  return builder();
}

export function listAvailableIslands(): Array<{ id: string; name: string }> {
  return [{ id: DEFAULT_ISLAND_ID, name: 'Ilha Bruma' }];
}
