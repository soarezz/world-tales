import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  buildFjordHeightfield,
  ridgedMultifractal2D,
  terraceElevation,
} from './erosion';
import { ART_PALETTE } from './palette';
import { createSeededRng } from './terrain';
import type { IslandDefinition } from './types';

function flatMat(color: string, roughness = 0.86, metalness = 0.0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
  });
}

function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/**
 * Converte coordenada normalizada t in [-1..1] em distribuição densa no centro e mais espaçada nas bordas.
 * Garante malha fina perto do jogador/ilha e mais grossa ao longe, sem buracos nem fendas.
 */
function warpAdaptiveCoord(t: number, innerBias = 0.36): number {
  const s = t < 0 ? -1 : 1;
  const a = Math.abs(t);
  return s * (innerBias * a + (1 - innerBias) * a * a * a);
}

/**
 * Constrói o terreno principal da Ilha Bruma para o LEVEL 1:
 * - malha adaptativa contínua (densa perto do jogador, mais grossa nas bordas, sem buracos)
 * - cores chapadas por vértice, sem textura
 * - paredes íngremes fora da trilha ganham degraus e patamares geológicos
 * - mantém a altura exata onde o jogador anda para não alterar física, câmera ou velocidade
 */
export function buildLevel1IslandTerrain(island: IslandDefinition): THREE.Mesh {
  const segs = 136;
  const halfExtent = 78;
  const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cGrassSun = new THREE.Color('#6db458');
  const cGrassLush = new THREE.Color('#4d9249');
  const cGrassPeak = new THREE.Color('#5a8664');
  const cSand = new THREE.Color('#e6d4a4');
  const cWetSand = new THREE.Color('#bda87c');
  const cPath = new THREE.Color('#c8ac7d');
  const cCliff = new THREE.Color('#6b727a');
  const cCliffDark = new THREE.Color('#4d555e');
  const cRuinsMoss = new THREE.Color('#70945a');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i); // [-1..1]
    const v = pos.getZ(i); // [-1..1]
    const x = warpAdaptiveCoord(u, 0.48) * halfExtent;
    const z = warpAdaptiveCoord(v, 0.48) * halfExtent;
    pos.setX(i, x);
    pos.setZ(i, z);

    const baseH = island.groundHeightAt(x, z);
    const n = island.groundNormalAt(x, z);
    const slope = 1 - n.y;
    const trail = island.isOnTrail(x, z);
    const reg = island.getRegionAt(x, z);
    const r = Math.hypot(x, z);

    // Somente fora das trilhas e áreas de colisão sensíveis esculpe micro-degraus visuais
    let y = baseH;
    if (slope > 0.24 && trail < 0.08) {
      y = terraceElevation(baseH, slope, 0.65, 0.24, 0.72);
    }
    if (r > 46 && baseH < 0.8) {
      const bluff = ridgedMultifractal2D(x * 0.08, z * 0.08, 6, 907);
      y += (bluff - 0.5) * Math.min(1, (r - 46) / 14) * 1.1;
    }
    pos.setY(i, y);

    if (y < 0.14) {
      tmp.copy(cWetSand).lerp(cSand, Math.max(0, (y + 0.5) / 0.64));
    } else if (y < 0.92 || (reg === 'praia' && y < 1.32)) {
      const k = Math.max(0, Math.min(1, (y - 0.14) / 0.78));
      tmp.copy(cSand).lerp(reg === 'praia' ? cSand : cGrassSun, reg === 'praia' ? k * 0.2 : k * k);
    } else if (slope > 0.23) {
      const strata = Math.sin(y * 5.2) > 0.15 ? cCliff : cCliffDark;
      tmp.copy(strata).lerp(cGrassLush, Math.max(0, 1 - (slope - 0.23) * 3.8));
    } else {
      const patch = 0.5 + 0.5 * Math.sin(x * 0.21) * Math.cos(z * 0.19);
      tmp.copy(cGrassLush).lerp(cGrassSun, patch);
      if (reg === 'ruinas') {
        tmp.lerp(cRuinsMoss, 0.4);
      } else if (reg === 'pico') {
        tmp.lerp(cGrassPeak, Math.min(0.65, (y - 2.8) * 0.24));
      }
      if (trail > 0.06) {
        tmp.lerp(cPath, Math.min(0.88, trail * 0.92));
      }
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'level1_island_terrain';
  return mesh;
}

/**
 * Constrói o fiorde colossal entre montanhas de até ~1.200 m (ruído com cristas + erosão 100.000 gotas + degraus).
 * Malha contínua adaptativa (fina perto da bacia do fiorde, mais grossa nas bordas distantes, zero buracos).
 * Preenche as encostas com floresta instanciada (uma árvore a cada ~8 m, com 15 a 25 m de altura).
 */
