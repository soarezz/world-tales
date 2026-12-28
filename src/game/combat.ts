import type {
  CreatureDefinition,
  CreatureKind,
  CreatureRuntimeState,
  CreatureSpawnSpec,
  PlayerCombatState,
  ResourceId,
} from './types';

export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_STAMINA = 100;
export const STAMINA_REGEN_PER_SEC = 26;
export const STAMINA_REGEN_DELAY = 0.42;
export const HP_REGEN_PER_SEC = 4.5;
export const HP_REGEN_DELAY = 6.0;

export const ATTACK_STAMINA_COST = 18;
export const ATTACK_DURATION = 0.28;
export const ATTACK_COOLDOWN = 0.34;
export const ATTACK_RANGE = 3.5;
export const ATTACK_MIN_DOT = -0.15; // Cone frontal amplo e acessível para mobile

export const DODGE_STAMINA_COST = 26;
export const DODGE_DURATION = 0.28;
export const DODGE_COOLDOWN = 0.56;
export const DODGE_INVULN_DURATION = 0.4;
export const DODGE_SPEED = 17.5;

export const PLAYER_HIT_INVULN = 0.78;
export const FRUIT_HEAL_AMOUNT = 15;

/**
 * Criaturas estilizadas e amigáveis da Ilha Bruma (zero violência pesada).
 * Ao serem "acalmadas", viram névoa brilhante e soltam recursos naturais.
 */
export const CREATURE_DEFS: Record<CreatureKind, CreatureDefinition> = {
  gota_brisa: {
    kind: 'gota_brisa',
    name: 'Gota-Brisa',
    maxHp: 3,
    damage: 10,
    moveSpeed: 2.35,
    lungeSpeed: 7.4,
    detectRadius: 7.5,
    attackRadius: 2.8,
    leashRadius: 11.0,
    windupSeconds: 0.65,
    recoverSeconds: 0.95,
    respawnSeconds: 30,
    accentColor: '#69d98c',
    drops: ['fruta_brilha', 'madeira', 'flor_solar'],
  },
  bolha_mare: {
    kind: 'bolha_mare',
    name: 'Bolha-Maré',
    maxHp: 3,
    damage: 12,
    moveSpeed: 2.65,
    lungeSpeed: 8.2,
    detectRadius: 8.0,
    attackRadius: 3.0,
    leashRadius: 11.5,
    windupSeconds: 0.6,
    recoverSeconds: 0.9,
    respawnSeconds: 32,
    accentColor: '#56d8e0',
    drops: ['pedra', 'flor_solar', 'fruta_brilha'],
  },
  espirito_sol: {
    kind: 'espirito_sol',
    name: 'Espírito do Sol',
    maxHp: 4,
    damage: 15,
    moveSpeed: 2.9,
    lungeSpeed: 9.0,
    detectRadius: 8.8,
    attackRadius: 3.3,
    leashRadius: 12.0,
    windupSeconds: 0.58,
    recoverSeconds: 0.85,
    respawnSeconds: 36,
    accentColor: '#ffcf5c',
    drops: ['cristal_bruma', 'flor_solar'],
  },
};

/**
 * Pontos de aparição seguros (fora do spawn e longe dos portões).
 * Uma Gota-Brisa no Bosque Brisa fica visível logo ao iniciar para incentivar descoberta rápida.
 */
export const STARTER_CREATURE_SPAWNS: CreatureSpawnSpec[] = [
  { id: 'c_bosque_1', kind: 'gota_brisa', region: 'bosque', homeX: 8.2, homeZ: 6.2 },
  { id: 'c_bosque_2', kind: 'gota_brisa', region: 'bosque', homeX: -7.5, homeZ: 5.5 },
  { id: 'c_bosque_3', kind: 'gota_brisa', region: 'bosque', homeX: 16.5, homeZ: 14.5 },
  { id: 'c_praia_1', kind: 'bolha_mare', region: 'praia', homeX: -19.5, homeZ: 11.5 },
  { id: 'c_praia_2', kind: 'bolha_mare', region: 'praia', homeX: -24.5, homeZ: 18.0 },
  { id: 'c_ruinas_1', kind: 'espirito_sol', region: 'ruinas', homeX: -6.8, homeZ: -9.5 },
  { id: 'c_ruinas_2', kind: 'espirito_sol', region: 'ruinas', homeX: 7.2, homeZ: -11.5 },
  { id: 'c_pico_1', kind: 'espirito_sol', region: 'pico', homeX: 0.0, homeZ: -29.0 },
];

