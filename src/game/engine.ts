import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CozyAudio } from './audio';
import { createIslandById, DEFAULT_ISLAND_ID } from './islands';
import { createLevel1Bundle, createMainSkyCraft, type Level1Bundle } from './level1';
import {
  applyCraftPbr,
  applyLevel2MaterialsToBundle,
  createCraftPbrMaterials,
  createLevel2PbrLibrary,
  type Level2PbrLibrary,
} from './level2';
import {
  applyDamageToPlayer,
  applyHitToCreature,
  canPlayerAttack,
  canPlayerDodge,
  CREATURE_DEFS,
  createCreatureRuntimeStates,
  createInitialPlayerCombat,
  DODGE_SPEED,
  FRUIT_HEAL_AMOUNT,
  healPlayer,
  isCreatureInAttackCone,
  STARTER_CREATURE_SPAWNS,
  startPlayerAttack,
  startPlayerDodge,
  stepCreatureAi,
  tickPlayerCombat,
} from './combat';
import {
  createAttackSlashMesh,
  createBeaconObelisk,
  createCampfireGroup,
  createCreatureModel,
  createDockGroup,
  createExplorerModel,
  createFloatingSkyIsland,
  createGateBarrierGroup,
  createGrainBumpTexture,
  createKeyPickupGroup,
  createMountRig,
  createPalmTreeGroup,
  createPineTreeGroup,
  createResourceMesh,
  createRockGroup,
  createRoundTreeGroup,
  createSharedMaterials,
  createShrineArch,
  createStoryNoteModel,
  createStoryNpcModel,
  createWaterFoamTexture,
  type CreatureRig,
  type MountRig,
  type StoryMarkerRig,
} from './models';
import { ART_PALETTE, KEY_DEFS, REGION_META, RESOURCE_DEFS, WEATHER_META, type WeatherKind } from './palette';
import { clampLevel, createGraphicsPipeline } from './pipeline';
import {
  addKeyToInventory,
  addResourceToInventory,
  advanceTimeOfDay,
  canUnlockGate,
  collectNode,
  consumeGateResources,
  createDefaultSave,
  findNearestInteractTarget,
  formatClock,
  formatGateRequirementProgress,
  getDayPhase,
  sampleLightingKeyframe,
  tickNodeRespawns,
} from './rules';
import {
  applyUpgrade,
  claimQuestReward,
  COIN_REWARDS,
  computeDerivedPlayerStats,
  countPendingNotifications,
  createInitialProgression,
  grantXp,
  sanitizeProgression,
  UPGRADE_DEFS,
  XP_REWARDS,
  xpRequiredForLevel,
} from './progression';
import {
  createInitialMountState,
  FLIGHT_CLIMB_SPEED,
  getSkyIslandSupportY,
  MAX_FLIGHT_ALTITUDE,
  MOUNT_ENV_META,
  MOUNT_VARIANTS,
  OCEAN_SWIM_RADIUS,
  resolveMountEnvForPosition,
  sanitizeMountState,
  SKY_ISLANDS,
  unlockMountVariant,
} from './mounts';
import {
  claimDailyReward,
  computeDailyRewardStatus,
  createInitialDailyRewardState,
  createInitialStoryState,
  createInitialTutorialState,
  markTutorialStepDone,
  sanitizeDailyRewardState,
  sanitizeStoryState,
  sanitizeTutorialState,
  STORY_FRAGMENTS,
  TUTORIAL_COMPLETION_REWARD,
} from './story';
import { createSeededRng, resolvePlayerMovement } from './terrain';
import type {
  CompassMarker,
  GameScreen,
  HudSnapshot,
  InteractTarget,
  IslandDefinition,
  InventoryState,
  MountEnv,
  MountVariantId,
  RegionId,
  ResourceId,
  SaveData,
  TutorialStepId,
  UpgradeId,
} from './types';

export interface IslandEngineCallbacks {
  onSnapshot: (snapshot: HudSnapshot) => void;
  onSave: (save: SaveData) => void;
  onStoryOpen?: (fragmentId: string) => void;
}

