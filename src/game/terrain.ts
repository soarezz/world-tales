import type {
  GateDefinition,
  IslandObstacle,
  RegionId,
  ResourceId,
  ResourceNodeState,
} from './types';

export const ISLAND_RADIUS = 50;
export const WATER_LEVEL = 0;
export const WALKABLE_WATER_FLOOR = -0.32;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0.0001 ? clamp((wx * vx + wz * vz) / lenSq, 0, 1) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/**
 * Gerador pseudo-aleatório determinístico (Mulberry32).
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Retorna intensidade (0..1) da trilha que conecta as 4 áreas da Ilha Bruma.
 */
export function isOnTrail(x: number, z: number): number {
  const dMain = distToSegment(x, z, 0, 15, 0, -34); // Spawn -> Portão Ruínas -> Arco -> Portão Pico -> Farol
  const dBeach1 = distToSegment(x, z, 0, 10.5, -14, 11.5); // Bosque -> Enseada
  const dBeach2 = distToSegment(x, z, -14, 11.5, -27, 13.5); // Enseada -> Chave Solar
  const dEast = distToSegment(x, z, 0, 9.5, 16, 4.5); // Passeio no bosque leste
  const minD = Math.min(dMain, dBeach1, dBeach2, dEast);
  return 1 - smoothstep(1.3, 3.3, minD);
}

/**
 * Altura determinística do terreno da Ilha Bruma (4 regiões conectadas e legíveis).
 */
export function groundHeightAt(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  const r = Math.hypot(x, z);

  // Linha costeira orgânica mais ampla (acomoda praia oeste e pico norte)
  const coastWobble =
    Math.sin(angle * 3.0 + 0.5) * 3.8 +
    Math.cos(angle * 5.0 - 0.8) * 2.1 +
    Math.sin(angle * 2.0 + 2.1) * 2.8;
  const effectiveRadius = ISLAND_RADIUS + coastWobble;

  const islandMask = 1 - smoothstep(effectiveRadius - 11.5, effectiveRadius + 3.0, r);
  const baseElevation = -3.4 + islandMask * 4.95;

  const gentleHills =
    (Math.sin(x * 0.075 + 0.5) * Math.cos(z * 0.07 - 0.25) * 0.85 +
      Math.sin((x + z) * 0.12) * 0.3) *
    islandMask;

  // Praia das Conchas (enseada arenosa ampla a oeste/sudoeste)
  const beachDist = Math.hypot((x + 25) * 0.9, (z - 12) * 1.0);
  const beachDip = (1 - smoothstep(4.5, 17.5, beachDist)) * 1.25;

  // Platô elevado das Ruínas do Sol (z: -21 .. -2)
  const ruinsDist = Math.hypot(x * 0.92, (z + 12.2) * 1.08);
  const ruinsPlateau = (1 - smoothstep(7.5, 14.5, ruinsDist)) * 1.8;

  // Montanha Pico da Bruma (z < -23)
  const peakDist = Math.hypot(x * 0.95, (z + 34.5) * 1.02);
  const peakMound = (1 - smoothstep(4.5, 14.5, peakDist)) * 4.25;

  // Flanco natural suave em volta do Portão das Ruínas (canaliza pelo portão z = -1.5)
  let h = baseElevation + gentleHills - beachDip + ruinsPlateau + peakMound;

  // Suaviza o leito das trilhas para navegação gostosa
  const trail = isOnTrail(x, z);
  if (trail > 0 && islandMask > 0.25) {
    let targetH = 1.6;
    if (x < -10) {
      targetH = 0.65 + (1 - smoothstep(-28, -10, x)) * 0.95;
    } else if (z < -22) {
      targetH = 3.4 + smoothstep(-22, -34, z) * 2.1;
    } else if (z < -1.5) {
      targetH = 2.0 + smoothstep(-1.5, -13, z) * 1.35;
    }
    h = h * (1 - trail * 0.65) + targetH * (trail * 0.65);
  }

  // Enseada rasinha suave na borda da praia
  if (h > -0.3 && h < 0.72) {
    h = h * 0.88 + 0.1;
  }

  return h;
}