export function buildLevel1FjordWorld(): {
  group: THREE.Group;
  treeCount: number;
  maxPeakMeters: number;
  dropletsSimulated: number;
} {
  const group = new THREE.Group();
  group.name = 'level1_fjord_world';

  const fjord = buildFjordHeightfield(160, 2100, 100_000);
  const segs = 192;
  const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cShoreBasalt = new THREE.Color('#39444f');
  const cLowerMoss = new THREE.Color('#3d6448');
  const cAlpineForest = new THREE.Color('#325444');
  const cGranite = new THREE.Color('#5f6973');
  const cGraniteDark = new THREE.Color('#424c57');
  const cScree = new THREE.Color('#778087');
  const cSnow = new THREE.Color('#e8eff5');
  const cSnowShadow = new THREE.Color('#bfd3e3');
  const tmp = new THREE.Color();

  let maxPeakMeters = 0;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i);
    const v = pos.getZ(i);
    // Mais resolução nas encostas próximas do canal do fiorde e menos longe no horizonte
    const x = warpAdaptiveCoord(u, 0.42) * fjord.worldRadius;
    const z = warpAdaptiveCoord(v, 0.42) * fjord.worldRadius;
    const y = fjord.sampleHeight(x, z);
    const slope = fjord.sampleSlope(x, z);
    if (y > maxPeakMeters) maxPeakMeters = y;

    pos.setX(i, x);
    pos.setY(i, y);
    pos.setZ(i, z);

    // Bandas geológicas chapadas (sem textura!) guiadas por altitude, inclinação e estratificação
    const strataBand = Math.sin(y * 0.145 + x * 0.004) > 0.08 ? 1 : 0;
    if (y < 4.5) {
      tmp.copy(cShoreBasalt);
    } else if (slope > 0.56) {
      // Paredes íngremes mostram rocha estratificada nua
      tmp.copy(strataBand ? cGranite : cGraniteDark);
      if (y > 680) tmp.lerp(cSnowShadow, 0.25);
    } else if (y < 230) {
      const k = Math.max(0, Math.min(1, (y - 4.5) / 225.5));
      tmp.copy(cLowerMoss).lerp(cAlpineForest, k);
      if (slope > 0.36) tmp.lerp(cGranite, (slope - 0.36) * 3.4);
    } else if (y < 510) {
      const k = (y - 230) / 280;
      tmp.copy(cAlpineForest).lerp(cScree, k);
      if (slope > 0.32) tmp.lerp(strataBand ? cGranite : cGraniteDark, 0.65);
    } else if (y < 760) {
      const k = (y - 510) / 250;
      tmp.copy(cScree).lerp(cSnowShadow, k * 0.65);
      if (slope > 0.42) tmp.copy(strataBand ? cGranite : cGraniteDark);
    } else {
      const snowMask = Math.max(0, Math.min(1, (y - 720) / 210 - Math.max(0, slope - 0.48) * 1.4));
      tmp.copy(strataBand ? cGranite : cGraniteDark).lerp(cSnow, snowMask);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const fjordMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });
  const fjordMesh = new THREE.Mesh(geo, fjordMat);
  fjordMesh.name = 'level1_fjord_mountains';
  fjordMesh.castShadow = false;
  fjordMesh.receiveShadow = false;
  group.add(fjordMesh);

  // Geometria de conífera alpina em várias peças (tronco cônico + 4 patamares de copa recortada)
  const trunkGeo = new THREE.CylinderGeometry(0.032, 0.078, 0.34, 6);
  trunkGeo.translate(0, 0.17, 0);

  const tier1 = new THREE.ConeGeometry(0.24, 0.34, 7);
  tier1.translate(0, 0.34, 0);
  const tier2 = new THREE.ConeGeometry(0.20, 0.30, 7);
  tier2.rotateY(0.45);
  tier2.translate(0, 0.52, 0);
  const tier3 = new THREE.ConeGeometry(0.15, 0.27, 7);
  tier3.rotateY(0.95);
  tier3.translate(0, 0.69, 0);
  const tier4 = new THREE.ConeGeometry(0.095, 0.24, 6);
  tier4.rotateY(1.4);
  tier4.translate(0, 0.86, 0);
  const crownGeo = mergeGeometries([
    normalizeForMerge(tier1),
    normalizeForMerge(tier2),
    normalizeForMerge(tier3),
    normalizeForMerge(tier4),
  ]);
  tier1.dispose();
  tier2.dispose();
  tier3.dispose();
  tier4.dispose();

  if (!crownGeo) {
    return {
      group,
      treeCount: 0,
      maxPeakMeters,
      dropletsSimulated: fjord.erosion.dropletsSimulated,
    };
  }

  // Distribui floresta instanciada a cada ~8 m em encostas válidas (15 m a 25 m de altura)
  const rng = createSeededRng(100808);
  const treeMatrices: THREE.Matrix4[] = [];
  const treeColors: THREE.Color[] = [];
  const trunkColors: THREE.Color[] = [];
  const palette = ['#244935', '#2c583c', '#366541', '#1f4030', '#3f6c47', '#2b5046'];
  const trunkPalette = ['#4e3b2c', '#5a4332', '#443427'];

  const spacing = 8; // uma árvore a cada 8 m nas zonas florestadas do fiorde
  const maxInst = 12000;
  const dummyMat = new THREE.Matrix4();
  const posV = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scaleV = new THREE.Vector3();
  const euler = new THREE.Euler();

  // Cobre a faixa de floresta mais próxima e visível das muralhas do fiorde (evita água, penhasco e neve)
  for (let gz = -1320; gz <= 520 && treeMatrices.length < maxInst; gz += spacing) {
    for (let gx = -960; gx <= 960 && treeMatrices.length < maxInst; gx += spacing) {
      const x = gx + (rng() - 0.5) * 4.8;
      const z = gz + (rng() - 0.5) * 4.8;
      const dist = Math.hypot(x, z);
      // Nunca entra na Ilha Bruma nem no canal central marinho
      if (dist < 260) continue;

      const y = fjord.sampleHeight(x, z);
      // Apenas acima do nível do mar e abaixo da linha das árvores
      if (y < 6 || y > 315) continue;
      // Nada em penhasco vertical onde árvore não existiria na vida real
      const slope = fjord.sampleSlope(x, z);
      if (slope > 0.54) continue;

      // Variação natural de altura entre 15 m e 25 m
      const hMeters = 15 + rng() * 10;
      const wScale = hMeters * (0.82 + rng() * 0.36);

      posV.set(x, y - 0.6, z);
      euler.set((rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08);
      quat.setFromEuler(euler);
      scaleV.set(wScale, hMeters, wScale);
      dummyMat.compose(posV, quat, scaleV);
      treeMatrices.push(dummyMat.clone());

      const col = new THREE.Color(palette[Math.floor(rng() * palette.length)]);
      const shade = 0.86 + rng() * 0.28;
      col.multiplyScalar(shade);
      treeColors.push(col);

      trunkColors.push(new THREE.Color(trunkPalette[Math.floor(rng() * trunkPalette.length)]));
    }
  }

  const count = treeMatrices.length;
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });
  const crownMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, count);
  for (let i = 0; i < count; i++) {
    trunkInst.setMatrixAt(i, treeMatrices[i]);
    trunkInst.setColorAt(i, trunkColors[i]);
    crownInst.setMatrixAt(i, treeMatrices[i]);
    crownInst.setColorAt(i, treeColors[i]);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  if (trunkInst.instanceColor) trunkInst.instanceColor.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  trunkInst.name = 'level1_fjord_trunks';
  crownInst.name = 'level1_fjord_crowns';
  group.add(trunkInst, crownInst);

  return {
    group,
    treeCount: count,
    maxPeakMeters,
    dropletsSimulated: fjord.erosion.dropletsSimulated,
  };
}

