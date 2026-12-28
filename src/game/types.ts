export type GameScreen = 'title' | 'playing' | 'paused';

export type ResourceId =
  | 'madeira'
  | 'pedra'
  | 'fruta_brilha'
  | 'cristal_bruma'
  | 'flor_solar';

export type KeyItemId = 'chave_solar';

export type DayPhase = 'manha' | 'dia' | 'entardecer' | 'noite';

export type RegionId = 'bosque' | 'praia' | 'ruinas' | 'pico';

export interface ResourceDefinition {
  id: ResourceId;
  name: string;
  shortName: string;
  description: string;
  accentColor: string;
  respawnSeconds: number;
  rarity: 'comum' | 'incomum' | 'raro';
  category: 'Material' | 'Alimento' | 'Energia';
}

export interface KeyItemDefinition {
  id: KeyItemId;
  name: string;
  description: string;
  accentColor: string;
  region: RegionId;
}

export interface RegionDefinition {
  id: RegionId;
  label: string;
  accent: string;
  description: string;
  center: { x: number; z: number };
  initiallyLocked: boolean;
  unlockedByGateId?: string;
}

export interface GateRequirement {
  resources?: Partial<Record<ResourceId, number>>;
  keys?: KeyItemId[];
}

export interface GateDefinition {
  id: string;
  name: string;
  targetRegion: RegionId;
  x: number;
  z: number;
  width: number;
  rotationY: number;
  accentColor: string;
  requirement: GateRequirement;
  requirementHint: string;
}

export interface KeyPickupDefinition {
  id: string;
  keyId: KeyItemId;
  x: number;
  z: number;
  region: RegionId;
}

export interface ResourceNodeState {
  id: string;
  type: ResourceId;
  x: number;
  y: number;
  z: number;
  region: RegionId;
  available: boolean;
  respawnRemaining: number;
  scale: number;
  rotationY: number;
}

export interface InventoryState {
  counts: Record<ResourceId, number>;
  keys: KeyItemId[];
  totalCollected: number;
}

export type UpgradeId = 'vitalidade' | 'energia' | 'forca' | 'passos';

export interface UpgradeState {
  vitalidade: number;
  energia: number;
  forca: number;
  passos: number;
}

export interface ProgressionState {
  level: number;
  xp: number;
  coins: number;
  skillPoints: number;
  upgrades: UpgradeState;
  claimedQuests: string[];
}

export type QuestKind = 'deliver' | 'explore' | 'calm' | 'key';

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  kind: QuestKind;
  requiredResources?: Partial<Record<ResourceId, number>>;
  requiredRegion?: RegionId;
  requiredCalmCount?: number;
  requiredKeyId?: KeyItemId;
  rewardXp: number;
  rewardCoins: number;
  rewardResource?: { id: ResourceId; amount: number };
}

export type MountEnv = 'terra' | 'agua' | 'ceu';

export type MountRarity = 'comum' | 'rara';

export type MountVariantId =
  | 'cervo_comum'
  | 'cervo_raro'
  | 'tartaruga_comum'
  | 'tartaruga_raro'
  | 'ave_comum'
  | 'ave_raro';

export interface MountVariantDef {
  id: MountVariantId;
  env: MountEnv;
  rarity: MountRarity;
  name: string;
  description: string;
  speed: number;
  priceCoins: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  emissiveColor: string;
  emissiveIntensity: number;
}

export interface MountSaveState {
  unlocked: MountVariantId[];
  selected: Record<MountEnv, MountVariantId>;
}

export type TutorialStepId = 'mover' | 'coletar' | 'combate' | 'montaria';

export interface TutorialSaveState {
  completedSteps: TutorialStepId[];
  dismissed: boolean;
  rewardClaimed: boolean;
}

export interface StorySaveState {
  discoveredIds: string[];
}

export interface DailyRewardSaveState {
  streak: number;
  lastClaimDayKey: string | null;
}

export interface SaveData {
  version: 2;
  currentIslandId: string;
  inventory: InventoryState;
  unlockedGates: string[];
  discoveredRegions: RegionId[];
  timeOfDay: number;
  elapsedPlaySeconds: number;
  defeatedCreatures?: number;
  progression?: ProgressionState;
  mounts?: MountSaveState;
  tutorial?: TutorialSaveState;
  story?: StorySaveState;
  dailyReward?: DailyRewardSaveState;
}

export type CreatureKind = 'gota_brisa' | 'bolha_mare' | 'espirito_sol';

export type CreatureAiPhase =
  | 'idle'
  | 'wander'
  | 'alert'
  | 'windup'
  | 'lunge'
  | 'recover'
  | 'stunned'
  | 'defeated';

