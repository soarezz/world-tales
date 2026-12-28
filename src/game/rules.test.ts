import test from 'node:test';
import assert from 'node:assert/strict';
import { createIslandById, DEFAULT_ISLAND_ID } from './islands';
import {
  addKeyToInventory,
  addResourceToInventory,
  advanceTimeOfDay,
  canUnlockGate,
  collectNode,
  computeCompassAngle,
  consumeGateResources,
  createEmptyInventory,
  deserializeSaveData,
  findNearestInteractTarget,
  formatClock,
  formatGateRequirementProgress,
  getDayPhase,
  sampleLightingKeyframe,
  serializeSaveData,
  tickNodeRespawns,
} from './rules';
import { groundHeightAt, isWalkable, resolvePlayerMovement } from './terrain';

test('inventory increments resource counts, keys, and totalCollected accurately', () => {
  let inv = createEmptyInventory();
  inv = addResourceToInventory(inv, 'madeira', 2);
  inv = addResourceToInventory(inv, 'cristal_bruma', 1);
  inv = addKeyToInventory(inv, 'chave_solar');
  inv = addKeyToInventory(inv, 'chave_solar');
  assert.equal(inv.counts.madeira, 2);
  assert.equal(inv.counts.cristal_bruma, 1);
  assert.equal(inv.counts.pedra, 0);
  assert.equal(inv.keys.length, 1);
  assert.equal(inv.totalCollected, 3);
});

test('day-night cycle wraps cleanly and maps phases in Portuguese', () => {
  assert.equal(getDayPhase(0.3).label, 'Manhã');
  assert.equal(getDayPhase(0.5).label, 'Dia');
  assert.equal(getDayPhase(0.75).label, 'Entardecer');
  assert.equal(getDayPhase(0.95).label, 'Noite');
  assert.equal(formatClock(0.5), '12:00');
  const wrapped = advanceTimeOfDay(0.99, 10);
  assert.ok(wrapped >= 0 && wrapped < 1);
  const midday = sampleLightingKeyframe(0.5);
  const midnight = sampleLightingKeyframe(0.0);
  assert.ok(midday.sunIntensity > 1.4 && midday.sunIntensity > midnight.sunIntensity);
});

test('island registry exposes 4 regions, 2 gates, and gate unlock requirements work', () => {
  const island = createIslandById(DEFAULT_ISLAND_ID);
  assert.equal(island.regions.length, 4);
  assert.equal(island.gates.length, 2);
  assert.equal(island.keyPickups.length, 1);

  const ruinsGate = island.gates.find((g) => g.id === 'gate_ruinas')!;
  const peakGate = island.gates.find((g) => g.id === 'gate_pico')!;

  let inv = createEmptyInventory();
  assert.equal(canUnlockGate(ruinsGate, inv), false);
  assert.equal(formatGateRequirementProgress(ruinsGate, inv), '0/3 Madeira · 0/3 Pedra');

  inv = addResourceToInventory(inv, 'madeira', 3);
  inv = addResourceToInventory(inv, 'pedra', 3);
  assert.equal(canUnlockGate(ruinsGate, inv), true);

  const afterUnlock = consumeGateResources(ruinsGate, inv);
  assert.equal(afterUnlock.counts.madeira, 0);
  assert.equal(afterUnlock.counts.pedra, 0);

  assert.equal(canUnlockGate(peakGate, afterUnlock), false);
  const withKey = addKeyToInventory(afterUnlock, 'chave_solar');
  assert.equal(canUnlockGate(peakGate, withKey), true);
});

test('locked gate blocks player entry while unlocked gate allows passage', () => {
  const island = createIslandById(DEFAULT_ISLAND_ID);
  const ruinsGate = island.gates.find((g) => g.id === 'gate_ruinas')!;

  const blocked = resolvePlayerMovement(
    0,
    ruinsGate.z + 2.0,
    0,
    ruinsGate.z - 2.0,
    0.48,
    island.obstacles,
    island.gates,
    new Set(),
  );
  assert.ok(blocked.z >= ruinsGate.z + 0.5);

  const allowed = resolvePlayerMovement(
    0,
    ruinsGate.z + 2.0,
    0,
    ruinsGate.z - 2.0,
    0.48,
    island.obstacles,
    island.gates,
    new Set(['gate_ruinas']),
  );
  assert.ok(allowed.z < ruinsGate.z);
});