/**
 * Santuário / Arco das Ruínas reconstruído peça por peça em tamanhos reais com bordas arredondadas.
 */
export function createLevel1ShrineArch(): { group: THREE.Group; floatingCrystal: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = 'level1_shrine_arch';

  const stoneBase = flatMat('#cfc8b8', 0.88);
  const stoneTrim = flatMat('#dfd8c8', 0.82);
  const stoneDark = flatMat('#8f8b80', 0.92);
  const mossStone = flatMat('#718f62', 0.9);
  const goldMat = flatMat('#dfb14f', 0.34, 0.72);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#93eaff',
    emissive: '#35a9c9',
    emissiveIntensity: 0.45,
    roughness: 0.16,
    metalness: 0.12,
    flatShading: true,
  });

  // Estilóbato de 3 degraus construídos por blocos chanfrados individuais
  const stepRadii = [
    { w: 9.2, d: 5.8, h: 0.34, y: 0.12, n: 6 },
    { w: 8.3, d: 5.0, h: 0.32, y: 0.44, n: 5 },
    { w: 7.5, d: 4.3, h: 0.28, y: 0.74, n: 4 },
  ];
  stepRadii.forEach((tier, tIdx) => {
    const bw = tier.w / tier.n;
    for (let i = 0; i < tier.n; i++) {
      const block = new THREE.Mesh(
        new RoundedBoxGeometry(bw - 0.04, tier.h, tier.d, 2, 0.045),
        tIdx === 0 && (i === 0 || i === tier.n - 1) ? stoneDark : stoneBase,
      );
      block.position.set(-tier.w * 0.5 + bw * (i + 0.5), tier.y, 0);
      block.castShadow = true;
      block.receiveShadow = true;
      group.add(block);
    }
  });

  // Laje central octogonal com incrustação de bronze
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.02, 0.2, 8), stoneTrim);
  dais.position.y = 0.96;
  dais.receiveShadow = true;
  group.add(dais);
  const daisRing = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.06, 8, 24), goldMat);
  daisRing.rotation.x = Math.PI / 2;
  daisRing.position.y = 1.07;
  group.add(daisRing);

  // 4 colunas com base chanfrada, 5 tambores canelados, anel astrágalo e capitel escalonado
  const pillarPositions: Array<[number, number, number]> = [
    [-3.15, 0, 0],
    [3.15, 0, 0],
    [-4.35, 1.55, 0.78],
    [4.35, 1.55, 0.78],
  ];
  pillarPositions.forEach(([px, pz, scaleFactor], idx) => {
    const colGrp = new THREE.Group();
    const isOuter = scaleFactor > 0;
    const hScale = isOuter ? scaleFactor : 1;
    colGrp.position.set(px, isOuter ? 0 : 0.88, pz);

    const plinth = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.34, 1.42, 2, 0.055), stoneDark);
    plinth.position.y = 0.17;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    colGrp.add(plinth);

    const torusBase = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.09, 8, 14), stoneTrim);
    torusBase.rotation.x = Math.PI / 2;
    torusBase.position.y = 0.38;
    colGrp.add(torusBase);

    const drumCount = isOuter ? 4 : 5;
    const drumH = isOuter ? 0.78 : 0.86;
    for (let d = 0; d < drumCount; d++) {
      const rBot = 0.50 - d * 0.022;
      const rTop = 0.50 - (d + 1) * 0.022;
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, drumH - 0.02, 10),
        d === 1 && idx % 2 === 0 ? mossStone : stoneBase,
      );
      drum.position.y = 0.44 + drumH * (d + 0.5);
      drum.castShadow = true;
      drum.receiveShadow = true;
      colGrp.add(drum);

      const seam = new THREE.Mesh(new THREE.TorusGeometry(rTop, 0.025, 6, 12), stoneDark);
      seam.rotation.x = Math.PI / 2;
      seam.position.y = 0.44 + drumH * (d + 1);
      colGrp.add(seam);
    }

    const shaftTop = 0.44 + drumCount * drumH * hScale * (1 / hScale);
    const neck = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 12), goldMat);
    neck.rotation.x = Math.PI / 2;
    neck.position.y = shaftTop + 0.04;
    colGrp.add(neck);

    const abacusLower = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.2, 1.18, 2, 0.04), stoneTrim);
    abacusLower.position.y = shaftTop + 0.16;
    colGrp.add(abacusLower);

    const abacusUpper = new THREE.Mesh(new RoundedBoxGeometry(1.44, 0.22, 1.44, 2, 0.045), stoneBase);
    abacusUpper.position.y = shaftTop + 0.36;
    abacusUpper.castShadow = true;
    colGrp.add(abacusUpper);

    if (isOuter) {
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), goldMat);
      finial.scale.set(0.85, 1.35, 0.85);
      finial.position.y = shaftTop + 0.78;
      finial.castShadow = true;
      colGrp.add(finial);
    }

    group.add(colGrp);
  });

  // Arquitrave segmentada + friso de blocos chanfrados + cornija saliente
  const topY = 0.88 + 0.44 + 5 * 0.86 + 0.47;
  for (let i = 0; i < 7; i++) {
    const bw = 7.9 / 7;
    const lintelBlock = new THREE.Mesh(
      new RoundedBoxGeometry(bw - 0.035, 0.66, 1.42, 2, 0.045),
      i === 3 ? stoneTrim : stoneBase,
    );
    lintelBlock.position.set(-3.95 + bw * (i + 0.5), topY + 0.32, 0);
    lintelBlock.castShadow = true;
    lintelBlock.receiveShadow = true;
    group.add(lintelBlock);
  }
  const frieze = new THREE.Mesh(new RoundedBoxGeometry(8.5, 0.32, 1.66, 2, 0.05), stoneDark);
  frieze.position.y = topY + 0.78;
  frieze.castShadow = true;
  group.add(frieze);

  const cornice = new THREE.Mesh(new RoundedBoxGeometry(9.0, 0.28, 1.98, 2, 0.055), stoneTrim);
  cornice.position.y = topY + 1.06;
  cornice.castShadow = true;
  group.add(cornice);

  // Pedra angular (keystone) e acroterias laterais
  const keystone = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.92, 1.82, 2, 0.05), goldMat);
  keystone.position.y = topY + 1.28;
  keystone.scale.set(1, 0.52, 0.55);
  group.add(keystone);

  [-3.85, 3.85].forEach((ax) => {
    const acro = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.58, 0.68, 2, 0.05), stoneTrim);
    acro.position.set(ax, topY + 1.44, 0);
    acro.rotation.y = Math.PI / 4;
    group.add(acro);
  });

  // Cristal central suspenso dentro de moldura geométrica
  const floatingCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), crystalMat);
  floatingCrystal.scale.set(0.75, 1.38, 0.75);
  floatingCrystal.position.set(0, 3.15, 0);
  floatingCrystal.name = 'floating_arch_crystal';
  group.add(floatingCrystal);

  const crystalHalo = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.05, 8, 20), goldMat);
  crystalHalo.position.set(0, 3.15, 0);
  group.add(crystalHalo);

  return { group, floatingCrystal };
}

