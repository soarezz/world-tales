import type {
  InventoryState,
  ProgressionState,
  QuestDefinition,
  RegionId,
  ResourceId,
  UpgradeId,
  UpgradeState,
} from './types';

export interface UpgradeDefinition {
  id: UpgradeId;
  label: string;
  shortEffect: string;
  maxRank: number;
  baseCoinCost: number;
  accentColor: string;
}

export const UPGRADE_DEFS: Record<UpgradeId, UpgradeDefinition> = {
  vitalidade: {
    id: 'vitalidade',
    label: 'Vitalidade',
    shortEffect: '+20 Vida máxima',
    maxRank: 5,
    baseCoinCost: 30,
    accentColor: '#e05b5b',
  },
  energia: {
    id: 'energia',
    label: 'Fôlego',
    shortEffect: '+15 Energia máxima',
    maxRank: 5,
    baseCoinCost: 30,
    accentColor: '#e8a838',
  },
  forca: {
    id: 'forca',
    label: 'Brisa Forte',
    shortEffect: '+1 Dano de ataque',
    maxRank: 4,
    baseCoinCost: 40,
    accentColor: '#ee834b',
  },
  passos: {
    id: 'passos',
    label: 'Passos Leves',
    shortEffect: '+0,8 Velocidade',
    maxRank: 4,
    baseCoinCost: 35,
    accentColor: '#3ba8b5',
  },
};

export const UPGRADE_ORDER: UpgradeId[] = ['vitalidade', 'energia', 'forca', 'passos'];

/**
 * Missões simples da Etapa 5 (entregar recursos, explorar regiões, acalmar criaturas e achar relíquias).
 */
export const QUEST_DEFS: QuestDefinition[] = [
  {
    id: 'q_bosque_suprimentos',
    title: 'Suprimentos do Bosque',
    description: 'Entregue 3 Madeiras e 2 Pedras para fortalecer seu acampamento.',
    kind: 'deliver',
    requiredResources: { madeira: 3, pedra: 2 },
    rewardXp: 55,
    rewardCoins: 30,
    rewardResource: { id: 'fruta_brilha', amount: 2 },
  },
  {
    id: 'q_explorar_praia',
    title: 'Brisa da Enseada',
    description: 'Caminhe até a Praia das Conchas a oeste do Bosque.',
    kind: 'explore',
    requiredRegion: 'praia',
    rewardXp: 50,
    rewardCoins: 25,
  },
  {
    id: 'q_acalmar_espiritos',
    title: 'Calmaria na Ilha',
    description: 'Acalme 2 criaturas amigáveis para coletar sua névoa brilhante.',
    kind: 'calm',
    requiredCalmCount: 2,
    rewardXp: 65,
    rewardCoins: 35,
    rewardResource: { id: 'flor_solar', amount: 1 },
  },
  {
    id: 'q_chave_solar',
    title: 'Relíquia Escondida',
    description: 'Encontre a Chave Solar guardada na Praia das Conchas.',
    kind: 'key',
    requiredKeyId: 'chave_solar',
    rewardXp: 80,
    rewardCoins: 50,
  },
  {
    id: 'q_explorar_ruinas',
    title: 'Portais Antigos',
    description: 'Abra o Portão das Ruínas e visite as Ruínas do Sol.',
    kind: 'explore',
    requiredRegion: 'ruinas',
    rewardXp: 90,
    rewardCoins: 55,
    rewardResource: { id: 'cristal_bruma', amount: 1 },
  },
  {
    id: 'q_explorar_pico',
    title: 'Luz do Farol',
    description: 'Suba até o Pico da Bruma e alcance o Farol.',
    kind: 'explore',
    requiredRegion: 'pico',
    rewardXp: 130,
    rewardCoins: 90,
    rewardResource: { id: 'cristal_bruma', amount: 2 },
  },
];

export const XP_REWARDS = {
  collectCommon: 8,
  collectUncommon: 12,
  collectRare: 16,
  keyPickup: 45,
  gateUnlock: 60,
  regionDiscover: 35,
  calmCommon: 22,
  calmSpirit: 32,
} as const;

export const COIN_REWARDS = {
  collectCommon: 2,
  collectRare: 5,
  calmCommon: 6,
  calmSpirit: 10,
  keyPickup: 15,
  gateUnlock: 20,
} as const;

