import { createSeededRng } from './terrain';

function hash2(ix: number, iz: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) & 0x7fffffff) / 0x7fffffff;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fade(fx);
  const v = fade(fz);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

/**
 * Ruído multifractal com cristas (ridged multifractal) usando N oitavas (padrão: 7 oitavas).
 * Retorna valores aproximadamente em [0..1] com cristas afiadas de montanha.
 */
export function ridgedMultifractal2D(
  x: number,
  z: number,
  octaves = 7,
  seed = 1973,
  lacunarity = 2.08,
  gain = 0.52,
): number {
  let sum = 0;
  let freq = 1.0;
  let amp = 0.55;
  let weight = 1.0;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    // Leve rotação por oitava reduz artefatos alinhados aos eixos
    const rx = x * freq * 0.866 - z * freq * 0.5;
    const rz = x * freq * 0.5 + z * freq * 0.866;
    const n = valueNoise2D(rx, rz, seed + i * 97);
    let signal = 1.0 - Math.abs(n);
    signal *= signal;
    signal *= weight;
    weight = Math.max(0.18, Math.min(1.0, signal * 1.9));
    sum += signal * amp;
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }

  return norm > 0 ? Math.max(0, Math.min(1.4, sum / norm)) : 0;
}

export function fbm2D(x: number, z: number, octaves = 6, seed = 4111): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, z * freq, seed + i * 53) * amp;
    norm += amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return norm > 0 ? sum / norm : 0;
}

/**
 * Converte encostas e paredes íngremes em degraus e patamares geológicos marcados,
 * evitando dobras lisas em escarpas rochosas.
 */
export function terraceElevation(
  height: number,
  slope: number,
  stepMeters = 42,
  minSlope = 0.34,
  maxSlope = 0.88,
): number {
  if (height <= 2 || slope <= minSlope) return height;
  const k = Math.max(0, Math.min(1, (slope - minSlope) / (maxSlope - minSlope)));
  const terraceBlend = k * k * (3 - 2 * k) * 0.82;

  const q = height / stepMeters;
  const floorQ = Math.floor(q);
  const frac = q - floorQ;
  // Rampa curta e platô horizontal nítido (degrau de rocha estratificada)
  const cliffFrac = frac < 0.24 ? (frac / 0.24) * 0.08 : frac < 0.72 ? 0.08 + ((frac - 0.24) / 0.48) * 0.14 : 0.22 + ((frac - 0.72) / 0.28) * 0.78;
  const stepped = (floorQ + cliffFrac) * stepMeters;
  return height * (1 - terraceBlend) + stepped * terraceBlend;
}

export interface ErosionOptions {
  droplets?: number;
  maxSteps?: number;
  inertia?: number;
  sedimentCapacityFactor?: number;
  minSedimentCapacity?: number;
  erodeSpeed?: number;
  depositSpeed?: number;
  evaporateSpeed?: number;
  gravity?: number;
  radius?: number;
  seed?: number;
}

export interface ErosionResult {
  dropletsSimulated: number;
  totalEroded: number;
  totalDeposited: number;
}

/**
 * Erosão hidráulica determinística baseada em partículas (gotas de chuva simuladas).
 * Opera diretamente no Float32Array do heightfield (size x size).
 */