/**
 * Fogueira detalhada peça por peça: anel de 10 pedras chanfradas, lenha rachada, tripé metálico e chama multifacetada.
 */
export function createLevel1Campfire(): {
  group: THREE.Group;
  flame: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  const stoneA = flatMat('#686e75', 0.92);
  const stoneB = flatMat('#81878c', 0.9);
  const woodBark = flatMat('#64432a', 0.94);
  const woodCore = flatMat('#b78b56', 0.88);
  const ashMat = flatMat('#3c3e42', 0.98);
  const ironMat = flatMat('#31353a', 0.48, 0.72);

  const ashBed = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.09, 10), ashMat);
  ashBed.position.y = 0.04;
  group.add(ashBed);

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const stone = new THREE.Mesh(
      new RoundedBoxGeometry(0.36 + (i % 2) * 0.08, 0.22 + (i % 3) * 0.04, 0.28, 2, 0.06),
      i % 2 === 0 ? stoneA : stoneB,
    );
    stone.position.set(Math.cos(a) * 0.72, 0.11, Math.sin(a) * 0.72);
    stone.rotation.y = -a + Math.PI / 2;
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const logGrp = new THREE.Group();
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.92, 7), woodBark);
    log.rotation.z = Math.PI / 2;
    logGrp.add(log);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 7), woodCore);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = 0.46;
    logGrp.add(cap);
    logGrp.position.set(Math.cos(a) * 0.16, 0.22, Math.sin(a) * 0.16);
    logGrp.rotation.y = a;
    logGrp.rotation.z = 0.36;
    logGrp.castShadow = true;
    group.add(logGrp);
  }

  // Tripé de ferro forjado sobre as brasas
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 1.38, 6), ironMat);
    leg.position.set(Math.cos(a) * 0.36, 0.58, Math.sin(a) * 0.36);
    leg.rotation.z = -Math.cos(a) * 0.38;
    leg.rotation.x = Math.sin(a) * 0.38;
    group.add(leg);
  }

  const flameMat = new THREE.MeshStandardMaterial({
    color: '#ff9d2e',
    emissive: '#ff6f19',
    emissiveIntensity: 0.95,
    roughness: 0.35,
    flatShading: true,
  });
  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), flameMat);
  flame.scale.set(0.85, 1.45, 0.85);
  flame.position.y = 0.48;
  group.add(flame);

  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.48, 5),
    new THREE.MeshBasicMaterial({ color: '#ffe477' }),
  );
  innerFlame.position.y = 0.48;
  group.add(innerFlame);

  const light = new THREE.PointLight('#ff9f43', 1.8, 12, 1.6);
  light.position.set(0, 1.1, 0);
  group.add(light);

  return { group, flame, light };
}

/**
 * Pinheiro detalhado com raízes salientes, tronco segmentado, galhos e 7 camadas escalonadas.
 */