export interface CreatureDefinition {
  kind: CreatureKind;
  name: string;
  maxHp: number;
  damage: number;
  moveSpeed: number;
  lungeSpeed: number;
  detectRadius: number;
  attackRadius: number;
  leashRadius: number;
  windupSeconds: number;
  recoverSeconds: number;
  respawnSeconds: number;
  accentColor: string;
  drops: ResourceId[];
}

export interface CreatureSpawnSpec {
  id: string;
  kind: CreatureKind;
  region: RegionId;
  homeX: number;
  homeZ: number;
}

export interface CreatureRuntimeState {
  id: string;
  kind: CreatureKind;
  region: RegionId;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  phase: CreatureAiPhase;
  phaseTimer: number;
  wanderTargetX: number;
  wanderTargetZ: number;
  lungeDirX: number;
  lungeDirZ: number;
  hitFlashTimer: number;
  knockVx: number;
  knockVz: number;
  bobPhase: number;
}

export interface PlayerCombatState {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  staminaRegenDelay: number;
  hpRegenDelay: number;
  attackTimer: number;
  attackCooldown: number;
  dodgeTimer: number;
  dodgeCooldown: number;
  dodgeDirX: number;
  dodgeDirZ: number;
  invulnTimer: number;
  defeatedCount: number;
}

export type InteractTarget =
  | {
      kind: 'resource';
      nodeId: string;
      resourceId: ResourceId;
      label: string;
      distance: number;
    }
  | {
      kind: 'key';
      pickupId: string;
      keyId: KeyItemId;
      label: string;
      distance: number;
    }
  | {
      kind: 'gate';
      gateId: string;
      label: string;
      canUnlock: boolean;
      requirementText: string;
      distance: number;
    }
  | {
      kind: 'story';
      fragmentId: string;
      storyKind: 'npc' | 'bilhete' | 'ruina';
      label: string;
      alreadyRead: boolean;
      distance: number;
    };

export interface CompassMarker {
  id: string;
  label: string;
  color: string;
  x: number;
  z: number;
  kind: 'gate_locked' | 'key' | 'landmark' | 'story';
}

export interface HudSnapshot {
  screen: GameScreen;
  islandId: string;
  islandName: string;
  inventory: InventoryState;
  timeOfDay: number;
  dayPhase: DayPhase;
  dayPhaseLabel: string;
  clockText: string;
  weatherLabel: string;
  region: RegionId;
  regionLabel: string;
  unlockedGates: string[];
  discoveredRegions: RegionId[];
  totalRegions: number;
  nearbyTarget: InteractTarget | null;
  elapsedPlaySeconds: number;
  muted: boolean;
  playerCoords: { x: number; z: number };
  playerYaw: number;
  cameraYaw: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  canAttack: boolean;
  canDodge: boolean;
  defeatedCreatures: number;
  progression: ProgressionState;
  xpToNextLevel: number;
  pendingNotifications: number;
  isMounted: boolean;
  activeMountEnv: MountEnv | null;
  activeMountVariant: MountVariantId | null;
  mountAltitude: number;
  mounts: MountSaveState;
  tutorial: TutorialSaveState;
  story: StorySaveState;
  dailyReward: DailyRewardSaveState;
  dailyRewardCanClaim: boolean;
  lastEvent: {
    seq: number;
    kind:
      | 'resource'
      | 'key'
      | 'gate'
      | 'locked'
      | 'region'
      | 'defeat'
      | 'heal'
      | 'rest'
      | 'levelup'
      | 'quest'
      | 'upgrade'
      | 'mount'
      | 'story'
      | 'daily'
      | 'tutorial';
    text: string;
    resourceId?: ResourceId;
  } | null;
  compassMarkers: CompassMarker[];
}

export interface IslandObstacle {
  id: string;
  kind: 'pine' | 'round_tree' | 'palm' | 'rock' | 'shrine_pillar' | 'campfire' | 'dock' | 'beacon';
  x: number;
  y: number;
  z: number;
  radius: number;
  scale: number;
  rotationY: number;
  region: RegionId;
}

export interface IslandDefinition {
  id: string;
  name: string;
  radius: number;
  waterLevel: number;
  spawn: { x: number; z: number; yaw: number };
  regions: RegionDefinition[];
  gates: GateDefinition[];
  keyPickups: KeyPickupDefinition[];
  obstacles: IslandObstacle[];
  nodes: ResourceNodeState[];
  groundHeightAt: (x: number, z: number) => number;
  groundNormalAt: (x: number, z: number) => { x: number; y: number; z: number };
  getRegionAt: (x: number, z: number) => RegionId;
  isOnTrail: (x: number, z: number) => number;
}
