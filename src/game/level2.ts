import * as THREE from 'three';
import type { Level1Bundle } from './level1';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface Level2PbrLibrary {
  stone: PbrTextureSet;
  grass: PbrTextureSet;
  forest: PbrTextureSet;
  snow: PbrTextureSet;
  wetShore: PbrTextureSet;
  wood: PbrTextureSet;
  metal: PbrTextureSet;
  carvedStone: PbrTextureSet;
  craftHull: PbrTextureSet;
  craftWing: PbrTextureSet;
  craftTail: PbrTextureSet;
  dispose: () => void;
}

// Hash tileável para ruído periódico exato (sem costuras)
function tileHash(x: number, y: number, period: number, seed: number): number {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  let h = (Math.imul(px, 374761393) + Math.imul(py, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) & 0x7fffffff) / 0x7fffffff;
}

function tileValueNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = tileHash(ix, iy, period, seed);
  const b = tileHash(ix + 1, iy, period, seed);
  const c = tileHash(ix, iy + 1, period, seed);
  const d = tileHash(ix + 1, iy + 1, period, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += tileValueNoise(u, v, p, seed + i * 71) * amp;
    norm += amp;
    p *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

// Voronoi tileável (retorna distância f1, borda f2-f1 e id da célula para faces planas quebradas e rachaduras retas)
function tileVoronoi(u: number, v: number, cells: number, seed: number): { f1: number; edge: number; id: number } {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let f1 = 9;
  let f2 = 9;
  let bestId = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const px = cx + 0.14 + tileHash(cx, cy, cells, seed) * 0.72;
      const py = cy + 0.14 + tileHash(cx, cy, cells, seed + 19) * 0.72;
      const dist = Math.hypot(x - px, y - py);
      if (dist < f1) {
        f2 = f1;
        f1 = dist;
        bestId = tileHash(cx, cy, cells, seed + 37);
      } else if (dist < f2) {
        f2 = dist;
      }
    }
  }
  return { f1, edge: f2 - f1, id: bestId };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Gera mapa de cor, normal, rugosidade e oclusão de ambiente (AO) a partir do MESMO heightfield!
 */
function buildPbrFromHeightfield(
  size: number,
  heightData: Float32Array,
  normalStrength: number,
  anisotropy: number,
  sampleSurface: (
    u: number,
    v: number,
    h: number,
    slope: number,
    idx: number,
  ) => { r: number; g: number; b: number; rough: number; ao: number },
): PbrTextureSet {
  const albedoC = document.createElement('canvas');
  const normalC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const aoC = document.createElement('canvas');
  albedoC.width = normalC.width = roughC.width = aoC.width = size;
  albedoC.height = normalC.height = roughC.height = aoC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const nCtx = normalC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const oCtx = aoC.getContext('2d')!;

  const aImg = aCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const oImg = oCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const idx = y * size + x;
      const h = heightData[idx];

      // Gradiente periódico para normal nítida sem costuras
      const hL = heightData[y * size + xm];
      const hR = heightData[y * size + xp];
      const hU = heightData[ym * size + x];
      const hD = heightData[yp * size + x];
      const dx = (hL - hR) * normalStrength;
      const dy = (hU - hD) * normalStrength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const nx = dx * invLen;
      const ny = dy * invLen;
      const nz = invLen;
      const slope = clamp01(1 - nz);

      const s = sampleSurface(u, v, h, slope, idx);
      const o = idx * 4;

      aImg.data[o] = Math.round(clamp01(s.r) * 255);
      aImg.data[o + 1] = Math.round(clamp01(s.g) * 255);
      aImg.data[o + 2] = Math.round(clamp01(s.b) * 255);
      aImg.data[o + 3] = 255;

      nImg.data[o] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[o + 3] = 255;

      const rv = Math.round(clamp01(s.rough) * 255);
      rImg.data[o] = rImg.data[o + 1] = rImg.data[o + 2] = rv;
      rImg.data[o + 3] = 255;

      const av = Math.round(clamp01(s.ao) * 255);
      oImg.data[o] = oImg.data[o + 1] = oImg.data[o + 2] = av;
      oImg.data[o + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  oCtx.putImageData(oImg, 0, 0);

  const map = configureTexture(albedoC, true, anisotropy);
  const normalMap = configureTexture(normalC, false, anisotropy);
  const roughnessMap = configureTexture(roughC, false, anisotropy);
  const aoMap = configureTexture(aoC, false, anisotropy);
  aoMap.channel = 0;

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

/**
 * Pedra: faces planas quebradas (Voronoi) + rachaduras retas + estrato fino (brilho 0.2 -> rough ~0.78).
 */
function generateStoneSet(size: number, anisotropy: number): PbrTextureSet {
  const h = new Float32Array(size * size);
  const cellId = new Float32Array(size * size);
  const crackMask = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const warpX = (tileFbm(u, v, 4, 2, 11) - 0.5) * 0.045;
      const warpY = (tileFbm(u, v, 4, 2, 23) - 0.5) * 0.045;
      const v1 = tileVoronoi(u + warpX, v + warpY, 5, 101);
      const v2 = tileVoronoi(u * 1.0, v * 1.0, 11, 211);

      // Rachaduras retas angulares
      const crack1 = v1.edge < 0.055 ? 1 - v1.edge / 0.055 : 0;
      const crack2 = v2.edge < 0.04 ? (1 - v2.edge / 0.04) * 0.65 : 0;
      const crack = Math.max(crack1, crack2);

      // Faces planas inclinadas por célula (evita aspecto de massinha!)
      const facet = Math.floor(v1.id * 5) / 5;
      const grit = tileFbm(u, v, 16, 3, 307);
      const strata = Math.sin((v * 7 + warpY * 3) * Math.PI * 2) * 0.08;
      h[idx] = clamp01(0.45 + facet * 0.34 + grit * 0.14 + strata - crack * 0.52);
      cellId[idx] = facet;
      crackMask[idx] = crack;
    }
  }

  return buildPbrFromHeightfield(size, h, 8.5, anisotropy, (_u, _v, hv, slope, idx) => {
    const ck = crackMask[idx];
    const fc = cellId[idx];
    const base = 0.36 + fc * 0.16 + hv * 0.12 - ck * 0.24;
    // Pedra: brilho real ~0.2 => roughness ~0.72..0.86 (mais áspera em rachaduras)
    const rough = clamp01(0.76 + (0.5 - fc) * 0.12 + ck * 0.2 - slope * 0.08);
    const ao = clamp01(0.95 - ck * 0.65 - (1 - hv) * 0.2);
    return { r: base * 0.96, g: base * 0.98, b: base * 1.03, rough, ao };
  });
}