export function createLevel1PineTree(scale: number, seed: number): THREE.Group {
  const rng = createSeededRng(seed);
  const group = new THREE.Group();
  const bark = flatMat('#62442f', 0.95);
  const needleDark = flatMat('#23543b', 0.88);
  const needleMid = flatMat('#2f6d49', 0.86);
  const needleLight = flatMat('#428658', 0.84);

  // Raízes escoradas
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rng() * 0.4;
    const root = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.36, 0.65, 2, 0.05), bark);
    root.position.set(Math.cos(a) * 0.28, 0.12, Math.sin(a) * 0.28);
    root.rotation.y = -a + Math.PI / 2;
    root.rotation.x = 0.42;
    group.add(root);
  }

  // Tronco em 3 segmentos afinando
  let curY = 0;
  for (let s = 0; s < 3; s++) {
    const h = 1.45 - s * 0.12;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22 - s * 0.055, 0.31 - s * 0.06, h, 7),
      bark,
    );
    seg.position.set((rng() - 0.5) * 0.08, curY + h * 0.5, (rng() - 0.5) * 0.08);
    seg.castShadow = true;
    group.add(seg);
    curY += h * 0.92;
  }

  // 7 camadas assimétricas de galhos e agulhas
  for (let t = 0; t < 7; t++) {
    const k = t / 6;
    const rad = 1.72 * (1 - k * 0.72) + rng() * 0.16;
    const h = 0.88 * (1 - k * 0.28);
    const tier = new THREE.Mesh(
      new THREE.ConeGeometry(rad, h, 7),
      t % 3 === 0 ? needleDark : t % 3 === 1 ? needleMid : needleLight,
    );
    tier.position.set((rng() - 0.5) * 0.12, 1.55 + t * 0.62, (rng() - 0.5) * 0.12);
    tier.rotation.y = rng() * Math.PI;
    tier.scale.set(1 + rng() * 0.12, 1, 0.94 + rng() * 0.14);
    tier.castShadow = true;
    tier.receiveShadow = true;
    group.add(tier);
  }

  group.scale.setScalar(scale * 1.12);
  return group;
}

/**
 * Árvore de copa larga construída por tronco bifurcado, galhos angulados e múltiplos blocos chanfrados de folhagem.
 */
export function createLevel1RoundTree(scale: number, seed: number, isBlossom: boolean): THREE.Group {
  const rng = createSeededRng(seed);
  const group = new THREE.Group();
  const bark = flatMat('#6c4b34', 0.94);
  const leafMats = isBlossom
    ? [flatMat('#f29ab4', 0.82), flatMat('#f8bccf', 0.8), flatMat('#e27b9e', 0.84)]
    : [flatMat('#3e8543', 0.88), flatMat('#55a14d', 0.85), flatMat('#72b85b', 0.83)];

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const root = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.32, 0.58, 2, 0.06), bark);
    root.position.set(Math.cos(a) * 0.28, 0.1, Math.sin(a) * 0.28);
    root.rotation.y = -a + Math.PI / 2;
    root.rotation.x = 0.45;
    group.add(root);
  }

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.35, 7), bark);
  trunk.position.y = 1.15;
  trunk.castShadow = true;
  group.add(trunk);

  // 3 galhos principais divergindo para segurar a copa
  const padAnchors: Array<[number, number, number, number]> = [];
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI * 2 + rng() * 0.5;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1.55, 6), bark);
    const bx = Math.cos(a) * 0.55;
    const bz = Math.sin(a) * 0.55;
    branch.position.set(bx, 2.45, bz);
    branch.rotation.z = -Math.cos(a) * 0.55;
    branch.rotation.x = Math.sin(a) * 0.55;
    branch.castShadow = true;
    group.add(branch);
    padAnchors.push([bx * 1.9, 3.2 + rng() * 0.4, bz * 1.9, 0.95 + rng() * 0.28]);
  }
  padAnchors.push([0, 3.85, 0, 1.25]);
  for (let p = 0; p < 6; p++) {
    const a = (p / 6) * Math.PI * 2 + rng() * 0.4;
    padAnchors.push([
      Math.cos(a) * (0.8 + rng() * 0.55),
      2.95 + rng() * 0.95,
      Math.sin(a) * (0.8 + rng() * 0.55),
      0.65 + rng() * 0.32,
    ]);
  }

  padAnchors.forEach(([px, py, pz, r], idx) => {
    const pad = new THREE.Mesh(
      new RoundedBoxGeometry(r * 1.55, r * 0.92, r * 1.45, 2, r * 0.28),
      leafMats[idx % leafMats.length],
    );
    pad.position.set(px, py, pz);
    pad.rotation.set(rng() * 0.25, rng() * Math.PI, rng() * 0.25);
    pad.castShadow = true;
    pad.receiveShadow = true;
    group.add(pad);
  });

  group.scale.setScalar(scale * 1.05);
  return group;
}

/**
 * Palmeira segmentada em anéis com 8 folhas arqueadas em peças planas.
 */
export function createLevel1PalmTree(scale: number, seed: number): THREE.Group {
  const rng = createSeededRng(seed);
  const group = new THREE.Group();
  const trunkA = flatMat('#8b6442', 0.9);
  const trunkB = flatMat('#755234', 0.92);
  const frondA = flatMat('#428b4c', 0.82);
  const frondB = flatMat('#55a458', 0.8);
  const nutMat = flatMat('#604127', 0.88);

  let px = 0;
  let py = 0;
  const lean = 0.08 + rng() * 0.08;
  for (let i = 0; i < 8; i++) {
    const r = 0.26 - i * 0.016;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.92, r * 1.06, 0.52, 7),
      i % 2 === 0 ? trunkA : trunkB,
    );
    seg.position.set(px, py + 0.24, 0);
    seg.rotation.z = -lean * 1.4;
    seg.castShadow = true;
    group.add(seg);
    px += Math.sin(lean) * 0.62;
    py += 0.45;
  }

  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), nutMat);
    nut.position.set(px + Math.cos(a) * 0.22, py - 0.08, Math.sin(a) * 0.22);
    group.add(nut);
  }

  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * Math.PI * 2 + rng() * 0.2;
    const frondGrp = new THREE.Group();
    frondGrp.position.set(px, py + 0.1, 0);
    frondGrp.rotation.y = a;
    for (let s = 0; s < 3; s++) {
      const blade = new THREE.Mesh(
        new RoundedBoxGeometry(0.42 - s * 0.1, 0.05, 0.85, 1, 0.02),
        f % 2 === 0 ? frondA : frondB,
      );
      blade.position.set(0, 0.08 - s * s * 0.14, 0.42 + s * 0.72);
      blade.rotation.x = 0.22 + s * 0.28;
      blade.castShadow = true;
      frondGrp.add(blade);
    }
    group.add(frondGrp);
  }

  group.scale.setScalar(scale * 1.05);
  return group;
}