test('nearest interact target prioritizes keys, detects gates and resources with respawn', () => {
  const island = createIslandById(DEFAULT_ISLAND_ID);
  const kp = island.keyPickups[0];
  const keyTarget = findNearestInteractTarget(
    kp.x + 0.5,
    kp.z,
    island.nodes,
    island.keyPickups,
    island.gates,
    new Set(),
    createEmptyInventory(),
  );
  assert.equal(keyTarget?.kind, 'key');

  const node = island.nodes[0];
  const resTarget = findNearestInteractTarget(
    node.x + 0.4,
    node.z,
    island.nodes,
    island.keyPickups,
    island.gates,
    new Set(),
    createEmptyInventory(),
  );
  assert.equal(resTarget?.kind, 'resource');
  assert.equal(collectNode(node)?.collected, node.type);
  const respawned = tickNodeRespawns(island.nodes, node.respawnRemaining + 1);
  assert.ok(respawned.includes(node.id));
});

test('compass bearing points north=0 when camera faces -Z and migrates v1 save cleanly', () => {
  const northAngle = computeCompassAngle(0, 10, 0, -10, 0);
  assert.ok(Math.abs(northAngle) < 0.001);

  const eastAngle = computeCompassAngle(0, 0, 10, 0, 0);
  assert.ok(eastAngle < -1.5 && eastAngle > -1.6);

  const v1Raw = JSON.stringify({
    version: 1,
    inventory: {
      counts: { madeira: 3, pedra: 2, fruta_brilha: 0, cristal_bruma: 0, flor_solar: 1 },
      totalCollected: 6,
    },
    timeOfDay: 0.62,
    elapsedPlaySeconds: 90,
  });
  const migrated = deserializeSaveData(v1Raw);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.inventory.counts.madeira, 3);
  assert.equal(migrated.unlockedGates.length, 0);
  assert.equal(migrated.discoveredRegions[0], 'bosque');

  const roundTrip = deserializeSaveData(serializeSaveData(migrated));
  assert.equal(roundTrip.timeOfDay, 0.62);
  assert.ok(isWalkable(islandSpawnX(), islandSpawnZ()));
  assert.ok(groundHeightAt(0, -34.5) > 4.0);
});

function islandSpawnX() {
  return createIslandById(DEFAULT_ISLAND_ID).spawn.x;
}
function islandSpawnZ() {
  return createIslandById(DEFAULT_ISLAND_ID).spawn.z;
}

import {
  applyDamageToPlayer,
  applyHitToCreature,
  ATTACK_STAMINA_COST,
  createCreatureRuntimeStates,
  createInitialPlayerCombat,
  DODGE_STAMINA_COST,
  healPlayer,
  isCreatureInAttackCone,
  STARTER_CREATURE_SPAWNS,
  startPlayerAttack,
  startPlayerDodge,
  stepCreatureAi,
  tickPlayerCombat,
} from './combat';

test('attack consumes stamina, respects cone angle, and defeats creatures with valid drops', () => {
  const combat = createInitialPlayerCombat();
  assert.equal(startPlayerAttack(combat), true);
  assert.equal(combat.stamina, 100 - ATTACK_STAMINA_COST);
  // Cooldown blocks immediate second swing
  assert.equal(startPlayerAttack(combat), false);
  tickPlayerCombat(combat, 1.5);
  assert.equal(combat.stamina, 100);

  const creatures = createCreatureRuntimeStates([STARTER_CREATURE_SPAWNS[0]], () => 1.5);
  const c = creatures[0];
  c.x = 0;
  c.z = 2.5;

  // Player facing +Z (yaw = 0) hits target straight ahead
  assert.equal(isCreatureInAttackCone(0, 0, 0, c), true);
  // Player facing -Z (yaw = PI) misses target behind beyond close radius
  assert.equal(isCreatureInAttackCone(0, 0, Math.PI, c), false);

  const hit1 = applyHitToCreature(c, 0, 0, 1, 0.1);
  assert.equal(hit1.defeated, false);
  assert.equal(c.hp, 2);

  const hit2 = applyHitToCreature(c, 0, 0, 2, 0.2);
  assert.equal(hit2.defeated, true);
  assert.equal(c.phase, 'defeated');
  assert.ok(hit2.drop === 'fruta_brilha' || hit2.drop === 'madeira' || hit2.drop === 'flor_solar');
});