/**
 * Grama: tufos direcionais, pontas secas e base sombreada (brilho 0.08 -> rough ~0.90).
 */
function generateGrassSet(size: number, anisotropy: number): PbrTextureSet {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const bladeA = tileValueNoise(u * 2.0, v * 0.65, 24, 401);
      const bladeB = tileValueNoise(u * 0.85, v * 2.3, 18, 433);
      const clump = tileFbm(u, v, 6, 3, 467);
      const fine = tileValueNoise(u, v, 48, 499);
      h[idx] = clamp01(0.28 + clump * 0.34 + bladeA * 0.2 + bladeB * 0.12 + fine * 0.1);
    }
  }
  return buildPbrFromHeightfield(size, h, 4.8, anisotropy, (u, v, hv) => {
    const patch = tileFbm(u, v, 3, 2, 521);
    const r = lerp(0.18, 0.34, hv) + patch * 0.08;
    const g = lerp(0.36, 0.62, hv) + patch * 0.04;
    const b = lerp(0.14, 0.25, hv);
    return {
      r,
      g,
      b,
      rough: clamp01(0.86 + (1 - hv) * 0.1),
      ao: clamp01(0.55 + hv * 0.45),
    };
  });
}

/**
 * Chão de floresta: húmus escuro, agulhas de pinheiro, musgo e pequenos seixos.
 */
function generateForestFloorSet(size: number, anisotropy: number): PbrTextureSet {
  const h = new Float32Array(size * size);
  const mossMask = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const moss = clamp01((tileFbm(u, v, 5, 3, 601) - 0.38) * 2.4);
      const needle = tileValueNoise(u * 2.8, v * 0.9, 28, 631) * tileValueNoise(u, v * 2.4, 22, 653);
      const debris = tileVoronoi(u, v, 14, 677).f1;
      h[idx] = clamp01(0.24 + moss * 0.36 + needle * 0.32 + (1 - Math.min(1, debris * 2)) * 0.2);
      mossMask[idx] = moss;
    }
  }
  return buildPbrFromHeightfield(size, h, 5.5, anisotropy, (_u, _v, hv, _slope, idx) => {
    const m = mossMask[idx];
    const r = lerp(0.22 + hv * 0.12, 0.18 + hv * 0.08, m);
    const g = lerp(0.16 + hv * 0.09, 0.36 + hv * 0.14, m);
    const b = lerp(0.10 + hv * 0.05, 0.14 + hv * 0.06, m);
    return {
      r,
      g,
      b,
      rough: clamp01(0.88 + (1 - hv) * 0.09),
      ao: clamp01(0.45 + hv * 0.55),
    };
  });
}