/**
 * Rocha estratificada em patamares de pedra chanfrada (sem blocos lisos).
 */
export function createLevel1Rock(scale: number, seed: number): THREE.Group {
  const rng = createSeededRng(seed);
  const group = new THREE.Group();
  const dark = flatMat('#636b73', 0.94);
  const mid = flatMat('#7c848c', 0.9);
  const light = flatMat('#9aa1a8', 0.88);
  const moss = flatMat('#618752', 0.9);

  const layers = [
    { w: 2.15, h: 0.56, d: 1.75, y: 0.24, mat: dark },
    { w: 1.68, h: 0.54, d: 1.38, y: 0.72, mat: mid },
    { w: 1.12, h: 0.42, d: 0.96, y: 1.14, mat: light },
  ];
  layers.forEach((l, i) => {
    const slab = new THREE.Mesh(
      new RoundedBoxGeometry(
        l.w * (0.9 + rng() * 0.2),
        l.h,
        l.d * (0.9 + rng() * 0.2),
        2,
        0.09,
      ),
      l.mat,
    );
    slab.position.set((rng() - 0.5) * 0.28, l.y, (rng() - 0.5) * 0.28);
    slab.rotation.set((rng() - 0.5) * 0.08, i * 0.48 + rng() * 0.3, (rng() - 0.5) * 0.08);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);
  });

  const capMoss = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.14, 0.72, 2, 0.05), moss);
  capMoss.position.set(0.06, 1.36, -0.04);
  group.add(capMoss);

  group.scale.setScalar(scale * 0.85);
  return group;
}

/**
 * Peças extras de bordas arredondadas acopladas ao herói no LEVEL 1 (mochila, lanterna e alças).
 */
export function createLevel1HeroDetailGroup(): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'level1_hero_details';

  const leather = flatMat('#6c4529', 0.76);
  const buckle = flatMat('#dfb14f', 0.32, 0.75);
  const bedroll = flatMat('#d9ccb0', 0.88);
  const cloth = flatMat('#1b6e78', 0.78);

  // Mochila de explorador chanfrada com rolo de acampamento e fivela
  const pack = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.44, 0.24, 2, 0.045), leather);
  pack.position.set(0, 0.92, -0.34);
  pack.castShadow = true;
  grp.add(pack);

  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.48, 8), bedroll);
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, 1.18, -0.32);
  grp.add(roll);

  [-0.14, 0.14].forEach((sx) => {
    const strap = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.46, 0.05, 1, 0.015), buckle);
    strap.position.set(sx, 0.92, -0.46);
    grp.add(strap);
  });

  // Ombreiras chanfradas sobre o manto
  [-0.36, 0.36].forEach((sx) => {
    const pauldron = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.12, 0.30, 2, 0.04), cloth);
    pauldron.position.set(sx, 1.12, 0);
    pauldron.rotation.z = sx < 0 ? 0.32 : -0.32;
    grp.add(pauldron);
  });

  // Fivela dourada frontal no cinto
  const beltBuckle = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.12, 0.07, 2, 0.02), buckle);
  beltBuckle.position.set(0, 0.78, 0.34);
  grp.add(beltBuckle);

  return grp;
}

/**
 * Objeto principal do LEVEL 1 (adaptação fiel para World Tales):
 * Aeronave celeste "Gavião dos Ventos" com 19 m de comprimento, fuselagem multifacetada,
 * asas finas e enflechadas com winglets, duas caudas verticais inclinadas,
 * dois propulsores/turbinas traseiros gêmeos e cabine de vidro chanfrada.
 * Construída em código a partir de dezenas de peças pequenas, cor chapada, sem textura.
 * Frente voltada para +Z (comprimento total: 19,0 m de z = -9,5 a z = +9,5).
 */
