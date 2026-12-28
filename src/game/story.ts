import type {
  DailyRewardSaveState,
  InventoryState,
  RegionId,
  ResourceId,
  StorySaveState,
  TutorialSaveState,
  TutorialStepId,
} from './types';

export interface TutorialStepDef {
  id: TutorialStepId;
  title: string;
  hint: string;
  keyBadge: string;
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'mover',
    title: 'Explore o Bosque',
    hint: 'Ande pela trilha',
    keyBadge: 'WASD / Joystick',
  },
  {
    id: 'coletar',
    title: 'Colete um recurso',
    hint: 'Chegue perto e pegue',
    keyBadge: 'E / Coletar',
  },
  {
    id: 'combate',
    title: 'Acalme uma criatura',
    hint: 'Teste ataque ou esquiva',
    keyBadge: 'J / Shift',
  },
  {
    id: 'montaria',
    title: 'Chame sua montaria',
    hint: 'Monte no Cervo ou voe',
    keyBadge: 'V / R',
  },
];

export const TUTORIAL_COMPLETION_REWARD = { xp: 35, coins: 30 };

export type StoryFragmentKind = 'npc' | 'bilhete' | 'ruina';

export interface StoryFragmentDef {
  id: string;
  order: number;
  kind: StoryFragmentKind;
  title: string;
  speaker: string;
  region: RegionId | 'ceu';
  locationLabel: string;
  hint: string;
  text: string;
  x: number;
  z: number;
  /** Altura fixa para fragmentos nas ilhas flutuantes; undefined usa altura do terreno */
  fixedY?: number;
  accentColor: string;
  cloakColor?: string;
  rewardXp: number;
  rewardCoins: number;
}

/**
 * História curta de mistério da Ilha Bruma, revelada aos poucos em 6 fragmentos.
 */
export const STORY_FRAGMENTS: StoryFragmentDef[] = [
  {
    id: 'lira_bosque',
    order: 1,
    kind: 'npc',
    title: 'O Chamado do Farol',
    speaker: 'Lira, Guardiã do Bosque',
    region: 'bosque',
    locationLabel: 'Bosque Brisa',
    hint: 'Converse com Lira perto da fogueira no Bosque.',
    text: 'Você acordou na hora certa! O Farol da Bruma perdeu sua luz e selou os caminhos da ilha. Explore a praia para achar a Chave Solar e siga os bilhetes deixados pelos antigos viajantes.',
    x: 3.1,
    z: 9.8,
    accentColor: '#48c9c2',
    cloakColor: '#2d9391',
    rewardXp: 25,
    rewardCoins: 20,
  },
  {
    id: 'ruina_portao',
    order: 2,
    kind: 'ruina',
    title: 'Inscrição do Sol',
    speaker: 'Pedra Rúnica Antiga',
    region: 'bosque',
    locationLabel: 'Entrada das Ruínas',
    hint: 'Leia a pedra rúnica ao lado do Portão das Ruínas.',
    text: '“Quando o mar devolve a Chave Dourada e os frutos do bosque florescem, o portal se abre em paz. Somente quem escuta o vento poderá despertar o alto.”',
    x: 3.6,
    z: -4.2,
    accentColor: '#ffd24c',
    rewardXp: 25,
    rewardCoins: 20,
  },
  {
    id: 'bilhete_praia',
    order: 3,
    kind: 'bilhete',
    title: 'Diário da Maré',
    speaker: 'Bilhete na Areia',
    region: 'praia',
    locationLabel: 'Praia das Conchas',
    hint: 'Procure um bilhete brilhante perto do cais na praia.',
    text: '“Escondi a Chave Solar junto às conchas luminosas onde a maré repousa. Dizem que uma tartaruga antiga ajuda quem deseja cruzar o oceano além da ilha.”',
    x: -22.5,
    z: 14.2,
    accentColor: '#3cc1c6',
    rewardXp: 30,
    rewardCoins: 25,
  },
  {
    id: 'bilhete_ruinas',
    order: 4,
    kind: 'bilhete',
    title: 'Carta da Cartógrafa',
    speaker: 'Clara, Exploradora',
    region: 'ruinas',
    locationLabel: 'Ruínas do Sol',
    hint: 'Abra o Portão das Ruínas para ler a carta escondida.',
    text: '“Os espíritos do arco não são inimigos — apenas guardam os fragmentos do céu. Quando o vento sopra forte, três ilhas flutuam acima das nuvens esperando por nós.”',
    x: -4.6,
    z: -15.4,
    accentColor: '#e2a944',
    rewardXp: 35,
    rewardCoins: 30,
  },
  {
    id: 'orin_pico',
    order: 5,
    kind: 'npc',
    title: 'O Segredo do Vento',
    speaker: 'Orin, Observador do Pico',
    region: 'pico',
    locationLabel: 'Pico da Bruma',
    hint: 'Fale com Orin próximo ao Farol no Pico da Bruma.',
    text: 'Você alcançou o alto! Olhe para o norte: as ilhas suspensas despertaram com o brilho do Farol. Use a Ave do Vento para subir até o Selo das Nuvens e descobrir o resto do arquipélago.',
    x: 4.5,
    z: -32.2,
    accentColor: '#7e8ec9',
    cloakColor: '#5664a8',
    rewardXp: 45,
    rewardCoins: 40,
  },
  {
    id: 'ruina_ceu',
    order: 6,
    kind: 'ruina',
    title: 'Selo das Nuvens',
    speaker: 'Altar do Céu',
    region: 'ceu',
    locationLabel: 'Ilha Flutuante Norte',
    hint: 'Voe com a Ave do Vento até a ilha flutuante ao nordeste.',
    text: '“Ilha Bruma é apenas o primeiro porto de World Tales. As correntes celestes já se abrem rumo a novas ilhas e mistérios além do horizonte.”',
    x: 18,
    z: -58,
    fixedY: 21.5,
    accentColor: '#b78eff',
    rewardXp: 65,
    rewardCoins: 65,
  },
];