/**
 * Neve: ondulações de vento (sastrugi) + micro-cristais com brilho 0.8 (rough ~0.42..0.56).
 */
function generateSnowSet(size: number, anisotropy: number): PbrTextureSet {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const drift = Math.sin((u * 2 + tileFbm(u, v, 3, 2, 701) * 0.8) * Math.PI * 2) * 0.25 + 0.5;
      const ripples = tileFbm(u, v, 10, 3, 733);
      const sparkle = tileValueNoise(u, v, 56, 761);
      h[idx] = clamp01(drift * 0.55 + ripples * 0.38 + sparkle * 0.07);
    }
  }
  return buildPbrFromHeightfield(size, h, 3.4, anisotropy, (_u, _v, hv) => {
    const glint = hv > 0.82 ? 0.16 : 0;
    return {
      r: lerp(0.76, 0.94, hv),
      g: lerp(0.82, 0.97, hv),
      b: lerp(0.90, 1.0, hv),
      rough: clamp01(0.56 - hv * 0.14 - glint),
      ao: clamp01(0.76 + hv * 0.24),
    };
  });
}

/**
 * Margem molhada: basalto e areia saturados pela água com poças espelhadas (rough ~0.12..0.34).
 */
function generateWetShoreSet(size: number, anisotropy: number): PbrTextureSet {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pebbles = 1 - Math.min(1, tileVoronoi(u, v, 12, 809).f1 * 1.65);
      const grain = tileFbm(u, v, 14, 3, 829);
      h[idx] = clamp01(pebbles * 0.45 + grain * 0.55);
    }
  }
  return buildPbrFromHeightfield(size, h, 5.2, anisotropy, (_u, _v, hv) => {
    const wetPool = hv < 0.38 ? 1 : 0;
    return {
      r: lerp(0.14, 0.28, hv),
      g: lerp(0.16, 0.29, hv),
      b: lerp(0.18, 0.30, hv),
      rough: wetPool ? 0.12 : clamp01(0.28 + hv * 0.22),
      ao: clamp01(0.55 + hv * 0.45),
    };
  });
}

/**
 * Madeira com veio longitudinal nítido, nós e variação de fibra.
 */
function generateWoodSet(size: number, anisotropy: number): PbrTextureSet {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const warp = tileFbm(u, v, 3, 3, 907) * 0.16;
      const rings = Math.sin((u * 14 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
      const fibers = tileValueNoise(u * 2.5, v * 0.35, 36, 937);
      const pore = tileValueNoise(u * 4, v * 0.5, 48, 971);
      h[idx] = clamp01(rings * 0.58 + fibers * 0.28 + pore * 0.14);
    }
  }
  return buildPbrFromHeightfield(size, h, 4.6, anisotropy, (_u, _v, hv) => ({
    r: lerp(0.25, 0.52, hv),
    g: lerp(0.15, 0.34, hv),
    b: lerp(0.09, 0.20, hv),
    rough: clamp01(0.84 - hv * 0.14),
    ao: clamp01(0.60 + hv * 0.40),
  }));
}

/**
 * Metal escovado com arranhões direcionais e micro-oxidação nas bordas.
 */
function generateMetalSet(size: number, anisotropy: number): PbrTextureSet {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const brush = tileValueNoise(u * 0.4, v * 6.0, 28, 1103);
      const scratch = Math.abs(Math.sin((u * 9 + v * 17 + tileFbm(u, v, 4, 2, 1129) * 0.4) * Math.PI));
      const scratchLine = scratch < 0.03 ? -0.35 : 0;
      const grit = tileValueNoise(u, v, 32, 1151) * 0.12;
      h[idx] = clamp01(0.55 + brush * 0.22 + grit + scratchLine);
    }
  }
  return buildPbrFromHeightfield(size, h, 4.2, anisotropy, (_u, _v, hv) => ({
    r: lerp(0.46, 0.78, hv),
    g: lerp(0.50, 0.81, hv),
    b: lerp(0.55, 0.86, hv),
    rough: clamp01(0.28 + (1 - hv) * 0.34),
    ao: clamp01(0.68 + hv * 0.32),
  }));
}