export function createMainSkyCraft(): THREE.Group {
  const craft = new THREE.Group();
  craft.name = 'level1_main_sky_craft';

  const hullMain = flatMat('#d4dde6', 0.46, 0.32);
  const hullUpper = flatMat('#3c556e', 0.52, 0.28);
  const hullDark = flatMat('#2a3542', 0.62, 0.42);
  const accentGold = flatMat('#dfa743', 0.34, 0.74);
  const accentTeal = flatMat('#2b96a6', 0.48, 0.25);
  const nozzleMat = flatMat('#32373e', 0.42, 0.78);
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#7ef3ff',
    emissive: '#35d1e8',
    emissiveIntensity: 1.15,
    roughness: 0.2,
    flatShading: true,
  });
  const canopyGlass = new THREE.MeshStandardMaterial({
    color: '#7bc4e8',
    roughness: 0.12,
    metalness: 0.45,
    transparent: true,
    opacity: 0.78,
    flatShading: true,
  });

  // 1) Fuselagem principal de 19 m (nariz afilado em +Z até seção traseira em -Z)
  const noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.46, 3.2, 6), hullUpper);
  noseTip.rotation.x = Math.PI / 2;
  noseTip.position.set(0, 0.02, 7.9);
  craft.add(noseTip);

  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.9, 6), accentGold);
  pitot.rotation.x = Math.PI / 2;
  pitot.position.set(0, 0.02, 9.6);
  craft.add(pitot);

  const fwdHull = new THREE.Mesh(new RoundedBoxGeometry(1.75, 1.18, 4.4, 3, 0.24), hullMain);
  fwdHull.position.set(0, 0.06, 4.4);
  craft.add(fwdHull);

  const noseStripe = new THREE.Mesh(new RoundedBoxGeometry(1.82, 0.18, 4.1, 2, 0.04), accentGold);
  noseStripe.position.set(0, -0.08, 4.3);
  craft.add(noseStripe);

  const midHull = new THREE.Mesh(new RoundedBoxGeometry(2.55, 1.32, 6.8, 3, 0.26), hullMain);
  midHull.position.set(0, 0.12, -0.6);
  craft.add(midHull);

  const dorsalSpine = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.62, 7.6, 3, 0.22), hullUpper);
  dorsalSpine.position.set(0, 0.76, -1.8);
  craft.add(dorsalSpine);

  const rearDeck = new THREE.Mesh(new RoundedBoxGeometry(2.75, 1.02, 4.0, 2, 0.18), hullDark);
  rearDeck.position.set(0, 0.04, -5.6);
  craft.add(rearDeck);

  // Espigão dorsal / carenagem central traseira até z = -9.1
  const tailBoom = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.56, 2.3, 2, 0.12), hullDark);
  tailBoom.position.set(0, 0.14, -8.35);
  craft.add(tailBoom);

  // 2) Cabine / canopy chanfrado com moldura e assento interno
  const cockpitWell = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.34, 3.0, 2, 0.06), hullDark);
  cockpitWell.position.set(0, 0.62, 3.1);
  craft.add(cockpitWell);

  const seatBack = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.68, 0.24, 2, 0.06), accentTeal);
  seatBack.position.set(0, 0.96, 2.45);
  seatBack.rotation.x = -0.22;
  craft.add(seatBack);

  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-2.1, 0);
  canopyShape.quadraticCurveTo(-1.1, 0.86, 0.4, 0.84);
  canopyShape.quadraticCurveTo(1.75, 0.74, 2.35, 0);
  canopyShape.closePath();
  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 1.02,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  canopyGeo.translate(0, 0, -0.51);
  canopyGeo.rotateY(Math.PI / 2);
  const canopy = new THREE.Mesh(canopyGeo, canopyGlass);
  canopy.position.set(0, 0.62, 3.0);
  craft.add(canopy);

  // Arcos da moldura da cabine
  [1.65, 3.05, 4.35].forEach((fz) => {
    const bow = new THREE.Mesh(new RoundedBoxGeometry(1.26, 0.12, 0.14, 2, 0.03), hullDark);
    bow.position.set(0, fz === 3.05 ? 1.48 : 1.18, fz);
    craft.add(bow);
  });

  // 3) Asas finas e enflechadas (envergadura total ~14.4 m) + flaps + winglets
  [-1, 1].forEach((side) => {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 2.1);
    wingShape.lineTo(6.2, -2.55);
    wingShape.lineTo(6.2, -4.05);
    wingShape.lineTo(0, -3.15);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI / 2);
    if (side === -1) {
      wingGeo.scale(-1, 1, 1);
    }

    const wing = new THREE.Mesh(wingGeo, hullMain);
    wing.position.set(side * 1.18, 0.18, -0.2);
    wing.castShadow = true;
    craft.add(wing);

    // Faixa de destaque no bordo de ataque enflechado
    const leStrip = new THREE.Mesh(new RoundedBoxGeometry(7.7, 0.1, 0.34, 2, 0.03), accentTeal);
    leStrip.position.set(side * 4.2, 0.16, -0.45);
    leStrip.rotation.y = side * -0.64;
    craft.add(leStrip);

    // Flap / aileron traseiro
    const flap = new THREE.Mesh(new RoundedBoxGeometry(5.6, 0.1, 0.42, 2, 0.03), hullUpper);
    flap.position.set(side * 4.25, 0.08, -3.72);
    flap.rotation.y = side * -0.14;
    craft.add(flap);

    // Winglet chanfrado na ponta da asa + luz de navegação
    const winglet = new THREE.Mesh(new RoundedBoxGeometry(0.16, 1.35, 1.25, 2, 0.04), accentGold);
    winglet.position.set(side * 7.36, 0.68, -3.55);
    winglet.rotation.z = side * -0.26;
    craft.add(winglet);

    const navTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat);
    navTip.position.set(side * 7.55, 1.25, -3.55);
    craft.add(navTip);

    // Canard dianteiro fino
    const canard = new THREE.Mesh(new RoundedBoxGeometry(2.15, 0.12, 0.92, 2, 0.035), accentGold);
    canard.position.set(side * 1.75, 0.12, 4.35);
    canard.rotation.y = side * -0.42;
    craft.add(canard);

    // 4) Entradas de ar laterais chanfradas + propulsores / turbinas gêmeas
    const intake = new THREE.Mesh(new RoundedBoxGeometry(1.12, 0.86, 2.8, 2, 0.14), hullUpper);
    intake.position.set(side * 1.62, -0.04, 1.05);
    craft.add(intake);

    const intakeLip = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.72, 0.24, 2, 0.04), accentGold);
    intakeLip.position.set(side * 1.62, -0.04, 2.48);
    craft.add(intakeLip);

    const intakeDark = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.56, 0.18, 1, 0.02), hullDark);
    intakeDark.position.set(side * 1.62, -0.04, 2.52);
    craft.add(intakeDark);

    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 5.4, 12), hullDark);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 0.92, -0.04, -5.2);
    craft.add(nacelle);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 1.25, 10), nozzleMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 0.92, -0.04, -8.45);
    craft.add(nozzle);

    const thrusterCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), glowMat);
    thrusterCore.rotation.x = Math.PI / 2;
    thrusterCore.position.set(side * 0.92, -0.04, -9.02);
    craft.add(thrusterCore);

    // 5) Duas caudas verticais inclinadas (twin tails) + estabilizadores horizontais
    const tailShape = new THREE.Shape();
    tailShape.moveTo(-1.35, 0);
    tailShape.lineTo(1.25, 0);
    tailShape.lineTo(-0.35, 3.15);
    tailShape.lineTo(-1.85, 2.95);
    tailShape.closePath();
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    tailGeo.translate(0, 0, -0.09);
    tailGeo.rotateY(Math.PI / 2);

    const tailFin = new THREE.Mesh(tailGeo, hullUpper);
    tailFin.position.set(side * 1.62, 0.42, -6.5);
    tailFin.rotation.z = side * -0.28;
    tailFin.castShadow = true;
    craft.add(tailFin);

    const rudderTrim = new THREE.Mesh(new RoundedBoxGeometry(0.22, 2.2, 0.46, 2, 0.04), accentGold);
    rudderTrim.position.set(side * 1.98, 1.75, -7.85);
    rudderTrim.rotation.z = side * -0.28;
    craft.add(rudderTrim);

    // Estabilizador horizontal traseiro
    const hStab = new THREE.Mesh(new RoundedBoxGeometry(2.65, 0.12, 1.48, 2, 0.03), hullMain);
    hStab.position.set(side * 2.55, 0.04, -7.15);
    hStab.rotation.y = side * -0.46;
    craft.add(hStab);

    // Esquis ventrais / trem de pouso recolhido
    const skid = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.24, 3.6, 2, 0.06), hullDark);
    skid.position.set(side * 0.92, -0.68, 0.4);
    craft.add(skid);
  });

  // Listras e insígnias centrais
  const spineCrest = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.22, 5.2, 2, 0.05), accentGold);
  spineCrest.position.set(0, 1.12, -2.0);
  craft.add(spineCrest);

  // Sombra em todos os subcomponentes
  craft.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return craft;
}