export function createInitialProgression(): ProgressionState {
  return {
    level: 1,
    xp: 0,
    coins: 0,
    skillPoints: 0,
    upgrades: {
      vitalidade: 0,
      energia: 0,
      forca: 0,
      passos: 0,
    },
    claimedQuests: [],
  };
}

export function sanitizeProgression(raw: Partial<ProgressionState> | undefined): ProgressionState {
  const base = createInitialProgression();
  if (!raw) return base;
  const u: Partial<UpgradeState> = raw.upgrades ?? {};
  const clampRank = (id: UpgradeId, val: unknown): number => {
    const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : 0;
    return Math.max(0, Math.min(UPGRADE_DEFS[id].maxRank, n));
  };
  return {
    level:
      typeof raw.level === 'number' && Number.isFinite(raw.level) && raw.level >= 1
        ? Math.floor(raw.level)
        : 1,
    xp:
      typeof raw.xp === 'number' && Number.isFinite(raw.xp) && raw.xp >= 0 ? Math.floor(raw.xp) : 0,
    coins:
      typeof raw.coins === 'number' && Number.isFinite(raw.coins) && raw.coins >= 0
        ? Math.floor(raw.coins)
        : 0,
    skillPoints:
      typeof raw.skillPoints === 'number' && Number.isFinite(raw.skillPoints) && raw.skillPoints >= 0
        ? Math.floor(raw.skillPoints)
        : 0,
    upgrades: {
      vitalidade: clampRank('vitalidade', u.vitalidade),
      energia: clampRank('energia', u.energia),
      forca: clampRank('forca', u.forca),
      passos: clampRank('passos', u.passos),
    },
    claimedQuests: Array.isArray(raw.claimedQuests)
      ? Array.from(new Set(raw.claimedQuests.filter((q): q is string => typeof q === 'string')))
      : [],
  };
}

export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 50 + (safeLevel - 1) * 40;
}

export function grantXp(
  prog: ProgressionState,
  amount: number,
): { leveledUp: boolean; levelsGained: number } {
  const safeAmount = Math.max(0, Math.floor(amount));
  if (safeAmount === 0) return { leveledUp: false, levelsGained: 0 };
  prog.xp += safeAmount;
  let levelsGained = 0;
  while (prog.xp >= xpRequiredForLevel(prog.level)) {
    prog.xp -= xpRequiredForLevel(prog.level);
    prog.level += 1;
    prog.skillPoints += 1;
    levelsGained += 1;
  }
  return { leveledUp: levelsGained > 0, levelsGained };
}

export function getUpgradeCoinCost(id: UpgradeId, currentRank: number): number {
  return UPGRADE_DEFS[id].baseCoinCost * (currentRank + 1);
}

export function computeDerivedPlayerStats(upgrades: UpgradeState): {
  maxHp: number;
  maxStamina: number;
  staminaRegenPerSec: number;
  attackDamage: number;
  moveSpeed: number;
} {
  return {
    maxHp: 100 + upgrades.vitalidade * 20,
    maxStamina: 100 + upgrades.energia * 15,
    staminaRegenPerSec: 26 + upgrades.energia * 4,
    attackDamage: 1 + upgrades.forca,
    moveSpeed: 8.0 + upgrades.passos * 0.8,
  };
}

export function applyUpgrade(
  prog: ProgressionState,
  id: UpgradeId,
  method: 'point' | 'coins',
): boolean {
  const def = UPGRADE_DEFS[id];
  const current = prog.upgrades[id];
  if (current >= def.maxRank) return false;

  if (method === 'point') {
    if (prog.skillPoints <= 0) return false;
    prog.skillPoints -= 1;
  } else {
    const cost = getUpgradeCoinCost(id, current);
    if (prog.coins < cost) return false;
    prog.coins -= cost;
  }

  prog.upgrades[id] = current + 1;
  return true;
}

export interface QuestProgressInfo {
  quest: QuestDefinition;
  claimed: boolean;
  ready: boolean;
  progressText: string;
  progressRatio: number;
}