export function erodeHeightfield(
  heights: Float32Array,
  size: number,
  options: ErosionOptions = {},
): ErosionResult {
  const droplets = options.droplets ?? 100_000;
  const maxSteps = options.maxSteps ?? 26;
  const inertia = options.inertia ?? 0.08;
  const sedimentCapacityFactor = options.sedimentCapacityFactor ?? 4.0;
  const minSedimentCapacity = options.minSedimentCapacity ?? 0.05;
  const erodeSpeed = options.erodeSpeed ?? 0.34;
  const depositSpeed = options.depositSpeed ?? 0.28;
  const evaporateSpeed = options.evaporateSpeed ?? 0.03;
  const gravity = options.gravity ?? 4.0;
  const radius = Math.max(1, Math.floor(options.radius ?? 2));
  const rng = createSeededRng(options.seed ?? 202601);

  // Pré-calcula pesos da escova circular para erosão sem serrilhado
  const brushOffsets: number[] = [];
  const brushWeights: number[] = [];
  let weightSum = 0;
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const dist = Math.hypot(dx, dz);
      if (dist <= radius + 0.01) {
        const w = Math.max(0, radius + 0.25 - dist);
        brushOffsets.push(dz * size + dx);
        brushWeights.push(w);
        weightSum += w;
      }
    }
  }
  for (let i = 0; i < brushWeights.length; i++) {
    brushWeights[i] /= weightSum;
  }

  let totalEroded = 0;
  let totalDeposited = 0;
  const maxCoord = size - radius - 2;
  const minCoord = radius + 1;

  for (let drop = 0; drop < droplets; drop++) {
    let posX = minCoord + rng() * (maxCoord - minCoord);
    let posZ = minCoord + rng() * (maxCoord - minCoord);
    let dirX = 0;
    let dirZ = 0;
    let speed = 1.0;
    let water = 1.0;
    let sediment = 0.0;

    for (let step = 0; step < maxSteps; step++) {
      const nodeX = Math.floor(posX);
      const nodeZ = Math.floor(posZ);
      const cellOffsetX = posX - nodeX;
      const cellOffsetZ = posZ - nodeZ;
      const idx = nodeZ * size + nodeX;

      const hNW = heights[idx];
      const hNE = heights[idx + 1];
      const hSW = heights[idx + size];
      const hSE = heights[idx + size + 1];

      const gradX = (hNE - hNW) * (1 - cellOffsetZ) + (hSE - hSW) * cellOffsetZ;
      const gradZ = (hSW - hNW) * (1 - cellOffsetX) + (hSE - hNE) * cellOffsetX;
      const heightOld =
        hNW * (1 - cellOffsetX) * (1 - cellOffsetZ) +
        hNE * cellOffsetX * (1 - cellOffsetZ) +
        hSW * (1 - cellOffsetX) * cellOffsetZ +
        hSE * cellOffsetX * cellOffsetZ;

      dirX = dirX * inertia - gradX * (1 - inertia);
      dirZ = dirZ * inertia - gradZ * (1 - inertia);
      const dirLen = Math.hypot(dirX, dirZ);
      if (dirLen < 1e-6) {
        const randAng = rng() * Math.PI * 2;
        dirX = Math.cos(randAng);
        dirZ = Math.sin(randAng);
      } else {
        dirX /= dirLen;
        dirZ /= dirLen;
      }

      posX += dirX;
      posZ += dirZ;

      if (
        (dirX === 0 && dirZ === 0) ||
        posX < minCoord ||
        posX >= maxCoord ||
        posZ < minCoord ||
        posZ >= maxCoord
      ) {
        break;
      }

      const newNodeX = Math.floor(posX);
      const newNodeZ = Math.floor(posZ);
      const newOffX = posX - newNodeX;
      const newOffZ = posZ - newNodeZ;
      const newIdx = newNodeZ * size + newNodeX;
      const heightNew =
        heights[newIdx] * (1 - newOffX) * (1 - newOffZ) +
        heights[newIdx + 1] * newOffX * (1 - newOffZ) +
        heights[newIdx + size] * (1 - newOffX) * newOffZ +
        heights[newIdx + size + 1] * newOffX * newOffZ;

      const deltaHeight = heightNew - heightOld;
      const capacity = Math.max(
        -deltaHeight * speed * water * sedimentCapacityFactor,
        minSedimentCapacity,
      );

      if (sediment > capacity || deltaHeight > 0) {
        const amountToDeposit =
          deltaHeight > 0
            ? Math.min(deltaHeight, sediment)
            : (sediment - capacity) * depositSpeed;
        sediment -= amountToDeposit;
        heights[idx] += amountToDeposit * (1 - cellOffsetX) * (1 - cellOffsetZ);
        heights[idx + 1] += amountToDeposit * cellOffsetX * (1 - cellOffsetZ);
        heights[idx + size] += amountToDeposit * (1 - cellOffsetX) * cellOffsetZ;
        heights[idx + size + 1] += amountToDeposit * cellOffsetX * cellOffsetZ;
        totalDeposited += amountToDeposit;
      } else {
        const amountToErode = Math.min(
          (capacity - sediment) * erodeSpeed,
          -deltaHeight,
        );
        if (amountToErode > 0) {
          for (let b = 0; b < brushOffsets.length; b++) {
            const bIdx = idx + brushOffsets[b];
            const deltaErode = amountToErode * brushWeights[b];
            const actual = heights[bIdx] > deltaErode ? deltaErode : Math.max(0, heights[bIdx] + 40);
            heights[bIdx] -= Math.min(actual, deltaErode);
          }
          sediment += amountToErode;
          totalEroded += amountToErode;
        }
      }

      speed = Math.sqrt(Math.max(0.01, speed * speed + deltaHeight * gravity));
      water *= 1 - evaporateSpeed;
      if (water < 0.02) break;
    }
  }

  return { dropletsSimulated: droplets, totalEroded, totalDeposited };
}