export interface DailyRewardDayDef {
  day: number;
  label: string;
  coins: number;
  xp: number;
  resource?: { id: ResourceId; amount: number };
}

export const DAILY_REWARD_DAYS: DailyRewardDayDef[] = [
  { day: 1, label: 'Dia 1', coins: 25, xp: 20, resource: { id: 'fruta_brilha', amount: 2 } },
  { day: 2, label: 'Dia 2', coins: 40, xp: 30, resource: { id: 'madeira', amount: 3 } },
  { day: 3, label: 'Dia 3', coins: 55, xp: 40, resource: { id: 'pedra', amount: 3 } },
  { day: 4, label: 'Dia 4', coins: 75, xp: 50, resource: { id: 'flor_solar', amount: 2 } },
  { day: 5, label: 'Dia 5', coins: 95, xp: 65, resource: { id: 'cristal_bruma', amount: 2 } },
  { day: 6, label: 'Dia 6', coins: 120, xp: 80, resource: { id: 'fruta_brilha', amount: 4 } },
  { day: 7, label: 'Dia 7', coins: 180, xp: 120, resource: { id: 'cristal_bruma', amount: 3 } },
];

export function formatLocalDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousDayKey(dayKey: string): string {
  const parts = dayKey.split('-').map(Number);
  const dt = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  dt.setDate(dt.getDate() - 1);
  return formatLocalDayKey(dt);
}

export function createInitialTutorialState(): TutorialSaveState {
  return {
    completedSteps: [],
    dismissed: false,
    rewardClaimed: false,
  };
}

export function sanitizeTutorialState(raw: Partial<TutorialSaveState> | undefined): TutorialSaveState {
  const valid = new Set<TutorialStepId>(TUTORIAL_STEPS.map((s) => s.id));
  const completed = Array.isArray(raw?.completedSteps)
    ? Array.from(new Set(raw.completedSteps.filter((id): id is TutorialStepId => valid.has(id))))
    : [];
  return {
    completedSteps: completed,
    dismissed: Boolean(raw?.dismissed),
    rewardClaimed: Boolean(raw?.rewardClaimed),
  };
}