/**
 * Pedra trabalhada / concreto do santuário (brilho ~0.3 -> rough ~0.68..0.76) com blocos e juntas retas.
 */
function generateCarvedStoneSet(size: number, anisotropy: number): PbrTextureSet {
  const h = new Float32Array(size * size);
  const jointMask = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const row = Math.floor(v * 4);
      const bu = (u * 2 + (row % 2) * 0.5) % 1;
      const bv = (v * 4) % 1;
      const j = bu < 0.035 || bu > 0.965 || bv < 0.045 || bv > 0.955 ? 1 : 0;
      const chip = tileVoronoi(u, v, 10, 1201).edge < 0.04 ? 0.5 : 0;
      const n = tileFbm(u, v, 12, 3, 1237);
      h[idx] = clamp01(0.62 + n * 0.24 - j * 0.45 - chip * 0.25);
      jointMask[idx] = Math.max(j, chip);
    }
  }
  return buildPbrFromHeightfield(size, h, 7.2, anisotropy, (_u, _v, hv, _slope, idx) => {
    const jm = jointMask[idx];
    const lum = lerp(0.56, 0.82, hv) - jm * 0.26;
    return {
      r: lum * 1.0,
      g: lum * 0.97,
      b: lum * 0.91,
      rough: clamp01(0.66 + jm * 0.24),
      ao: clamp01(0.95 - jm * 0.62),
    };
  });
}

/**
 * Gera mapas PBR do objeto principal (19 m "Gavião dos Ventos"):
 * linhas de painel, rebites, pintura gasta, fuligem perto dos bocais e o número "07".
 */
function generateCraftLiverySet(
  variant: 'hull' | 'wing' | 'tail',
  size: number,
  anisotropy: number,
): PbrTextureSet {
  const height = new Float32Array(size * size);
  const paintBase = document.createElement('canvas');
  paintBase.width = paintBase.height = size;
  const pCtx = paintBase.getContext('2d')!;

  const baseHex = variant === 'hull' ? '#cfd9e2' : variant === 'wing' ? '#b9c6d4' : '#354f69';
  pCtx.fillStyle = baseHex;
  pCtx.fillRect(0, 0, size, size);

  // Faixas táticas / pintura principal
  if (variant === 'wing') {
    pCtx.fillStyle = '#2b96a6';
    pCtx.fillRect(0, size * 0.08, size, size * 0.14);
    pCtx.fillStyle = '#dfa743';
    pCtx.fillRect(0, size * 0.84, size, size * 0.07);
  } else if (variant === 'tail') {
    pCtx.fillStyle = '#dfa743';
    pCtx.fillRect(0, size * 0.14, size, size * 0.11);
  } else {
    pCtx.fillStyle = '#3c556e';
    pCtx.fillRect(0, 0, size, size * 0.22);
    pCtx.fillStyle = '#dfa743';
    pCtx.fillRect(0, size * 0.22, size, size * 0.045);
  }

  // Fuligem direcional perto dos bocais traseiros (faixa inferior da textura!)
  const sootGrad = pCtx.createLinearGradient(0, size * 0.65, 0, size);
  sootGrad.addColorStop(0, 'rgba(20, 18, 16, 0)');
  sootGrad.addColorStop(0.55, 'rgba(24, 21, 18, 0.35)');
  sootGrad.addColorStop(1, 'rgba(15, 13, 12, 0.82)');
  pCtx.fillStyle = sootGrad;
  pCtx.fillRect(0, size * 0.65, size, size * 0.35);

  // Estêncil nítido "07"
  pCtx.save();
  pCtx.fillStyle = variant === 'tail' ? '#f3e5c0' : '#1b2633';
  pCtx.font = `900 ${Math.round(size * (variant === 'tail' ? 0.34 : 0.26))}px sans-serif`;
  pCtx.textAlign = 'center';
  pCtx.textBaseline = 'middle';
  if (variant === 'tail') {
    pCtx.fillText('07', size * 0.52, size * 0.56);
  } else if (variant === 'hull') {
    pCtx.fillText('07', size * 0.5, size * 0.48);
  } else {
    pCtx.fillText('07', size * 0.5, size * 0.52);
  }
  pCtx.restore();

  const pImg = pCtx.getImageData(0, 0, size, size);

  // Heightfield com linhas de painel, rebites, desgaste nas bordas e arranhões metálicos
  const panelMask = new Float32Array(size * size);
  const rivetMask = new Float32Array(size * size);
  const wearMask = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const gx = (u * 4) % 1;
      const gy = (v * 4) % 1;
      const dx = Math.min(gx, 1 - gx);
      const dy = Math.min(gy, 1 - gy);
      const line = dx < 0.018 || dy < 0.018 ? 1 : 0;

      // Rebites espaçados ao longo de cada painel
      let rivet = 0;
      if (Math.abs(dx - 0.055) < 0.013 && ((gy * 12) % 1) < 0.28) rivet = 1;
      if (Math.abs(dy - 0.055) < 0.013 && ((gx * 12) % 1) < 0.28) rivet = 1;

      const edgeNear = Math.max(0, 1 - Math.min(dx, dy) * 10);
      const chipNoise = tileFbm(u, v, 14, 3, 1409);
      const scratch = Math.abs(Math.sin((u * 13 + v * 29 + chipNoise * 0.5) * Math.PI)) < 0.025 ? 0.8 : 0;
      const wear = clamp01((edgeNear * chipNoise * 1.45 - 0.32) * 2.4 + scratch * 0.65);

      panelMask[idx] = line;
      rivetMask[idx] = rivet;
      wearMask[idx] = wear;
      height[idx] = clamp01(0.58 + rivet * 0.28 - line * 0.44 - wear * 0.12 + (chipNoise - 0.5) * 0.06);
    }
  }

  return buildPbrFromHeightfield(size, height, 6.0, anisotropy, (_u, v, hv, _slope, idx) => {
    const o = idx * 4;
    let r = pImg.data[o] / 255;
    let g = pImg.data[o + 1] / 255;
    let b = pImg.data[o + 2] / 255;

    const line = panelMask[idx];
    const rivet = rivetMask[idx];
    const wear = wearMask[idx];
    const soot = clamp01((v - 0.68) / 0.32);

    // Pintura gasta expõe alumínio escovado por baixo
    r = lerp(r, 0.78, wear * 0.82);
    g = lerp(g, 0.80, wear * 0.82);
    b = lerp(b, 0.84, wear * 0.82);

    // Escurece frestas de painel e destaca cabeça de rebites
    if (line > 0) {
      r *= 0.42;
      g *= 0.42;
      b *= 0.44;
    }
    if (rivet > 0) {
      r = lerp(r, 0.9, 0.25);
      g = lerp(g, 0.9, 0.25);
      b = lerp(b, 0.92, 0.25);
    }

    const rough = clamp01(0.46 + soot * 0.42 + line * 0.38 - wear * 0.26 - rivet * 0.12);
    const ao = clamp01(0.95 - line * 0.68 - soot * 0.22 + (hv - 0.5) * 0.16);
    return { r, g, b, rough, ao };
  });
}