export function groundNormalAt(x: number, z: number): { x: number; y: number; z: number } {
  const eps = 0.55;
  const hL = groundHeightAt(x - eps, z);
  const hR = groundHeightAt(x + eps, z);
  const hD = groundHeightAt(x, z - eps);
  const hU = groundHeightAt(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

/**
 * Classifica uma posição (x, z) nas 4 áreas conectadas da Ilha Bruma.
 */
export function getRegionAt(x: number, z: number): RegionId {
  if (z < -22.5 && Math.abs(x) < 20) return 'pico';
  if (z < -1.5 && Math.abs(x) < 16) return 'ruinas';
  const h = groundHeightAt(x, z);
  if (x < -13.5 || (h < 0.85 && x < -4)) return 'praia';
  return 'bosque';
}

export function isWalkable(x: number, z: number): boolean {
  if (Math.hypot(x, z) > ISLAND_RADIUS + 6) return false;
  return groundHeightAt(x, z) >= WALKABLE_WATER_FLOOR;
}

/**
 * Verifica se o movimento cruza uma barreira bloqueada e empurra suavemente para fora.
 */
function resolveGateCollisions(
  prevX: number,
  prevZ: number,
  targetX: number,
  targetZ: number,
  playerRadius: number,
  gates: readonly GateDefinition[],
  unlockedGates: ReadonlySet<string>,
): { x: number; z: number } {
  let x = targetX;
  let z = targetZ;

  for (let i = 0; i < gates.length; i++) {
    const gate = gates[i];
    if (unlockedGates.has(gate.id)) continue;

    // Barreira horizontal ao longo do eixo X (ou rotacionada em Y)
    const cos = Math.cos(-gate.rotationY);
    const sin = Math.sin(-gate.rotationY);
    const lpx = (prevX - gate.x) * cos - (prevZ - gate.z) * sin;
    const lpz = (prevX - gate.x) * sin + (prevZ - gate.z) * cos;
    const ltx = (x - gate.x) * cos - (z - gate.z) * sin;
    const ltz = (x - gate.x) * sin + (z - gate.z) * cos;

    const halfW = gate.width * 0.5 + 0.5;
    const thickness = 0.8 + playerRadius;

    // Bloqueia se estiver na faixa de largura ou atravessando o z do portão vindo do sul
    const inSpan = Math.abs(ltx) < halfW || Math.abs(lpx) < halfW;
    const nearLine = Math.abs(ltz) < thickness;
    const crossed = lpz >= 0 && ltz < thickness && inSpan;

    if (inSpan && (nearLine || crossed)) {
      const clampedLz = lpz >= 0 ? Math.max(thickness, ltz) : Math.min(-thickness, ltz);
      const ic = Math.cos(gate.rotationY);
      const is = Math.sin(gate.rotationY);
      x = gate.x + ltx * ic - clampedLz * is;
      z = gate.z + ltx * is + clampedLz * ic;
    }
  }

  return { x, z };
}

/**
 * Resolve colisão circular contra obstáculos, barreiras de portões bloqueados e mar profundo.
 */
export function resolvePlayerMovement(
  prevX: number,
  prevZ: number,
  targetX: number,
  targetZ: number,
  playerRadius: number,
  obstacles: readonly IslandObstacle[],
  gates: readonly GateDefinition[] = [],
  unlockedGates: ReadonlySet<string> = new Set(),
): { x: number; z: number } {
  let { x, z } = resolveGateCollisions(
    prevX,
    prevZ,
    targetX,
    targetZ,
    playerRadius,
    gates,
    unlockedGates,
  );

  // Evita contornar os portões pelas encostas laterais quando a área ainda está trancada
  const ruinsOpen = unlockedGates.has('gate_ruinas');
  const picoOpen = unlockedGates.has('gate_pico');
  if (!ruinsOpen && z < -0.6 && Math.abs(x) < 16.5 && prevZ >= -0.6) {
    z = -0.6;
  }
  if (!picoOpen && z < -21.5 && Math.abs(x) < 16.5 && prevZ >= -21.5) {
    z = -21.5;
  }

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const minDist = playerRadius + obs.radius;
    const dx = x - obs.x;
    const dz = z - obs.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      let nx: number;
      let nz: number;
      let dist: number;
      if (distSq > 1e-8) {
        dist = Math.sqrt(distSq);
        nx = dx / dist;
        nz = dz / dist;
      } else {
        const pdx = prevX - obs.x;
        const pdz = prevZ - obs.z;
        const pdist = Math.hypot(pdx, pdz);
        nx = pdist > 1e-5 ? pdx / pdist : 1;
        nz = pdist > 1e-5 ? pdz / pdist : 0;
        dist = 0;
      }
      const push = minDist - dist;
      x += nx * push;
      z += nz * push;
    }
  }

  if (!isWalkable(x, z)) {
    if (isWalkable(x, prevZ)) {
      z = prevZ;
    } else if (isWalkable(prevX, z)) {
      x = prevX;
    } else {
      x = prevX;
      z = prevZ;
    }
  }

  return { x, z };
}