export function evaluateQuestProgress(
  quest: QuestDefinition,
  prog: ProgressionState,
  inv: InventoryState,
  discoveredRegions: readonly RegionId[],
  defeatedCreatures: number,
): QuestProgressInfo {
  const claimed = prog.claimedQuests.includes(quest.id);
  if (claimed) {
    return { quest, claimed: true, ready: false, progressText: 'Concluída', progressRatio: 1 };
  }

  if (quest.kind === 'deliver' && quest.requiredResources) {
    const entries = Object.entries(quest.requiredResources) as Array<[ResourceId, number]>;
    let totalHave = 0;
    let totalNeed = 0;
    let allMet = true;
    const parts: string[] = [];
    entries.forEach(([resId, need]) => {
      const have = Math.min(need, inv.counts[resId] ?? 0);
      totalHave += have;
      totalNeed += need;
      if ((inv.counts[resId] ?? 0) < need) allMet = false;
      parts.push(`${inv.counts[resId] ?? 0}/${need}`);
    });
    return {
      quest,
      claimed: false,
      ready: allMet,
      progressText: parts.join(' · '),
      progressRatio: totalNeed > 0 ? totalHave / totalNeed : 0,
    };
  }

  if (quest.kind === 'explore' && quest.requiredRegion) {
    const done = discoveredRegions.includes(quest.requiredRegion);
    return {
      quest,
      claimed: false,
      ready: done,
      progressText: done ? '1/1' : '0/1',
      progressRatio: done ? 1 : 0,
    };
  }

  if (quest.kind === 'calm' && quest.requiredCalmCount) {
    const have = Math.min(quest.requiredCalmCount, defeatedCreatures);
    return {
      quest,
      claimed: false,
      ready: have >= quest.requiredCalmCount,
      progressText: `${have}/${quest.requiredCalmCount}`,
      progressRatio: have / quest.requiredCalmCount,
    };
  }

  if (quest.kind === 'key' && quest.requiredKeyId) {
    const hasKey = inv.keys.includes(quest.requiredKeyId);
    return {
      quest,
      claimed: false,
      ready: hasKey,
      progressText: hasKey ? '1/1' : '0/1',
      progressRatio: hasKey ? 1 : 0,
    };
  }

  return { quest, claimed: false, ready: false, progressText: '0/1', progressRatio: 0 };
}

export function countPendingNotifications(
  prog: ProgressionState,
  inv: InventoryState,
  discoveredRegions: readonly RegionId[],
  defeatedCreatures: number,
): number {
  let count = prog.skillPoints;
  for (let i = 0; i < QUEST_DEFS.length; i++) {
    if (evaluateQuestProgress(QUEST_DEFS[i], prog, inv, discoveredRegions, defeatedCreatures).ready) {
      count += 1;
    }
  }
  return count;
}

/**
 * Conclui e entrega recursos de uma missão pronta, aplicando XP, moedas e recurso bônus.
 */
export function claimQuestReward(
  questId: string,
  prog: ProgressionState,
  inv: InventoryState,
  discoveredRegions: readonly RegionId[],
  defeatedCreatures: number,
): {
  ok: boolean;
  quest?: QuestDefinition;
  nextInv: InventoryState;
  leveledUp: boolean;
  levelsGained: number;
} {
  const quest = QUEST_DEFS.find((q) => q.id === questId);
  if (!quest) return { ok: false, nextInv: inv, leveledUp: false, levelsGained: 0 };

  const status = evaluateQuestProgress(quest, prog, inv, discoveredRegions, defeatedCreatures);
  if (!status.ready || status.claimed) {
    return { ok: false, nextInv: inv, leveledUp: false, levelsGained: 0 };
  }

  const nextCounts = { ...inv.counts };
  let nextTotal = inv.totalCollected;
  if (quest.kind === 'deliver' && quest.requiredResources) {
    for (const [resId, need] of Object.entries(quest.requiredResources) as Array<
      [ResourceId, number]
    >) {
      nextCounts[resId] = Math.max(0, (nextCounts[resId] ?? 0) - need);
    }
  }
  if (quest.rewardResource) {
    nextCounts[quest.rewardResource.id] =
      (nextCounts[quest.rewardResource.id] ?? 0) + quest.rewardResource.amount;
    nextTotal += quest.rewardResource.amount;
  }

  prog.claimedQuests.push(quest.id);
  prog.coins += quest.rewardCoins;
  const lvl = grantXp(prog, quest.rewardXp);

  return {
    ok: true,
    quest,
    nextInv: {
      counts: nextCounts,
      keys: [...inv.keys],
      totalCollected: nextTotal,
    },
    leveledUp: lvl.leveledUp,
    levelsGained: lvl.levelsGained,
  };
}