/**
 * Injeta projeção triplanar em dois tamanhos (5 m e 80 m) com corte de micro-relevo à distância
 * diretamente no MeshStandardMaterial nativo do Three.js (mantendo sombras, neblina e HDR!).
 */
function applyTriplanarDualScaleShader(
  mat: THREE.MeshStandardMaterial,
  lib: Level2PbrLibrary,
  isFjord: boolean,
): void {
  mat.customProgramCacheKey = () => (isFjord ? 'wt_triplanar_fjord_v1' : 'wt_triplanar_island_v1');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uStoneMap = { value: lib.stone.map };
    shader.uniforms.uStoneRough = { value: lib.stone.roughnessMap };
    shader.uniforms.uGrassMap = { value: lib.grass.map };
    shader.uniforms.uForestMap = { value: lib.forest.map };
    shader.uniforms.uSnowMap = { value: lib.snow.map };
    shader.uniforms.uShoreMap = { value: lib.wetShore.map };
    shader.uniforms.uIsFjord = { value: isFjord ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTriPos;
        varying vec3 vTriNorm;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTriNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uStoneMap;
        uniform sampler2D uStoneRough;
        uniform sampler2D uGrassMap;
        uniform sampler2D uForestMap;
        uniform sampler2D uSnowMap;
        uniform sampler2D uShoreMap;
        uniform float uIsFjord;
        varying vec3 vTriPos;
        varying vec3 vTriNorm;

        vec3 triplanarSample(sampler2D tex, vec3 p, vec3 n, float scale) {
          vec3 w = pow(abs(n), vec3(4.0));
          w /= max(dot(w, vec3(1.0)), 0.0001);
          vec3 cx = texture2D(tex, p.zy * scale).rgb;
          vec3 cy = texture2D(tex, p.xz * scale).rgb;
          vec3 cz = texture2D(tex, p.xy * scale).rgb;
          return cx * w.x + cy * w.y + cz * w.z;
        }

        float hashPbr(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noisePbr(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hashPbr(i), hashPbr(i + vec2(1.0, 0.0)), f.x),
            mix(hashPbr(i + vec2(0.0, 1.0)), hashPbr(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float camDist = length(cameraPosition - vTriPos);
        // Apaga o detalhe fino (5 m) com a distância para evitar ruído/shimmering nos picos distantes
        float fineFade = 1.0 - smoothstep(140.0, 620.0, camDist);
        float sFine = 1.0 / 5.0;   // ~5 m
        float sMacro = 1.0 / 80.0; // ~80 m

        vec3 stoneF = triplanarSample(uStoneMap, vTriPos, vTriNorm, sFine);
        vec3 stoneM = triplanarSample(uStoneMap, vTriPos, vTriNorm, sMacro);
        vec3 stoneCol = mix(stoneM, stoneM * 0.62 + stoneF * 0.52, fineFade * 0.82);

        vec3 grassF = triplanarSample(uGrassMap, vTriPos, vTriNorm, sFine);
        vec3 grassM = triplanarSample(uGrassMap, vTriPos, vTriNorm, sMacro);
        vec3 grassCol = mix(grassM, grassM * 0.58 + grassF * 0.56, fineFade * 0.85);

        vec3 forestF = triplanarSample(uForestMap, vTriPos, vTriNorm, sFine);
        vec3 forestM = triplanarSample(uForestMap, vTriPos, vTriNorm, sMacro);
        vec3 forestCol = mix(forestM, forestM * 0.55 + forestF * 0.58, fineFade * 0.85);

        vec3 snowF = triplanarSample(uSnowMap, vTriPos, vTriNorm, sFine);
        vec3 snowM = triplanarSample(uSnowMap, vTriPos, vTriNorm, sMacro);
        vec3 snowCol = mix(snowM, snowM * 0.65 + snowF * 0.45, fineFade * 0.65);

        vec3 shoreCol = mix(
          triplanarSample(uShoreMap, vTriPos, vTriNorm, sMacro),
          triplanarSample(uShoreMap, vTriPos, vTriNorm, sFine),
          fineFade * 0.85
        );

        float slope = 1.0 - clamp(vTriNorm.y, 0.0, 1.0);
        float edgeNoise = (noisePbr(vTriPos.xz * 0.035) - 0.5) * 0.25 + (noisePbr(vTriPos.xz * 0.14) - 0.5) * 0.12;
        float h = vTriPos.y + edgeNoise * (uIsFjord > 0.5 ? 65.0 : 1.1);

        vec3 pbrCol;
        if (uIsFjord > 0.5) {
          float shoreW = 1.0 - smoothstep(1.0, 16.0, h);
          float forestW = smoothstep(8.0, 26.0, h) * (1.0 - smoothstep(230.0, 340.0, h));
          float snowW = smoothstep(610.0, 760.0, h) * (1.0 - smoothstep(0.32, 0.54, slope));
          float rockW = clamp(smoothstep(0.24, 0.44, slope) + smoothstep(240.0, 360.0, h) * (1.0 - snowW), 0.0, 1.0);
          pbrCol = mix(grassCol, forestCol, forestW);
          pbrCol = mix(pbrCol, stoneCol, rockW);
          pbrCol = mix(pbrCol, snowCol, snowW);
          pbrCol = mix(pbrCol, shoreCol, shoreW);
        } else {
          float shoreW = 1.0 - smoothstep(-0.1, 0.82, h);
          float rockW = smoothstep(0.18, 0.34, slope);
          float forestW = smoothstep(-2.0, -14.0, vTriPos.z) * 0.55;
          pbrCol = mix(grassCol, forestCol, forestW);
          pbrCol = mix(pbrCol, stoneCol, rockW);
          pbrCol = mix(pbrCol, shoreCol, shoreW * 0.72);
          // Preserva leitura clara das trilhas douradas da ilha!
          pbrCol = mix(pbrCol, diffuseColor.rgb * (0.72 + grassF.g * 0.42), 0.42);
        }
        diffuseColor.rgb = pbrCol;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rStone = triplanarSample(uStoneRough, vTriPos, vTriNorm, 1.0 / 5.0).g;
        float rDistFade = 1.0 - smoothstep(140.0, 620.0, length(cameraPosition - vTriPos));
        float rSlope = 1.0 - clamp(vTriNorm.y, 0.0, 1.0);
        // Brilhos reais: margem molhada ~0.16, neve ~0.48, pedra ~0.76, grama ~0.90
        float rShore = (1.0 - smoothstep(-0.1, uIsFjord > 0.5 ? 14.0 : 0.75, vTriPos.y));
        float rSnow = uIsFjord > 0.5 ? smoothstep(620.0, 760.0, vTriPos.y) * (1.0 - smoothstep(0.32, 0.54, rSlope)) : 0.0;
        float rRock = smoothstep(0.22, 0.42, rSlope);
        float baseR = mix(0.90, mix(0.76, rStone, rDistFade * 0.65), rRock);
        baseR = mix(baseR, 0.48, rSnow);
        baseR = mix(baseR, 0.16, rShore);
        roughnessFactor = clamp(baseR, 0.08, 0.98);`,
      );
  };
  mat.needsUpdate = true;
}

export function createLevel2PbrLibrary(maxAnisotropy: number): Level2PbrLibrary {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const stone = generateStoneSet(256, aniso);
  const grass = generateGrassSet(256, aniso);
  const forest = generateForestFloorSet(256, aniso);
  const snow = generateSnowSet(256, aniso);
  const wetShore = generateWetShoreSet(256, aniso);
  const wood = generateWoodSet(256, aniso);
  const metal = generateMetalSet(256, aniso);
  const carvedStone = generateCarvedStoneSet(256, aniso);
  const craftHull = generateCraftLiverySet('hull', 512, aniso);
  const craftWing = generateCraftLiverySet('wing', 512, aniso);
  const craftTail = generateCraftLiverySet('tail', 512, aniso);

  return {
    stone,
    grass,
    forest,
    snow,
    wetShore,
    wood,
    metal,
    carvedStone,
    craftHull,
    craftWing,
    craftTail,
    dispose: () => {
      stone.dispose();
      grass.dispose();
      forest.dispose();
      snow.dispose();
      wetShore.dispose();
      wood.dispose();
      metal.dispose();
      carvedStone.dispose();
      craftHull.dispose();
      craftWing.dispose();
      craftTail.dispose();
    },
  };
}

export interface MaterialBackupEntry {
  mesh: THREE.Mesh;
  original: THREE.Material | THREE.Material[];
}

/**
 * Aplica materiais PBR procedurais (LEVEL >= 2) sobre toda a geometria do Level1Bundle,
 * salvando as referências chapadas originais para restauração instantânea ao voltar para LEVEL 1!
 */
export function applyLevel2MaterialsToBundle(
  bundle: Level1Bundle,
  lib: Level2PbrLibrary,
): { restore: () => void; dispose: () => void } {
  const backups: MaterialBackupEntry[] = [];
  const createdMats: THREE.Material[] = [];

  const track = (mesh: THREE.Mesh, nextMat: THREE.Material) => {
    backups.push({ mesh, original: mesh.material });
    mesh.material = nextMat;
  };

  // Terreno principal da ilha (triplanar 5 m / 80 m + distância)
  const islandPbr = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.0,
    flatShading: false,
  });
  applyTriplanarDualScaleShader(islandPbr, lib, false);
  createdMats.push(islandPbr);
  track(bundle.islandTerrain, islandPbr);

  // Muralhas colossais do fiorde (triplanar 5 m / 80 m + distância)
  const fjordMesh = bundle.fjordWorld.group.getObjectByName('level1_fjord_mountains') as THREE.Mesh | undefined;
  if (fjordMesh) {
    const fjordPbr = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.0,
      flatShading: false,
    });
    applyTriplanarDualScaleShader(fjordPbr, lib, true);
    createdMats.push(fjordPbr);
    track(fjordMesh, fjordPbr);
  }

  // Materiais compartilhados PBR para pedra trabalhada, madeira e metal escovado
  const carvedStoneMat = new THREE.MeshStandardMaterial({
    map: lib.carvedStone.map,
    normalMap: lib.carvedStone.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: lib.carvedStone.roughnessMap,
    aoMap: lib.carvedStone.aoMap,
    aoMapIntensity: 0.85,
    roughness: 1.0,
    metalness: 0.02,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: lib.wood.map,
    normalMap: lib.wood.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: lib.wood.roughnessMap,
    aoMap: lib.wood.aoMap,
    aoMapIntensity: 0.75,
    roughness: 1.0,
    metalness: 0.0,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    map: lib.metal.map,
    normalMap: lib.metal.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: lib.metal.roughnessMap,
    aoMap: lib.metal.aoMap,
    aoMapIntensity: 0.7,
    roughness: 1.0,
    metalness: 0.78,
  });
  const rawRockMat = new THREE.MeshStandardMaterial({
    map: lib.stone.map,
    normalMap: lib.stone.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: lib.stone.roughnessMap,
    aoMap: lib.stone.aoMap,
    aoMapIntensity: 0.9,
    roughness: 1.0,
    metalness: 0.02,
  });
  createdMats.push(carvedStoneMat, woodMat, metalMat, rawRockMat);

  // Santuário em pedra trabalhada / concreto (0.3) e anéis em metal escovado
  bundle.shrine.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.name === 'floating_arch_crystal') return;
    const m = o.material as THREE.MeshStandardMaterial;
    if (m.metalness > 0.4) track(o, metalMat);
    else track(o, carvedStoneMat);
  });

  // Aplica pintura PBR do objeto principal (linhas de painel, rebites, desgaste, fuligem, "07")
  const craftMats = createCraftPbrMaterials(lib);
  createdMats.push(craftMats.hull, craftMats.wing, craftMats.tail, craftMats.metal);
  applyCraftPbr(bundle.skyCraft, craftMats, (m, next) => track(m, next));

  // Rochas da ilha e troncos de madeira recebem pedra fraturada / madeira com veio
  bundle.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    if (
      o === bundle.islandTerrain ||
      o === fjordMesh ||
      o.parent === bundle.shrine.group ||
      o.parent === bundle.skyCraft
    ) {
      return;
    }
    const mat = o.material as THREE.MeshStandardMaterial;
    if (!mat || !mat.color) return;
    const hsl = { h: 0, s: 0, l: 0 };
    mat.color.getHSL(hsl);
    if (hsl.s < 0.14 && hsl.l > 0.3 && hsl.l < 0.72) {
      track(o, rawRockMat);
    } else if (hsl.h > 0.04 && hsl.h < 0.12 && hsl.l < 0.42) {
      track(o, woodMat);
    }
  });

  return {
    restore: () => {
      for (let i = 0; i < backups.length; i++) {
        backups[i].mesh.material = backups[i].original;
      }
    },
    dispose: () => {
      for (let i = 0; i < createdMats.length; i++) createdMats[i].dispose();
    },
  };
}

export interface CraftPbrMaterials {
  hull: THREE.MeshStandardMaterial;
  wing: THREE.MeshStandardMaterial;
  tail: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
}

export function createCraftPbrMaterials(lib: Level2PbrLibrary): CraftPbrMaterials {
  return {
    hull: new THREE.MeshStandardMaterial({
      map: lib.craftHull.map,
      normalMap: lib.craftHull.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: lib.craftHull.roughnessMap,
      aoMap: lib.craftHull.aoMap,
      aoMapIntensity: 0.85,
      roughness: 1.0,
      metalness: 0.48,
    }),
    wing: new THREE.MeshStandardMaterial({
      map: lib.craftWing.map,
      normalMap: lib.craftWing.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: lib.craftWing.roughnessMap,
      aoMap: lib.craftWing.aoMap,
      aoMapIntensity: 0.85,
      roughness: 1.0,
      metalness: 0.45,
    }),
    tail: new THREE.MeshStandardMaterial({
      map: lib.craftTail.map,
      normalMap: lib.craftTail.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: lib.craftTail.roughnessMap,
      aoMap: lib.craftTail.aoMap,
      aoMapIntensity: 0.9,
      roughness: 1.0,
      metalness: 0.42,
    }),
    metal: new THREE.MeshStandardMaterial({
      map: lib.metal.map,
      normalMap: lib.metal.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: lib.metal.roughnessMap,
      aoMap: lib.metal.aoMap,
      aoMapIntensity: 0.8,
      roughness: 1.0,
      metalness: 0.84,
    }),
  };
}

export function applyCraftPbr(
  craft: THREE.Group,
  mats: CraftPbrMaterials,
  assign: (mesh: THREE.Mesh, nextMat: THREE.Material) => void,
): void {
  craft.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const orig = o.material as THREE.MeshStandardMaterial;
    if (!orig || orig.transparent || orig.emissiveIntensity > 0.5) return;
    const box = new THREE.Box3().setFromObject(o);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    // Caudas verticais altas recebem painel com "07"
    if (sz.y > 1.8 && sz.x < 1.2) {
      assign(o, mats.tail);
    } else if (sz.x > 4.2 && sz.y < 1.0) {
      assign(o, mats.wing);
    } else if (orig.metalness > 0.65) {
      assign(o, mats.metal);
    } else {
      assign(o, mats.hull);
    }
  });
}