export function createInitialPlayerCombat(defeatedCount = 0): PlayerCombatState {
  return {
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    stamina: PLAYER_MAX_STAMINA,
    maxStamina: PLAYER_MAX_STAMINA,
    staminaRegenDelay: 0,
    hpRegenDelay: 0,
    attackTimer: 0,
    attackCooldown: 0,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    dodgeDirX: 0,
    dodgeDirZ: -1,
    invulnTimer: 0,
    defeatedCount: Math.max(0, Math.floor(defeatedCount)),
  };
}

export function createCreatureRuntimeStates(
  specs: readonly CreatureSpawnSpec[],
  groundHeightAt: (x: number, z: number) => number,
): CreatureRuntimeState[] {
  return specs.map((spec, idx) => {
    const def = CREATURE_DEFS[spec.kind];
    return {
      id: spec.id,
      kind: spec.kind,
      region: spec.region,
      homeX: spec.homeX,
      homeZ: spec.homeZ,
      x: spec.homeX,
      y: groundHeightAt(spec.homeX, spec.homeZ),
      z: spec.homeZ,
      yaw: (idx * 1.4) % (Math.PI * 2),
      hp: def.maxHp,
      maxHp: def.maxHp,
      phase: 'idle',
      phaseTimer: 0.8 + (idx % 3) * 0.6,
      wanderTargetX: spec.homeX,
      wanderTargetZ: spec.homeZ,
      lungeDirX: 0,
      lungeDirZ: 1,
      hitFlashTimer: 0,
      knockVx: 0,
      knockVz: 0,
      bobPhase: idx * 1.13,
    };
  });
}

export function canPlayerAttack(combat: PlayerCombatState): boolean {
  return (
    combat.attackCooldown <= 0 &&
    combat.dodgeTimer <= 0 &&
    combat.stamina >= ATTACK_STAMINA_COST
  );
}

export function canPlayerDodge(combat: PlayerCombatState): boolean {
  return combat.dodgeCooldown <= 0 && combat.stamina >= DODGE_STAMINA_COST;
}

export function startPlayerAttack(combat: PlayerCombatState): boolean {
  if (!canPlayerAttack(combat)) return false;
  combat.stamina = Math.max(0, combat.stamina - ATTACK_STAMINA_COST);
  combat.staminaRegenDelay = STAMINA_REGEN_DELAY;
  combat.attackTimer = ATTACK_DURATION;
  combat.attackCooldown = ATTACK_COOLDOWN;
  return true;
}

export function startPlayerDodge(
  combat: PlayerCombatState,
  dirX: number,
  dirZ: number,
): boolean {
  if (!canPlayerDodge(combat)) return false;
  const mag = Math.hypot(dirX, dirZ) || 1;
  combat.stamina = Math.max(0, combat.stamina - DODGE_STAMINA_COST);
  combat.staminaRegenDelay = STAMINA_REGEN_DELAY;
  combat.dodgeTimer = DODGE_DURATION;
  combat.dodgeCooldown = DODGE_COOLDOWN;
  combat.invulnTimer = Math.max(combat.invulnTimer, DODGE_INVULN_DURATION);
  combat.dodgeDirX = dirX / mag;
  combat.dodgeDirZ = dirZ / mag;
  return true;
}

export function tickPlayerCombat(
  combat: PlayerCombatState,
  dt: number,
  staminaRegenRate = STAMINA_REGEN_PER_SEC,
): void {
  combat.attackTimer = Math.max(0, combat.attackTimer - dt);
  combat.attackCooldown = Math.max(0, combat.attackCooldown - dt);
  combat.dodgeTimer = Math.max(0, combat.dodgeTimer - dt);
  combat.dodgeCooldown = Math.max(0, combat.dodgeCooldown - dt);
  combat.invulnTimer = Math.max(0, combat.invulnTimer - dt);

  if (combat.staminaRegenDelay > 0) {
    const consumed = Math.min(combat.staminaRegenDelay, dt);
    combat.staminaRegenDelay = Math.max(0, combat.staminaRegenDelay - consumed);
    const rem = dt - consumed;
    if (rem > 0 && combat.stamina < combat.maxStamina) {
      combat.stamina = Math.min(combat.maxStamina, combat.stamina + staminaRegenRate * rem);
    }
  } else if (combat.stamina < combat.maxStamina) {
    combat.stamina = Math.min(combat.maxStamina, combat.stamina + staminaRegenRate * dt);
  }

  if (combat.hpRegenDelay > 0) {
    const consumed = Math.min(combat.hpRegenDelay, dt);
    combat.hpRegenDelay = Math.max(0, combat.hpRegenDelay - consumed);
    const rem = dt - consumed;
    if (rem > 0 && combat.hp > 0 && combat.hp < combat.maxHp) {
      combat.hp = Math.min(combat.maxHp, combat.hp + HP_REGEN_PER_SEC * rem);
    }
  } else if (combat.hp > 0 && combat.hp < combat.maxHp) {
    combat.hp = Math.min(combat.maxHp, combat.hp + HP_REGEN_PER_SEC * dt);
  }
}