export interface IslandEngineHandle {
  setScreen: (screen: GameScreen) => void;
  setJoystickVector: (x: number, y: number) => void;
  triggerAction: () => boolean;
  triggerAttack: () => boolean;
  triggerDodge: () => boolean;
  claimQuest: (questId: string) => boolean;
  buyUpgrade: (upgradeId: UpgradeId, method: 'point' | 'coins') => boolean;
  toggleMount: (preferredEnv?: MountEnv) => boolean;
  setVerticalInput: (dir: -1 | 0 | 1) => void;
  selectOrUnlockMount: (variantId: MountVariantId) => boolean;
  dismissTutorial: () => void;
  claimDailyRewardNow: () => boolean;
  toggleMute: () => boolean;
  advanceToNextPhase: () => void;
  resetProgress: () => void;
  getIslandDefinition: () => IslandDefinition;
  dispose: () => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _colorC = new THREE.Color();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();

const PLAYER_RADIUS = 0.48;
const PLAYER_SPEED = 8.0;

function detectSoftwareWebGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createIslandEngine(
  mountEl: HTMLElement,
  initialSave: SaveData,
  initialScreen: GameScreen,
  callbacks: IslandEngineCallbacks,
): IslandEngineHandle {
  const isSoftwareGl = detectSoftwareWebGl();
  const audio = new CozyAudio();
  const island = createIslandById(initialSave.currentIslandId || DEFAULT_ISLAND_ID);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const rect0 = mountEl.getBoundingClientRect();
  const initW = Math.max(1, Math.floor(rect0.width || window.innerWidth));
  const initH = Math.max(1, Math.floor(rect0.height || window.innerHeight));
  renderer.setSize(initW, initH);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  mountEl.appendChild(renderer.domElement);

  const urlLevelRaw = new URLSearchParams(window.location.search).get('level');
  // A versão final inicia com todas as melhorias visuais ativas. As teclas 0–9
  // continuam disponíveis para comparar cada etapa individualmente.
  const initialLevel = urlLevelRaw !== null ? clampLevel(Number(urlLevelRaw)) : 9;
  const pipeline = createGraphicsPipeline(renderer, initW, initH, pixelRatio, initialLevel);
  let currentExposure = 0.98;
  const FIXED_DT = 1 / 60;
  const SIM_RNG_SEED = 20261228;
  let simRng = createSeededRng(SIM_RNG_SEED);
  let simAccumulator = 0;
  let fixedStepCount = 0;
  let frozen = false;

  const scene = new THREE.Scene();
  const fog = new THREE.Fog('#a7ddf2', 42, 185);
  scene.fog = fog;
  scene.background = new THREE.Color('#a7ddf2');

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.34;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(48, initW / initH, 0.2, 280);
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const sharedMats = createSharedMaterials();

  // Domo celeste com gradiente dia/entardecer/noite
  const skyUniforms = {
    topColor: { value: new THREE.Color('#2c82dc') },
    horizonColor: { value: new THREE.Color('#a8dff8') },
    sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
    sunColor: { value: new THREE.Color('#ffebd1') },
    uExposure: { value: 0.98 },
  };
  const skyGeo = new THREE.SphereGeometry(225, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float uExposure;
      varying vec3 vWorldDir;

      vec3 sRGBToLinearExact(vec3 c) {
        vec3 lo = c / 12.92;
        vec3 hi = pow(max((c + vec3(0.055)) / 1.055, vec3(0.0)), vec3(2.4));
        return mix(hi, lo, vec3(lessThanEqual(c, vec3(0.04045))));
      }

      vec3 invRRTAndODTFit(vec3 w) {
        w = clamp(w, vec3(0.0), vec3(0.998));
        vec3 A = 0.983729 * w - vec3(1.0);
        vec3 B = 0.4329510 * w - vec3(0.0245786);
        vec3 C = 0.238081 * w + vec3(0.000090537);
        return (-B - sqrt(max(B * B - 4.0 * A * C, vec3(0.0)))) / (2.0 * A);
      }

      vec3 invACESFilmicExact(vec3 linearSrgb, float exposure) {
        const mat3 ACESOutInv = mat3(
          vec3(0.643038, 0.059269, 0.005962),
          vec3(0.311187, 0.931436, 0.063929),
          vec3(0.045775, 0.009295, 0.930118)
        );
        const mat3 ACESInInv = mat3(
          vec3(1.764741, -0.147028, -0.036337),
          vec3(-0.675778, 1.160252, -0.162436),
          vec3(-0.088963, -0.013224, 1.198773)
        );
        vec3 v = invRRTAndODTFit(ACESOutInv * linearSrgb);
        vec3 col = (ACESInInv * v) * (0.6 / max(exposure, 0.001));
        return clamp(col, vec3(0.0), vec3(64.0));
      }

      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.58));
        float haze = exp(-h * 7.5) * 0.22;
        col = mix(col, mix(horizonColor, sunColor, 0.45), haze);
        float sunDot = max(dot(normalize(vWorldDir), normalize(sunDir)), 0.0);
        col += sunColor * (pow(sunDot, 12.0) * 0.24 + pow(sunDot, 180.0) * 1.15);
        // skyMat originalmente saía direto no framebuffer sRGB sem ACES;
        // inverte ACES+sRGB antes de gravar no buffer HDR para que o passe final reproduza o céu original exato.
        vec3 targetSrgb = clamp(col, vec3(0.0), vec3(1.0));
        vec3 hdrCol = invACESFilmicExact(sRGBToLinearExact(targetSrgb), uExposure);
        gl_FragColor = vec4(hdrCol, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // Estrelas noturnas
  const starRng = createSeededRng(8842);
  const starCount = 170;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = starRng() * Math.PI * 2;
    const phi = Math.acos(0.18 + starRng() * 0.8);
    const r = 185;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#eef6ff',
    size: 1.75,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  // Nuvens estilizadas flutuantes
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
    emissive: new THREE.Color('#eef6ff'),
    emissiveIntensity: 0.22,
  });
  const cloudRng = createSeededRng(5050);
  for (let i = 0; i < 12; i++) {
    const c = new THREE.Group();
    const angle = (i / 12) * Math.PI * 2 + cloudRng() * 0.35;
    const radius = 48 + cloudRng() * 52;
    c.position.set(
      Math.cos(angle) * radius,
      26 + cloudRng() * 10,
      Math.sin(angle) * radius,
    );
    c.rotation.y = cloudRng() * Math.PI * 2;
    const puffs = 3 + Math.floor(cloudRng() * 2);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(3.5 + cloudRng() * 2.2, 1),
        cloudMat,
      );
      m.position.set((p - 1.2) * 3.6, (cloudRng() - 0.5) * 0.9, (cloudRng() - 0.5) * 1.6);
      m.scale.set(1.28, 0.58, 0.96);
      c.add(m);
    }
    cloudsGroup.add(c);
  }
  scene.add(cloudsGroup);

  // Luzes equilibradas
  const hemiLight = new THREE.HemisphereLight('#7ec8f7', '#4f7339', 0.68);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffebd1', 1.65);
  sunLight.position.set(32, 42, 26);
  sunLight.castShadow = !isSoftwareGl;
  if (sunLight.castShadow) {
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 135;
    const d = 46;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Luz de recorte (rim/fill fria) para esculpir silhuetas de personagens, criaturas e montarias
  const rimLight = new THREE.DirectionalLight('#b5dcff', 0.62);
  rimLight.position.set(-28, 22, -26);
  rimLight.castShadow = false;
  scene.add(rimLight);

  // Terreno amplo da ilha com cores por região, altura e trilhas
  const terrainSize = 148;
  const terrainSegs = 104;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  const cGrassSun = new THREE.Color(ART_PALETTE.grassSun);
  const cGrassLush = new THREE.Color(ART_PALETTE.grassLush);
  const cGrassPeak = new THREE.Color('#6a9b6e');
  const cSand = new THREE.Color(ART_PALETTE.sandWarm);
  const cWetSand = new THREE.Color(ART_PALETTE.sandWet);
  const cPath = new THREE.Color(ART_PALETTE.pathSoil);
  const cCliff = new THREE.Color(ART_PALETTE.cliffStone);
  const cRuinsMoss = new THREE.Color('#7a9e60');

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = island.groundHeightAt(x, z);
    posAttr.setY(i, y);

    const n = island.groundNormalAt(x, z);
    const slope = 1 - n.y;
    const trail = island.isOnTrail(x, z);
    const reg = island.getRegionAt(x, z);

    if (y < 0.16) {
      _colorA.copy(cWetSand).lerp(cSand, Math.max(0, (y + 0.5) / 0.66));
    } else if (y < 0.94 || (reg === 'praia' && y < 1.35)) {
      const k = Math.max(0, Math.min(1, (y - 0.16) / 0.78));
      _colorA.copy(cSand).lerp(reg === 'praia' ? cSand : cGrassSun, reg === 'praia' ? k * 0.2 : k * k);
    } else if (slope > 0.28) {
      _colorA.copy(cCliff).lerp(cGrassLush, Math.max(0, 1 - (slope - 0.28) * 3.0));
    } else {
      const patch = 0.5 + 0.5 * Math.sin(x * 0.18) * Math.cos(z * 0.17);
      _colorA.copy(cGrassLush).lerp(cGrassSun, patch);
      if (reg === 'ruinas') {
        _colorA.lerp(cRuinsMoss, 0.35);
      } else if (reg === 'pico') {
        _colorA.lerp(cGrassPeak, Math.min(0.6, (y - 3.0) * 0.22));
      }
      if (trail > 0.06) {
        _colorA.lerp(cPath, Math.min(0.85, trail * 0.9));
      }
    }

    colors[i * 3] = _colorA.r;
    colors[i * 3 + 1] = _colorA.g;
    colors[i * 3 + 2] = _colorA.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const grainBump = createGrainBumpTexture(maxAnisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
    bumpMap: grainBump,
    bumpScale: 0.06,
  });
  const level0SwapGroup = new THREE.Group();
  level0SwapGroup.name = 'level0_swap_group';
  scene.add(level0SwapGroup);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  level0SwapGroup.add(terrainMesh);

  // Oceano e leito marinho
  const foamTex = createWaterFoamTexture(maxAnisotropy);
  const waterGeo = new THREE.PlaneGeometry(420, 420, 32, 32);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.waterShallow,
    map: foamTex,
    roughness: 0.24,
    metalness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = island.waterLevel;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  const seaBedGeo = new THREE.PlaneGeometry(420, 420, 1, 1);
  seaBedGeo.rotateX(-Math.PI / 2);
  const seaBedMat = new THREE.MeshBasicMaterial({ color: ART_PALETTE.waterDeep });
  const seaBed = new THREE.Mesh(seaBedGeo, seaBedMat);
  seaBed.position.y = -3.6;
  scene.add(seaBed);

  // Arquipélago distante em camadas esculpidas (dá escala épica e coesão ao mundo aberto)
  const distantGroup = new THREE.Group();
  const distantMat = new THREE.MeshStandardMaterial({ color: '#6b9db3', roughness: 0.94, flatShading: true });
  const distantLushMat = new THREE.MeshStandardMaterial({ color: '#61948e', roughness: 0.92, flatShading: true });
  const distantRockMat = new THREE.MeshStandardMaterial({ color: '#7893a1', roughness: 0.96, flatShading: true });
  const archipelagoDefs: Array<{ x: number; z: number; r: number; h: number; rot: number }> = [
    { x: 118, z: -98, r: 24, h: 19, rot: 0.4 },
    { x: -126, z: -86, r: 28, h: 24, rot: 1.8 },
    { x: 132, z: 76, r: 20, h: 14, rot: 2.5 },
    { x: -116, z: 102, r: 22, h: 16, rot: 0.9 },
    { x: 12, z: -146, r: 30, h: 22, rot: 1.2 },
  ];
  archipelagoDefs.forEach(({ x, z, r, h, rot }) => {
    const islandGrp = new THREE.Group();
    islandGrp.position.set(x, -1.2, z);
    islandGrp.rotation.y = rot;

    // Base costeira escalonada
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 1.18, h * 0.34, 10), distantRockMat);
    base.position.y = h * 0.12;
    base.scale.set(1.25, 1, 0.9);
    islandGrp.add(base);

    // Platô verdejante intermediário
    const terrace = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.82, h * 0.24, 9), distantLushMat);
    terrace.position.set(r * 0.08, h * 0.36, -r * 0.06);
    terrace.scale.set(1.18, 1, 0.92);
    islandGrp.add(terrace);

    // Pico principal + cume secundário para silhueta natural
    const peakMain = new THREE.Mesh(new THREE.ConeGeometry(r * 0.52, h * 0.88, 8), distantMat);
    peakMain.position.set(-r * 0.12, h * 0.66, 0);
    peakMain.scale.set(1.15, 1, 0.9);
    islandGrp.add(peakMain);

    const peakSide = new THREE.Mesh(new THREE.ConeGeometry(r * 0.36, h * 0.58, 7), distantLushMat);
    peakSide.position.set(r * 0.36, h * 0.48, r * 0.14);
    islandGrp.add(peakSide);

    distantGroup.add(islandGrp);
  });
  level0SwapGroup.add(distantGroup);

  // Aves marinhas planando no céu para dar vida ao horizonte
  const birdMat = new THREE.MeshStandardMaterial({ color: '#f7f4eb', roughness: 0.72, side: THREE.DoubleSide });
  const ambientBirds: Array<{
    group: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    radius: number;
    height: number;
    speed: number;
    phase: number;
  }> = [];
  for (let i = 0; i < 7; i++) {
    const bg = new THREE.Group();
    const lwGeo = new THREE.BoxGeometry(0.95, 0.05, 0.32);
    lwGeo.translate(-0.46, 0, 0);
    const lw = new THREE.Mesh(lwGeo, birdMat);
    const rwGeo = new THREE.BoxGeometry(0.95, 0.05, 0.32);
    rwGeo.translate(0.46, 0, 0);
    const rw = new THREE.Mesh(rwGeo, birdMat);
    bg.add(lw, rw);
    scene.add(bg);
    ambientBirds.push({
      group: bg,
      leftWing: lw,
      rightWing: rw,
      radius: 24 + (i % 4) * 11,
      height: 17 + (i % 3) * 4.5,
      speed: 0.11 + (i % 3) * 0.035,
      phase: (i / 7) * Math.PI * 2,
    });
  }

  // Sistema de chuva suave (ativo durante clima "Garoa Serena")
  const rainCount = 260;
  const rainPositions = new Float32Array(rainCount * 3);
  const rainRng = createSeededRng(7331);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (rainRng() - 0.5) * 46;
    rainPositions[i * 3 + 1] = rainRng() * 24;
    rainPositions[i * 3 + 2] = (rainRng() - 0.5) * 46;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: '#cde8ff',
    size: 0.28,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  scene.add(rainPoints);

  // Marcos principais das áreas: Arco nas Ruínas, Farol no Pico, Cais na Praia e Fogueira no Bosque
  const shrine = createShrineArch(sharedMats);
  shrine.position.set(0, island.groundHeightAt(0, -12.8), -12.8);
  level0SwapGroup.add(shrine);
  const floatingCrystal = shrine.getObjectByName('floating_arch_crystal') as THREE.Mesh;

  const beacon = createBeaconObelisk(sharedMats);
  beacon.group.position.set(0, island.groundHeightAt(0, -34.5), -34.5);
  scene.add(beacon.group);

  const dock = createDockGroup(sharedMats);
  dock.position.set(-33.5, island.waterLevel, 20.5);
  dock.rotation.y = 0.85;
  scene.add(dock);

  const campfire = createCampfireGroup(sharedMats);
  const mainCampObs = island.obstacles.find((o) => o.kind === 'campfire');
  if (mainCampObs) {
    campfire.group.position.set(mainCampObs.x, mainCampObs.y, mainCampObs.z);
    level0SwapGroup.add(campfire.group);
  }

  // Pedras de trilha entre spawn, portão das ruínas e santuário
  const stepStoneMat = new THREE.MeshStandardMaterial({
    color: '#c9c2b2',
    roughness: 0.82,
    metalness: 0.02,
  });
  for (let z = 11.2; z >= -9.5; z -= 2.4) {
    const sx = Math.sin(z * 0.28) * 0.48;
    const sy = island.groundHeightAt(sx, z);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.14, 9), stepStoneMat);
    st.position.set(sx, sy + 0.01, z);
    st.rotation.y = z * 0.4;
    st.scale.set(1.2, 1, 0.85);
    st.receiveShadow = true;
    level0SwapGroup.add(st);
  }

  // Obstáculos da ilha (árvores, palmeiras, pinheiros e rochas)
  const treeSwayTargets: Array<{ obj: THREE.Object3D; phase: number }> = [];
  const decorRng = createSeededRng(4242);
  island.obstacles.forEach((obs) => {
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
      obj = createPineTreeGroup(obs.scale, sharedMats);
    } else if (obs.kind === 'palm') {
      obj = createPalmTreeGroup(obs.scale, sharedMats);
    } else if (obs.kind === 'round_tree') {
      const isBlossom = decorRng() > 0.78;
      obj = createRoundTreeGroup(obs.scale, sharedMats, isBlossom);
    } else {
      obj = createRockGroup(obs.scale, sharedMats);
    }
    obj.position.set(obs.x, obs.y - 0.08, obs.z);
    obj.rotation.y = obs.rotationY;
    level0SwapGroup.add(obj);
    if (obs.kind === 'pine' || obs.kind === 'round_tree' || obs.kind === 'palm') {
      treeSwayTargets.push({ obj, phase: decorRng() * Math.PI * 2 });
    }
  });

  // Folhagens instanciadas
  const grassCount = 180;
  const tuftGeo = new THREE.ConeGeometry(0.18, 0.48, 5);
  tuftGeo.translate(0, 0.22, 0);
  const tuftMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86 });
  const grassInst = new THREE.InstancedMesh(tuftGeo, tuftMat, grassCount);
  const flowerCount = 80;
  const flowerGeo = new THREE.DodecahedronGeometry(0.16, 0);
  flowerGeo.scale(1, 0.55, 1);
  flowerGeo.translate(0, 0.2, 0);
  const flowerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 });
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);

  const grassPalette = ['#3f9142', '#357f3d', '#54a448'];
  const flowerPalette = [
    ART_PALETTE.flowerSun,
    ART_PALETTE.flowerSky,
    ART_PALETTE.flowerWhite,
    ART_PALETTE.blossomPink,
  ];
  const instRng = createSeededRng(7171);

  let gi = 0;
  for (let attempt = 0; attempt < 900 && gi < grassCount; attempt++) {
    const a = instRng() * Math.PI * 2;
    const r = 3 + Math.sqrt(instRng()) * 42;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = island.groundHeightAt(x, z);
    if (y < 1.15 || island.isOnTrail(x, z) > 0.25) continue;
    const s = 0.72 + instRng() * 0.62;
    _vec3A.set(x, y - 0.03, z);
    _euler.set((instRng() - 0.5) * 0.14, instRng() * Math.PI * 2, (instRng() - 0.5) * 0.14);
    _quat.setFromEuler(_euler);
    _vec3B.set(s, s * (0.85 + instRng() * 0.45), s);
    _mat4.compose(_vec3A, _quat, _vec3B);
    grassInst.setMatrixAt(gi, _mat4);
    _colorA.set(grassPalette[Math.floor(instRng() * grassPalette.length)]);
    grassInst.setColorAt(gi, _colorA);
    gi++;
  }
  grassInst.count = gi;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  scene.add(grassInst);

  let fi = 0;
  for (let attempt = 0; attempt < 600 && fi < flowerCount; attempt++) {
    const a = instRng() * Math.PI * 2;
    const r = 4 + Math.sqrt(instRng()) * 38;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = island.groundHeightAt(x, z);
    if (y < 1.18 || island.isOnTrail(x, z) > 0.25) continue;
    const s = 0.8 + instRng() * 0.55;
    _vec3A.set(x, y, z);
    _quat.identity();
    _vec3B.set(s, s, s);
    _mat4.compose(_vec3A, _quat, _vec3B);
    flowerInst.setMatrixAt(fi, _mat4);
    _colorA.set(flowerPalette[Math.floor(instRng() * flowerPalette.length)]);
    flowerInst.setColorAt(fi, _colorA);
    fi++;
  }
  flowerInst.count = fi;
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  flowerInst.computeBoundingSphere();
  scene.add(flowerInst);

  // Portões de áreas bloqueadas (Ruínas do Sol & Pico da Bruma)
  const unlockedGates = new Set<string>(initialSave.unlockedGates);
  const gateMeshes = new Map<
    string,
    { barrier: THREE.Mesh; seal: THREE.Mesh }
  >();
  island.gates.forEach((gate) => {
    const built = createGateBarrierGroup(gate.width, gate.accentColor, sharedMats);
    built.group.position.set(gate.x, island.groundHeightAt(gate.x, gate.z) - 0.1, gate.z);
    built.group.rotation.y = gate.rotationY;
    const isOpen = unlockedGates.has(gate.id);
    built.barrier.visible = !isOpen;
    built.seal.visible = !isOpen;
    scene.add(built.group);
    gateMeshes.set(gate.id, { barrier: built.barrier, seal: built.seal });
  });

  // Relíquias / Chaves escondidas (Chave Solar na Praia das Conchas)
  let inventory: InventoryState = {
    counts: { ...initialSave.inventory.counts },
    keys: [...initialSave.inventory.keys],
    totalCollected: initialSave.inventory.totalCollected,
  };
  const keyMeshes = new Map<
    string,
    { group: THREE.Group; keyMesh: THREE.Group; ring: THREE.Mesh }
  >();
  island.keyPickups.forEach((kp) => {
    const built = createKeyPickupGroup(KEY_DEFS[kp.keyId].accentColor, sharedMats);
    built.group.position.set(kp.x, island.groundHeightAt(kp.x, kp.z), kp.z);
    built.keyMesh.visible = !inventory.keys.includes(kp.keyId);
    built.ring.visible = !inventory.keys.includes(kp.keyId);
    scene.add(built.group);
    keyMeshes.set(kp.id, built);
  });

  // Nós coletáveis da ilha
  const nodeMeshes = new Map<
    string,
    { group: THREE.Group; visual: THREE.Object3D; ring: THREE.Mesh; phase: number }
  >();
  island.nodes.forEach((node, idx) => {
    const group = createResourceMesh(node.type, sharedMats);
    group.position.set(node.x, node.y, node.z);
    group.rotation.y = node.rotationY;
    group.scale.setScalar(node.scale);
    scene.add(group);
    const visual = group.getObjectByName('visual_body') ?? group;
    const ring = group.getObjectByName('highlight_ring') as THREE.Mesh;
    nodeMeshes.set(node.id, { group, visual, ring, phase: idx * 0.85 });
  });

  // Partículas ambiente (pólen dourado / vagalumes)
  const moteCount = 56;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  const moteRng = createSeededRng(9911);
  for (let i = 0; i < moteCount; i++) {
    const a = moteRng() * Math.PI * 2;
    const r = 4 + moteRng() * 38;
    motePositions[i * 3] = Math.cos(a) * r;
    motePositions[i * 3 + 1] = 2.0 + moteRng() * 5.8;
    motePositions[i * 3 + 2] = Math.sin(a) * r;
    moteSeeds[i] = moteRng() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: '#ffe99d',
    size: 0.34,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  scene.add(new THREE.Points(moteGeo, moteMat));

  // Pool de partículas zero-GC
  const BURST_POOL_SIZE = 54;
  const burstGeo = new THREE.OctahedronGeometry(0.15, 0);
  const burstMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const burstInst = new THREE.InstancedMesh(burstGeo, burstMat, BURST_POOL_SIZE);
  burstInst.frustumCulled = false;
  scene.add(burstInst);
  const burstActive = new Uint8Array(BURST_POOL_SIZE);
  const burstLife = new Float32Array(BURST_POOL_SIZE);
  const burstPos = Array.from({ length: BURST_POOL_SIZE }, () => new THREE.Vector3());
  const burstVel = Array.from({ length: BURST_POOL_SIZE }, () => new THREE.Vector3());
  const burstColors = Array.from({ length: BURST_POOL_SIZE }, () => new THREE.Color());
  let burstCursor = 0;
  _mat4.makeScale(0, 0, 0);
  for (let i = 0; i < BURST_POOL_SIZE; i++) burstInst.setMatrixAt(i, _mat4);
  burstInst.instanceMatrix.needsUpdate = true;

  function spawnBurst(x: number, y: number, z: number, hexColor: string, count = 16): void {
    _colorB.set(hexColor);
    for (let i = 0; i < count; i++) {
      const idx = burstCursor % BURST_POOL_SIZE;
      burstCursor++;
      burstActive[idx] = 1;
      burstLife[idx] = 0.5 + simRng() * 0.28;
      burstPos[idx].set(x, y + 0.65, z);
      const ang = (i / count) * Math.PI * 2 + simRng() * 0.4;
      const spd = 2.1 + simRng() * 3.1;
      burstVel[idx].set(Math.cos(ang) * spd, 3.4 + simRng() * 2.4, Math.sin(ang) * spd);
      burstColors[idx].copy(_colorB);
      burstInst.setColorAt(idx, burstColors[idx]);
    }
    if (burstInst.instanceColor) burstInst.instanceColor.needsUpdate = true;
  }

  // Explorador
  const hero = createExplorerModel(sharedMats, true);
  const attackSlash = createAttackSlashMesh();
  hero.root.add(attackSlash);
  let playerX = island.spawn.x;
  let playerZ = island.spawn.z;
  let playerY = island.groundHeightAt(playerX, playerZ);
  let playerYaw = island.spawn.yaw;
  hero.root.position.set(playerX, playerY, playerZ);
  hero.root.rotation.y = playerYaw;
  scene.add(hero.root);

  // Ilhas flutuantes no céu (Etapa 5B: exploração aérea com a Ave do Vento)
  SKY_ISLANDS.forEach((si) => {
    const skyGroup = createFloatingSkyIsland(si.radius, si.hasTree, sharedMats);
    skyGroup.position.set(si.x, si.y, si.z);
    scene.add(skyGroup);
  });

  // Montarias (Etapa 5B): terra (Cervo de Cristal), água (Tartaruga Marinha), céu (Ave do Vento)
  let mounts = sanitizeMountState(initialSave.mounts);
  let isMounted = false;
  let activeMountEnv: MountEnv | null = null;
  let verticalInput: -1 | 0 | 1 = 0;
  let mountCycle = 0;

  const mountRigs: Record<MountEnv, MountRig> = {
    terra: createMountRig('terra', sharedMats),
    agua: createMountRig('agua', sharedMats),
    ceu: createMountRig('ceu', sharedMats),
  };

  function applyMountVariantVisual(rig: MountRig, variantId: MountVariantId): void {
    const def = MOUNT_VARIANTS[variantId];
    rig.primaryMat.color.set(def.primaryColor);
    rig.secondaryMat.color.set(def.secondaryColor);
    rig.accentMat.color.set(def.accentColor);
    rig.accentMat.emissive.set(def.emissiveColor);
    rig.accentMat.emissiveIntensity = def.emissiveIntensity;
    const ringMat = rig.rarityRing.material as THREE.MeshBasicMaterial;
    ringMat.color.set(def.accentColor);
    ringMat.opacity = def.rarity === 'rara' ? 0.62 : 0;
  }

  (['terra', 'agua', 'ceu'] as MountEnv[]).forEach((env) => {
    mountRigs[env].root.visible = false;
    applyMountVariantVisual(mountRigs[env], mounts.selected[env]);
    scene.add(mountRigs[env].root);
  });

  // Etapa 5C: Tutorial, História de Mistério (NPCs, bilhetes e ruínas) e Recompensa Diária
  let tutorial = sanitizeTutorialState(initialSave.tutorial);
  let story = sanitizeStoryState(initialSave.story);
  let dailyReward = sanitizeDailyRewardState(initialSave.dailyReward);
  let tutorialWalkedDist = 0;

  const storyRigs = new Map<string, StoryMarkerRig>();
  STORY_FRAGMENTS.forEach((frag) => {
    const rig =
      frag.kind === 'npc'
        ? createStoryNpcModel(frag.cloakColor ?? '#2d9391', frag.accentColor, sharedMats)
        : createStoryNoteModel(frag.kind, frag.accentColor, sharedMats);
    const fy = frag.fixedY ?? island.groundHeightAt(frag.x, frag.z);
    rig.group.position.set(frag.x, fy, frag.z);
    rig.group.rotation.y = frag.id === 'lira_bosque' ? -0.6 : frag.id === 'orin_pico' ? -0.5 : 0;
    scene.add(rig.group);
    storyRigs.set(frag.id, rig);
  });

  // Criaturas estilizadas e amigáveis (Etapa 3: combate leve) + Progressão (Etapa 5)
  let progression = sanitizeProgression(initialSave.progression);
  let derivedStats = computeDerivedPlayerStats(progression.upgrades);
  const combat = createInitialPlayerCombat(initialSave.defeatedCreatures ?? 0);
  combat.maxHp = derivedStats.maxHp;
  combat.hp = derivedStats.maxHp;
  combat.maxStamina = derivedStats.maxStamina;
  combat.stamina = derivedStats.maxStamina;
  let aiRng = createSeededRng(31337);
  const creatures = createCreatureRuntimeStates(STARTER_CREATURE_SPAWNS, island.groundHeightAt);
  const creatureRigs = new Map<string, CreatureRig>();
  const creatureBaseEmissive = new Map<string, THREE.Color>();
  creatures.forEach((c) => {
    const rig = createCreatureModel(c.kind, sharedMats);
    rig.root.position.set(c.x, c.y, c.z);
    rig.root.rotation.y = c.yaw;
    scene.add(rig.root);
    creatureRigs.set(c.id, rig);
    creatureBaseEmissive.set(c.id, rig.bodyMat.emissive.clone());
  });

  // Estado
  let screen: GameScreen = initialScreen;
  const discoveredRegions = new Set<RegionId>(initialSave.discoveredRegions);
  let lastRegion = island.getRegionAt(playerX, playerZ);
  discoveredRegions.add(lastRegion);

  let timeOfDay = initialSave.timeOfDay;
  let elapsedPlaySeconds = initialSave.elapsedPlaySeconds;
  let animTime = 0;
  let walkCycle = 0;
  let footstepDist = 0;
  let squashX = 1;
  let squashY = 1;
  let trauma = 0;
  let eventSeq = 0;
  let lastEvent: HudSnapshot['lastEvent'] = null;
  let cameraYaw = 0;
  let cameraPitch = 0.24;
  let titleTourAngle = 0.48;
  let snapshotTimer = 0;
  let saveTimer = 0;
  let disposed = false;

  const keys = new Set<string>();
  let joystickX = 0;
  let joystickY = 0;
  let draggingCamera = false;
  let dragPointerId = -1;
  let lastDragX = 0;
  let lastDragY = 0;

  function pushEvent(
    kind: NonNullable<HudSnapshot['lastEvent']>['kind'],
    text: string,
    resourceId?: ResourceId,
  ): void {
    eventSeq++;
    lastEvent = { seq: eventSeq, kind, text, resourceId };
  }

  function applyDerivedStatsToCombat(refreshOnIncrease = false): void {
    const prevMaxHp = combat.maxHp;
    const prevMaxStamina = combat.maxStamina;
    derivedStats = computeDerivedPlayerStats(progression.upgrades);
    combat.maxHp = derivedStats.maxHp;
    combat.maxStamina = derivedStats.maxStamina;
    if (refreshOnIncrease) {
      if (combat.maxHp > prevMaxHp) combat.hp += combat.maxHp - prevMaxHp;
      if (combat.maxStamina > prevMaxStamina) combat.stamina += combat.maxStamina - prevMaxStamina;
    }
    combat.hp = Math.min(combat.hp, combat.maxHp);
    combat.stamina = Math.min(combat.stamina, combat.maxStamina);
  }

  function rewardXpAndCoins(xpAmount: number, coinAmount: number): boolean {
    progression.coins += coinAmount;
    const lvl = grantXp(progression, xpAmount);
    if (lvl.leveledUp) {
      combat.hp = combat.maxHp;
      combat.stamina = combat.maxStamina;
      audio.playLevelUp();
      spawnBurst(playerX, playerY + 1.0, playerZ, '#ffd659', 30);
      trauma = Math.min(0.45, trauma + 0.25);
      pushEvent(
        'levelup',
        `Nível ${progression.level} alcançado! +${lvl.levelsGained} Ponto de Melhoria`,
      );
      return true;
    }
    return false;
  }

  function findNearestStoryTarget(): Extract<InteractTarget, { kind: 'story' }> | null {
    let best: Extract<InteractTarget, { kind: 'story' }> | null = null;
    let bestDist = 3.85;
    for (let i = 0; i < STORY_FRAGMENTS.length; i++) {
      const f = STORY_FRAGMENTS[i];
      const fy = f.fixedY ?? island.groundHeightAt(f.x, f.z);
      if (Math.abs(playerY - fy) > 4.2) continue;
      const d = Math.hypot(playerX - f.x, playerZ - f.z);
      if (d <= bestDist) {
        bestDist = d;
        best = {
          kind: 'story',
          fragmentId: f.id,
          storyKind: f.kind,
          label: f.kind === 'npc' ? f.speaker.split(',')[0] : f.title,
          alreadyRead: story.discoveredIds.includes(f.id),
          distance: d,
        };
      }
    }
    return best;
  }

  function findCombinedInteractTarget(): InteractTarget | null {
    const worldTarget = findNearestInteractTarget(
      playerX,
      playerZ,
      island.nodes,
      island.keyPickups,
      island.gates,
      unlockedGates,
      inventory,
    );
    const storyTarget = findNearestStoryTarget();
    if (storyTarget && (!worldTarget || (worldTarget.kind !== 'key' && !storyTarget.alreadyRead && storyTarget.distance < worldTarget.distance + 0.8))) {
      return storyTarget;
    }
    return worldTarget ?? storyTarget;
  }

  function advanceTutorial(stepId: TutorialStepId): void {
    const res = markTutorialStepDone(tutorial, stepId);
    if (!res.newlyCompletedStep) return;
    if (res.allJustFinished) {
      audio.playQuestComplete();
      const leveled = rewardXpAndCoins(TUTORIAL_COMPLETION_REWARD.xp, TUTORIAL_COMPLETION_REWARD.coins);
      if (!leveled) {
        pushEvent(
          'tutorial',
          `Tutorial concluído! +${TUTORIAL_COMPLETION_REWARD.xp} XP · +${TUTORIAL_COMPLETION_REWARD.coins} moedas`,
        );
      }
      spawnBurst(playerX, playerY + 1.0, playerZ, '#ffd659', 24);
    }
    persistSave();
  }

  function buildCompassMarkers(): CompassMarker[] {
    const markers: CompassMarker[] = [];
    island.gates.forEach((g) => {
      if (!unlockedGates.has(g.id)) {
        markers.push({
          id: g.id,
          label: g.name,
          color: g.accentColor,
          x: g.x,
          z: g.z,
          kind: 'gate_locked',
        });
      }
    });
    island.keyPickups.forEach((kp) => {
      if (!inventory.keys.includes(kp.keyId)) {
        markers.push({
          id: kp.id,
          label: KEY_DEFS[kp.keyId].name,
          color: KEY_DEFS[kp.keyId].accentColor,
          x: kp.x,
          z: kp.z,
          kind: 'key',
        });
      }
    });
    const nextStory = STORY_FRAGMENTS.find((f) => !story.discoveredIds.includes(f.id));
    if (nextStory) {
      markers.push({
        id: `story_${nextStory.id}`,
        label: nextStory.title,
        color: nextStory.accentColor,
        x: nextStory.x,
        z: nextStory.z,
        kind: 'story',
      });
    }
    markers.push({
      id: 'beacon_peak',
      label: 'Farol da Bruma',
      color: '#7e8ec9',
      x: 0,
      z: -34.5,
      kind: 'landmark',
    });
    return markers;
  }

  function emitSnapshot(forcedTarget?: InteractTarget | null): void {
    const dayPhaseInfo = getDayPhase(timeOfDay);
    const region = island.getRegionAt(playerX, playerZ);
    const nearbyTarget =
      forcedTarget !== undefined ? forcedTarget : findCombinedInteractTarget();

    callbacks.onSnapshot({
      screen,
      islandId: island.id,
      islandName: island.name,
      inventory: {
        counts: { ...inventory.counts },
        keys: [...inventory.keys],
        totalCollected: inventory.totalCollected,
      },
      timeOfDay,
      dayPhase: dayPhaseInfo.phase,
      dayPhaseLabel: dayPhaseInfo.label,
      clockText: formatClock(timeOfDay),
      weatherLabel: WEATHER_SHORT[WEATHER_ORDER[weatherIdx]],
      region,
      regionLabel: REGION_META[region].label,
      unlockedGates: Array.from(unlockedGates),
      discoveredRegions: Array.from(discoveredRegions),
      totalRegions: island.regions.length,
      nearbyTarget,
      elapsedPlaySeconds,
      muted: audio.isMuted(),
      playerCoords: { x: Math.round(playerX), z: Math.round(playerZ) },
      playerYaw,
      cameraYaw,
      hp: Math.round(combat.hp),
      maxHp: combat.maxHp,
      stamina: Math.round(combat.stamina),
      maxStamina: combat.maxStamina,
      canAttack: canPlayerAttack(combat),
      canDodge: canPlayerDodge(combat),
      defeatedCreatures: combat.defeatedCount,
      progression: {
        level: progression.level,
        xp: progression.xp,
        coins: progression.coins,
        skillPoints: progression.skillPoints,
        upgrades: { ...progression.upgrades },
        claimedQuests: [...progression.claimedQuests],
      },
      xpToNextLevel: xpRequiredForLevel(progression.level),
      pendingNotifications: countPendingNotifications(
        progression,
        inventory,
        Array.from(discoveredRegions),
        combat.defeatedCount,
      ),
      isMounted,
      activeMountEnv,
      activeMountVariant: activeMountEnv ? mounts.selected[activeMountEnv] : null,
      mountAltitude: Math.max(0, Math.round((playerY - Math.max(island.groundHeightAt(playerX, playerZ), island.waterLevel)) * 10) / 10),
      mounts: {
        unlocked: [...mounts.unlocked],
        selected: { ...mounts.selected },
      },
      tutorial: {
        completedSteps: [...tutorial.completedSteps],
        dismissed: tutorial.dismissed,
        rewardClaimed: tutorial.rewardClaimed,
      },
      story: {
        discoveredIds: [...story.discoveredIds],
      },
      dailyReward: {
        streak: dailyReward.streak,
        lastClaimDayKey: dailyReward.lastClaimDayKey,
      },
      dailyRewardCanClaim: computeDailyRewardStatus(dailyReward).canClaim,
      lastEvent,
      compassMarkers: buildCompassMarkers(),
    });
  }

  function persistSave(): void {
    callbacks.onSave({
      version: 2,
      currentIslandId: island.id,
      inventory: {
        counts: { ...inventory.counts },
        keys: [...inventory.keys],
        totalCollected: inventory.totalCollected,
      },
      unlockedGates: Array.from(unlockedGates),
      discoveredRegions: Array.from(discoveredRegions),
      timeOfDay,
      elapsedPlaySeconds,
      defeatedCreatures: combat.defeatedCount,
      progression: {
        level: progression.level,
        xp: progression.xp,
        coins: progression.coins,
        skillPoints: progression.skillPoints,
        upgrades: { ...progression.upgrades },
        claimedQuests: [...progression.claimedQuests],
      },
      mounts: {
        unlocked: [...mounts.unlocked],
        selected: { ...mounts.selected },
      },
      tutorial: {
        completedSteps: [...tutorial.completedSteps],
        dismissed: tutorial.dismissed,
        rewardClaimed: tutorial.rewardClaimed,
      },
      story: {
        discoveredIds: [...story.discoveredIds],
      },
      dailyReward: {
        streak: dailyReward.streak,
        lastClaimDayKey: dailyReward.lastClaimDayKey,
      },
    });
  }

  function triggerAction(): boolean {
    if (screen !== 'playing') return false;
    const target = findCombinedInteractTarget();
    if (!target) return false;

    audio.unlock();

    if (target.kind === 'story') {
      const frag = STORY_FRAGMENTS.find((f) => f.id === target.fragmentId);
      if (!frag) return false;
      const isNew = !story.discoveredIds.includes(frag.id);
      if (isNew) {
        story.discoveredIds.push(frag.id);
        audio.playStoryDiscover();
        const fy = frag.fixedY ?? island.groundHeightAt(frag.x, frag.z);
        spawnBurst(frag.x, fy + 1.2, frag.z, frag.accentColor, 22);
        const leveled = rewardXpAndCoins(frag.rewardXp, frag.rewardCoins);
        if (!leveled) {
          pushEvent('story', `Novo registro: ${frag.title} · +${frag.rewardXp} XP`);
        }
        persistSave();
      } else {
        audio.playUiClick();
      }
      callbacks.onStoryOpen?.(frag.id);
      emitSnapshot();
      return true;
    }

    if (target.kind === 'key') {
      const kp = island.keyPickups.find((k) => k.id === target.pickupId);
      if (!kp || inventory.keys.includes(kp.keyId)) return false;
      inventory = addKeyToInventory(inventory, kp.keyId);
      const km = keyMeshes.get(kp.id);
      if (km) {
        km.keyMesh.visible = false;
        km.ring.visible = false;
      }
      audio.playKeyPickup();
      squashX = 1.24;
      squashY = 0.78;
      trauma = Math.min(0.5, trauma + 0.3);
      spawnBurst(kp.x, island.groundHeightAt(kp.x, kp.z) + 1.0, kp.z, '#ffd24c', 26);
      const leveled = rewardXpAndCoins(XP_REWARDS.keyPickup, COIN_REWARDS.keyPickup);
      if (!leveled) pushEvent('key', `Relíquia encontrada: ${KEY_DEFS[kp.keyId].name}!`);
      persistSave();
      emitSnapshot();
      return true;
    }

    if (target.kind === 'gate') {
      const gate = island.gates.find((g) => g.id === target.gateId);
      if (!gate || unlockedGates.has(gate.id)) return false;
      if (!canUnlockGate(gate, inventory)) {
        audio.playUiClick();
        pushEvent(
          'locked',
          `Falta para abrir: ${formatGateRequirementProgress(gate, inventory)}`,
        );
        emitSnapshot();
        return false;
      }
      inventory = consumeGateResources(gate, inventory);
      unlockedGates.add(gate.id);
      const gm = gateMeshes.get(gate.id);
      if (gm) {
        gm.barrier.visible = false;
        gm.seal.visible = false;
      }
      audio.playUnlock();
      squashX = 1.22;
      squashY = 0.8;
      trauma = Math.min(0.55, trauma + 0.35);
      spawnBurst(gate.x, island.groundHeightAt(gate.x, gate.z) + 1.8, gate.z, gate.accentColor, 30);
      const leveled = rewardXpAndCoins(XP_REWARDS.gateUnlock, COIN_REWARDS.gateUnlock);
      if (!leveled) pushEvent('gate', `${REGION_META[gate.targetRegion].label} desbloqueada!`);
      persistSave();
      emitSnapshot();
      return true;
    }

    // Recurso comum/raro
    const targetNode = island.nodes.find((n) => n.id === target.nodeId);
    if (!targetNode) return false;
    const res = collectNode(targetNode);
    if (!res) return false;

    const defRes = RESOURCE_DEFS[res.collected];
    audio.playCollect(res.collected);
    inventory = addResourceToInventory(inventory, res.collected, 1);
    squashX = 1.2;
    squashY = 0.82;
    if (defRes.rarity === 'raro') {
      trauma = Math.min(0.42, trauma + 0.22);
    }
    spawnBurst(targetNode.x, targetNode.y, targetNode.z, defRes.accentColor, 16);
    const md = nodeMeshes.get(targetNode.id);
    if (md) md.group.visible = false;
    playerYaw = Math.atan2(targetNode.x - playerX, targetNode.z - playerZ);

    const xpGain =
      defRes.rarity === 'raro'
        ? XP_REWARDS.collectRare
        : defRes.rarity === 'incomum'
          ? XP_REWARDS.collectUncommon
          : XP_REWARDS.collectCommon;
    const coinGain = defRes.rarity === 'raro' ? COIN_REWARDS.collectRare : COIN_REWARDS.collectCommon;
    const leveled = rewardXpAndCoins(xpGain, coinGain);

    // Fruta-Brilha também recupera um pouquinho de vida de forma acolhedora
    if (res.collected === 'fruta_brilha' && combat.hp < combat.maxHp) {
      const gained = healPlayer(combat, FRUIT_HEAL_AMOUNT);
      audio.playHeal();
      if (!leveled) pushEvent('heal', `+1 Fruta-Brilha · +${gained} Vida`, res.collected);
    } else if (!leveled) {
      pushEvent('resource', `+1 ${defRes.name} · +${xpGain} XP`, res.collected);
    }
    advanceTutorial('coletar');
    persistSave();
    emitSnapshot();
    return true;
  }

  function triggerAttack(): boolean {
    if (screen !== 'playing') return false;
    audio.unlock();
    if (!startPlayerAttack(combat)) return false;
    advanceTutorial('combate');

    // Mira suave na criatura mais próxima ao alcance para deixar o combate fluido no celular
    let nearestDist = 4.1;
    let nearestCreature: (typeof creatures)[number] | null = null;
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      if (c.phase === 'defeated') continue;
      const d = Math.hypot(c.x - playerX, c.z - playerZ);
      if (d < nearestDist) {
        nearestDist = d;
        nearestCreature = c;
      }
    }
    if (nearestCreature) {
      playerYaw = Math.atan2(nearestCreature.x - playerX, nearestCreature.z - playerZ);
    }

    audio.playAttack();
    attackSlash.visible = true;
    squashX = 1.18;
    squashY = 0.86;

    let hitAny = false;
    let defeatedAny = false;
    let xpEarned = 0;
    let coinsEarned = 0;
    let lastDrop: ResourceId | null = null;
    let lastDefeatedName = '';

    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      if (!isCreatureInAttackCone(playerX, playerZ, playerYaw, c)) continue;
      const def = CREATURE_DEFS[c.kind];
      const result = applyHitToCreature(c, playerX, playerZ, derivedStats.attackDamage, simRng());
      hitAny = true;

      if (result.defeated) {
        defeatedAny = true;
        combat.defeatedCount += 1;
        lastDefeatedName = def.name;
        xpEarned += c.kind === 'espirito_sol' ? XP_REWARDS.calmSpirit : XP_REWARDS.calmCommon;
        coinsEarned += c.kind === 'espirito_sol' ? COIN_REWARDS.calmSpirit : COIN_REWARDS.calmCommon;
        spawnBurst(c.x, c.y + 0.4, c.z, def.accentColor, 26);
        const rig = creatureRigs.get(c.id);
        if (rig) {
          rig.root.visible = false;
          rig.hpBarGroup.visible = false;
        }
        if (result.drop) {
          inventory = addResourceToInventory(inventory, result.drop, 1);
          lastDrop = result.drop;
        }
      } else {
        spawnBurst(c.x, c.y + 0.45, c.z, '#ffffff', 12);
      }
    }

    if (defeatedAny) {
      audio.playCreatureDefeat();
      trauma = Math.min(0.45, trauma + 0.24);
      const leveled = rewardXpAndCoins(xpEarned, coinsEarned);
      if (!leveled) {
        if (lastDrop) {
          pushEvent(
            'defeat',
            `${lastDefeatedName} virou névoa! +1 ${RESOURCE_DEFS[lastDrop].shortName} · +${xpEarned} XP`,
            lastDrop,
          );
        } else {
          pushEvent('defeat', `${lastDefeatedName} virou névoa! +${xpEarned} XP`);
        }
      }
      persistSave();
    } else if (hitAny) {
      audio.playHitCreature();
      trauma = Math.min(0.32, trauma + 0.14);
    }

    emitSnapshot();
    return true;
  }

  function claimQuest(questId: string): boolean {
    audio.unlock();
    const res = claimQuestReward(
      questId,
      progression,
      inventory,
      Array.from(discoveredRegions),
      combat.defeatedCount,
    );
    if (!res.ok || !res.quest) return false;
    inventory = res.nextInv;
    if (res.leveledUp) {
      combat.hp = combat.maxHp;
      combat.stamina = combat.maxStamina;
      audio.playLevelUp();
      spawnBurst(playerX, playerY + 1.0, playerZ, '#ffd659', 30);
      pushEvent(
        'levelup',
        `Missão concluída! Nível ${progression.level} (+${res.levelsGained} Ponto)`,
      );
    } else {
      audio.playQuestComplete();
      pushEvent(
        'quest',
        `${res.quest.title}: +${res.quest.rewardXp} XP · +${res.quest.rewardCoins} moedas`,
      );
    }
    persistSave();
    emitSnapshot();
    return true;
  }

  function buyUpgrade(upgradeId: UpgradeId, method: 'point' | 'coins'): boolean {
    audio.unlock();
    if (!applyUpgrade(progression, upgradeId, method)) return false;
    applyDerivedStatsToCombat(true);
    audio.playUnlock();
    spawnBurst(playerX, playerY + 0.9, playerZ, UPGRADE_DEFS[upgradeId].accentColor, 20);
    pushEvent(
      'upgrade',
      `${UPGRADE_DEFS[upgradeId].label} nível ${progression.upgrades[upgradeId]}!`,
    );
    persistSave();
    emitSnapshot();
    return true;
  }

  function hideAllMountRigs(): void {
    (['terra', 'agua', 'ceu'] as MountEnv[]).forEach((env) => {
      mountRigs[env].root.visible = false;
    });
  }

  function activateMountEnv(nextEnv: MountEnv, playSwitchSound: boolean): void {
    activeMountEnv = nextEnv;
    const variantId = mounts.selected[nextEnv];
    const def = MOUNT_VARIANTS[variantId];
    hideAllMountRigs();
    const rig = mountRigs[nextEnv];
    applyMountVariantVisual(rig, variantId);
    rig.root.visible = true;
    spawnBurst(playerX, playerY + 0.9, playerZ, def.accentColor, 18);
    if (playSwitchSound) {
      audio.playMountSwitch();
    } else {
      audio.playMountSummon();
    }
  }

  function toggleMount(preferredEnv?: MountEnv): boolean {
    if (screen !== 'playing') return false;
    audio.unlock();
    if (isMounted && (!preferredEnv || preferredEnv === activeMountEnv)) {
      // Desmontar com segurança: se estiver no alto fora de ilha flutuante, desce para o chão/água
      isMounted = false;
      activeMountEnv = null;
      verticalInput = 0;
      hideAllMountRigs();
      const skyY = getSkyIslandSupportY(playerX, playerY, playerZ);
      const groundH = island.groundHeightAt(playerX, playerZ);
      if (skyY !== null) {
        playerY = skyY;
      } else {
        // Se estiver em alto-mar ao desmontar, traz suavemente para a borda da praia mais próxima
        if (groundH < island.waterLevel - 0.15) {
          const dist = Math.hypot(playerX, playerZ) || 1;
          playerX = (playerX / dist) * Math.min(dist, 34);
          playerZ = (playerZ / dist) * Math.min(dist, 34);
        }
        playerY = Math.max(island.groundHeightAt(playerX, playerZ), island.waterLevel);
      }
      audio.playUiClick();
      spawnBurst(playerX, playerY + 0.8, playerZ, '#e9f7ff', 10);
      emitSnapshot();
      return true;
    }

    const groundH = island.groundHeightAt(playerX, playerZ);
    const skyY = getSkyIslandSupportY(playerX, playerY, playerZ);
    const targetEnv =
      preferredEnv ??
      (skyY !== null
        ? 'terra'
        : resolveMountEnvForPosition(groundH, playerY, island.waterLevel, false));

    isMounted = true;
    activateMountEnv(targetEnv, false);
    if (targetEnv === 'ceu') {
      const floorY = skyY ?? Math.max(groundH, island.waterLevel);
      playerY = Math.max(playerY, floorY + 2.8);
    } else if (targetEnv === 'agua') {
      playerY = island.waterLevel;
    } else {
      playerY = skyY ?? Math.max(groundH, island.waterLevel);
    }
    const def = MOUNT_VARIANTS[mounts.selected[targetEnv]];
    pushEvent('mount', `Montaria: ${def.name} (${MOUNT_ENV_META[targetEnv].label})`);
    advanceTutorial('montaria');
    emitSnapshot();
    return true;
  }

  function setVerticalInput(dir: -1 | 0 | 1): void {
    verticalInput = dir;
    if (dir === 1 && screen === 'playing' && isMounted && activeMountEnv !== 'ceu') {
      activateMountEnv('ceu', true);
      const def = MOUNT_VARIANTS[mounts.selected.ceu];
      pushEvent('mount', `Voando com ${def.name}!`);
      emitSnapshot();
    }
  }

  function selectOrUnlockMount(variantId: MountVariantId): boolean {
    audio.unlock();
    const def = MOUNT_VARIANTS[variantId];
    const alreadyUnlocked = mounts.unlocked.includes(variantId);
    const res = unlockMountVariant(mounts, variantId, progression.coins);
    if (!res.ok) {
      audio.playUiClick();
      pushEvent('locked', `Faltam ${def.priceCoins - progression.coins} moedas para ${def.name}`);
      emitSnapshot();
      return false;
    }
    progression.coins = res.remainingCoins;
    applyMountVariantVisual(mountRigs[def.env], variantId);

    if (isMounted) {
      activateMountEnv(def.env, alreadyUnlocked);
      if (def.env === 'ceu') {
        const floorY = getSkyIslandSupportY(playerX, playerY, playerZ) ?? Math.max(island.groundHeightAt(playerX, playerZ), island.waterLevel);
        playerY = Math.max(playerY, floorY + 2.8);
      }
    } else {
      isMounted = true;
      activateMountEnv(def.env, false);
      if (def.env === 'ceu') {
        const floorY = getSkyIslandSupportY(playerX, playerY, playerZ) ?? Math.max(island.groundHeightAt(playerX, playerZ), island.waterLevel);
        playerY = Math.max(playerY, floorY + 2.8);
      }
    }

    if (!alreadyUnlocked) {
      audio.playUnlock();
      spawnBurst(playerX, playerY + 1.0, playerZ, def.accentColor, 26);
      pushEvent('mount', `Nova montaria desbloqueada: ${def.name}!`);
    } else {
      pushEvent('mount', `Montaria equipada: ${def.name}`);
    }

    persistSave();
    emitSnapshot();
    return true;
  }

  function triggerDodge(): boolean {
    if (screen !== 'playing') return false;
    audio.unlock();

    let inputX = joystickX;
    let inputZ = joystickY;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) inputZ -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) inputZ += 1;

    let dirX = Math.sin(playerYaw);
    let dirZ = Math.cos(playerYaw);
    if (Math.hypot(inputX, inputZ) > 0.08) {
      const sinY = Math.sin(cameraYaw);
      const cosY = Math.cos(cameraYaw);
      dirX = inputX * cosY + inputZ * sinY;
      dirZ = -inputX * sinY + inputZ * cosY;
    }

    if (!startPlayerDodge(combat, dirX, dirZ)) return false;
    playerYaw = Math.atan2(combat.dodgeDirX, combat.dodgeDirZ);
    audio.playDodge();
    squashX = 0.84;
    squashY = 1.18;
    spawnBurst(playerX, playerY + 0.1, playerZ, '#e9f7ff', 10);
    advanceTutorial('combate');
    emitSnapshot();
    return true;
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    const tag = (e.target as HTMLElement | null)?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable;
    if (!isTyping && !e.repeat) {
      const digitMatch = /^(?:Digit|Numpad)([0-9])$/.exec(code);
      if (digitMatch) {
        const nextLevel = pipeline.setLevel(Number(digitMatch[1]));
        syncGraphicsLevel(nextLevel);
        emitSnapshot();
        console.info(`[World Tales] LEVEL = ${nextLevel}`);
        return;
      }
    }
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      if (screen === 'playing') e.preventDefault();
    }
    if (e.repeat) {
      keys.add(code);
      return;
    }
    keys.add(code);
    if (screen === 'playing') {
      if (code === 'KeyE' || code === 'Space') {
        triggerAction();
      } else if (code === 'KeyJ' || code === 'KeyF') {
        triggerAttack();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') {
        triggerDodge();
      } else if (code === 'KeyV') {
        toggleMount();
      } else if (code === 'KeyR') {
        setVerticalInput(1);
      } else if (code === 'KeyC') {
        setVerticalInput(-1);
      }
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    if (e.code === 'KeyR' && verticalInput === 1) verticalInput = 0;
    if (e.code === 'KeyC' && verticalInput === -1) verticalInput = 0;
  };
  const clearHeldInputs = () => {
    keys.clear();
    joystickX = 0;
    joystickY = 0;
    verticalInput = 0;
    draggingCamera = false;
    dragPointerId = -1;
  };
  const onVisibility = () => {
    if (document.hidden) clearHeldInputs();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearHeldInputs);
  document.addEventListener('visibilitychange', onVisibility);

  const onPointerDown = (e: PointerEvent) => {
    if (screen !== 'playing') return;
    audio.unlock();
    draggingCamera = true;
    dragPointerId = e.pointerId;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    renderer.domElement.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!draggingCamera || e.pointerId !== dragPointerId) return;
    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    cameraYaw -= dx * 0.0055;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.004, 0.16, 0.85);
  };
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === dragPointerId) {
      draggingCamera = false;
      dragPointerId = -1;
    }
  };
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', onPointerUp);

  const resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      pipeline.resize(w, h, renderer.getPixelRatio());
    }
  });
  resizeObserver.observe(mountEl);

  const WEATHER_ORDER: WeatherKind[] = ['sol', 'brisa', 'nevoa', 'garoa'];
  const WEATHER_SHORT: Record<WeatherKind, string> = {
    sol: 'Sol',
    brisa: 'Brisa',
    nevoa: 'Névoa',
    garoa: 'Garoa',
  };
  let weatherIdx = 0;
  let weatherTimer = 0;
  let smoothSunMult = 1.0;
  let smoothFogMult = 1.0;
  let smoothWindMult = 1.0;
  let smoothTintStrength = 0.0;
  let smoothRainOpacity = 0.0;
  const _weatherFogTint = new THREE.Color('#c8ecfa');

  function applyDayNightLighting(t: number): void {
    const kf = sampleLightingKeyframe(t);
    const weather = WEATHER_ORDER[weatherIdx];
    const wMeta = WEATHER_META[weather];
    _weatherFogTint.set(wMeta.fogTint);

    smoothSunMult += (wMeta.sunMult - smoothSunMult) * 0.04;
    smoothFogMult += (wMeta.fogMult - smoothFogMult) * 0.04;
    smoothWindMult += (wMeta.windMult - smoothWindMult) * 0.04;
    smoothTintStrength += (wMeta.tintStrength - smoothTintStrength) * 0.04;
    smoothRainOpacity += ((weather === 'garoa' ? 0.58 : 0.0) - smoothRainOpacity) * 0.05;

    skyUniforms.topColor.value.set(kf.skyTop).lerp(_weatherFogTint, smoothTintStrength * 0.32);
    skyUniforms.horizonColor.value.set(kf.skyHorizon).lerp(_weatherFogTint, smoothTintStrength * 0.45);
    skyUniforms.sunColor.value.set(kf.sunColor);

    fog.color.set(kf.fogColor).lerp(_weatherFogTint, smoothTintStrength);
    if (pipeline.getLevel() >= 1) {
      fog.near = 140 * smoothFogMult;
      fog.far = 2900 * smoothFogMult;
    } else {
      fog.near = 42 * smoothFogMult;
      fog.far = 185 * smoothFogMult;
    }
    (scene.background as THREE.Color).copy(fog.color);

    hemiLight.color.set(kf.hemiSky);
    hemiLight.groundColor.set(kf.hemiGround);
    hemiLight.intensity = kf.hemiIntensity;

    const sunAngle = (t - 0.25) * Math.PI * 2;
    const elev = Math.sin(sunAngle);
    const sx = Math.cos(sunAngle) * 52;
    const sy = Math.max(8, Math.abs(elev) * 48 + 6);
    const sz = Math.sin(sunAngle * 0.5 + 0.6) * 32 + 20;
    sunLight.position.set(playerX + sx, sy, playerZ + sz);
    sunLight.target.position.set(playerX, playerY, playerZ);
    sunLight.color.set(kf.sunColor);
    sunLight.intensity = kf.sunIntensity * smoothSunMult;

    rimLight.position.set(playerX - sx * 0.55, sy * 0.65 + 10, playerZ - sz * 0.55);
    rimLight.intensity = 0.5 + (1 - kf.ambientStars) * 0.24;

    _vec3C.set(sx, elev > -0.05 ? Math.max(0.1, elev) * 40 : 18, sz).normalize();
    skyUniforms.sunDir.value.copy(_vec3C);

    const nightFactor = kf.ambientStars;
    starMat.opacity = nightFactor * (weather === 'garoa' ? 0.22 : 1.0);
    currentExposure = kf.exposure;
    skyUniforms.uExposure.value = kf.exposure;
    renderer.toneMappingExposure = kf.exposure;

    if (hero.lanternLight) {
      hero.lanternLight.intensity = 0.65 + nightFactor * 2.25;
    }
    campfire.light.intensity = 1.55 + nightFactor * 2.3 + Math.sin(animTime * 9.5) * 0.28;
    moteMat.opacity = weather === 'garoa' ? 0.14 : 0.48 + nightFactor * 0.42;
    moteMat.color.set(nightFactor > 0.3 ? '#b9ffe8' : weather === 'brisa' ? '#ffe099' : '#fff0b3');
    rainMat.opacity = smoothRainOpacity;
    waterMat.color.set(
      _colorC
        .set(ART_PALETTE.waterShallow)
        .lerp(_colorA.set('#1f4f6e'), nightFactor * 0.55)
        .lerp(_weatherFogTint, smoothTintStrength * 0.2),
    );
    audio.setClimate(nightFactor > 0.35, weather === 'garoa', smoothWindMult);
  }

  let level1Bundle: Level1Bundle | null = null;
  let level2Lib: Level2PbrLibrary | null = null;
  let level2Binding: { restore: () => void; dispose: () => void } | null = null;
  let level2Active = false;
  let turnaroundScene: THREE.Scene | null = null;
  let turnaroundCraftFlat: THREE.Group | null = null;
  let turnaroundCraftPbr: THREE.Group | null = null;
  let turnaroundCam: THREE.PerspectiveCamera | null = null;
  let turnaroundActive = false;

  function ensureLevel1Bundle(): Level1Bundle {
    if (!level1Bundle) {
      level1Bundle = createLevel1Bundle(island);
      scene.add(level1Bundle.root);
      hero.root.add(level1Bundle.heroDetails);
    }
    return level1Bundle;
  }

  function ensureLevel2Applied(): void {
    const b = ensureLevel1Bundle();
    if (!level2Lib) {
      level2Lib = createLevel2PbrLibrary(maxAnisotropy);
    }
    if (!level2Binding) {
      level2Binding = applyLevel2MaterialsToBundle(b, level2Lib);
      level2Active = true;
    } else if (!level2Active) {
      level2Binding.dispose();
      level2Binding = applyLevel2MaterialsToBundle(b, level2Lib);
      level2Active = true;
    }
  }

  function syncGraphicsLevel(level: number): void {
    const isL1Plus = level >= 1;
    const isL2Plus = level >= 2;
    if (isL1Plus) {
      const b = ensureLevel1Bundle();
      b.root.visible = true;
      b.heroDetails.visible = true;
      level0SwapGroup.visible = false;
      camera.far = 3800;
      camera.updateProjectionMatrix();
      skyMesh.scale.setScalar(14);
      waterMesh.scale.setScalar(10);
      seaBed.scale.setScalar(10);
      waterMat.map = null;
      waterMat.needsUpdate = true;
      if (isL2Plus) {
        ensureLevel2Applied();
      } else if (level2Active && level2Binding) {
        level2Binding.restore();
        level2Active = false;
      }
    } else {
      if (level1Bundle) {
        if (level2Active && level2Binding) {
          level2Binding.restore();
          level2Active = false;
        }
        level1Bundle.root.visible = false;
        level1Bundle.heroDetails.visible = false;
      }
      level0SwapGroup.visible = true;
      camera.far = 280;
      camera.updateProjectionMatrix();
      skyMesh.scale.setScalar(1);
      waterMesh.scale.setScalar(1);
      seaBed.scale.setScalar(1);
      waterMat.map = foamTex;
      waterMat.needsUpdate = true;
    }
    applyDayNightLighting(timeOfDay);
  }

  syncGraphicsLevel(pipeline.getLevel());
  if (screen === 'title') {
    camera.position.set(17, 13, 27);
    camera.lookAt(-2, 1.5, -2);
  } else {
    camera.position.set(playerX, playerY + 5.2, playerZ + 12.6);
    camera.lookAt(playerX, playerY + 2.0, playerZ - 3.5);
  }

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }
  pipeline.render(scene, camera, currentExposure);

  let frameId = 0;
  let lastTs = performance.now();

  function afterDraw(cb: () => void): void {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function updateSimulation(dt: number): void {
    animTime += dt;

    foamTex.offset.x = (animTime * 0.025) % 1;
    foamTex.offset.y = (animTime * 0.018) % 1;
    cloudsGroup.rotation.y += dt * 0.011;

    if (floatingCrystal) {
      floatingCrystal.position.y = 4.2 + Math.sin(animTime * 1.8) * 0.25;
      floatingCrystal.rotation.y += dt * 0.7;
    }
    if (level1Bundle && level1Bundle.root.visible) {
      level1Bundle.shrine.floatingCrystal.position.y = 3.15 + Math.sin(animTime * 1.8) * 0.24;
      level1Bundle.shrine.floatingCrystal.rotation.y += dt * 0.7;
      level1Bundle.campfire.flame.scale.set(
        0.82 + Math.sin(animTime * 12) * 0.08,
        1.4 + Math.cos(animTime * 15) * 0.16,
        0.82 + Math.sin(animTime * 11 + 1) * 0.08,
      );
      level1Bundle.campfire.light.intensity = campfire.light.intensity;
      level1Bundle.skyCraft.position.y = 22.5 + Math.sin(animTime * 0.65) * 0.9;
      level1Bundle.skyCraft.rotation.z = -0.18 + Math.sin(animTime * 0.5) * 0.04;
      for (let i = 0; i < level1Bundle.treeSwayTargets.length; i++) {
        const t = level1Bundle.treeSwayTargets[i];
        t.obj.rotation.z = Math.sin(animTime * 1.3 + t.phase) * 0.025 * smoothWindMult;
      }
    }
    beacon.orb.position.y = 6.65 + Math.sin(animTime * 1.4) * 0.22;
    beacon.orb.rotation.y += dt * 0.55;

    // Pulsa os selos dos portões trancados e gira a Chave Solar
    gateMeshes.forEach((gm, id) => {
      if (!unlockedGates.has(id)) {
        gm.seal.rotation.z += dt * 0.55;
        const m = gm.barrier.material as THREE.MeshBasicMaterial;
        m.opacity = 0.3 + Math.sin(animTime * 2.8) * 0.08;
      }
    });
    keyMeshes.forEach((km) => {
      if (km.keyMesh.visible) {
        km.keyMesh.rotation.y += dt * 1.3;
        km.keyMesh.position.y = 1.65 + Math.sin(animTime * 2.4) * 0.14;
        km.ring.scale.setScalar(1 + Math.sin(animTime * 3.5) * 0.08);
      }
    });

    campfire.flame.scale.set(
      1 + Math.sin(animTime * 11) * 0.08,
      1 + Math.cos(animTime * 13) * 0.14,
      1 + Math.sin(animTime * 10) * 0.08,
    );

    for (let i = 0; i < treeSwayTargets.length; i++) {
      const t = treeSwayTargets[i];
      t.obj.rotation.z = Math.sin(animTime * (1.25 * smoothWindMult) + t.phase) * (0.02 * smoothWindMult);
    }

    // Planagem suave das aves marinhas sobre a ilha
    for (let i = 0; i < ambientBirds.length; i++) {
      const b = ambientBirds[i];
      const ang = animTime * b.speed + b.phase;
      const bx = Math.cos(ang) * b.radius;
      const bz = Math.sin(ang) * b.radius - 8;
      const by = b.height + Math.sin(animTime * 0.9 + b.phase) * 1.4;
      b.group.position.set(bx, by, bz);
      b.group.rotation.y = -ang;
      const flap = Math.sin(animTime * 5.2 + b.phase * 2.1) * 0.45;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    // Partículas de garoa ao redor do jogador quando o clima muda
    if (smoothRainOpacity > 0.02) {
      rainPoints.position.set(playerX, playerY - 2, playerZ);
      const rp = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        let ry = rp.getY(i) - dt * 16.5;
        if (ry < 0) ry = 24;
        rp.setY(i, ry);
      }
      rp.needsUpdate = true;
    }

    // Ciclo suave de clima próprio da ilha (~52s por transição)
    if (screen === 'playing') {
      weatherTimer += dt;
      if (weatherTimer >= 52) {
        weatherTimer = 0;
        weatherIdx = (weatherIdx + 1) % WEATHER_ORDER.length;
        emitSnapshot();
      }
    }

    const mp = moteGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < moteCount; i++) {
      mp.setY(i, mp.getY(i) + Math.sin(animTime * 1.2 + moteSeeds[i]) * dt * 0.18);
    }
    mp.needsUpdate = true;

    let anyBurst = false;
    for (let i = 0; i < BURST_POOL_SIZE; i++) {
      if (!burstActive[i]) continue;
      anyBurst = true;
      burstLife[i] -= dt;
      if (burstLife[i] <= 0) {
        burstActive[i] = 0;
        _mat4.makeScale(0, 0, 0);
        burstInst.setMatrixAt(i, _mat4);
        continue;
      }
      burstVel[i].y -= 9.5 * dt;
      burstPos[i].addScaledVector(burstVel[i], dt);
      const s = Math.max(0.01, burstLife[i] * 1.8);
      _euler.set(animTime * 5 + i, animTime * 4, 0);
      _quat.setFromEuler(_euler);
      _vec3B.set(s, s, s);
      _mat4.compose(burstPos[i], _quat, _vec3B);
      burstInst.setMatrixAt(i, _mat4);
    }
    if (anyBurst) burstInst.instanceMatrix.needsUpdate = true;

    if (screen === 'playing') {
      timeOfDay = advanceTimeOfDay(timeOfDay, dt);
      elapsedPlaySeconds += dt;
    } else if (screen === 'title') {
      timeOfDay = advanceTimeOfDay(timeOfDay, dt * 0.18);
    }
    applyDayNightLighting(timeOfDay);

    if (screen === 'playing') {
      const respawned = tickNodeRespawns(island.nodes, dt);
      for (let i = 0; i < respawned.length; i++) {
        const md = nodeMeshes.get(respawned[i]);
        if (md) md.group.visible = true;
      }
    }

    const nearbyTarget =
      screen === 'playing' ? findCombinedInteractTarget() : null;

    // Anima os fragmentos da história (NPCs, bilhetes e ruínas)
    STORY_FRAGMENTS.forEach((frag, idx) => {
      const rig = storyRigs.get(frag.id);
      if (!rig) return;
      const isRead = story.discoveredIds.includes(frag.id);
      rig.beacon.visible = !isRead;
      if (!isRead) {
        rig.beacon.rotation.y += dt * 1.6;
        rig.beacon.position.y = (frag.kind === 'bilhete' ? 1.78 : 2.5) + Math.sin(animTime * 2.8 + idx) * 0.14;
      }
      const ringMat = rig.ring.material as THREE.MeshBasicMaterial;
      const isFocused = nearbyTarget?.kind === 'story' && nearbyTarget.fragmentId === frag.id;
      ringMat.opacity = isFocused ? 0.92 : isRead ? 0.22 : 0.5 + Math.sin(animTime * 3 + idx) * 0.18;
      rig.ring.scale.setScalar(isFocused ? 1.15 : 1.0);
      if (frag.kind === 'npc') {
        rig.body.position.y = Math.sin(animTime * 2.0 + idx) * 0.04;
      }
    });

    island.nodes.forEach((node) => {
      const md = nodeMeshes.get(node.id);
      if (!md || !node.available) return;
      const isFocused = nearbyTarget?.kind === 'resource' && nearbyTarget.nodeId === node.id;
      if (node.type === 'cristal_bruma' || node.type === 'flor_solar') {
        md.visual.position.y = Math.sin(animTime * 2.2 + md.phase) * 0.08;
      }
      if (node.type === 'cristal_bruma') md.visual.rotation.y += dt * 0.65;
      if (md.ring) {
        md.ring.scale.setScalar(isFocused ? 1.18 + Math.sin(animTime * 5) * 0.06 : 0.96);
        (md.ring.material as THREE.MeshBasicMaterial).opacity = isFocused ? 0.85 : 0.3;
      }
    });

    let moveSpeedNorm = 0;
    if (screen === 'playing') {
      tickPlayerCombat(combat, dt, derivedStats.staminaRegenPerSec);

      // Atualização de voo vertical quando montado (R / C ou botões Subir / Descer)
      const climbHeld = verticalInput === 1 || keys.has('KeyR');
      const descendHeld = verticalInput === -1 || keys.has('KeyC');
      if (isMounted) {
        if (climbHeld) {
          if (activeMountEnv !== 'ceu') {
            activateMountEnv('ceu', true);
            pushEvent('mount', `Voando com ${MOUNT_VARIANTS[mounts.selected.ceu].name}!`);
          }
          playerY = Math.min(MAX_FLIGHT_ALTITUDE, playerY + FLIGHT_CLIMB_SPEED * dt);
        } else if (descendHeld && activeMountEnv === 'ceu') {
          const groundH = island.groundHeightAt(playerX, playerZ);
          const skyY = getSkyIslandSupportY(playerX, playerY, playerZ);
          const floorY = skyY !== null ? skyY : Math.max(groundH, island.waterLevel);
          playerY = Math.max(floorY, playerY - FLIGHT_CLIMB_SPEED * dt);
          if (playerY <= floorY + 0.15) {
            const landEnv = skyY !== null ? 'terra' : resolveMountEnvForPosition(groundH, playerY, island.waterLevel, false);
            if (landEnv !== activeMountEnv) {
              activateMountEnv(landEnv, true);
              pushEvent('mount', `Transição: ${MOUNT_VARIANTS[mounts.selected[landEnv]].name}`);
            }
          }
        }
      }

      if (combat.dodgeTimer > 0 && !isMounted) {
        const step = DODGE_SPEED * dt;
        const nextPos = resolvePlayerMovement(
          playerX,
          playerZ,
          playerX + combat.dodgeDirX * step,
          playerZ + combat.dodgeDirZ * step,
          PLAYER_RADIUS,
          island.obstacles,
          island.gates,
          unlockedGates,
        );
        playerX = nextPos.x;
        playerZ = nextPos.z;
        moveSpeedNorm = 1;
      } else {
        let inputX = joystickX;
        let inputZ = joystickY;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) inputZ -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) inputZ += 1;

        const mag = Math.hypot(inputX, inputZ);
        if (mag > 0.05) {
          const clamped = Math.min(1, mag);
          const nx = inputX / mag;
          const nz = inputZ / mag;

          const sinY = Math.sin(cameraYaw);
          const cosY = Math.cos(cameraYaw);
          const worldDirX = nx * cosY + nz * sinY;
          const worldDirZ = -nx * sinY + nz * cosY;

          const activeSpeed =
            isMounted && activeMountEnv
              ? MOUNT_VARIANTS[mounts.selected[activeMountEnv]].speed
              : derivedStats.moveSpeed;
          const step = activeSpeed * clamped * dt;

          let stepMoved = 0;
          if (isMounted && (activeMountEnv === 'agua' || activeMountEnv === 'ceu')) {
            let nextX = playerX + worldDirX * step;
            let nextZ = playerZ + worldDirZ * step;
            const distFromOrigin = Math.hypot(nextX, nextZ);
            if (distFromOrigin > OCEAN_SWIM_RADIUS) {
              nextX = (nextX / distFromOrigin) * OCEAN_SWIM_RADIUS;
              nextZ = (nextZ / distFromOrigin) * OCEAN_SWIM_RADIUS;
            }
            stepMoved = Math.hypot(nextX - playerX, nextZ - playerZ);
            playerX = nextX;
            playerZ = nextZ;
            moveSpeedNorm = Math.min(1, stepMoved / (activeSpeed * dt + 0.0001));
          } else {
            const nextPos = resolvePlayerMovement(
              playerX,
              playerZ,
              playerX + worldDirX * step,
              playerZ + worldDirZ * step,
              PLAYER_RADIUS,
              island.obstacles,
              island.gates,
              unlockedGates,
            );
            stepMoved = Math.hypot(nextPos.x - playerX, nextPos.z - playerZ);
            playerX = nextPos.x;
            playerZ = nextPos.z;
            moveSpeedNorm = Math.min(1, stepMoved / (activeSpeed * dt + 0.0001));

            if (!isMounted) {
              footstepDist += stepMoved;
              if (footstepDist > 1.8) {
                footstepDist = 0;
                audio.playFootstep(playerY < 0.85);
              }
            }
          }
          if (!tutorial.dismissed && !tutorial.completedSteps.includes('mover')) {
            tutorialWalkedDist += stepMoved;
            if (tutorialWalkedDist >= 3.5) {
              advanceTutorial('mover');
            }
          }

          const targetYaw = Math.atan2(worldDirX, worldDirZ);
          let diff = targetYaw - playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerYaw += diff * (1 - Math.exp(-12 * dt));
        }
      }

      // Transição automática suave entre Terra (Cervo) e Água (Tartaruga) ao caminhar para dentro/fora do mar
      if (isMounted && activeMountEnv && activeMountEnv !== 'ceu') {
        const groundH = island.groundHeightAt(playerX, playerZ);
        const skyY = getSkyIslandSupportY(playerX, playerY, playerZ);
        const resolvedEnv =
          skyY !== null
            ? 'terra'
            : resolveMountEnvForPosition(groundH, playerY, island.waterLevel, false);
        if (resolvedEnv !== activeMountEnv && resolvedEnv !== 'ceu') {
          activateMountEnv(resolvedEnv, true);
          pushEvent('mount', `Transição: ${MOUNT_VARIANTS[mounts.selected[resolvedEnv]].name}`);
        }
      }

      // Descoberta de região
      const currentRegion = island.getRegionAt(playerX, playerZ);
      if (currentRegion !== lastRegion) {
        lastRegion = currentRegion;
        if (!discoveredRegions.has(currentRegion)) {
          discoveredRegions.add(currentRegion);
          const leveled = rewardXpAndCoins(XP_REWARDS.regionDiscover, 10);
          if (!leveled) {
            pushEvent(
              'region',
              `Nova área: ${REGION_META[currentRegion].label}! +${XP_REWARDS.regionDiscover} XP`,
            );
          }
          persistSave();
        }
      }

      // Atualiza criaturas amigáveis e investidas com aviso visual
      for (let i = 0; i < creatures.length; i++) {
        const c = creatures[i];
        const prevX = c.x;
        const prevZ = c.z;
        const sameRegion = currentRegion === c.region;
        const aiRes = stepCreatureAi(c, playerX, playerZ, sameRegion, dt, aiRng);

        if (c.phase !== 'defeated') {
          const clampedPos = resolvePlayerMovement(
            prevX,
            prevZ,
            c.x,
            c.z,
            0.55,
            island.obstacles,
            island.gates,
            unlockedGates,
          );
          c.x = clampedPos.x;
          c.z = clampedPos.z;
          c.y = THREE.MathUtils.damp(c.y, island.groundHeightAt(c.x, c.z), 12, dt);

          if (aiRes.wantLungeHit) {
            const hitResult = applyDamageToPlayer(combat, aiRes.damage);
            if (hitResult.applied) {
              audio.playPlayerBump();
              trauma = Math.min(0.45, trauma + 0.25);
              squashX = 1.24;
              squashY = 0.78;
              if (hitResult.rested) {
                isMounted = false;
                activeMountEnv = null;
                verticalInput = 0;
                hideAllMountRigs();
                playerX = island.spawn.x;
                playerZ = island.spawn.z;
                playerY = island.groundHeightAt(playerX, playerZ);
                spawnBurst(playerX, playerY + 0.8, playerZ, '#9ae6b4', 20);
                pushEvent('rest', 'Você descansou no Bosque e recuperou a energia!');
              } else {
                const kx = playerX - c.x;
                const kz = playerZ - c.z;
                const kLen = Math.hypot(kx, kz) || 1;
                const pushed = resolvePlayerMovement(
                  playerX,
                  playerZ,
                  playerX + (kx / kLen) * 1.4,
                  playerZ + (kz / kLen) * 1.4,
                  PLAYER_RADIUS,
                  island.obstacles,
                  island.gates,
                  unlockedGates,
                );
                playerX = pushed.x;
                playerZ = pushed.z;
                spawnBurst(playerX, playerY + 0.7, playerZ, '#ffd2a6', 10);
              }
            }
          }
        }
      }
    }

    // Atualiza visual das criaturas (flutuação, aviso de investida, flash e barra de vida)
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      const rig = creatureRigs.get(c.id);
      if (!rig) continue;
      if (c.phase === 'defeated') {
        rig.root.visible = false;
        continue;
      }
      rig.root.visible = true;
      rig.root.position.set(c.x, c.y, c.z);
      rig.root.rotation.y = c.yaw;

      const isWindup = c.phase === 'windup';
      const bobSpeed = c.kind === 'espirito_sol' ? 2.5 : c.kind === 'bolha_mare' ? 2.8 : 4.2;
      const bobAmp = c.kind === 'gota_brisa' ? (c.phase === 'alert' ? 0.24 : 0.14) : 0.16;
      const bob = Math.abs(Math.sin(animTime * bobSpeed + c.bobPhase)) * bobAmp;
      rig.body.position.y = bob;
      const puff = isWindup ? 1.16 + Math.sin(animTime * 22) * 0.06 : 1.0;
      const squash = c.kind === 'gota_brisa' ? 1 + Math.sin(animTime * bobSpeed * 2 + c.bobPhase) * 0.07 : 1;
      rig.body.scale.set(puff * squash, puff / squash, puff * squash);
      if (rig.halo) {
        rig.halo.rotation.y += dt * (isWindup ? 5.5 : 1.8);
      }

      const ringMat = rig.telegraphRing.material as THREE.MeshBasicMaterial;
      if (isWindup) {
        ringMat.opacity = 0.55 + Math.sin(animTime * 26) * 0.25;
        rig.telegraphRing.scale.setScalar(1.0 + Math.sin(animTime * 20) * 0.1);
      } else {
        ringMat.opacity = 0;
      }

      const baseEmissive = creatureBaseEmissive.get(c.id);
      if (c.hitFlashTimer > 0) {
        rig.bodyMat.emissive.set('#ffffff');
        rig.bodyMat.emissiveIntensity = 0.85;
      } else if (isWindup) {
        rig.bodyMat.emissive.set('#ff6b4a');
        rig.bodyMat.emissiveIntensity = 0.5;
      } else if (baseEmissive) {
        rig.bodyMat.emissive.copy(baseEmissive);
        rig.bodyMat.emissiveIntensity = c.kind === 'espirito_sol' ? 0.45 : 0.2;
      }

      const distToHero = Math.hypot(c.x - playerX, c.z - playerZ);
      const showHp = screen === 'playing' && (c.hp < c.maxHp || distToHero < 9.5);
      rig.hpBarGroup.visible = showHp;
      if (showHp) {
        rig.hpBarGroup.quaternion.copy(camera.quaternion);
        rig.hpFill.scale.x = Math.max(0.001, c.hp / c.maxHp);
      }
    }

    const targetGroundY = island.groundHeightAt(playerX, playerZ);
    const skySupportY = getSkyIslandSupportY(playerX, playerY, playerZ);
    if (isMounted && activeMountEnv === 'ceu') {
      const floorY = skySupportY !== null ? skySupportY : Math.max(targetGroundY, island.waterLevel);
      if (playerY < floorY) playerY = floorY;
    } else if (isMounted && activeMountEnv === 'agua') {
      playerY = THREE.MathUtils.damp(playerY, island.waterLevel, 12, dt);
    } else if (skySupportY !== null) {
      playerY = THREE.MathUtils.damp(playerY, skySupportY, 16, dt);
    } else {
      playerY = THREE.MathUtils.damp(playerY, targetGroundY, 16, dt);
    }

    squashX = THREE.MathUtils.damp(squashX, 1, 14, dt);
    squashY = THREE.MathUtils.damp(squashY, 1, 14, dt);
    trauma = Math.max(0, trauma - dt * 1.8);

    const activeRig = isMounted && activeMountEnv ? mountRigs[activeMountEnv] : null;
    if (activeRig && activeMountEnv) {
      const variantDef = MOUNT_VARIANTS[mounts.selected[activeMountEnv]];
      const bob =
        activeMountEnv === 'ceu'
          ? Math.sin(animTime * 3.2) * 0.22
          : activeMountEnv === 'agua'
            ? Math.sin(animTime * 2.6) * 0.08
            : moveSpeedNorm > 0.06
              ? Math.abs(Math.sin(mountCycle)) * 0.14
              : Math.sin(animTime * 2.0) * 0.03;
      mountCycle += dt * (activeMountEnv === 'ceu' ? 7.5 : activeMountEnv === 'agua' ? 4.8 : 9.5 * (0.4 + moveSpeedNorm));

      activeRig.root.position.set(playerX, playerY + bob, playerZ);
      activeRig.root.rotation.y = playerYaw;

      if (activeMountEnv === 'terra') {
        const trot = moveSpeedNorm > 0.06 ? Math.sin(mountCycle) * 0.62 * moveSpeedNorm : 0;
        if (activeRig.leftLimb) activeRig.leftLimb.rotation.x = trot;
        if (activeRig.rightLimb) activeRig.rightLimb.rotation.x = -trot;
        if (activeRig.leftBackLimb) activeRig.leftBackLimb.rotation.x = -trot;
        if (activeRig.rightBackLimb) activeRig.rightBackLimb.rotation.x = trot;
      } else if (activeMountEnv === 'agua') {
        const paddle = Math.sin(mountCycle) * 0.28;
        if (activeRig.leftLimb) activeRig.leftLimb.rotation.y = paddle;
        if (activeRig.rightLimb) activeRig.rightLimb.rotation.y = -paddle;
        if (activeRig.leftBackLimb) activeRig.leftBackLimb.rotation.y = -paddle * 0.7;
        if (activeRig.rightBackLimb) activeRig.rightBackLimb.rotation.y = paddle * 0.7;
      } else {
        const flap = Math.sin(mountCycle) * (0.38 + moveSpeedNorm * 0.22);
        if (activeRig.leftLimb) activeRig.leftLimb.rotation.z = flap;
        if (activeRig.rightLimb) activeRig.rightLimb.rotation.z = -flap;
      }

      if (variantDef.rarity === 'rara') {
        activeRig.rarityRing.rotation.z += dt * 1.4;
        const ringMat = activeRig.rarityRing.material as THREE.MeshBasicMaterial;
        ringMat.opacity = 0.45 + Math.sin(animTime * 4.2) * 0.22;
      }

      hero.root.position.set(playerX, playerY + bob + activeRig.riderSeatY, playerZ);
      hero.root.rotation.y = playerYaw;
      hero.body.scale.set(squashX, squashY, squashX);
      hero.body.rotation.x = activeMountEnv === 'ceu' ? 0.14 : 0.04;
      hero.leftLeg.rotation.x = -0.78;
      hero.rightLeg.rotation.x = -0.78;
      hero.leftArm.rotation.x = -0.5;
      if (combat.attackTimer <= 0) hero.rightArm.rotation.x = -0.5;
      hero.body.position.y = 0;
      hero.scarfTail.rotation.x = -0.55 - moveSpeedNorm * 0.4 + Math.sin(animTime * 5) * 0.12;
    } else {
      hero.root.position.set(playerX, playerY, playerZ);
      hero.root.rotation.y = playerYaw;
      hero.body.scale.set(squashX, squashY, squashX);
      hero.body.rotation.x = combat.dodgeTimer > 0 ? 0.48 : 0;

      if (moveSpeedNorm > 0.06) {
        walkCycle += dt * (6 + moveSpeedNorm * 7.5);
        const swing = Math.sin(walkCycle) * 0.65 * moveSpeedNorm;
        hero.leftLeg.rotation.x = swing;
        hero.rightLeg.rotation.x = -swing;
        hero.leftArm.rotation.x = -swing * 0.82;
        if (combat.attackTimer <= 0) {
          hero.rightArm.rotation.x = swing * 0.82;
        }
        hero.body.position.y = Math.abs(Math.sin(walkCycle)) * 0.1 * moveSpeedNorm;
        hero.scarfTail.rotation.x = -0.35 - moveSpeedNorm * 0.5 + Math.sin(walkCycle * 1.4) * 0.18;
      } else {
        hero.leftLeg.rotation.x = THREE.MathUtils.damp(hero.leftLeg.rotation.x, 0, 12, dt);
        hero.rightLeg.rotation.x = THREE.MathUtils.damp(hero.rightLeg.rotation.x, 0, 12, dt);
        hero.leftArm.rotation.x = THREE.MathUtils.damp(hero.leftArm.rotation.x, 0, 12, dt);
        if (combat.attackTimer <= 0) {
          hero.rightArm.rotation.x = THREE.MathUtils.damp(hero.rightArm.rotation.x, 0, 12, dt);
        }
        hero.body.position.y = Math.sin(animTime * 2.4) * 0.028;
        hero.scarfTail.rotation.x = -0.25 + Math.sin(animTime * 3.1) * 0.08;
      }
    }

    // Efeito visual do arco de vento ao atacar
    if (combat.attackTimer > 0) {
      const k = 1 - combat.attackTimer / 0.28;
      attackSlash.visible = true;
      attackSlash.rotation.z = -0.45 + k * 0.9;
      attackSlash.scale.setScalar(0.88 + k * 0.36);
      (attackSlash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - k) * 0.9);
      hero.rightArm.rotation.x = -1.6 + k * 2.6;
    } else {
      attackSlash.visible = false;
    }
    hero.lanternOrb.rotation.y += dt * 1.4;

    if (screen === 'title') {
      titleTourAngle += dt * 0.095;
      const tourR = 30.5;
      _vec3A.set(
        Math.sin(titleTourAngle) * tourR - 2,
        13.2 + Math.sin(animTime * 0.3) * 0.7,
        Math.cos(titleTourAngle) * tourR * 0.88 - 2,
      );
      camera.position.lerp(_vec3A, 1 - Math.exp(-2.8 * dt));
      camera.lookAt(-2, 1.5, -2);
    } else {
      const dist = isMounted ? (activeMountEnv === 'ceu' ? 16.5 : 14.5) : 12.6;
      const camX = playerX + Math.sin(cameraYaw) * Math.cos(cameraPitch) * dist;
      const camZ = playerZ + Math.cos(cameraYaw) * Math.cos(cameraPitch) * dist;
      const rawCamY = playerY + Math.sin(cameraPitch) * dist + (isMounted ? 3.2 : 2.4);
      const minCamY = island.groundHeightAt(camX, camZ) + 1.5;
      _vec3A.set(camX, Math.max(rawCamY, minCamY), camZ);
      camera.position.lerp(_vec3A, 1 - Math.exp(-7.5 * dt));

      const shake = trauma * trauma * 0.32;
      _vec3B.set(
        playerX + (simRng() - 0.5) * shake,
        playerY + (isMounted ? 2.6 : 2.0) + (simRng() - 0.5) * shake,
        playerZ - 1.6,
      );
      camera.lookAt(_vec3B);
    }

    snapshotTimer += dt;
    if (snapshotTimer >= 0.12) {
      snapshotTimer = 0;
      emitSnapshot(nearbyTarget);
    }

    if (screen === 'playing') {
      saveTimer += dt;
      if (saveTimer >= 8) {
        saveTimer = 0;
        persistSave();
      }
    }
  }

  function renderCurrentFrame(): void {
    pipeline.render(scene, camera, currentExposure);
  }

  function stepFixedFrames(count: number): void {
    const n = Math.max(0, Math.floor(count));
    for (let i = 0; i < n; i++) {
      if (screen !== 'paused') {
        updateSimulation(FIXED_DT);
        fixedStepCount += 1;
      }
    }
    emitSnapshot();
    renderCurrentFrame();
  }

  function tick(): void {
    if (disposed) return;
    const now = performance.now();
    const rawDt = Math.min(Math.max((now - lastTs) / 1000, 0), 0.1);
    lastTs = now;

    if (!frozen && screen !== 'paused') {
      simAccumulator += rawDt;
      let steps = 0;
      while (simAccumulator >= FIXED_DT && steps < 6) {
        updateSimulation(FIXED_DT);
        simAccumulator -= FIXED_DT;
        fixedStepCount += 1;
        steps += 1;
      }
      if (steps === 6) simAccumulator = 0;
    }

    renderCurrentFrame();
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  function resetSimulationStateDeterministic(): void {
    simRng = createSeededRng(SIM_RNG_SEED);
    aiRng = createSeededRng(31337);
    simAccumulator = 0;
    fixedStepCount = 0;
    animTime = 0;
    trauma = 0;
    titleTourAngle = 0.48;
    snapshotTimer = 0;
    saveTimer = 0;
    weatherIdx = 0;
    weatherTimer = 0;
    smoothSunMult = 1.0;
    smoothFogMult = 1.0;
    smoothWindMult = 1.0;
    smoothTintStrength = 0.0;
    smoothRainOpacity = 0.0;
    burstActive.fill(0);
    burstLife.fill(0);
    burstCursor = 0;
    _mat4.makeScale(0, 0, 0);
    for (let i = 0; i < BURST_POOL_SIZE; i++) burstInst.setMatrixAt(i, _mat4);
    burstInst.instanceMatrix.needsUpdate = true;
    clearHeldInputs();
  }

  const debugBridge = {
    getLevel: () => pipeline.getLevel(),
    setLevel: (n: number) => {
      const next = pipeline.setLevel(n);
      syncGraphicsLevel(next);
      renderCurrentFrame();
      emitSnapshot();
      return next;
    },
    getLevel1Stats: () => {
      if (!level1Bundle) return null;
      return {
        treeCount: level1Bundle.fjordWorld.treeCount,
        maxPeakMeters: Math.round(level1Bundle.fjordWorld.maxPeakMeters),
        dropletsSimulated: level1Bundle.fjordWorld.dropletsSimulated,
      };
    },
    setTurnaroundMode: (
      side: 'front' | 'side' | 'back' | 'three_quarter' | 'closeup' | 'far' | null,
    ) => {
      if (!side) {
        turnaroundActive = false;
        renderCurrentFrame();
        return;
      }
      if (!turnaroundScene) {
        turnaroundScene = new THREE.Scene();
        turnaroundScene.background = new THREE.Color('#dbe8f5');
        turnaroundScene.add(new THREE.HemisphereLight('#f2f8ff', '#6a7c8c', 1.25));
        const key = new THREE.DirectionalLight('#fff8eb', 2.0);
        key.position.set(22, 26, 20);
        turnaroundScene.add(key);
        const rim = new THREE.DirectionalLight('#a8d2ff', 1.0);
        rim.position.set(-24, 14, -18);
        turnaroundScene.add(rim);
        turnaroundCraftFlat = createMainSkyCraft();
        turnaroundScene.add(turnaroundCraftFlat);
        turnaroundCraftPbr = createMainSkyCraft();
        if (!level2Lib) level2Lib = createLevel2PbrLibrary(maxAnisotropy);
        const pbrMats = createCraftPbrMaterials(level2Lib);
        applyCraftPbr(turnaroundCraftPbr, pbrMats, (m, next) => {
          m.material = next;
        });
        turnaroundCraftPbr.visible = false;
        turnaroundScene.add(turnaroundCraftPbr);
        const floor = new THREE.Mesh(
          new THREE.CircleGeometry(28, 40),
          new THREE.MeshStandardMaterial({ color: '#c8d6e3', roughness: 0.95 }),
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -1.6;
        turnaroundScene.add(floor);
        turnaroundCam = new THREE.PerspectiveCamera(40, camera.aspect, 0.2, 260);
      }
      const usePbr = pipeline.getLevel() >= 2;
      if (turnaroundCraftFlat) turnaroundCraftFlat.visible = !usePbr;
      if (turnaroundCraftPbr) turnaroundCraftPbr.visible = usePbr;
      turnaroundActive = true;
      const cam = turnaroundCam!;
      cam.aspect = camera.aspect;
      cam.updateProjectionMatrix();
      if (side === 'front') {
        cam.position.set(0, 3.2, 24.5);
        cam.lookAt(0, 0.3, -0.5);
      } else if (side === 'back') {
        cam.position.set(0, 3.5, -24.5);
        cam.lookAt(0, 0.3, -0.5);
      } else if (side === 'side') {
        cam.position.set(26.5, 2.8, 0);
        cam.lookAt(0, 0.3, -0.5);
      } else if (side === 'closeup') {
        cam.position.set(8.6, 3.8, -5.8);
        cam.lookAt(1.6, 1.0, -5.2);
      } else if (side === 'far') {
        cam.position.set(42, 16, 36);
        cam.lookAt(0, 0.4, -0.5);
      } else {
        cam.position.set(17.5, 8.2, 17.5);
        cam.lookAt(0, 0.3, -0.5);
      }
      pipeline.render(turnaroundScene, cam, 1.0);
    },
    getStepCount: () => fixedStepCount,
    isFrozen: () => frozen,
    freeze: () => {
      frozen = true;
      simAccumulator = 0;
    },
    unfreeze: () => {
      frozen = false;
      lastTs = performance.now();
    },
    stepFrames: (count: number) => stepFixedFrames(count),
    setInput: (input: { keys?: string[]; joystickX?: number; joystickY?: number }) => {
      if (input.keys) {
        keys.clear();
        for (const k of input.keys) keys.add(k);
      }
      if (typeof input.joystickX === 'number') joystickX = Math.max(-1, Math.min(1, input.joystickX));
      if (typeof input.joystickY === 'number') joystickY = Math.max(-1, Math.min(1, input.joystickY));
    },
    triggerAttack,
    triggerDodge,
    triggerAction,
    startGame: () => {
      screen = 'playing';
      cameraYaw = 0;
      cameraPitch = 0.24;
      emitSnapshot();
    },
    resetForReplay: () => {
      turnaroundActive = false;
      resetSimulationStateDeterministic();
      handle.resetProgress();
      screen = 'playing';
      playerX = island.spawn.x;
      playerZ = island.spawn.z;
      playerY = island.groundHeightAt(playerX, playerZ);
      playerYaw = island.spawn.yaw;
      cameraYaw = 0;
      cameraPitch = 0.24;
      camera.position.set(playerX, playerY + 5.2, playerZ + 12.6);
      camera.lookAt(playerX, playerY + 2.0, playerZ - 3.5);
      applyDayNightLighting(timeOfDay);
      emitSnapshot();
      renderCurrentFrame();
    },
    getState: () => ({
      screen,
      level: pipeline.getLevel(),
      stepCount: fixedStepCount,
      frozen,
      playerX,
      playerY,
      playerZ,
      playerYaw,
      cameraYaw,
      cameraPitch,
      timeOfDay,
      animTime,
      defeatedCreatures: combat.defeatedCount,
      attackTimer: combat.attackTimer,
      creatureHps: creatures.map((c) => ({ id: c.id, hp: c.hp, x: c.x, z: c.z, phase: c.phase })),
    }),
    renderNow: () => {
      if (!turnaroundActive) renderCurrentFrame();
    },
  };
  (window as unknown as { __WORLD_TALES__?: typeof debugBridge }).__WORLD_TALES__ = debugBridge;

  emitSnapshot();
  if (isSoftwareGl) {
    afterDraw(tick);
  } else {
    frameId = requestAnimationFrame(tick);
  }

  const handle: IslandEngineHandle = {
    setScreen(next: GameScreen) {
      if (next === 'playing') {
        audio.unlock();
        audio.playUiClick();
        clearHeldInputs();
        if (screen === 'title') {
          cameraYaw = 0;
          cameraPitch = 0.24;
        }
      } else if (next === 'paused' || next === 'title') {
        clearHeldInputs();
        persistSave();
      }
      screen = next;
      emitSnapshot();
    },
    setJoystickVector(x: number, y: number) {
      joystickX = Math.max(-1, Math.min(1, x));
      joystickY = Math.max(-1, Math.min(1, y));
    },
    triggerAction,
    triggerAttack,
    triggerDodge,
    claimQuest,
    buyUpgrade,
    toggleMount,
    setVerticalInput,
    selectOrUnlockMount,
    dismissTutorial() {
      tutorial.dismissed = true;
      persistSave();
      emitSnapshot();
    },
    claimDailyRewardNow() {
      audio.unlock();
      const res = claimDailyReward(dailyReward, inventory);
      if (!res.ok || !res.reward) return false;
      inventory = res.nextInv;
      audio.playDailyClaim();
      spawnBurst(playerX, playerY + 1.0, playerZ, '#ffd659', 26);
      const leveled = rewardXpAndCoins(res.reward.xp, res.reward.coins);
      if (!leveled) {
        pushEvent(
          'daily',
          `Dia ${res.day}: +${res.reward.coins} moedas · +${res.reward.xp} XP!`,
          res.reward.resource?.id,
        );
      }
      persistSave();
      emitSnapshot();
      return true;
    },
    toggleMute() {
      audio.unlock();
      const next = audio.toggleMute();
      emitSnapshot();
      return next;
    },
    advanceToNextPhase() {
      audio.unlock();
      audio.playUiClick();
      const stops = [0.3, 0.5, 0.75, 0.94];
      const nextStop = stops.find((s) => s > timeOfDay + 0.04) ?? stops[0];
      timeOfDay = nextStop;
      applyDayNightLighting(timeOfDay);
      persistSave();
      emitSnapshot();
    },
    resetProgress() {
      audio.unlock();
      audio.playUiClick();
      resetSimulationStateDeterministic();
      const def = createDefaultSave();
      inventory = def.inventory;
      progression = createInitialProgression();
      mounts = createInitialMountState();
      tutorial = createInitialTutorialState();
      story = createInitialStoryState();
      dailyReward = createInitialDailyRewardState();
      tutorialWalkedDist = 0;
      isMounted = false;
      activeMountEnv = null;
      verticalInput = 0;
      hideAllMountRigs();
      (['terra', 'agua', 'ceu'] as MountEnv[]).forEach((env) => {
        applyMountVariantVisual(mountRigs[env], mounts.selected[env]);
      });
      applyDerivedStatsToCombat(false);
      unlockedGates.clear();
      discoveredRegions.clear();
      discoveredRegions.add('bosque');
      timeOfDay = def.timeOfDay;
      elapsedPlaySeconds = 0;
      lastEvent = null;
      combat.hp = combat.maxHp;
      combat.stamina = combat.maxStamina;
      combat.defeatedCount = 0;
      combat.attackTimer = 0;
      combat.attackCooldown = 0;
      combat.dodgeTimer = 0;
      combat.dodgeCooldown = 0;
      combat.invulnTimer = 0;
      playerX = island.spawn.x;
      playerZ = island.spawn.z;
      playerY = island.groundHeightAt(playerX, playerZ);
      playerYaw = island.spawn.yaw;
      cameraYaw = 0;
      cameraPitch = 0.24;

      island.nodes.forEach((n) => {
        n.available = true;
        n.respawnRemaining = 0;
        const md = nodeMeshes.get(n.id);
        if (md) md.group.visible = true;
      });
      gateMeshes.forEach((gm) => {
        gm.barrier.visible = true;
        gm.seal.visible = true;
      });
      keyMeshes.forEach((km) => {
        km.keyMesh.visible = true;
        km.ring.visible = true;
      });
      creatures.forEach((c) => {
        c.hp = c.maxHp;
        c.x = c.homeX;
        c.z = c.homeZ;
        c.y = island.groundHeightAt(c.homeX, c.homeZ);
        c.phase = 'idle';
        c.phaseTimer = 1.0;
        c.hitFlashTimer = 0;
        c.wanderTargetX = c.homeX;
        c.wanderTargetZ = c.homeZ;
        c.lungeDirX = 0;
        c.lungeDirZ = 0;
        c.yaw = 0;
        c.knockVx = 0;
        c.knockVz = 0;
        const rig = creatureRigs.get(c.id);
        if (rig) {
          rig.root.visible = true;
          rig.hpBarGroup.visible = false;
        }
      });

      persistSave();
      emitSnapshot();
    },
    getIslandDefinition: () => island,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldInputs);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      resizeObserver.disconnect();
      persistSave();
      audio.dispose();
      sharedMats.dispose();
      grainBump.dispose();
      foamTex.dispose();
      envTex.dispose();
      terrainGeo.dispose();
      terrainMat.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      seaBedGeo.dispose();
      seaBedMat.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      tuftGeo.dispose();
      tuftMat.dispose();
      flowerGeo.dispose();
      flowerMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      burstGeo.dispose();
      burstMat.dispose();
      stepStoneMat.dispose();
      cloudMat.dispose();
      distantMat.dispose();
      distantLushMat.dispose();
      distantRockMat.dispose();
      birdMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      level2Binding?.dispose();
      level2Lib?.dispose();
      level1Bundle?.dispose();
      turnaroundScene?.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      pipeline.dispose();
      delete (window as unknown as { __WORLD_TALES__?: typeof debugBridge }).__WORLD_TALES__;
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    },
  };
  return handle;
}