export function getNextTutorialStep(state: TutorialSaveState): TutorialStepDef | null {
  if (state.dismissed) return null;
  for (const step of TUTORIAL_STEPS) {
    if (!state.completedSteps.includes(step.id)) return step;
  }
  return null;
}

export function markTutorialStepDone(
  state: TutorialSaveState,
  stepId: TutorialStepId,
): { newlyCompletedStep: boolean; allJustFinished: boolean } {
  if (state.dismissed || state.completedSteps.includes(stepId)) {
    return { newlyCompletedStep: false, allJustFinished: false };
  }
  state.completedSteps.push(stepId);
  const allDone = TUTORIAL_STEPS.every((s) => state.completedSteps.includes(s.id));
  const allJustFinished = allDone && !state.rewardClaimed;
  if (allJustFinished) {
    state.rewardClaimed = true;
  }
  return { newlyCompletedStep: true, allJustFinished };
}

export function createInitialStoryState(): StorySaveState {
  return { discoveredIds: [] };
}

export function sanitizeStoryState(raw: Partial<StorySaveState> | undefined): StorySaveState {
  const valid = new Set(STORY_FRAGMENTS.map((f) => f.id));
  const discovered = Array.isArray(raw?.discoveredIds)
    ? Array.from(new Set(raw.discoveredIds.filter((id) => valid.has(id))))
    : [];
  return { discoveredIds: discovered };
}

export function createInitialDailyRewardState(): DailyRewardSaveState {
  return { streak: 0, lastClaimDayKey: null };
}

export function sanitizeDailyRewardState(
  raw: Partial<DailyRewardSaveState> | undefined,
): DailyRewardSaveState {
  const streak =
    typeof raw?.streak === 'number' && Number.isFinite(raw.streak)
      ? Math.max(0, Math.min(7, Math.floor(raw.streak)))
      : 0;
  const lastClaimDayKey =
    typeof raw?.lastClaimDayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastClaimDayKey)
      ? raw.lastClaimDayKey
      : null;
  return { streak, lastClaimDayKey };
}

export function computeDailyRewardStatus(
  state: DailyRewardSaveState,
  todayKey: string = formatLocalDayKey(),
): {
  canClaim: boolean;
  nextStreakDay: number;
  currentStreak: number;
  reward: DailyRewardDayDef;
} {
  const alreadyClaimed = state.lastClaimDayKey === todayKey;
  if (alreadyClaimed) {
    const safeDay = Math.max(1, Math.min(7, state.streak || 1));
    return {
      canClaim: false,
      nextStreakDay: safeDay,
      currentStreak: safeDay,
      reward: DAILY_REWARD_DAYS[safeDay - 1],
    };
  }
  const yesterdayKey = getPreviousDayKey(todayKey);
  const nextDay =
    state.lastClaimDayKey === yesterdayKey && state.streak > 0
      ? (state.streak % 7) + 1
      : 1;
  return {
    canClaim: true,
    nextStreakDay: nextDay,
    currentStreak: state.lastClaimDayKey === yesterdayKey ? state.streak : 0,
    reward: DAILY_REWARD_DAYS[nextDay - 1],
  };
}

export function claimDailyReward(
  state: DailyRewardSaveState,
  inv: InventoryState,
  todayKey: string = formatLocalDayKey(),
): { ok: boolean; reward: DailyRewardDayDef | null; nextInv: InventoryState; day: number } {
  const status = computeDailyRewardStatus(state, todayKey);
  if (!status.canClaim) {
    return { ok: false, reward: null, nextInv: inv, day: status.currentStreak };
  }
  state.streak = status.nextStreakDay;
  state.lastClaimDayKey = todayKey;

  const nextCounts = { ...inv.counts };
  let totalCollected = inv.totalCollected;
  if (status.reward.resource) {
    nextCounts[status.reward.resource.id] =
      (nextCounts[status.reward.resource.id] ?? 0) + status.reward.resource.amount;
    totalCollected += status.reward.resource.amount;
  }

  return {
    ok: true,
    reward: status.reward,
    nextInv: {
      counts: nextCounts,
      keys: [...inv.keys],
      totalCollected,
    },
    day: status.nextStreakDay,
  };
}