export function healPlayer(combat: PlayerCombatState, amount: number): number {
  const before = combat.hp;
  combat.hp = Math.min(combat.maxHp, combat.hp + Math.max(0, amount));
  return Math.round(combat.hp - before);
}

/**
 * Aplica dano leve ao jogador respeitando invulnerabilidade da esquiva.
 * Retorna { applied, rested } onde rested=true indica retorno suave ao Bosque Brisa.
 */
export function applyDamageToPlayer(
  combat: PlayerCombatState,
  damage: number,
): { applied: boolean; rested: boolean } {
  if (combat.invulnTimer > 0) return { applied: false, rested: false };
  combat.hp = Math.max(0, combat.hp - Math.max(0, damage));
  combat.invulnTimer = PLAYER_HIT_INVULN;
  combat.hpRegenDelay = HP_REGEN_DELAY;
  if (combat.hp <= 0) {
    combat.hp = combat.maxHp;
    combat.stamina = combat.maxStamina;
    combat.dodgeTimer = 0;
    combat.attackTimer = 0;
    return { applied: true, rested: true };
  }
  return { applied: true, rested: false };
}

/**
 * Verifica se uma criatura está dentro do arco frontal de ataque do jogador.
 */
export function isCreatureInAttackCone(
  playerX: number,
  playerZ: number,
  playerYaw: number,
  creature: Pick<CreatureRuntimeState, 'x' | 'z' | 'phase'>,
  range = ATTACK_RANGE,
): boolean {
  if (creature.phase === 'defeated') return false;
  const dx = creature.x - playerX;
  const dz = creature.z - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > range) return false;
  if (dist < 1.35) return true; // Muito perto sempre acerta
  const fwdX = Math.sin(playerYaw);
  const fwdZ = Math.cos(playerYaw);
  const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
  return dot >= ATTACK_MIN_DOT;
}

export function pickCreatureDrop(kind: CreatureKind, roll = Math.random()): ResourceId {
  const drops = CREATURE_DEFS[kind].drops;
  const safeRoll = Math.max(0, Math.min(0.9999, roll));
  return drops[Math.floor(safeRoll * drops.length)] ?? drops[0];
}

/**
 * Aplica acerto de ataque em uma criatura, devolvendo se foi derrotada e o recurso solto.
 */
export function applyHitToCreature(
  creature: CreatureRuntimeState,
  fromX: number,
  fromZ: number,
  damage = 1,
  dropRoll = Math.random(),
): { defeated: boolean; drop: ResourceId | null } {
  if (creature.phase === 'defeated') return { defeated: false, drop: null };
  const def = CREATURE_DEFS[creature.kind];
  creature.hp = Math.max(0, creature.hp - damage);
  creature.hitFlashTimer = 0.22;

  const dx = creature.x - fromX;
  const dz = creature.z - fromZ;
  const dist = Math.hypot(dx, dz) || 1;
  creature.knockVx = (dx / dist) * 6.2;
  creature.knockVz = (dz / dist) * 6.2;

  if (creature.hp <= 0) {
    creature.phase = 'defeated';
    creature.phaseTimer = def.respawnSeconds;
    creature.knockVx = 0;
    creature.knockVz = 0;
    return { defeated: true, drop: pickCreatureDrop(creature.kind, dropRoll) };
  }

  creature.phase = 'stunned';
  creature.phaseTimer = 0.34;
  return { defeated: false, drop: null };
}

/**
 * Atualiza a máquina de estados amigável de uma criatura (patrulha -> alerta -> preparo -> investida -> descanso).
 * Retorna true se a criatura tocou no jogador durante a investida.
 */