test('dodge consumes stamina, grants invulnerability, and zero HP triggers cozy rest recovery', () => {
  const combat = createInitialPlayerCombat();
  assert.equal(startPlayerDodge(combat, 1, 0), true);
  assert.equal(combat.stamina, 100 - DODGE_STAMINA_COST);

  // Invulnerable during dodge
  const blocked = applyDamageToPlayer(combat, 25);
  assert.equal(blocked.applied, false);
  assert.equal(combat.hp, 100);

  // After i-frames expire, damage applies and fruit heals
  tickPlayerCombat(combat, 1.2);
  const hit = applyDamageToPlayer(combat, 30);
  assert.equal(hit.applied, true);
  assert.equal(hit.rested, false);
  assert.equal(combat.hp, 70);
  assert.equal(healPlayer(combat, 15), 15);
  assert.equal(combat.hp, 85);

  // Reducing HP to 0 triggers cozy rest instead of hard death
  tickPlayerCombat(combat, 1.2);
  const rested = applyDamageToPlayer(combat, 100);
  assert.equal(rested.rested, true);
  assert.equal(combat.hp, combat.maxHp);
  assert.equal(combat.stamina, combat.maxStamina);
});

test('creature AI transitions alert -> windup -> lunge -> recover cleanly', () => {
  const [c] = createCreatureRuntimeStates([STARTER_CREATURE_SPAWNS[0]], () => 1.5);
  c.x = 0;
  c.z = 0;
  const rng = () => 0.5;

  // Player close enters windup
  stepCreatureAi(c, 0, 2.0, true, 0.05, rng);
  assert.equal(c.phase, 'windup');

  // After windup timer expires, enters lunge
  stepCreatureAi(c, 0, 2.0, true, 0.7, rng);
  assert.equal(c.phase, 'lunge');

  // Lunge toward player triggers hit check and transitions to recover
  const res = stepCreatureAi(c, 0, 1.0, true, 0.25, rng);
  assert.equal(res.wantLungeHit, true);
  assert.equal(c.phase, 'recover');
});

import {
  applyUpgrade,
  claimQuestReward,
  computeDerivedPlayerStats,
  createInitialProgression,
  evaluateQuestProgress,
  getUpgradeCoinCost,
  grantXp,
  QUEST_DEFS,
  xpRequiredForLevel,
} from './progression';

test('XP leveling grants skill points across multiple levels and computes derived stats', () => {
  const prog = createInitialProgression();
  assert.equal(xpRequiredForLevel(1), 50);
  const res = grantXp(prog, 145); // 50 (L1->L2) + 90 (L2->L3) = 140, remainder 5
  assert.equal(res.leveledUp, true);
  assert.equal(res.levelsGained, 2);
  assert.equal(prog.level, 3);
  assert.equal(prog.xp, 5);
  assert.equal(prog.skillPoints, 2);

  assert.equal(applyUpgrade(prog, 'vitalidade', 'point'), true);
  assert.equal(applyUpgrade(prog, 'forca', 'point'), true);
  assert.equal(applyUpgrade(prog, 'passos', 'point'), false); // no points left

  prog.coins = getUpgradeCoinCost('passos', 0);
  assert.equal(applyUpgrade(prog, 'passos', 'coins'), true);
  assert.equal(prog.coins, 0);

  const stats = computeDerivedPlayerStats(prog.upgrades);
  assert.equal(stats.maxHp, 120);
  assert.equal(stats.attackDamage, 2);
  assert.ok(stats.moveSpeed > 8.5);
});

test('delivery quest consumes required items and grants XP, coins, and bonus fruit', () => {
  const prog = createInitialProgression();
  let inv = createEmptyInventory();
  const supplyQuest = QUEST_DEFS.find((q) => q.id === 'q_bosque_suprimentos')!;

  assert.equal(evaluateQuestProgress(supplyQuest, prog, inv, ['bosque'], 0).ready, false);
  inv = addResourceToInventory(inv, 'madeira', 3);
  inv = addResourceToInventory(inv, 'pedra', 2);
  assert.equal(evaluateQuestProgress(supplyQuest, prog, inv, ['bosque'], 0).ready, true);

  const claimed = claimQuestReward(supplyQuest.id, prog, inv, ['bosque'], 0);
  assert.equal(claimed.ok, true);
  assert.equal(claimed.leveledUp, true); // 55 XP >= 50 XP
  assert.equal(claimed.nextInv.counts.madeira, 0);
  assert.equal(claimed.nextInv.counts.pedra, 0);
  assert.equal(claimed.nextInv.counts.fruta_brilha, 2);
  assert.equal(prog.coins, supplyQuest.rewardCoins);
  assert.equal(prog.claimedQuests.includes(supplyQuest.id), true);

  // Cannot claim same quest twice
  assert.equal(claimQuestReward(supplyQuest.id, prog, claimed.nextInv, ['bosque'], 0).ok, false);
});