export interface FjordTerrainData {
  gridSize: number;
  worldRadius: number;
  heights: Float32Array;
  sampleHeight: (x: number, z: number) => number;
  sampleSlope: (x: number, z: number) => number;
  erosion: ErosionResult;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Constrói o mapa de altura do fiorde alpino com montanhas de até ~1.200 m ao redor da Ilha Bruma:
 * - ruído multifractal com cristas (7 oitavas)
 * - canal de fiorde aberto ao norte enquadrado por duas muralhas gigantes
 * - erosão hidráulica com 100.000 gotas de chuva simuladas
 * - estratificação/degraus (patamares) nas paredes íngremes
 */
export function buildFjordHeightfield(
  gridSize = 160,
  worldRadius = 2100,
  droplets = 100_000,
): FjordTerrainData {
  const heights = new Float32Array(gridSize * gridSize);
  const step = (worldRadius * 2) / (gridSize - 1);

  for (let gz = 0; gz < gridSize; gz++) {
    const z = -worldRadius + gz * step;
    for (let gx = 0; gx < gridSize; gx++) {
      const x = -worldRadius + gx * step;
      const dist = Math.hypot(x, z);

      // Mantém a bacia marinha livre em volta da Ilha Bruma (nunca toca na ilha nem na câmera!)
      const seaClear = smoothstep(235, 520, dist);
      if (seaClear <= 0.001) {
        heights[gz * gridSize + gx] = -18;
        continue;
      }

      // Canal dramático do fiorde cortando de norte (z < 0) em curva suave S
      const fjordCurveCenterX = Math.sin(z * 0.0016 + 0.3) * 195 - 20;
      const distFromChannel = Math.abs(x - fjordCurveCenterX);
      const isNorthChannel = z < -180;
      const channelCarve = isNorthChannel
        ? smoothstep(210, 620, distFromChannel)
        : smoothstep(140, 420, dist);

      // Muralhas laterais gigantes leste e oeste emoldurando o santuário
      const wallBias = 0.72 + 0.52 * smoothstep(280, 920, Math.abs(x));
      // Cordilheira de fundo fechando o horizonte bem longe atrás do canal
      const backWall = smoothstep(-1050, -1680, z) * 0.95;
      const edgeLift = Math.min(1.0, Math.max(channelCarve * wallBias, backWall * smoothstep(260, 560, dist)));

      // Anel externo ao sul mantém montanhas mais afastadas para nunca esmagar a câmera traseira
      const southDamp = z > 120 ? smoothstep(1900, 720, dist) * 0.55 + 0.45 : 1.0;

      // Ruído multifractal com cristas — 7 oitavas!
      const ridgeMain = ridgedMultifractal2D(x * 0.00145, z * 0.00145, 7, 1973);
      const ridgeDetail = ridgedMultifractal2D(x * 0.0038 + 11.4, z * 0.0038 - 7.1, 6, 3517);
      const macroRoll = 0.5 + 0.5 * fbm2D(x * 0.00075, z * 0.00075, 5, 811);

      // Escala real de fiorde alpino: picos principais atingem ~1.180–1.240 m!
      const rawPeak = (ridgeMain * 0.78 + ridgeDetail * 0.28) * (0.62 + macroRoll * 0.58);
      let h = -18 + seaClear * southDamp * edgeLift * (rawPeak * 1260 + 85 * macroRoll);

      // Leve contenção nas bordas extremas do grid para manter o horizonte limpo
      const outerTaper = 1 - smoothstep(worldRadius * 0.92, worldRadius * 1.02, Math.max(Math.abs(x), Math.abs(z)));
      if (outerTaper < 1) {
        h = -18 + (h + 18) * (0.55 + 0.45 * outerTaper);
      }

      heights[gz * gridSize + gx] = h;
    }
  }

  // Simula 100.000 gotas de chuva erodindo vales, ravinas e leques aluviais!
  const erosion = erodeHeightfield(heights, gridSize, {
    droplets,
    maxSteps: 26,
    inertia: 0.08,
    sedimentCapacityFactor: 4.5,
    erodeSpeed: 0.36,
    depositSpeed: 0.28,
    evaporateSpeed: 0.028,
    radius: 2,
    seed: 20261228,
  });

  // Converte encostas e paredes íngremes em degraus/patamares estratificados após erosão
  const snapshot = new Float32Array(heights);
  for (let gz = 1; gz < gridSize - 1; gz++) {
    for (let gx = 1; gx < gridSize - 1; gx++) {
      const idx = gz * gridSize + gx;
      const h = snapshot[idx];
      if (h <= 4) continue;
      const dx = (snapshot[idx + 1] - snapshot[idx - 1]) / (2 * step);
      const dz = (snapshot[idx + gridSize] - snapshot[idx - gridSize]) / (2 * step);
      const slopeLen = Math.hypot(dx, dz);
      const slope = slopeLen / Math.sqrt(1 + slopeLen * slopeLen);
      heights[idx] = terraceElevation(h, slope, 46, 0.30, 0.84);
    }
  }

  const sampleHeight = (x: number, z: number): number => {
    const u = (x + worldRadius) / step;
    const v = (z + worldRadius) / step;
    const ix = Math.max(0, Math.min(gridSize - 2, Math.floor(u)));
    const iz = Math.max(0, Math.min(gridSize - 2, Math.floor(v)));
    const fx = Math.max(0, Math.min(1, u - ix));
    const fz = Math.max(0, Math.min(1, v - iz));
    const i00 = iz * gridSize + ix;
    const h00 = heights[i00];
    const h10 = heights[i00 + 1];
    const h01 = heights[i00 + gridSize];
    const h11 = heights[i00 + gridSize + 1];
    return (
      h00 * (1 - fx) * (1 - fz) +
      h10 * fx * (1 - fz) +
      h01 * (1 - fx) * fz +
      h11 * fx * fz
    );
  };

  const sampleSlope = (x: number, z: number): number => {
    const eps = step * 0.65;
    const dx = (sampleHeight(x + eps, z) - sampleHeight(x - eps, z)) / (2 * eps);
    const dz = (sampleHeight(x, z + eps) - sampleHeight(x, z - eps)) / (2 * eps);
    const s = Math.hypot(dx, dz);
    return s / Math.sqrt(1 + s * s);
  };

  return { gridSize, worldRadius, heights, sampleHeight, sampleSlope, erosion };
}