export function stepCreatureAi(
  creature: CreatureRuntimeState,
  playerX: number,
  playerZ: number,
  playerRegionMatches: boolean,
  dt: number,
  rng: () => number,
): { wantLungeHit: boolean; damage: number } {
  const def = CREATURE_DEFS[creature.kind];
  creature.hitFlashTimer = Math.max(0, creature.hitFlashTimer - dt);

  // Recuo suave ao levar acerto
  if (Math.abs(creature.knockVx) > 0.05 || Math.abs(creature.knockVz) > 0.05) {
    creature.x += creature.knockVx * dt;
    creature.z += creature.knockVz * dt;
    const damp = Math.exp(-8.5 * dt);
    creature.knockVx *= damp;
    creature.knockVz *= damp;
  }

  if (creature.phase === 'defeated') {
    creature.phaseTimer -= dt;
    if (creature.phaseTimer <= 0) {
      creature.hp = creature.maxHp;
      creature.x = creature.homeX;
      creature.z = creature.homeZ;
      creature.phase = 'idle';
      creature.phaseTimer = 1.0;
    }
    return { wantLungeHit: false, damage: 0 };
  }

  const distToPlayer = Math.hypot(playerX - creature.x, playerZ - creature.z);
  const homeDistToPlayer = Math.hypot(playerX - creature.homeX, playerZ - creature.homeZ);
  const canNotice =
    playerRegionMatches &&
    distToPlayer <= def.detectRadius &&
    homeDistToPlayer <= def.leashRadius;

  creature.phaseTimer -= dt;

  if (creature.phase === 'stunned') {
    if (creature.phaseTimer <= 0) {
      creature.phase = 'recover';
      creature.phaseTimer = 0.45;
    }
    return { wantLungeHit: false, damage: 0 };
  }

  if (creature.phase === 'windup') {
    const dx = playerX - creature.x;
    const dz = playerZ - creature.z;
    if (Math.hypot(dx, dz) > 0.05) {
      creature.yaw = Math.atan2(dx, dz);
      const len = Math.hypot(dx, dz);
      creature.lungeDirX = dx / len;
      creature.lungeDirZ = dz / len;
    }
    if (creature.phaseTimer <= 0) {
      creature.phase = 'lunge';
      creature.phaseTimer = 0.34;
    }
    return { wantLungeHit: false, damage: 0 };
  }

  if (creature.phase === 'lunge') {
    creature.x += creature.lungeDirX * def.lungeSpeed * dt;
    creature.z += creature.lungeDirZ * def.lungeSpeed * dt;
    const hitNow = distToPlayer <= 1.18;
    if (creature.phaseTimer <= 0 || hitNow) {
      creature.phase = 'recover';
      creature.phaseTimer = def.recoverSeconds;
      return { wantLungeHit: hitNow, damage: def.damage };
    }
    return { wantLungeHit: false, damage: 0 };
  }

  if (creature.phase === 'recover') {
    if (creature.phaseTimer <= 0) {
      creature.phase = canNotice ? 'alert' : 'idle';
      creature.phaseTimer = 0.6;
    }
    return { wantLungeHit: false, damage: 0 };
  }

  if (canNotice) {
    creature.phase = 'alert';
    const dx = playerX - creature.x;
    const dz = playerZ - creature.z;
    const len = Math.hypot(dx, dz) || 1;
    creature.yaw = Math.atan2(dx, dz);

    if (distToPlayer <= def.attackRadius) {
      creature.phase = 'windup';
      creature.phaseTimer = def.windupSeconds;
      creature.lungeDirX = dx / len;
      creature.lungeDirZ = dz / len;
      return { wantLungeHit: false, damage: 0 };
    }

    creature.x += (dx / len) * def.moveSpeed * dt;
    creature.z += (dz / len) * def.moveSpeed * dt;
    return { wantLungeHit: false, damage: 0 };
  }

  // Patrulha tranquila em volta do ponto de casa
  if (creature.phase === 'alert') {
    creature.phase = 'wander';
    creature.wanderTargetX = creature.homeX;
    creature.wanderTargetZ = creature.homeZ;
    creature.phaseTimer = 2.5;
  }

  if (creature.phase === 'idle') {
    if (creature.phaseTimer <= 0) {
      const ang = rng() * Math.PI * 2;
      const rad = 1.4 + rng() * 3.1;
      creature.wanderTargetX = creature.homeX + Math.cos(ang) * rad;
      creature.wanderTargetZ = creature.homeZ + Math.sin(ang) * rad;
      creature.phase = 'wander';
      creature.phaseTimer = 2.8 + rng() * 1.8;
    }
    return { wantLungeHit: false, damage: 0 };
  }

  // wander
  const tx = creature.wanderTargetX - creature.x;
  const tz = creature.wanderTargetZ - creature.z;
  const tDist = Math.hypot(tx, tz);
  if (tDist < 0.35 || creature.phaseTimer <= 0) {
    creature.phase = 'idle';
    creature.phaseTimer = 1.4 + rng() * 1.8;
    return { wantLungeHit: false, damage: 0 };
  }
  const spd = def.moveSpeed * 0.55;
  creature.x += (tx / tDist) * spd * dt;
  creature.z += (tz / tDist) * spd * dt;
  creature.yaw = Math.atan2(tx, tz);
  return { wantLungeHit: false, damage: 0 };
}