import {
  createInitialMountState,
  getSkyIslandSupportY,
  MOUNT_VARIANTS,
  resolveMountEnvForPosition,
  SKY_ISLANDS,
  unlockMountVariant,
} from './mounts';

test('mounts default to 3 common variants, switch env smoothly, and unlock rare variants with coins', () => {
  const mounts = createInitialMountState();
  assert.equal(mounts.unlocked.length, 3);
  assert.equal(mounts.selected.terra, 'cervo_comum');
  assert.equal(mounts.selected.agua, 'tartaruga_comum');
  assert.equal(mounts.selected.ceu, 'ave_comum');

  assert.equal(resolveMountEnvForPosition(1.5, 1.5, 0, false), 'terra');
  assert.equal(resolveMountEnvForPosition(-1.2, 0, 0, false), 'agua');
  assert.equal(resolveMountEnvForPosition(1.5, 8.0, 0, true), 'ceu');

  // Cannot unlock rare without enough coins
  const denied = unlockMountVariant(mounts, 'cervo_raro', 40);
  assert.equal(denied.ok, false);
  assert.equal(mounts.selected.terra, 'cervo_comum');

  // Unlocks rare when coins suffice and auto-selects it
  const cost = MOUNT_VARIANTS.cervo_raro.priceCoins;
  const bought = unlockMountVariant(mounts, 'cervo_raro', cost + 15);
  assert.equal(bought.ok, true);
  assert.equal(bought.remainingCoins, 15);
  assert.equal(mounts.selected.terra, 'cervo_raro');

  // Floating sky island landing support
  const firstSky = SKY_ISLANDS[0];
  assert.equal(getSkyIslandSupportY(firstSky.x, firstSky.y + 0.5, firstSky.z), firstSky.y);
  assert.equal(getSkyIslandSupportY(0, 1.0, 0), null);
});

import {
  claimDailyReward,
  computeDailyRewardStatus,
  createInitialDailyRewardState,
  createInitialTutorialState,
  DAILY_REWARD_DAYS,
  getNextTutorialStep,
  markTutorialStepDone,
  STORY_FRAGMENTS,
} from './story';

test('tutorial progresses through 4 steps and awards completion once', () => {
  const tut = createInitialTutorialState();
  assert.equal(getNextTutorialStep(tut)?.id, 'mover');

  assert.equal(markTutorialStepDone(tut, 'mover').allJustFinished, false);
  assert.equal(getNextTutorialStep(tut)?.id, 'coletar');

  markTutorialStepDone(tut, 'coletar');
  markTutorialStepDone(tut, 'combate');
  const finalStep = markTutorialStepDone(tut, 'montaria');
  assert.equal(finalStep.newlyCompletedStep, true);
  assert.equal(finalStep.allJustFinished, true);
  assert.equal(getNextTutorialStep(tut), null);

  // Calling again does not double-award
  assert.equal(markTutorialStepDone(tut, 'montaria').allJustFinished, false);
  assert.equal(STORY_FRAGMENTS.length, 6);
});

test('daily login reward escalates on consecutive days and resets after a gap', () => {
  const daily = createInitialDailyRewardState();
  let inv = createEmptyInventory();

  // Day 1 claim
  const d1 = claimDailyReward(daily, inv, '2026-12-20');
  assert.equal(d1.ok, true);
  assert.equal(d1.day, 1);
  assert.equal(d1.reward?.coins, DAILY_REWARD_DAYS[0].coins);
  inv = d1.nextInv;

  // Same day cannot claim twice
  assert.equal(computeDailyRewardStatus(daily, '2026-12-20').canClaim, false);
  assert.equal(claimDailyReward(daily, inv, '2026-12-20').ok, false);

  // Next consecutive day escalates to Day 2
  const d2 = claimDailyReward(daily, inv, '2026-12-21');
  assert.equal(d2.ok, true);
  assert.equal(d2.day, 2);
  assert.ok((d2.reward?.coins ?? 0) > (d1.reward?.coins ?? 0));
  inv = d2.nextInv;

  // Skipping a day resets streak back to Day 1
  const gap = computeDailyRewardStatus(daily, '2026-12-25');
  assert.equal(gap.canClaim, true);
  assert.equal(gap.nextStreakDay, 1);
});