export interface Level1Bundle {
  root: THREE.Group;
  islandTerrain: THREE.Mesh;
  fjordWorld: ReturnType<typeof buildLevel1FjordWorld>;
  shrine: { group: THREE.Group; floatingCrystal: THREE.Mesh };
  campfire: { group: THREE.Group; flame: THREE.Mesh; light: THREE.PointLight };
  skyCraft: THREE.Group;
  treeSwayTargets: Array<{ obj: THREE.Object3D; phase: number }>;
  heroDetails: THREE.Group;
  dispose: () => void;
}

/**
 * Monta todo o conteúdo geométrico procedural do LEVEL 1 em um grupo isolado.
 * Quando LEVEL === 0, esse grupo fica totalmente oculto para manter o visual original idêntico.
 */
export function createLevel1Bundle(island: IslandDefinition): Level1Bundle {
  const root = new THREE.Group();
  root.name = 'level1_root';

  const islandTerrain = buildLevel1IslandTerrain(island);
  root.add(islandTerrain);

  const fjordWorld = buildLevel1FjordWorld();
  root.add(fjordWorld.group);

  // Santuário reconstruído peça por peça
  const shrine = createLevel1ShrineArch();
  shrine.group.position.set(0, island.groundHeightAt(0, -12.8), -12.8);
  root.add(shrine.group);

  // Fogueira reconstruída peça por peça
  const campfire = createLevel1Campfire();
  const mainCampObs = island.obstacles.find((o) => o.kind === 'campfire');
  if (mainCampObs) {
    campfire.group.position.set(mainCampObs.x, mainCampObs.y, mainCampObs.z);
    root.add(campfire.group);
  }

  // Lajes chanfradas da trilha
  const stepMatA = flatMat('#cbc3b2', 0.88);
  const stepMatB = flatMat('#b7afa0', 0.9);
  for (let z = 11.2; z >= -9.5; z -= 2.4) {
    const sx = Math.sin(z * 0.28) * 0.48;
    const sy = island.groundHeightAt(sx, z);
    const slab = new THREE.Mesh(
      new RoundedBoxGeometry(1.48, 0.16, 1.02, 2, 0.045),
      Math.round(z) % 2 === 0 ? stepMatA : stepMatB,
    );
    slab.position.set(sx, sy + 0.02, z);
    slab.rotation.y = z * 0.4;
    slab.receiveShadow = true;
    root.add(slab);
  }

  // Substitui árvores e pedras da ilha por versões detalhadas em peças
  const treeSwayTargets: Array<{ obj: THREE.Object3D; phase: number }> = [];
  const decorRng = createSeededRng(4242);
  island.obstacles.forEach((obs, idx) => {
    if (
      obs.kind === 'shrine_pillar' ||
      obs.kind === 'campfire' ||
      obs.kind === 'dock' ||
      obs.kind === 'beacon'
    ) {
      return;
    }
    let obj: THREE.Group;
    if (obs.kind === 'pine') {
      obj = createLevel1PineTree(obs.scale, 1000 + idx * 17);
    } else if (obs.kind === 'palm') {
      obj = createLevel1PalmTree(obs.scale, 2000 + idx * 19);
    } else if (obs.kind === 'round_tree') {
      const isBlossom = decorRng() > 0.78;
      obj = createLevel1RoundTree(obs.scale, 3000 + idx * 23, isBlossom);
    } else {
      obj = createLevel1Rock(obs.scale, 4000 + idx * 29);
    }
    obj.position.set(obs.x, obs.y - 0.08, obs.z);
    obj.rotation.y = obs.rotationY;
    root.add(obj);
    if (obs.kind === 'pine' || obs.kind === 'round_tree' || obs.kind === 'palm') {
      treeSwayTargets.push({ obj, phase: decorRng() * Math.PI * 2 });
    }
  });

  // Objeto principal de 19 m voando acima do arco no corredor do fiorde (não bloqueia caminho nem câmera!)
  const skyCraft = createMainSkyCraft();
  skyCraft.position.set(-14.5, 22.5, -48);
  skyCraft.rotation.set(0.08, -0.58, -0.18);
  root.add(skyCraft);

  const heroDetails = createLevel1HeroDetailGroup();

  // Cor de água lisa para o modo sem textura é controlada em engine.ts
  void ART_PALETTE;

  return {
    root,
    islandTerrain,
    fjordWorld,
    shrine,
    campfire,
    skyCraft,
    treeSwayTargets,
    heroDetails,
    dispose: () => {
      root.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
    },
  };
}