function isFarEnough(
  x: number,
  z: number,
  minDist: number,
  existing: ReadonlyArray<{ x: number; z: number; radius?: number }>,
): boolean {
  for (let i = 0; i < existing.length; i++) {
    const item = existing[i];
    const req = minDist + (item.radius ?? 0);
    if (Math.hypot(x - item.x, z - item.z) < req) return false;
  }
  return true;
}

/**
 * Gera os obstáculos, recursos e marcos determinísticos da Ilha Bruma (Etapa 2).
 */
export function populateStarterIsland(gates: readonly GateDefinition[]): {
  obstacles: IslandObstacle[];
  nodes: ResourceNodeState[];
} {
  const rng = createSeededRng(20261227);
  const obstacles: IslandObstacle[] = [];
  const nodes: ResourceNodeState[] = [];

  // Pilares fixos do santuário, fogueira, cais e farol do pico
  obstacles.push(
    {
      id: 'shrine_pillar_l',
      kind: 'shrine_pillar',
      x: -3.4,
      y: groundHeightAt(-3.4, -12.8),
      z: -12.8,
      radius: 0.95,
      scale: 1,
      rotationY: 0,
      region: 'ruinas',
    },
    {
      id: 'shrine_pillar_r',
      kind: 'shrine_pillar',
      x: 3.4,
      y: groundHeightAt(3.4, -12.8),
      z: -12.8,
      radius: 0.95,
      scale: 1,
      rotationY: 0,
      region: 'ruinas',
    },
    {
      id: 'campfire_main',
      kind: 'campfire',
      x: 5.5,
      y: groundHeightAt(5.5, 9.2),
      z: 9.2,
      radius: 1.05,
      scale: 1,
      rotationY: 0.4,
      region: 'bosque',
    },
    {
      id: 'beacon_peak',
      kind: 'beacon',
      x: 0,
      y: groundHeightAt(0, -34.5),
      z: -34.5,
      radius: 1.5,
      scale: 1,
      rotationY: 0,
      region: 'pico',
    },
    {
      id: 'beach_dock',
      kind: 'dock',
      x: -33.5,
      y: WATER_LEVEL,
      z: 20.5,
      radius: 1.2,
      scale: 1,
      rotationY: 0.85,
      region: 'praia',
    },
  );

  // Pilares laterais dos portões (colisão física sólida)
  gates.forEach((g) => {
    const half = g.width * 0.5 + 0.55;
    obstacles.push(
      {
        id: `${g.id}_post_l`,
        kind: 'shrine_pillar',
        x: g.x - half,
        y: groundHeightAt(g.x - half, g.z),
        z: g.z,
        radius: 0.72,
        scale: 1,
        rotationY: 0,
        region: g.targetRegion,
      },
      {
        id: `${g.id}_post_r`,
        kind: 'shrine_pillar',
        x: g.x + half,
        y: groundHeightAt(g.x + half, g.z),
        z: g.z,
        radius: 0.72,
        scale: 1,
        rotationY: 0,
        region: g.targetRegion,
      },
    );
  });

  // Rochas de contenção visual nas laterais das Ruínas e do Pico (deixam os portões super claros!)
  const wallRocks: Array<[number, number, number]> = [
    [-8.5, -1.5, 1.35],
    [-12.2, -1.2, 1.55],
    [8.5, -1.5, 1.35],
    [12.2, -1.2, 1.55],
    [-8.4, -22.5, 1.4],
    [-12.2, -22.2, 1.6],
    [8.4, -22.5, 1.4],
    [12.2, -22.2, 1.6],
  ];
  wallRocks.forEach(([rx, rz, sc], idx) => {
    obstacles.push({
      id: `barrier_rock_${idx}`,
      kind: 'rock',
      x: rx,
      y: groundHeightAt(rx, rz),
      z: rz,
      radius: 1.05 * sc,
      scale: sc,
      rotationY: idx * 1.1,
      region: getRegionAt(rx, rz),
    });
  });

  // Recursos garantidos bem posicionados em cada região (facilitam desbloquear o Portão das Ruínas!)
  const curatedNodes: Array<{ x: number; z: number; type: ResourceId }> = [
    // Bosque Brisa — fácil de coletar 3 madeiras + 3 pedras para abrir as Ruínas!
    { x: -3.8, z: 7.2, type: 'madeira' },
    { x: 3.6, z: 5.5, type: 'madeira' },
    { x: 8.6, z: 11.4, type: 'madeira' },
    { x: -6.2, z: 3.0, type: 'pedra' },
    { x: 4.8, z: 1.8, type: 'pedra' },
    { x: 11.5, z: 4.2, type: 'pedra' },
    { x: -2.8, z: 11.0, type: 'flor_solar' },
    { x: 6.4, z: 13.8, type: 'fruta_brilha' },
    { x: 14.5, z: 8.2, type: 'fruta_brilha' },
    // Praia das Conchas
    { x: -16.5, z: 9.0, type: 'pedra' },
    { x: -22.5, z: 17.5, type: 'pedra' },
    { x: -19.2, z: 6.5, type: 'madeira' },
    { x: -29.5, z: 9.2, type: 'flor_solar' },
    // Ruínas do Sol (recompensa após abrir!)
    { x: 0.0, z: -15.5, type: 'cristal_bruma' },
    { x: -6.5, z: -10.8, type: 'cristal_bruma' },
    { x: 6.5, z: -10.8, type: 'cristal_bruma' },
    { x: -5.5, z: -6.5, type: 'flor_solar' },
    { x: 5.5, z: -6.5, type: 'flor_solar' },
    // Pico da Bruma (tesouros raros após usar a Chave Solar!)
    { x: -4.8, z: -31.0, type: 'cristal_bruma' },
    { x: 4.8, z: -31.0, type: 'cristal_bruma' },
    { x: 0.0, z: -39.2, type: 'cristal_bruma' },
    { x: -5.8, z: -36.5, type: 'flor_solar' },
    { x: 5.8, z: -36.5, type: 'flor_solar' },
  ];

  curatedNodes.forEach((cn, idx) => {
    nodes.push({
      id: `node_curated_${idx}`,
      type: cn.type,
      x: cn.x,
      y: groundHeightAt(cn.x, cn.z),
      z: cn.z,
      region: getRegionAt(cn.x, cn.z),
      available: true,
      respawnRemaining: 0,
      scale: 0.96 + rng() * 0.16,
      rotationY: rng() * Math.PI * 2,
    });
  });

  // Árvores (palmeiras na Praia, pinheiros nas Ruínas/Pico, copas redondas no Bosque)
  let attempts = 0;
  while (obstacles.length < 74 && attempts < 1400) {
    attempts++;
    const a = rng() * Math.PI * 2;
    const dist = 7.5 + Math.sqrt(rng()) * 37.5;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const h = groundHeightAt(x, z);
    if (h < 0.35) continue;
    if (isOnTrail(x, z) > 0.12) continue;
    if (Math.hypot(x, z - 12.5) < 8.5 && z > 8) continue;
    if (Math.hypot(x, z + 12.8) < 8.2) continue;
    if (Math.hypot(x, z + 34.5) < 7.5) continue;
    if (Math.hypot(x + 27, z - 13.5) < 4.5) continue;
    if (!isFarEnough(x, z, 3.8, obstacles)) continue;
    if (!isFarEnough(x, z, 2.5, nodes)) continue;

    const region = getRegionAt(x, z);
    const kind: IslandObstacle['kind'] =
      region === 'praia'
        ? 'palm'
        : region === 'pico' || (region === 'ruinas' && rng() > 0.35)
          ? 'pine'
          : rng() > 0.42
            ? 'round_tree'
            : 'pine';
    obstacles.push({
      id: `tree_${obstacles.length}`,
      kind,
      x,
      y: h,
      z,
      radius: kind === 'palm' ? 0.55 : kind === 'pine' ? 0.65 : 0.72,
      scale: 0.85 + rng() * 0.44,
      rotationY: rng() * Math.PI * 2,
      region,
    });
  }

  // Rochas extras espalhadas pela ilha
  let extraRocks = 0;
  attempts = 0;
  while (extraRocks < 18 && attempts < 700) {
    attempts++;
    const a = rng() * Math.PI * 2;
    const dist = 12 + Math.sqrt(rng()) * 34;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const h = groundHeightAt(x, z);
    if (h < 0.15) continue;
    if (isOnTrail(x, z) > 0.18) continue;
    if (!isFarEnough(x, z, 3.0, obstacles)) continue;
    if (!isFarEnough(x, z, 2.4, nodes)) continue;

    const sc = 0.78 + rng() * 0.7;
    obstacles.push({
      id: `rock_extra_${extraRocks}`,
      kind: 'rock',
      x,
      y: h,
      z,
      radius: 0.95 * sc,
      scale: sc,
      rotationY: rng() * Math.PI * 2,
      region: getRegionAt(x, z),
    });
    extraRocks++;
  }

  // Recursos extras aleatórios no bosque e na praia
  const pool: ResourceId[] = [
    'madeira',
    'pedra',
    'fruta_brilha',
    'flor_solar',
  ];
  attempts = 0;
  while (nodes.length < 40 && attempts < 700) {
    attempts++;
    const a = rng() * Math.PI * 2;
    const dist = 8 + Math.sqrt(rng()) * 35;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const h = groundHeightAt(x, z);
    if (h < 0.4) continue;
    if (Math.hypot(x, z - 12.5) < 5.0) continue;
    if (!isFarEnough(x, z, 2.1, obstacles)) continue;
    if (!isFarEnough(x, z, 4.2, nodes)) continue;

    const region = getRegionAt(x, z);
    let type = pool[Math.floor(rng() * pool.length)];
    if (region === 'praia' && rng() > 0.45) type = 'pedra';
    if (region === 'ruinas' || region === 'pico') type = rng() > 0.4 ? 'cristal_bruma' : 'flor_solar';

    nodes.push({
      id: `node_wild_${nodes.length}`,
      type,
      x,
      y: h,
      z,
      region,
      available: true,
      respawnRemaining: 0,
      scale: 0.9 + rng() * 0.25,
      rotationY: rng() * Math.PI * 2,
    });
  }

  return { obstacles, nodes };
}
